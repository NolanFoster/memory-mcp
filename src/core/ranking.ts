import {
  DEFAULT_RETRIEVAL_BUDGET,
  RANK_WEIGHTS,
  RECENCY_HALF_LIFE_MS,
  TIER_WEIGHTS,
  type MemoryRecord,
  type RankedMemory,
  type RecallResult,
  type RetrievalBudget,
} from "./types.js";
import { expiresInSeconds } from "./ttl.js";

/** Tokenize a query / document into lowercase alphanumeric tokens. */
export function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^a-z0-9_]+/i)
    .map((t) => t.trim())
    .filter((t) => t.length > 1);
}

/**
 * Lexical relevance in [0, 1]: Jaccard-like overlap with a soft
 * substring boost when the full query appears in content.
 */
export function scoreRelevance(query: string, content: string): number {
  const q = query.trim().toLowerCase();
  if (!q) {
    return 0.35; // neutral when no query — still allow recency/importance/tier
  }

  const contentLower = content.toLowerCase();
  if (contentLower.includes(q)) {
    return 1;
  }

  const qTokens = new Set(tokenize(q));
  if (qTokens.size === 0) {
    return contentLower.includes(q) ? 1 : 0;
  }

  const cTokens = tokenize(contentLower);
  if (cTokens.length === 0) {
    return 0;
  }

  let hits = 0;
  for (const token of qTokens) {
    if (cTokens.includes(token) || contentLower.includes(token)) {
      hits += 1;
    }
  }

  const overlap = hits / qTokens.size;
  // Mild boost when a majority of query tokens hit
  return Math.min(1, overlap * (hits === qTokens.size ? 1.05 : 1));
}

/**
 * Soft recency score with a 14-day half-life.
 * Affects ranking only — never deletes.
 */
export function scoreRecency(updatedAt: number, now: number): number {
  const age = Math.max(0, now - updatedAt);
  return Math.pow(0.5, age / RECENCY_HALF_LIFE_MS);
}

/**
 * Combined score:
 * (0.60 * relevance + 0.25 * recency + 0.15 * importance) * tierWeight
 */
export function scoreMemory(
  memory: MemoryRecord,
  query: string,
  now: number,
): { score: number; relevance: number; recency: number } {
  const relevance = scoreRelevance(query, memory.content);
  const recency = scoreRecency(memory.updatedAt, now);
  const importance = clamp01(memory.importance);
  const base =
    RANK_WEIGHTS.relevance * relevance +
    RANK_WEIGHTS.recency * recency +
    RANK_WEIGHTS.importance * importance;
  const score = base * TIER_WEIGHTS[memory.tier];
  return { score, relevance, recency };
}

function clamp01(n: number): number {
  return Math.min(1, Math.max(0, n));
}

export function rankMemories(
  candidates: MemoryRecord[],
  query: string,
  now: number,
): RankedMemory[] {
  const ranked = candidates.map((memory) => {
    const { score, relevance, recency } = scoreMemory(memory, query, now);
    return { memory, score, relevance, recency, selected: false };
  });

  ranked.sort((a, b) => {
    // Pinned always before unpinned
    if (a.memory.pinned !== b.memory.pinned) {
      return a.memory.pinned ? -1 : 1;
    }
    if (b.score !== a.score) {
      return b.score - a.score;
    }
    return b.memory.updatedAt - a.memory.updatedAt;
  });

  return ranked;
}

/**
 * Select whole entries up to a character budget, with reserved slices for
 * pinned procedural rules and scratchpad working state.
 */
export function selectWithinBudget(
  ranked: RankedMemory[],
  budget: RetrievalBudget = DEFAULT_RETRIEVAL_BUDGET,
): { selected: RankedMemory[]; omittedCount: number; usedChars: number } {
  const total = Math.max(256, budget.totalChars);
  const proceduralReserve = Math.min(
    budget.pinnedProceduralReserve,
    Math.floor(total * 0.4),
  );
  const scratchReserve = Math.min(
    budget.scratchpadReserve,
    Math.floor(total * 0.3),
  );

  let used = 0;
  let proceduralUsed = 0;
  let scratchUsed = 0;
  const selected: RankedMemory[] = [];
  const selectedIds = new Set<string>();

  const tryTake = (
    item: RankedMemory,
    {
      fromReserve,
    }: { fromReserve?: "procedural" | "scratchpad" } = {},
  ): boolean => {
    const len = item.memory.content.length;
    if (selectedIds.has(item.memory.id)) {
      return false;
    }

    if (fromReserve === "procedural") {
      if (proceduralUsed + len > proceduralReserve && used + len > total) {
        return false;
      }
      if (proceduralUsed + len <= proceduralReserve) {
        proceduralUsed += len;
        used += len;
        selectedIds.add(item.memory.id);
        selected.push({ ...item, selected: true });
        return true;
      }
    }

    if (fromReserve === "scratchpad") {
      if (scratchUsed + len > scratchReserve && used + len > total) {
        return false;
      }
      if (scratchUsed + len <= scratchReserve) {
        scratchUsed += len;
        used += len;
        selectedIds.add(item.memory.id);
        selected.push({ ...item, selected: true });
        return true;
      }
    }

    if (used + len <= total) {
      used += len;
      selectedIds.add(item.memory.id);
      selected.push({ ...item, selected: true });
      return true;
    }
    return false;
  };

  // Pass 1: fill reserved slices first (pinned procedural, then scratchpad)
  for (const item of ranked) {
    if (
      item.memory.pinned &&
      item.memory.tier === "procedural" &&
      !selectedIds.has(item.memory.id)
    ) {
      tryTake(item, { fromReserve: "procedural" });
    }
  }
  for (const item of ranked) {
    if (item.memory.tier === "scratchpad" && !selectedIds.has(item.memory.id)) {
      tryTake(item, { fromReserve: "scratchpad" });
    }
  }

  // Pass 2: remaining by rank (pinned already sorted first)
  for (const item of ranked) {
    if (!selectedIds.has(item.memory.id)) {
      tryTake(item);
    }
  }

  const omittedCount = ranked.length - selected.length;
  return { selected, omittedCount, usedChars: used };
}

export function toRecallResult(
  ranked: RankedMemory[],
  budgetChars: number,
  now: number,
  budget: RetrievalBudget = {
    ...DEFAULT_RETRIEVAL_BUDGET,
    totalChars: budgetChars,
  },
): RecallResult {
  const { selected, omittedCount, usedChars } = selectWithinBudget(ranked, {
    ...budget,
    totalChars: budgetChars,
  });

  return {
    memories: selected.map((item) => ({
      id: item.memory.id,
      content: item.memory.content,
      tier: item.memory.tier,
      scope: item.memory.scope,
      scopeKey: item.memory.scopeKey,
      importance: item.memory.importance,
      pinned: item.memory.pinned,
      version: item.memory.version,
      score: round4(item.score),
      expiresAt: item.memory.expiresAt,
      expiresInSeconds: expiresInSeconds(item.memory.expiresAt, now),
      updatedAt: item.memory.updatedAt,
    })),
    budgetChars,
    usedChars,
    selectedCount: selected.length,
    omittedCount,
    truncated: omittedCount > 0,
  };
}

function round4(n: number): number {
  return Math.round(n * 10000) / 10000;
}

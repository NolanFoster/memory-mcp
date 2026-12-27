import { describe, expect, it } from "vitest";
import {
  rankMemories,
  scoreRecency,
  scoreRelevance,
  selectWithinBudget,
} from "../src/core/ranking.js";
import {
  RECENCY_HALF_LIFE_MS,
  TIER_WEIGHTS,
  type MemoryRecord,
} from "../src/core/types.js";
import { daysAgo } from "./helpers.js";

function mem(partial: Partial<MemoryRecord> & Pick<MemoryRecord, "id" | "content">): MemoryRecord {
  const now = Date.now();
  return {
    tier: "semantic",
    scope: "personal",
    scopeKey: null,
    namespace: null,
    namespaceKind: null,
    retentionClass: null,
    importance: 0.5,
    pinned: false,
    version: 1,
    contentHash: partial.id,
    createdAt: now,
    updatedAt: now,
    accessedAt: now,
    expiresAt: null,
    metadata: null,
    ...partial,
  };
}

describe("scoreRelevance", () => {
  it("returns 1 for exact substring matches", () => {
    expect(scoreRelevance("prefer dark mode", "User prefers dark mode in the IDE")).toBe(1);
  });

  it("scores token overlap between 0 and 1", () => {
    const score = scoreRelevance("typescript workers", "Deploy typescript on cloudflare workers");
    expect(score).toBeGreaterThan(0.5);
    expect(score).toBeLessThanOrEqual(1);
  });

  it("returns neutral score for empty query", () => {
    expect(scoreRelevance("  ", "anything")).toBe(0.35);
  });
});

describe("scoreRecency", () => {
  it("is ~0.5 at the 14-day half-life", () => {
    const now = Date.now();
    const score = scoreRecency(now - RECENCY_HALF_LIFE_MS, now);
    expect(score).toBeCloseTo(0.5, 5);
  });

  it("is 1 for brand-new memories", () => {
    const now = Date.now();
    expect(scoreRecency(now, now)).toBe(1);
  });
});

describe("rankMemories", () => {
  it("prioritizes pinned entries regardless of score", () => {
    const now = Date.now();
    const ranked = rankMemories(
      [
        mem({
          id: "a",
          content: "unrelated gardening tips",
          pinned: false,
          importance: 1,
          updatedAt: now,
        }),
        mem({
          id: "b",
          content: "prefer concise answers",
          tier: "procedural",
          pinned: true,
          importance: 0.2,
          updatedAt: daysAgo(20, now),
        }),
      ],
      "concise answers",
      now,
    );
    expect(ranked[0]!.memory.id).toBe("b");
  });

  it("applies tier weights", () => {
    const now = Date.now();
    const ranked = rankMemories(
      [
        mem({
          id: "ep",
          content: "deploy checklist from last week",
          tier: "episodic",
          importance: 0.5,
          updatedAt: now,
        }),
        mem({
          id: "pr",
          content: "deploy checklist must run tests",
          tier: "procedural",
          importance: 0.5,
          updatedAt: now,
        }),
      ],
      "deploy checklist",
      now,
    );
    expect(ranked[0]!.memory.tier).toBe("procedural");
    expect(ranked[0]!.score / ranked[1]!.score).toBeCloseTo(
      TIER_WEIGHTS.procedural / TIER_WEIGHTS.episodic,
      5,
    );
  });
});

describe("selectWithinBudget", () => {
  it("selects whole entries and reports omitted matches", () => {
    const now = Date.now();
    const ranked = rankMemories(
      [
        mem({ id: "1", content: "a".repeat(100), pinned: true, tier: "procedural" }),
        mem({ id: "2", content: "b".repeat(100), tier: "semantic" }),
        mem({ id: "3", content: "c".repeat(100), tier: "semantic" }),
      ],
      "a",
      now,
    );
    const { selected, omittedCount, usedChars } = selectWithinBudget(ranked, {
      totalChars: 220,
      pinnedProceduralReserve: 120,
      scratchpadReserve: 0,
    });
    expect(selected.length).toBe(2);
    expect(omittedCount).toBe(1);
    expect(usedChars).toBe(200);
  });

  it("never splits an entry to fit the budget", () => {
    const now = Date.now();
    const ranked = rankMemories(
      [mem({ id: "big", content: "x".repeat(500), tier: "semantic" })],
      "x",
      now,
    );
    const { selected, omittedCount } = selectWithinBudget(ranked, {
      totalChars: 400,
      pinnedProceduralReserve: 0,
      scratchpadReserve: 0,
    });
    expect(selected).toHaveLength(0);
    expect(omittedCount).toBe(1);
  });
});

import { contentHash } from "./hash.js";
import { rankMemories, toRecallResult } from "./ranking.js";
import type { MemoryStore } from "./store.js";
import {
  computeExpiresAt,
  defaultTtlSeconds,
  expiresInSeconds,
  isExpired,
  refreshSlidingExpiry,
  SECOND_MS,
} from "./ttl.js";
import {
  DEFAULT_RETRIEVAL_BUDGET,
  type CheckpointInput,
  type ForgetInput,
  type ForgetResult,
  type MemoryRecord,
  type RecallQuery,
  type RecallResult,
  type RememberInput,
  type RememberResult,
  type ReviewQuery,
  type ReviewResult,
  type ReviseInput,
  type ReviseResult,
  type SweepResult,
} from "./types.js";
import { validateRememberInput, validateReviseInput, ValidationError } from "./validation.js";

function newId(): string {
  return crypto.randomUUID();
}

function isForgetScope(
  input: ForgetInput,
): input is { scope: "run" | "session"; scopeKey: string } {
  return "scope" in input;
}

export class MemoryService {
  constructor(private readonly store: MemoryStore) {}

  async remember(raw: RememberInput, now = Date.now()): Promise<RememberResult> {
    const input = validateRememberInput(raw);
    const hash = await contentHash(
      input.content,
      input.tier,
      input.scope,
      input.scopeKey,
    );

    if (input.detectDuplicates !== false) {
      const existing = await this.store.findByContentHash(hash, now);
      if (existing) {
        return {
          status: "duplicate",
          memory: existing,
          existing,
          message:
            `Duplicate detected: an active memory with the same content already exists ` +
            `(id=${existing.id}, version=${existing.version}, tier=${existing.tier}, scope=${existing.scope}). ` +
            `Use revise with that id + expectedVersion to update it, or change the content.`,
        };
      }
    }

    let expiresAt: number | null = null;
    if (input.noExpire) {
      expiresAt = null;
    } else if (input.ttlSeconds !== null && input.ttlSeconds !== undefined) {
      expiresAt = computeExpiresAt(now, input.ttlSeconds);
    } else {
      expiresAt = computeExpiresAt(now, defaultTtlSeconds(input.tier, input.scope));
    }

    const record: MemoryRecord = {
      id: newId(),
      content: input.content,
      tier: input.tier,
      scope: input.scope,
      scopeKey: input.scopeKey ?? null,
      namespace: input.namespace ?? null,
      namespaceKind: input.namespaceKind ?? null,
      retentionClass: input.retentionClass ?? null,
      importance: input.importance ?? 0.5,
      pinned: input.pinned ?? false,
      version: 1,
      contentHash: hash,
      createdAt: now,
      updatedAt: now,
      accessedAt: now,
      expiresAt,
      metadata: input.metadata ?? null,
    };

    const saved = await this.store.insert(record);
    return {
      status: "created",
      memory: saved,
      message: `Remembered ${saved.tier}/${saved.scope} memory ${saved.id} (version ${saved.version}).`,
    };
  }

  async revise(raw: ReviseInput, now = Date.now()): Promise<ReviseResult> {
    const input = validateReviseInput(raw);
    const current = await this.store.getById(input.id);
    if (!current) {
      return {
        status: "not_found",
        message: `No memory found with id=${input.id}. Use review or recall to find a valid id.`,
      };
    }
    if (isExpired(current.expiresAt, now)) {
      return {
        status: "expired",
        memory: current,
        message:
          `Memory ${input.id} has expired (expiresAt=${current.expiresAt}). ` +
          `Forget it or remember a new entry.`,
      };
    }
    if (current.version !== input.expectedVersion) {
      return {
        status: "conflict",
        current,
        memory: current,
        message:
          `Optimistic concurrency conflict: expected version ${input.expectedVersion} but ` +
          `current version is ${current.version}. Re-read the current content below, merge your ` +
          `changes, then retry revise with expectedVersion=${current.version}.`,
      };
    }

    const next: MemoryRecord = { ...current };

    if (input.content !== undefined) {
      next.content = input.content;
      next.contentHash = await contentHash(
        input.content,
        next.tier,
        next.scope,
        next.scopeKey,
      );
    }
    if (input.importance !== undefined) {
      next.importance = input.importance;
    }
    if (input.pinned !== undefined) {
      next.pinned = input.pinned;
    }
    if (input.metadata !== undefined) {
      next.metadata = input.metadata;
    }
    if (input.clearTtl) {
      next.expiresAt = null;
    } else if (input.ttlSeconds !== undefined) {
      next.expiresAt = computeExpiresAt(now, input.ttlSeconds);
    }

    next.version = current.version + 1;
    next.updatedAt = now;
    next.accessedAt = now;

    const saved = await this.store.update(next);
    return {
      status: "updated",
      memory: saved,
      message: `Revised memory ${saved.id} → version ${saved.version}.`,
    };
  }

  async recall(query: RecallQuery): Promise<RecallResult> {
    const now = query.now ?? Date.now();
    const budgetChars = query.budgetChars ?? DEFAULT_RETRIEVAL_BUDGET.totalChars;
    if (budgetChars < 256) {
      throw new ValidationError("budgetChars must be at least 256", {
        field: "budgetChars",
      });
    }

    const candidates = await this.store.searchCandidates({
      query: query.query,
      tiers: query.tiers,
      scopes: query.scopes,
      scopeKey: query.scopeKey,
      namespace: query.namespace,
      pinned: query.pinnedOnly ? true : undefined,
      includeExpired: false,
      now,
      candidateLimit: query.candidateLimit ?? 200,
    });

    const ranked = rankMemories(candidates, query.query, now);
    const result = toRecallResult(ranked, budgetChars, now, {
      ...DEFAULT_RETRIEVAL_BUDGET,
      totalChars: budgetChars,
    });

    // Sliding TTL refresh for selected session-scoped entries
    const touchIds: string[] = [];
    const expiryUpdates = new Map<string, number | null>();
    for (const item of result.memories) {
      touchIds.push(item.id);
      const full = candidates.find((c) => c.id === item.id);
      if (!full) continue;
      const refreshed = refreshSlidingExpiry(
        full.scope,
        full.expiresAt,
        full.accessedAt,
        now,
      );
      if (refreshed !== full.expiresAt) {
        expiryUpdates.set(full.id, refreshed);
      }
    }
    if (touchIds.length > 0) {
      await this.store.touchAccess(touchIds, now, expiryUpdates);
    }

    return result;
  }

  async forget(input: ForgetInput): Promise<ForgetResult> {
    if (isForgetScope(input)) {
      if (!input.scopeKey?.trim()) {
        throw new ValidationError(
          "scopeKey is required to purge an ended run/session",
          { field: "scopeKey" },
        );
      }
      if (input.scope !== "run" && input.scope !== "session") {
        throw new ValidationError(
          'forget scope purge only supports scope "run" or "session"',
          { field: "scope" },
        );
      }
      const deleted = await this.store.deleteByScope(input.scope, input.scopeKey.trim());
      return {
        status: "purged",
        forgottenIds: deleted,
        count: deleted.length,
        message:
          deleted.length === 0
            ? `No memories found for ${input.scope} scopeKey=${input.scopeKey}.`
            : `Purged ${deleted.length} memor${deleted.length === 1 ? "y" : "ies"} for ended ${input.scope} ${input.scopeKey}.`,
      };
    }

    const id = input.id?.trim();
    if (!id) {
      throw new ValidationError("id is required to forget a memory", { field: "id" });
    }
    const ok = await this.store.deleteById(id);
    if (!ok) {
      return {
        status: "not_found",
        forgottenIds: [],
        count: 0,
        message: `No memory found with id=${id}.`,
      };
    }
    return {
      status: "forgotten",
      forgottenIds: [id],
      count: 1,
      message: `Forgot memory ${id}.`,
    };
  }

  async checkpoint(
    input: CheckpointInput,
    now = Date.now(),
  ): Promise<RememberResult | ReviseResult> {
    const scope = input.scope ?? "run";
    const content = input.content;
    if (input.id) {
      if (input.expectedVersion === undefined) {
        throw new ValidationError(
          "expectedVersion is required when checkpointing an existing id",
          { field: "expectedVersion" },
        );
      }
      return this.revise(
        {
          id: input.id,
          expectedVersion: input.expectedVersion,
          content,
          importance: input.importance,
          pinned: input.pinned,
          ttlSeconds: input.ttlSeconds ?? undefined,
          metadata: input.metadata,
        },
        now,
      );
    }

    return this.remember(
      {
        content,
        tier: "scratchpad",
        scope,
        scopeKey: input.scopeKey,
        namespace: input.namespace,
        importance: input.importance ?? 0.6,
        pinned: input.pinned ?? false,
        ttlSeconds: input.ttlSeconds ?? defaultTtlSeconds("scratchpad", scope),
        metadata: input.metadata ?? { kind: "checkpoint" },
        detectDuplicates: false,
      },
      now,
    );
  }

  async review(query: ReviewQuery = {}): Promise<ReviewResult> {
    const now = query.now ?? Date.now();
    const limit = Math.min(Math.max(query.limit ?? 20, 1), 100);
    const offset = Math.max(query.offset ?? 0, 0);

    const { rows, total } = await this.store.list({
      tiers: query.tiers,
      scopes: query.scopes,
      scopeKey: query.scopeKey,
      namespace: query.namespace,
      pinned: query.pinned,
      includeExpired: query.includeExpired ?? false,
      expiringWithinMs:
        query.expiringWithinSeconds !== undefined
          ? query.expiringWithinSeconds * SECOND_MS
          : undefined,
      now,
      limit,
      offset,
    });

    return {
      memories: rows,
      total,
      limit,
      offset,
      hasMore: offset + rows.length < total,
    };
  }

  async sweepExpired(now = Date.now()): Promise<SweepResult> {
    const deletedIds = await this.store.deleteExpired(now);
    return {
      deletedCount: deletedIds.length,
      deletedIds,
      sweptAt: now,
    };
  }

  /** Pretty JSON helper for MCP tool responses. */
  static formatMemory(memory: MemoryRecord, now = Date.now()): Record<string, unknown> {
    return {
      id: memory.id,
      content: memory.content,
      tier: memory.tier,
      scope: memory.scope,
      scopeKey: memory.scopeKey,
      namespace: memory.namespace,
      namespaceKind: memory.namespaceKind,
      retentionClass: memory.retentionClass,
      importance: memory.importance,
      pinned: memory.pinned,
      version: memory.version,
      createdAt: memory.createdAt,
      updatedAt: memory.updatedAt,
      accessedAt: memory.accessedAt,
      expiresAt: memory.expiresAt,
      expiresInSeconds: expiresInSeconds(memory.expiresAt, now),
      metadata: memory.metadata,
    };
  }
}

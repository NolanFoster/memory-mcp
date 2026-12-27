import { describe, expect, it } from "vitest";
import { InMemoryStore } from "../src/core/in-memory-store.js";
import { MemoryService } from "../src/core/memory-service.js";
import {
  computeExpiresAt,
  defaultTtlSeconds,
  isExpired,
  refreshSlidingExpiry,
  SCRATCHPAD_OR_RUN_TTL_SECONDS,
  SESSION_TTL_SECONDS,
} from "../src/core/ttl.js";

describe("defaultTtlSeconds", () => {
  it("uses 24h for scratchpad and run", () => {
    expect(defaultTtlSeconds("scratchpad", "personal")).toBe(SCRATCHPAD_OR_RUN_TTL_SECONDS);
    expect(defaultTtlSeconds("semantic", "run")).toBe(SCRATCHPAD_OR_RUN_TTL_SECONDS);
  });

  it("uses 7d for session scope", () => {
    expect(defaultTtlSeconds("semantic", "session")).toBe(SESSION_TTL_SECONDS);
  });

  it("has no default TTL for durable tiers/scopes", () => {
    expect(defaultTtlSeconds("procedural", "personal")).toBeNull();
    expect(defaultTtlSeconds("semantic", "project")).toBeNull();
    expect(defaultTtlSeconds("episodic", "personal")).toBeNull();
  });
});

describe("expiration helpers", () => {
  it("computeExpiresAt and isExpired agree", () => {
    const now = 1_000_000;
    const expires = computeExpiresAt(now, 60)!;
    expect(isExpired(expires, now + 59_000)).toBe(false);
    expect(isExpired(expires, now + 60_000)).toBe(true);
    expect(isExpired(null, now)).toBe(false);
  });

  it("refreshSlidingExpiry extends session windows", () => {
    const accessedAt = 1_000_000;
    const expiresAt = accessedAt + SESSION_TTL_SECONDS * 1000;
    const now = accessedAt + 3 * 24 * 60 * 60 * 1000;
    const refreshed = refreshSlidingExpiry("session", expiresAt, accessedAt, now);
    expect(refreshed).toBe(now + SESSION_TTL_SECONDS * 1000);
    expect(refreshSlidingExpiry("personal", expiresAt, accessedAt, now)).toBe(expiresAt);
  });
});

describe("MemoryService TTL lifecycle", () => {
  it("applies defaults, excludes expired on recall, and sweeps", async () => {
    const store = new InMemoryStore();
    const service = new MemoryService(store);
    const t0 = Date.now();

    const created = await service.remember(
      {
        content: "temporary working note",
        tier: "scratchpad",
        scope: "run",
        scopeKey: "run-1",
      },
      t0,
    );
    expect(created.memory.expiresAt).toBe(t0 + SCRATCHPAD_OR_RUN_TTL_SECONDS * 1000);

    const durable = await service.remember(
      {
        content: "user timezone is UTC",
        tier: "semantic",
        scope: "personal",
      },
      t0,
    );
    expect(durable.memory.expiresAt).toBeNull();

    const mid = await service.recall({
      query: "temporary working",
      now: t0 + 1000,
    });
    expect(mid.selectedCount).toBe(1);

    const afterExpiry = t0 + SCRATCHPAD_OR_RUN_TTL_SECONDS * 1000 + 1;
    const expiredRecall = await service.recall({
      query: "temporary working",
      now: afterExpiry,
    });
    expect(expiredRecall.selectedCount).toBe(0);

    const sweep = await service.sweepExpired(afterExpiry);
    expect(sweep.deletedCount).toBe(1);
    expect(store.size()).toBe(1);
  });

  it("honors explicit ttlSeconds and noExpire", async () => {
    const service = new MemoryService(new InMemoryStore());
    const now = Date.now();
    const short = await service.remember(
      {
        content: "short lived fact",
        tier: "semantic",
        scope: "personal",
        ttlSeconds: 30,
      },
      now,
    );
    expect(short.memory.expiresAt).toBe(now + 30_000);

    const forever = await service.remember(
      {
        content: "scratch that should not expire",
        tier: "scratchpad",
        scope: "run",
        scopeKey: "run-2",
        noExpire: true,
      },
      now,
    );
    expect(forever.memory.expiresAt).toBeNull();
  });
});

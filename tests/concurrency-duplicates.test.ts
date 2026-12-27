import { describe, expect, it } from "vitest";
import { InMemoryStore } from "../src/core/in-memory-store.js";
import { MemoryService } from "../src/core/memory-service.js";

describe("duplicate detection", () => {
  it("rejects duplicate content under the same tier/scope/scopeKey", async () => {
    const service = new MemoryService(new InMemoryStore());
    const first = await service.remember({
      content: "Prefer TypeScript strict mode",
      tier: "procedural",
      scope: "personal",
    });
    expect(first.status).toBe("created");

    const dup = await service.remember({
      content: "  Prefer TypeScript   strict mode ",
      tier: "procedural",
      scope: "personal",
    });
    expect(dup.status).toBe("duplicate");
    expect(dup.existing?.id).toBe(first.memory.id);
    expect(dup.message).toContain("Duplicate detected");
  });

  it("allows the same content under a different scopeKey", async () => {
    const service = new MemoryService(new InMemoryStore());
    await service.remember({
      content: "step: run tests",
      tier: "scratchpad",
      scope: "run",
      scopeKey: "run-a",
      detectDuplicates: true,
    });
    const other = await service.remember({
      content: "step: run tests",
      tier: "scratchpad",
      scope: "run",
      scopeKey: "run-b",
      detectDuplicates: true,
    });
    expect(other.status).toBe("created");
  });
});

describe("optimistic concurrency on revise", () => {
  it("updates when expectedVersion matches", async () => {
    const service = new MemoryService(new InMemoryStore());
    const created = await service.remember({
      content: "v1 content",
      tier: "semantic",
      scope: "personal",
    });

    const updated = await service.revise({
      id: created.memory.id,
      expectedVersion: 1,
      content: "v2 content",
      importance: 0.9,
      pinned: true,
    });
    expect(updated.status).toBe("updated");
    expect(updated.memory?.version).toBe(2);
    expect(updated.memory?.content).toBe("v2 content");
    expect(updated.memory?.pinned).toBe(true);
  });

  it("returns conflict with current version and content on stale edit", async () => {
    const service = new MemoryService(new InMemoryStore());
    const created = await service.remember({
      content: "original",
      tier: "semantic",
      scope: "project",
      scopeKey: "proj-1",
    });

    await service.revise({
      id: created.memory.id,
      expectedVersion: 1,
      content: "writer-A wins",
    });

    const stale = await service.revise({
      id: created.memory.id,
      expectedVersion: 1,
      content: "writer-B stale",
    });

    expect(stale.status).toBe("conflict");
    expect(stale.current?.version).toBe(2);
    expect(stale.current?.content).toBe("writer-A wins");
    expect(stale.message).toContain("expectedVersion=2");
  });

  it("can clear or set TTL on revise", async () => {
    const service = new MemoryService(new InMemoryStore());
    const now = Date.now();
    const created = await service.remember(
      {
        content: "session note",
        tier: "semantic",
        scope: "session",
        scopeKey: "sess-1",
      },
      now,
    );
    expect(created.memory.expiresAt).not.toBeNull();

    const cleared = await service.revise(
      {
        id: created.memory.id,
        expectedVersion: 1,
        clearTtl: true,
      },
      now + 1000,
    );
    expect(cleared.memory?.expiresAt).toBeNull();

    const retimed = await service.revise(
      {
        id: created.memory.id,
        expectedVersion: 2,
        ttlSeconds: 120,
      },
      now + 2000,
    );
    expect(retimed.memory?.expiresAt).toBe(now + 2000 + 120_000);
  });
});

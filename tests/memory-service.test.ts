import { describe, expect, it } from "vitest";
import { InMemoryStore } from "../src/core/in-memory-store.js";
import { MemoryService } from "../src/core/memory-service.js";
import { ValidationError } from "../src/core/validation.js";

describe("MemoryService recall budgeting", () => {
  it("returns omittedCount when matches exceed the character budget", async () => {
    const service = new MemoryService(new InMemoryStore());
    const now = Date.now();

    await service.remember(
      {
        content: "alpha ".repeat(40),
        tier: "semantic",
        scope: "personal",
        importance: 0.9,
      },
      now,
    );
    await service.remember(
      {
        content: "alpha beta ".repeat(40),
        tier: "semantic",
        scope: "personal",
        importance: 0.8,
      },
      now,
    );
    await service.remember(
      {
        content: "alpha gamma ".repeat(40),
        tier: "semantic",
        scope: "personal",
        importance: 0.7,
      },
      now,
    );

    const result = await service.recall({
      query: "alpha",
      budgetChars: 500,
      now,
    });

    expect(result.selectedCount).toBeGreaterThan(0);
    expect(result.usedChars).toBeLessThanOrEqual(500);
    expect(result.omittedCount).toBeGreaterThan(0);
    expect(result.truncated).toBe(true);
  });

  it("reserves room for pinned procedural and scratchpad", async () => {
    const service = new MemoryService(new InMemoryStore());
    const now = Date.now();

    await service.remember(
      {
        content: "RULE:" + "r".repeat(200),
        tier: "procedural",
        scope: "personal",
        pinned: true,
      },
      now,
    );
    await service.remember(
      {
        content: "WIP:" + "w".repeat(150),
        tier: "scratchpad",
        scope: "run",
        scopeKey: "run-budget",
      },
      now,
    );
    await service.remember(
      {
        content: "FACT:" + "f".repeat(300),
        tier: "semantic",
        scope: "personal",
        importance: 1,
      },
      now,
    );

    const result = await service.recall({
      query: "RULE WIP FACT",
      budgetChars: 600,
      now,
    });

    const tiers = result.memories.map((m) => m.tier);
    expect(tiers).toContain("procedural");
    expect(tiers).toContain("scratchpad");
  });
});

describe("forget and checkpoint", () => {
  it("purges an ended run scope", async () => {
    const service = new MemoryService(new InMemoryStore());
    await service.checkpoint({
      content: "partial plan",
      scope: "run",
      scopeKey: "run-99",
    });
    await service.remember({
      content: "run note",
      tier: "episodic",
      scope: "run",
      scopeKey: "run-99",
    });
    await service.remember({
      content: "other run",
      tier: "episodic",
      scope: "run",
      scopeKey: "run-100",
    });

    const purged = await service.forget({ scope: "run", scopeKey: "run-99" });
    expect(purged.status).toBe("purged");
    expect(purged.count).toBe(2);

    const remaining = await service.review({ scopes: ["run"] });
    expect(remaining.total).toBe(1);
    expect(remaining.memories[0]?.scopeKey).toBe("run-100");
  });

  it("requires scopeKey for run/session remembers", async () => {
    const service = new MemoryService(new InMemoryStore());
    await expect(
      service.remember({
        content: "missing key",
        tier: "scratchpad",
        scope: "run",
      }),
    ).rejects.toBeInstanceOf(ValidationError);
  });

  it("updates an existing checkpoint with expectedVersion", async () => {
    const service = new MemoryService(new InMemoryStore());
    const first = await service.checkpoint({
      content: "state v1",
      scope: "session",
      scopeKey: "sess-9",
    });
    expect(first.status).toBe("created");
    expect(first.memory).toBeDefined();
    const firstId = first.memory!.id;

    const second = await service.checkpoint({
      id: firstId,
      expectedVersion: 1,
      content: "state v2",
      scope: "session",
      scopeKey: "sess-9",
    });
    expect(second.status).toBe("updated");
    if (second.status === "updated") {
      expect(second.memory?.content).toBe("state v2");
      expect(second.memory?.version).toBe(2);
    }
  });
});

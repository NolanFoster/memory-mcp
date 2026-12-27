import { describe, expect, it } from "vitest";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { createMemoryMcpServer } from "../src/mcp/server.js";
import { createTestOwner } from "./helpers.js";

async function withConnectedClient(
  run: (client: Client) => Promise<void>,
): Promise<void> {
  const { stub } = createTestOwner();
  const server = createMemoryMcpServer(() => stub);
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: "test-client", version: "1.0.0" });
  await server.connect(serverTransport);
  await client.connect(clientTransport);
  try {
    await run(client);
  } finally {
    await client.close();
    await server.close();
  }
}

function parseToolJson(result: unknown): Record<string, unknown> {
  const r = result as {
    content?: Array<{ type: string; text?: string }>;
    isError?: boolean;
  };
  const text = r.content?.find((c) => c.type === "text")?.text;
  expect(text).toBeTruthy();
  return JSON.parse(text!) as Record<string, unknown>;
}

describe("MCP tool surface (end-to-end)", () => {
  it("lists the LLM-first memory tools", async () => {
    await withConnectedClient(async (client) => {
      const listed = await client.listTools();
      const names = listed.tools.map((t) => t.name).sort();
      expect(names).toEqual([
        "checkpoint",
        "forget",
        "recall",
        "remember",
        "review",
        "revise",
      ]);
    });
  });

  it("remember → recall → revise → forget round-trip", async () => {
    await withConnectedClient(async (client) => {
      const remembered = parseToolJson(
        await client.callTool({
          name: "remember",
          arguments: {
            content: "Prefer conventional commits",
            tier: "procedural",
            scope: "personal",
            pinned: true,
            importance: 0.9,
          },
        }),
      );
      expect(remembered.status).toBe("created");
      const memory = remembered.memory as { id: string; version: number };

      const recalled = parseToolJson(
        await client.callTool({
          name: "recall",
          arguments: { query: "conventional commits" },
        }),
      );
      expect(recalled.selectedCount).toBe(1);
      expect((recalled.memories as unknown[]).length).toBe(1);

      const revised = parseToolJson(
        await client.callTool({
          name: "revise",
          arguments: {
            id: memory.id,
            expectedVersion: memory.version,
            content: "Prefer conventional commits with scopes",
          },
        }),
      );
      expect(revised.status).toBe("updated");

      const conflict = await client.callTool({
        name: "revise",
        arguments: {
          id: memory.id,
          expectedVersion: 1,
          content: "stale edit",
        },
      });
      expect((conflict as { isError?: boolean }).isError).toBe(true);
      const conflictBody = parseToolJson(conflict);
      expect(conflictBody.status).toBe("conflict");

      const forgotten = parseToolJson(
        await client.callTool({
          name: "forget",
          arguments: { id: memory.id },
        }),
      );
      expect(forgotten.status).toBe("forgotten");
    });
  });

  it("checkpoint and review work together", async () => {
    await withConnectedClient(async (client) => {
      const cp = parseToolJson(
        await client.callTool({
          name: "checkpoint",
          arguments: {
            content: "Investigating flaky auth test",
            scope: "run",
            scopeKey: "run-mcp-1",
          },
        }),
      );
      expect(cp.status).toBe("created");
      const memory = cp.memory as { tier: string; scope: string };
      expect(memory.tier).toBe("scratchpad");
      expect(memory.scope).toBe("run");

      const reviewed = parseToolJson(
        await client.callTool({
          name: "review",
          arguments: { tiers: ["scratchpad"], limit: 10 },
        }),
      );
      expect(reviewed.total).toBe(1);

      const purged = parseToolJson(
        await client.callTool({
          name: "forget",
          arguments: { scope: "run", scopeKey: "run-mcp-1" },
        }),
      );
      expect(purged.status).toBe("purged");
      expect(purged.count).toBe(1);
    });
  });

  it("surfaces actionable validation errors", async () => {
    await withConnectedClient(async (client) => {
      const result = await client.callTool({
        name: "remember",
        arguments: {
          content: "missing scope key",
          tier: "scratchpad",
          scope: "run",
        },
      });
      expect((result as { isError?: boolean }).isError).toBe(true);
      const body = parseToolJson(result);
      expect(body.error).toBe("validation_error");
      expect(String(body.message)).toContain("scopeKey");
    });
  });
});

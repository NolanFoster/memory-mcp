import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { FULL_ACCESS, type Permissions } from "../oauth/permissions.js";
import {
  checkpointInputSchema,
  createToolHandlers,
  forgetInputSchema,
  recallInputSchema,
  rememberInputSchema,
  reviewInputSchema,
  reviseInputSchema,
  type OwnerApi,
} from "./tools.js";

export const SERVER_NAME = "memory-mcp";
export const SERVER_VERSION = "1.0.0";

/**
 * Build a fresh MCP server for a single request (stateless Streamable HTTP).
 * Tool handlers close over the per-owner Durable Object stub.
 * Tools the caller has no permission for are never registered, so they can be
 * neither listed nor called.
 */
export function createMemoryMcpServer(
  getOwner: () => OwnerApi,
  permissions: Permissions = FULL_ACCESS,
): McpServer {
  const server = new McpServer({
    name: SERVER_NAME,
    version: SERVER_VERSION,
  });

  const tools = createToolHandlers(getOwner);

  if (permissions.read) {
    server.registerTool(
      "recall",
      {
        title: "Recall memories",
        description:
          "Retrieve a ranked, budget-capped slice of memories for your current task. " +
          "Scores by (0.60·relevance + 0.25·recency + 0.15·importance)×tierWeight with a 14-day " +
          "recency half-life (ranking only). Pinned entries are prioritized; reserved budget " +
          "slices favor pinned procedural rules and scratchpad. Returns selected memories, " +
          "expiry metadata, and how many additional matches did not fit.",
        inputSchema: recallInputSchema,
        annotations: { readOnlyHint: true },
      },
      async (args) => tools.recall(args),
    );

    server.registerTool(
      "review",
      {
        title: "Review memories",
        description:
          "Paginated inspection/audit of memories by scope, tier, pinned, or expiring status. " +
          "Use for debugging and deliberate cleanup — prefer recall for task-time retrieval.",
        inputSchema: reviewInputSchema,
        annotations: { readOnlyHint: true },
      },
      async (args) => tools.review(args),
    );
  }

  if (permissions.write) {
    server.registerTool(
      "remember",
      {
        title: "Remember",
        description:
          "Save a memory with tier/scope validation, optional TTL, importance, and pin. " +
          "Detects duplicates (same content under the same tier/scope/scopeKey) and returns " +
          "the existing entry so you can revise instead of creating twins. " +
          "Default TTLs: scratchpad/run=24h, session=7d sliding, procedural/semantic/personal/project=none, " +
          "episodic=no hard TTL (soft decay only).",
        inputSchema: rememberInputSchema,
        annotations: { readOnlyHint: false, destructiveHint: false },
      },
      async (args) => tools.remember(args),
    );

    server.registerTool(
      "revise",
      {
        title: "Revise memory",
        description:
          "Optimistic-concurrency update by id + expectedVersion. Update content, importance, " +
          "pin, or TTL/clear TTL. If the version is stale, returns conflict with the current " +
          "version and content so you can merge safely and retry.",
        inputSchema: reviseInputSchema,
        annotations: { readOnlyHint: false, destructiveHint: true },
      },
      async (args) => tools.revise(args),
    );

    server.registerTool(
      "forget",
      {
        title: "Forget",
        description:
          "Forget a memory by id, or purge all memories for an ended run/session scope " +
          "(pass scope + scopeKey). Use after a run or session completes.",
        inputSchema: forgetInputSchema,
        annotations: { readOnlyHint: false, destructiveHint: true },
      },
      async (args) => tools.forget(args),
    );

    server.registerTool(
      "checkpoint",
      {
        title: "Checkpoint scratchpad",
        description:
          "Fast scratchpad save for working state. Defaults to tier=scratchpad, scope=run " +
          "(or session), 24h TTL. Pass id + expectedVersion to update an existing checkpoint.",
        inputSchema: checkpointInputSchema,
        annotations: { readOnlyHint: false, destructiveHint: false },
      },
      async (args) => tools.checkpoint(args),
    );
  }

  return server;
}

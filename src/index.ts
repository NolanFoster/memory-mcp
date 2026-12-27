import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { Hono } from "hono";
import { cors } from "hono/cors";
import { authenticate } from "./auth.js";
import { createMemoryMcpServer, SERVER_NAME, SERVER_VERSION } from "./mcp/server.js";
import type { OwnerApi } from "./mcp/tools.js";
import { MemoryOwner } from "./owner.js";

export { MemoryOwner };

type AppEnv = {
  Bindings: Env;
};

const app = new Hono<AppEnv>();

app.use(
  "*",
  cors({
    origin: "*",
    allowMethods: ["GET", "POST", "DELETE", "OPTIONS"],
    allowHeaders: [
      "Content-Type",
      "Authorization",
      "mcp-session-id",
      "Last-Event-ID",
      "mcp-protocol-version",
      "X-Memory-Owner",
    ],
    exposeHeaders: ["mcp-session-id", "mcp-protocol-version"],
  }),
);

app.get("/", (c) => {
  const url = new URL(c.req.url);
  return c.json({
    name: SERVER_NAME,
    version: SERVER_VERSION,
    description:
      "LLM-first Memory MCP server — ranked, budgeted recall across procedural, scratchpad, semantic, and episodic tiers.",
    mcp: `${url.origin}/mcp`,
    health: `${url.origin}/health`,
    auth: "Authorization: Bearer <AUTH_TOKEN>",
    docs: "https://github.com/NolanFoster/memory-mcp",
  });
});

app.get("/health", (c) =>
  c.json({
    status: "ok",
    name: SERVER_NAME,
    version: SERVER_VERSION,
    time: new Date().toISOString(),
  }),
);

async function handleMcp(c: {
  req: { raw: Request };
  env: Env;
}): Promise<Response> {
  const auth = authenticate(c.req.raw, c.env);
  if (!auth.ok) {
    return auth.response;
  }

  const id = c.env.MEMORY_OWNER.idFromName(auth.ownerId);
  const stub = c.env.MEMORY_OWNER.get(id);

  const transport = new WebStandardStreamableHTTPServerTransport({
    // Stateless JSON responses — durable state lives in MemoryOwner, not MCP sessions
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  });

  const server = createMemoryMcpServer(() => stub as unknown as OwnerApi);
  await server.connect(transport);
  return transport.handleRequest(c.req.raw);
}

app.all("/mcp", (c) => handleMcp(c));
app.all("/mcp/", (c) => handleMcp(c));

export default {
  fetch: app.fetch,
};

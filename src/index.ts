import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { Hono } from "hono";
import { cors } from "hono/cors";
import {
  authenticate,
  buildProtectedResourceMetadata,
  isOAuthDiscoveryConfigured,
} from "./auth.js";
import { createMemoryMcpServer, SERVER_NAME, SERVER_VERSION } from "./mcp/server.js";
import type { OwnerApi } from "./mcp/tools.js";
import { MemoryOwner } from "./owner.js";
import { createWebRoutes } from "./web/routes.js";
import { isWebConfigured } from "./web/session.js";

export { MemoryOwner };

type AppEnv = {
  Bindings: Env;
};

const app = new Hono<AppEnv>();

const mcpCors = cors({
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
  exposeHeaders: [
    "mcp-session-id",
    "mcp-protocol-version",
    "WWW-Authenticate",
  ],
});

// The browser page uses cookies, so it gets no cross-origin access.
app.use("*", (c, next) =>
  /^\/memories(\/|$)/.test(c.req.path) ? next() : mcpCors(c, next),
);

function ownerStub(env: Env, ownerId: string): OwnerApi {
  const id = env.MEMORY_OWNER.idFromName(ownerId);
  return env.MEMORY_OWNER.get(id) as unknown as OwnerApi;
}

app.route("/memories", createWebRoutes<Env>(ownerStub));

function authHint(env: Env): string {
  if (isOAuthDiscoveryConfigured(env)) {
    return "Authorization: Bearer <JWT> (OAuth 2.1 / OIDC); see /.well-known/oauth-protected-resource";
  }
  if (env.JWT_SECRET) {
    return "Authorization: Bearer <JWT> (HS256)";
  }
  return "Authorization: Bearer <AUTH_TOKEN>";
}

app.get("/", (c) => {
  const url = new URL(c.req.url);
  return c.json({
    name: SERVER_NAME,
    version: SERVER_VERSION,
    description:
      "LLM-first Memory MCP server — ranked, budgeted recall across procedural, scratchpad, semantic, and episodic tiers.",
    mcp: `${url.origin}/mcp`,
    health: `${url.origin}/health`,
    memories: isWebConfigured(c.env) ? `${url.origin}/memories` : undefined,
    auth: authHint(c.env),
    oauth_protected_resource: isOAuthDiscoveryConfigured(c.env)
      ? `${url.origin}/.well-known/oauth-protected-resource`
      : undefined,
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

function serveProtectedResourceMetadata(c: {
  req: { url: string };
  env: Env;
  json: (body: unknown, status?: number) => Response;
}): Response {
  const metadata = buildProtectedResourceMetadata(new URL(c.req.url), c.env);
  if (!metadata) {
    return c.json(
      {
        error: "not_configured",
        message:
          "OAuth protected resource metadata is not configured. Set OAUTH_ISSUER or OAUTH_AUTHORIZATION_SERVERS.",
      },
      404,
    );
  }
  return c.json(metadata);
}

app.get("/.well-known/oauth-protected-resource", (c) =>
  serveProtectedResourceMetadata(c),
);
app.get("/.well-known/oauth-protected-resource/mcp", (c) =>
  serveProtectedResourceMetadata(c),
);

async function handleMcp(c: {
  req: { raw: Request };
  env: Env;
}): Promise<Response> {
  const auth = await authenticate(c.req.raw, c.env);
  if (!auth.ok) {
    return auth.response;
  }

  const stub = ownerStub(c.env, auth.ownerId);

  const transport = new WebStandardStreamableHTTPServerTransport({
    // Stateless JSON responses — durable state lives in MemoryOwner, not MCP sessions
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  });

  const server = createMemoryMcpServer(
    () => stub,
    auth.permissions,
  );
  await server.connect(transport);
  return transport.handleRequest(c.req.raw);
}

app.all("/mcp", (c) => handleMcp(c));
app.all("/mcp/", (c) => handleMcp(c));

export { app };

export default {
  fetch: app.fetch,
};

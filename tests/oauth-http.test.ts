/**
 * HTTP-level coverage for RFC 9728 discovery and /mcp 401 challenges
 * without importing the Worker entry (which pulls in cloudflare:workers).
 */
import { Hono } from "hono";
import { cors } from "hono/cors";
import { describe, expect, it } from "vitest";
import {
  authenticate,
  buildProtectedResourceMetadata,
  unauthorized,
} from "../src/auth.js";

type TestEnv = {
  Bindings: {
    AUTH_TOKEN?: string;
    OAUTH_ISSUER?: string;
    OAUTH_AUTHORIZATION_SERVERS?: string;
    OAUTH_SCOPES?: string;
    JWT_SECRET?: string;
  };
};

function createTestApp() {
  const app = new Hono<TestEnv>();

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
      exposeHeaders: [
        "mcp-session-id",
        "mcp-protocol-version",
        "WWW-Authenticate",
      ],
    }),
  );

  app.get("/.well-known/oauth-protected-resource", (c) => {
    const metadata = buildProtectedResourceMetadata(new URL(c.req.url), c.env);
    if (!metadata) {
      return c.json({ error: "not_configured" }, 404);
    }
    return c.json(metadata);
  });

  app.get("/.well-known/oauth-protected-resource/mcp", (c) => {
    const metadata = buildProtectedResourceMetadata(new URL(c.req.url), c.env);
    if (!metadata) {
      return c.json({ error: "not_configured" }, 404);
    }
    return c.json(metadata);
  });

  app.all("/mcp", async (c) => {
    const auth = await authenticate(c.req.raw, c.env);
    if (!auth.ok) return auth.response;
    return c.json({ ok: true, ownerId: auth.ownerId, mode: auth.mode });
  });

  return app;
}

describe("OAuth HTTP discovery + MCP 401", () => {
  const app = createTestApp();

  it("serves /.well-known/oauth-protected-resource", async () => {
    const res = await app.request(
      "https://memory.example.com/.well-known/oauth-protected-resource",
      {},
      {
        OAUTH_ISSUER: "https://auth.example.com",
        OAUTH_SCOPES: "mcp",
      },
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      resource: string;
      authorization_servers: string[];
      bearer_methods_supported: string[];
      scopes_supported?: string[];
    };
    expect(body.resource).toBe("https://memory.example.com/mcp");
    expect(body.authorization_servers).toEqual(["https://auth.example.com"]);
    expect(body.bearer_methods_supported).toEqual(["header"]);
    expect(body.scopes_supported).toEqual(["mcp"]);
  });

  it("serves path-suffixed /.well-known/oauth-protected-resource/mcp", async () => {
    const res = await app.request(
      "https://memory.example.com/.well-known/oauth-protected-resource/mcp",
      {},
      { OAUTH_AUTHORIZATION_SERVERS: "https://as.example.com" },
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as { authorization_servers: string[] };
    expect(body.authorization_servers).toEqual(["https://as.example.com"]);
  });

  it("returns 404 metadata when OAuth discovery is not configured", async () => {
    const res = await app.request(
      "https://memory.example.com/.well-known/oauth-protected-resource",
      {},
      { AUTH_TOKEN: "only-static" },
    );
    expect(res.status).toBe(404);
  });

  it("returns 401 with resource_metadata for unauthenticated /mcp", async () => {
    const res = await app.request(
      "https://memory.example.com/mcp",
      { method: "POST" },
      { OAUTH_ISSUER: "https://auth.example.com" },
    );
    expect(res.status).toBe(401);
    expect(res.headers.get("www-authenticate")).toContain(
      'resource_metadata="https://memory.example.com/.well-known/oauth-protected-resource"',
    );
  });

  it("exposes Authorization via CORS preflight", async () => {
    const res = await app.request(
      "https://memory.example.com/mcp",
      {
        method: "OPTIONS",
        headers: {
          Origin: "https://client.example.com",
          "Access-Control-Request-Method": "POST",
          "Access-Control-Request-Headers": "authorization,content-type",
        },
      },
      { OAUTH_ISSUER: "https://auth.example.com" },
    );
    expect(res.status).toBe(204);
    const allowHeaders =
      res.headers.get("access-control-allow-headers")?.toLowerCase() ?? "";
    expect(allowHeaders).toContain("authorization");
  });

  it("keeps static AUTH_TOKEN 401 shape without OAuth config", () => {
    const res = unauthorized("Invalid bearer token.", { AUTH_TOKEN: "right" });
    expect(res.status).toBe(401);
    expect(res.headers.get("www-authenticate")).toBe(
      'Bearer realm="memory-mcp"',
    );
  });
});

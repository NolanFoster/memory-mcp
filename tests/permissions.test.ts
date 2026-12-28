import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { SignJWT } from "jose";
import { describe, expect, it } from "vitest";
import { authenticate, type AuthEnv } from "../src/auth.js";
import { createMemoryMcpServer } from "../src/mcp/server.js";
import type { Permissions } from "../src/oauth/permissions.js";
import { createTestOwner } from "./helpers.js";

const SECRET = "test-secret-test-secret-test-secret";
const env: AuthEnv = {
  JWT_SECRET: SECRET,
  AUTH_TOKEN: "static-token",
  OAUTH_ISSUER: "https://auth.example.com",
  OAUTH_SCOPES: "memory:read,memory:write",
};

function request(token: string) {
  return new Request("https://memory.example.com/mcp", {
    headers: { authorization: `Bearer ${token}` },
  });
}

async function authWithScope(scope: string, overrides: Partial<AuthEnv> = {}) {
  const token = await new SignJWT({ scope })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuer("https://auth.example.com")
    .setSubject("user-1")
    .setExpirationTime("5m")
    .sign(new TextEncoder().encode(SECRET));
  return authenticate(request(token), { ...env, ...overrides });
}

async function withClient(
  permissions: Permissions,
  run: (client: Client) => Promise<void>,
) {
  const { stub } = createTestOwner();
  const server = createMemoryMcpServer(() => stub, permissions);
  const [a, b] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: "test", version: "1.0.0" });
  await server.connect(b);
  await client.connect(a);
  try {
    await run(client);
  } finally {
    await client.close();
    await server.close();
  }
}

describe("scope to permission mapping", () => {
  it.each([
    ["memory:read", { read: true, write: false }],
    ["memory:write", { read: false, write: true }],
    ["memory:read memory:write", { read: true, write: true }],
  ])("%s", async (scope, permissions) => {
    expect(await authWithScope(scope)).toMatchObject({ ok: true, permissions });
  });

  it("answers 403 insufficient_scope when neither scope is granted", async () => {
    const result = await authWithScope("memory");
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.response.status).toBe(403);
    const challenge = result.response.headers.get("www-authenticate");
    expect(challenge).toContain('error="insufficient_scope"');
    expect(challenge).toContain('scope="memory:read memory:write"');
  });

  it("does not restrict issuers that use other scope names", async () => {
    expect(await authWithScope("mcp", { OAUTH_SCOPES: "mcp" })).toMatchObject({
      ok: true,
      permissions: { read: true, write: true },
    });
  });

  it("gives the static token full access", async () => {
    expect(await authenticate(request("static-token"), env)).toMatchObject({
      ok: true,
      mode: "static",
      permissions: { read: true, write: true },
    });
  });
});

describe("tool access", () => {
  it("read-only clients can neither list nor call write tools", async () => {
    await withClient({ read: true, write: false }, async (client) => {
      const { tools } = await client.listTools();
      expect(tools.map((t) => t.name).sort()).toEqual(["recall", "review"]);
      expect(tools.every((t) => t.annotations?.readOnlyHint)).toBe(true);
      const denied = await client
        .callTool({
          name: "remember",
          arguments: { content: "x", tier: "semantic", scope: "personal" },
        })
        .catch(() => ({ isError: true }));
      expect(denied.isError).toBe(true);
      const review = await client.callTool({ name: "review", arguments: {} });
      expect(JSON.stringify(review.content)).toContain('\\"total\\": 0');
    });
  });

  it("write-only clients get only write tools", async () => {
    await withClient({ read: false, write: true }, async (client) => {
      const { tools } = await client.listTools();
      expect(tools.map((t) => t.name).sort()).toEqual([
        "checkpoint",
        "forget",
        "remember",
        "revise",
      ]);
    });
  });
});

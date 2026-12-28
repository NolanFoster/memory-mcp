import { exportJWK, generateKeyPair, SignJWT } from "jose";
import { Hono } from "hono";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { resetJwksCache, setJwksFetch } from "../src/auth.js";
import { createWebRoutes } from "../src/web/routes.js";
import type { WebEnv } from "../src/web/session.js";
import { createTestOwner } from "./helpers.js";

const ORIGIN = "https://memory.example.com";
const ISSUER = "https://auth.example.com";
const env: WebEnv = {
  OAUTH_ISSUER: ISSUER,
  OAUTH_AUDIENCE: `${ORIGIN}/mcp`,
  OAUTH_SCOPES: "memory:read,memory:write",
  WEB_CLIENT_ID: "web",
};

let keys: Awaited<ReturnType<typeof generateKeyPair>>;
let jwks: unknown;
let owners: Map<string, ReturnType<typeof createTestOwner>>;
let tokenStatus: number;
let grantScope: string;
let oidcOnly: boolean;
let requests: Array<{ url: string; body: URLSearchParams }>;

function accessToken(scope = "memory:read memory:write", sub = "alice", exp = "10m") {
  return new SignJWT({ scope })
    .setProtectedHeader({ alg: "ES256", kid: "k" })
    .setIssuer(ISSUER)
    .setAudience(`${ORIGIN}/mcp`)
    .setSubject(sub)
    .setIssuedAt()
    .setExpirationTime(exp)
    .sign(keys.privateKey);
}

const fakeFetch = async (url: string, init?: RequestInit): Promise<Response> => {
  requests.push({ url, body: new URLSearchParams(String(init?.body ?? "")) });
  if (url.endsWith("/jwks")) return Response.json(jwks);
  if (oidcOnly && url.endsWith("/oauth-authorization-server")) {
    return new Response(null, { status: 404 });
  }
  if (url.includes("/.well-known/")) {
    return Response.json({
      jwks_uri: `${ISSUER}/jwks`,
      authorization_endpoint: `${ISSUER}/authorize`,
      token_endpoint: `${ISSUER}/token`,
      revocation_endpoint: `${ISSUER}/revoke`,
    });
  }
  if (url.endsWith("/token")) {
    if (tokenStatus !== 200) return Response.json({}, { status: tokenStatus });
    return Response.json({
      access_token: await accessToken(grantScope),
      expires_in: 600,
      refresh_token: "rt2",
    });
  }
  return new Response(null, { status: 200 });
};

const app = new Hono<{ Bindings: WebEnv }>();
app.route(
  "/memories",
  createWebRoutes<WebEnv>((_env, id) => {
  if (!owners.has(id)) owners.set(id, createTestOwner());
  return owners.get(id)!.stub;
}, fakeFetch),
);

function call(path: string, init: RequestInit = {}, cookie = "", e: WebEnv = env) {
  const headers = new Headers(init.headers);
  if (cookie) headers.set("cookie", cookie);
  if (init.method && !headers.has("origin")) headers.set("origin", ORIGIN);
  return app.request(`${ORIGIN}/memories${path}`.replace(/\/$/, ""), { ...init, headers }, e);
}

const setCookies = (res: Response) =>
  (res.headers as unknown as { getSetCookie(): string[] }).getSetCookie();

async function seed(owner: string, content: string) {
  if (!owners.has(owner)) owners.set(owner, createTestOwner());
  const r = await owners
    .get(owner)!
    .service.remember({ content, tier: "semantic", scope: "personal" });
  return r.memory!;
}

beforeAll(async () => {
  keys = await generateKeyPair("ES256");
  jwks = {
    keys: [{ ...(await exportJWK(keys.publicKey)), kid: "k", alg: "ES256" }],
  };
});

beforeEach(() => {
  owners = new Map();
  tokenStatus = 200;
  oidcOnly = false;
  grantScope = "memory:read memory:write";
  requests = [];
  resetJwksCache();
  setJwksFetch(fakeFetch as unknown as typeof fetch);
});

describe("My memories page", () => {
  it("is off until WEB_CLIENT_ID is set", async () => {
    const res = await call("/", {}, "", { ...env, WEB_CLIENT_ID: undefined });
    expect(res.status).toBe(404);
  });

  it("serves a page that only allows its own script and cannot be framed", async () => {
    const res = await call("/");
    const csp = res.headers.get("content-security-policy")!;
    const nonce = /script-src 'nonce-([^']+)'/.exec(csp)![1];
    expect(csp).toContain("frame-ancestors 'none'");
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(await res.text()).toContain(`<script nonce="${nonce}">`);
  });

  it("serves its font itself, cacheable for good", async () => {
    const html = await (await call("/")).text();
    const path = /href="\/memories([^"]+\.woff2)"/.exec(html)![1]!;
    const res = await call(path);
    expect(res.headers.get("content-type")).toBe("font/woff2");
    expect(res.headers.get("cache-control")).toContain("immutable");
    const bytes = new Uint8Array(await res.arrayBuffer());
    expect(new TextDecoder().decode(bytes.slice(0, 4))).toBe("wOF2");
  });

  it("signs in with PKCE and keeps tokens in HttpOnly cookies", async () => {
    const login = await call("/login");
    const to = new URL(login.headers.get("location")!);
    expect(to.origin + to.pathname).toBe(`${ISSUER}/authorize`);
    expect(Object.fromEntries(to.searchParams)).toMatchObject({
      client_id: "web",
      redirect_uri: `${ORIGIN}/memories/callback`,
      code_challenge_method: "S256",
      resource: `${ORIGIN}/mcp`,
      scope: "memory:read memory:write",
    });
    const loginCookie = setCookies(login)[0]!.split(";")[0]!;

    const res = await call(
      `/callback?code=c&state=${to.searchParams.get("state")}`,
      {},
      loginCookie,
    );
    expect(res.headers.get("location")).toBe("/memories");
    const cookies = setCookies(res);
    expect(cookies).toHaveLength(3);
    for (const c of cookies) expect(c).toMatch(/^__Host-.*HttpOnly; Secure/);
    const exchange = requests.find((r) => r.url.endsWith("/token"))!.body;
    expect(exchange.get("code_verifier")).toBe(loginCookie.split(".")[1]);
  });

  it("signs in through an issuer that only publishes OIDC metadata", async () => {
    oidcOnly = true;
    const res = await call("/login");
    expect(res.headers.get("location")).toContain(`${ISSUER}/authorize?`);
  });

  it("rejects a callback whose state does not match", async () => {
    const res = await call("/callback?code=c&state=x", {}, "__Host-mem_login=y.v");
    expect(res.headers.get("location")).toBe("/memories?error=expired");
    expect(requests).toHaveLength(0);
  });

  it("shows, edits and deletes only the signed-in owner's memories", async () => {
    const mine = await seed("alice", "likes tea");
    const other = await seed("bob", "likes coffee");
    const cookie = `__Host-mem_at=${await accessToken()}`;

    const list = (await (await call("/api/memories", {}, cookie)).json()) as {
      memories: Array<{ content: string }>;
      canWrite: boolean;
    };
    expect(list.memories.map((m) => m.content)).toEqual(["likes tea"]);
    expect(list.canWrite).toBe(true);

    const patch = (id: string, body: unknown) =>
      call(`/api/memories/${id}`, { method: "PATCH", body: JSON.stringify(body) }, cookie);
    const edit = { expectedVersion: 1, content: "likes green tea" };
    expect((await patch(mine.id, edit)).status).toBe(200);
    const stale = await patch(mine.id, edit);
    expect(stale.status).toBe(409);
    expect(await stale.json()).toMatchObject({ memory: { version: 2 } });
    expect((await patch(mine.id, { expectedVersion: 2, content: " " })).status).toBe(400);
    expect((await patch(other.id, edit)).status).toBe(404);

    const del = (id: string) =>
      call(`/api/memories/${id}`, { method: "DELETE" }, cookie);
    expect((await del(other.id)).status).toBe(404);
    expect((await del(mine.id)).status).toBe(200);
    expect((await owners.get("bob")!.service.review()).total).toBe(1);
  });

  it("refuses writes from other origins, siblings included", async () => {
    const m = await seed("alice", "x");
    const res = await call(
      `/api/memories/${m.id}`,
      { method: "DELETE", headers: { origin: "https://evil.example.com" } },
      `__Host-mem_at=${await accessToken()}`,
    );
    expect(res.status).toBe(403);
    expect((await owners.get("alice")!.service.review()).total).toBe(1);
  });

  it("enforces the permissions the user granted", async () => {
    const m = await seed("alice", "x");
    const read = `__Host-mem_at=${await accessToken("memory:read")}`;
    expect(await (await call("/api/memories", {}, read)).json()).toMatchObject({
      canWrite: false,
    });
    expect(
      (await call(`/api/memories/${m.id}`, { method: "DELETE" }, read)).status,
    ).toBe(403);
    const write = `__Host-mem_at=${await accessToken("memory:write")}`;
    expect((await call("/api/memories", {}, write)).status).toBe(403);
  });

  it("refreshes an expired session and stores the rotated token", async () => {
    await seed("alice", "x");
    const expired = await accessToken(undefined, "alice", "-5m");
    const res = await call(
      "/api/memories",
      {},
      `__Host-mem_at=${expired}; __Host-mem_rt=rt1`,
    );
    expect(res.status).toBe(200);
    expect(setCookies(res).join()).toContain("__Host-mem_rt=rt2");
  });

  it("signs out on a refused refresh but not on an outage", async () => {
    tokenStatus = 400;
    const refused = await call("/api/memories", {}, "__Host-mem_rt=rt1");
    expect(refused.status).toBe(401);
    expect(setCookies(refused).join()).toContain("__Host-mem_rt=;");
    tokenStatus = 500;
    const outage = await call("/api/memories", {}, "__Host-mem_rt=rt1");
    expect(outage.status).toBe(503);
    expect(setCookies(outage)).toHaveLength(0);
  });

  it("revokes the refresh token on sign-out", async () => {
    const res = await call("/logout", { method: "POST" }, "__Host-mem_rt=rt1");
    expect(setCookies(res)).toHaveLength(2);
    expect(
      requests.find((r) => r.url.endsWith("/revoke"))!.body.get("token"),
    ).toBe("rt1");
  });
});

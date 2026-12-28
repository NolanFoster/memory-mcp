import { SignJWT, exportJWK, generateKeyPair } from "jose";
import { afterEach, describe, expect, it } from "vitest";
import {
  authenticate,
  buildProtectedResourceMetadata,
  isPublicPath,
  resetJwksCache,
  setJwksFetch,
  unauthorized,
} from "../src/auth.js";
import { verifyJwt } from "../src/oauth/jwt.js";

afterEach(() => {
  resetJwksCache();
  setJwksFetch(globalThis.fetch.bind(globalThis));
});

function b64url(data: string): string {
  return Buffer.from(data)
    .toString("base64")
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
}

describe("authenticate (static bearer)", () => {
  it("rejects missing server secret", async () => {
    const result = await authenticate(
      new Request("https://example.com/mcp"),
      {},
    );
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.response.status).toBe(401);
      const body = (await result.response.json()) as { message: string };
      expect(body.message).toMatch(/AUTH_TOKEN|JWT_SECRET|OAUTH/i);
    }
  });

  it("accepts a valid bearer token", async () => {
    const result = await authenticate(
      new Request("https://example.com/mcp", {
        headers: { Authorization: "Bearer secret-token" },
      }),
      { AUTH_TOKEN: "secret-token" },
    );
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.ownerId).toBe("default");
      expect(result.mode).toBe("static");
    }
  });

  it("accepts MEMORY_MCP_TOKEN alias and X-Memory-Owner", async () => {
    const result = await authenticate(
      new Request("https://example.com/mcp", {
        headers: {
          Authorization: "Bearer alias-token",
          "X-Memory-Owner": "team.alpha",
        },
      }),
      { MEMORY_MCP_TOKEN: "alias-token" },
    );
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.ownerId).toBe("team.alpha");
      expect(result.mode).toBe("static");
    }
  });

  it("rejects invalid tokens", async () => {
    const result = await authenticate(
      new Request("https://example.com/mcp", {
        headers: { Authorization: "Bearer wrong" },
      }),
      { AUTH_TOKEN: "right" },
    );
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.response.status).toBe(401);
    }
  });
});

describe("RFC 9728 protected resource metadata", () => {
  it("builds metadata when OAUTH_ISSUER is set", () => {
    const metadata = buildProtectedResourceMetadata(
      new URL("https://memory.example.com/mcp"),
      {
        OAUTH_ISSUER: "https://auth.example.com",
        OAUTH_SCOPES: "mcp:read, mcp:write",
      },
    );
    expect(metadata).toEqual({
      resource: "https://memory.example.com/mcp",
      authorization_servers: ["https://auth.example.com"],
      bearer_methods_supported: ["header"],
      scopes_supported: ["mcp:read", "mcp:write"],
    });
  });

  it("uses OAUTH_AUTHORIZATION_SERVERS and OAUTH_RESOURCE override", () => {
    const metadata = buildProtectedResourceMetadata(
      new URL("https://memory.example.com/anything"),
      {
        OAUTH_AUTHORIZATION_SERVERS:
          "https://as1.example.com, https://as2.example.com",
        OAUTH_RESOURCE: "https://memory.example.com/mcp/",
      },
    );
    expect(metadata?.authorization_servers).toEqual([
      "https://as1.example.com",
      "https://as2.example.com",
    ]);
    expect(metadata?.resource).toBe("https://memory.example.com/mcp");
  });

  it("returns null when discovery is not configured", () => {
    expect(
      buildProtectedResourceMetadata(new URL("https://example.com"), {}),
    ).toBeNull();
  });

  it("adds resource_metadata to WWW-Authenticate on 401", async () => {
    const response = unauthorized(
      "Missing Authorization header. Send: Authorization: Bearer <token>",
      { OAUTH_ISSUER: "https://auth.example.com", OAUTH_SCOPES: "mcp" },
      new Request("https://memory.example.com/mcp"),
    );
    expect(response.status).toBe(401);
    const www = response.headers.get("www-authenticate");
    expect(www).toContain(
      'resource_metadata="https://memory.example.com/.well-known/oauth-protected-resource"',
    );
    expect(www).toContain('scope="mcp"');
  });

  it("omits resource_metadata when discovery is not configured", () => {
    const response = unauthorized("nope", { AUTH_TOKEN: "x" });
    expect(response.headers.get("www-authenticate")).toBe(
      'Bearer realm="memory-mcp"',
    );
  });
});

describe("HS256 JWT verification", () => {
  const secret = "test-hs256-secret-value-32chars!!";
  const env = {
    JWT_SECRET: secret,
    JWT_ISSUER: "https://auth.example.com",
    JWT_AUDIENCE: "memory-mcp",
  };

  async function sign(claims: Record<string, unknown>, alg = "HS256") {
    return new SignJWT(claims)
      .setProtectedHeader({ alg })
      .setIssuedAt()
      .setExpirationTime("2h")
      .sign(new TextEncoder().encode(secret));
  }

  it("accepts a valid HS256 JWT and derives owner from sub", async () => {
    const token = await sign({
      sub: "user-42",
      iss: env.JWT_ISSUER,
      aud: env.JWT_AUDIENCE,
    });
    const result = await authenticate(
      new Request("https://example.com/mcp", {
        headers: {
          Authorization: `Bearer ${token}`,
          "X-Memory-Owner": "attacker-should-be-ignored",
        },
      }),
      env,
    );
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.mode).toBe("jwt");
      expect(result.ownerId).toBe("user-42");
    }
  });

  it("rejects expired tokens", async () => {
    const token = await new SignJWT({
      sub: "user-42",
      iss: env.JWT_ISSUER,
      aud: env.JWT_AUDIENCE,
    })
      .setProtectedHeader({ alg: "HS256" })
      .setIssuedAt(Math.floor(Date.now() / 1000) - 3600)
      .setExpirationTime(Math.floor(Date.now() / 1000) - 120)
      .sign(new TextEncoder().encode(secret));

    const result = await verifyJwt(token, env);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.message).toMatch(/expired/i);
  });

  it("rejects wrong issuer and audience (string or array aud)", async () => {
    const badIss = await sign({
      sub: "u",
      iss: "https://evil.example.com",
      aud: env.JWT_AUDIENCE,
    });
    expect((await verifyJwt(badIss, env)).ok).toBe(false);

    const badAud = await sign({
      sub: "u",
      iss: env.JWT_ISSUER,
      aud: "other-audience",
    });
    expect((await verifyJwt(badAud, env)).ok).toBe(false);

    const arrayAudOk = await sign({
      sub: "u",
      iss: env.JWT_ISSUER,
      aud: ["other", env.JWT_AUDIENCE],
    });
    expect((await verifyJwt(arrayAudOk, env)).ok).toBe(true);
  });

  it("accepts any listed audience and nothing else", async () => {
    const both = {
      ...env,
      JWT_AUDIENCE: "https://a.example.com/mcp, https://b.example.com/mcp",
    };
    const check = async (aud?: string | string[]) =>
      (await verifyJwt(await sign({ sub: "u", iss: env.JWT_ISSUER, ...(aud ? { aud } : {}) }), both)).ok;
    expect(await check("https://a.example.com/mcp")).toBe(true);
    expect(await check("https://b.example.com/mcp")).toBe(true);
    expect(await check(["other", "https://b.example.com/mcp"])).toBe(true);
    expect(await check("https://c.example.com/mcp")).toBe(false);
    expect(await check(both.JWT_AUDIENCE)).toBe(false);
    expect(await check()).toBe(false);
  });

  it("rejects missing sub / owner claim", async () => {
    const token = await sign({
      iss: env.JWT_ISSUER,
      aud: env.JWT_AUDIENCE,
    });
    const result = await verifyJwt(token, env);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.message).toMatch(/sub/);
  });

  it("enforces required scopes", async () => {
    const token = await sign({
      sub: "u",
      iss: env.JWT_ISSUER,
      aud: env.JWT_AUDIENCE,
      scope: "mcp:read",
    });
    const result = await verifyJwt(token, {
      ...env,
      OAUTH_REQUIRED_SCOPES: "mcp:read, mcp:write",
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.message).toMatch(/mcp:write/);
  });

  it("rejects alg none", async () => {
    const header = b64url(JSON.stringify({ alg: "none", typ: "JWT" }));
    const payload = b64url(
      JSON.stringify({
        sub: "u",
        iss: env.JWT_ISSUER,
        aud: env.JWT_AUDIENCE,
        exp: Math.floor(Date.now() / 1000) + 3600,
      }),
    );
    const token = `${header}.${payload}.`;
    const result = await verifyJwt(token, env);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.message).toMatch(/none/i);
  });
});

describe("algorithm confusion", () => {
  it("rejects HS256 tokens when only JWKS is configured", async () => {
    const secret = "symmetric-secret-should-not-work-here";
    const token = await new SignJWT({
      sub: "u",
      iss: "https://auth.example.com",
    })
      .setProtectedHeader({ alg: "HS256" })
      .setExpirationTime("1h")
      .sign(new TextEncoder().encode(secret));

    const result = await verifyJwt(token, {
      OAUTH_ISSUER: "https://auth.example.com",
      OAUTH_JWKS_URL: "https://auth.example.com/jwks",
    });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.message).toMatch(/JWT_SECRET|algorithm confusion/i);
    }
  });
});

describe("JWKS RS256 / ES256 verification", () => {
  it("verifies RS256 via OAUTH_JWKS_URL and refreshes on unknown kid", async () => {
    const { privateKey, publicKey } = await generateKeyPair("RS256");
    const jwk = await exportJWK(publicKey);
    jwk.kid = "key-1";
    jwk.alg = "RS256";
    jwk.use = "sig";

    let jwksHits = 0;
    const jwksDoc = { keys: [jwk] };

    setJwksFetch(async (input) => {
      const url = String(input);
      if (url.includes("/jwks")) {
        jwksHits += 1;
        return new Response(JSON.stringify(jwksDoc), {
          headers: { "content-type": "application/json" },
        });
      }
      return new Response("not found", { status: 404 });
    });

    const token = await new SignJWT({
      sub: "rs-user",
      iss: "https://auth.example.com",
      aud: "memory-mcp",
    })
      .setProtectedHeader({ alg: "RS256", kid: "key-1" })
      .setExpirationTime("1h")
      .sign(privateKey);

    const env = {
      OAUTH_JWKS_URL: "https://auth.example.com/jwks",
      OAUTH_ISSUER: "https://auth.example.com",
      OAUTH_AUDIENCE: "memory-mcp",
    };

    const first = await authenticate(
      new Request("https://example.com/mcp", {
        headers: {
          Authorization: `Bearer ${token}`,
          "X-Memory-Owner": "should-not-win",
        },
      }),
      env,
    );
    expect(first.ok).toBe(true);
    if (first.ok) {
      expect(first.ownerId).toBe("rs-user");
      expect(first.mode).toBe("jwt");
    }
    expect(jwksHits).toBeGreaterThanOrEqual(1);

    // Rotate key: new kid, refresh path
    const rotated = await generateKeyPair("RS256");
    const jwk2 = await exportJWK(rotated.publicKey);
    jwk2.kid = "key-2";
    jwk2.alg = "RS256";
    jwk2.use = "sig";
    jwksDoc.keys = [jwk2];

    const token2 = await new SignJWT({
      sub: "rs-user-2",
      iss: "https://auth.example.com",
      aud: "memory-mcp",
    })
      .setProtectedHeader({ alg: "RS256", kid: "key-2" })
      .setExpirationTime("1h")
      .sign(rotated.privateKey);

    const second = await verifyJwt(token2, env);
    expect(second.ok).toBe(true);
    if (second.ok) expect(second.ownerId).toBe("rs-user-2");
    expect(jwksHits).toBeGreaterThanOrEqual(2);
  });

  it("verifies ES256 and discovers JWKS from openid-configuration", async () => {
    const { privateKey, publicKey } = await generateKeyPair("ES256");
    const jwk = await exportJWK(publicKey);
    jwk.kid = "ec-1";
    jwk.alg = "ES256";
    jwk.use = "sig";

    setJwksFetch(async (input) => {
      const url = String(input);
      if (url.endsWith("/.well-known/openid-configuration")) {
        return new Response(
          JSON.stringify({
            issuer: "https://auth.example.com",
            jwks_uri: "https://auth.example.com/jwks.json",
          }),
          { headers: { "content-type": "application/json" } },
        );
      }
      if (url.endsWith("/jwks.json")) {
        return new Response(JSON.stringify({ keys: [jwk] }), {
          headers: { "content-type": "application/json" },
        });
      }
      return new Response("not found", { status: 404 });
    });

    const token = await new SignJWT({
      sub: "ec-user",
      iss: "https://auth.example.com",
      aud: "memory-mcp",
    })
      .setProtectedHeader({ alg: "ES256", kid: "ec-1" })
      .setExpirationTime("1h")
      .sign(privateKey);

    const result = await verifyJwt(token, {
      OAUTH_ISSUER: "https://auth.example.com",
      OAUTH_AUDIENCE: "memory-mcp",
    });
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.ownerId).toBe("ec-user");
  });

  it("falls back to oauth-authorization-server discovery", async () => {
    const { privateKey, publicKey } = await generateKeyPair("RS256");
    const jwk = await exportJWK(publicKey);
    jwk.kid = "as-1";
    jwk.alg = "RS256";
    jwk.use = "sig";

    setJwksFetch(async (input) => {
      const url = String(input);
      if (url.endsWith("/.well-known/openid-configuration")) {
        return new Response("nope", { status: 404 });
      }
      if (url.endsWith("/.well-known/oauth-authorization-server")) {
        return new Response(
          JSON.stringify({
            issuer: "https://auth.example.com",
            jwks_uri: "https://auth.example.com/keys",
          }),
          { headers: { "content-type": "application/json" } },
        );
      }
      if (url.endsWith("/keys")) {
        return new Response(JSON.stringify({ keys: [jwk] }), {
          headers: { "content-type": "application/json" },
        });
      }
      return new Response("not found", { status: 404 });
    });

    const token = await new SignJWT({
      sub: "as-user",
      iss: "https://auth.example.com",
    })
      .setProtectedHeader({ alg: "RS256", kid: "as-1" })
      .setExpirationTime("1h")
      .sign(privateKey);

    const result = await verifyJwt(token, {
      OAUTH_ISSUER: "https://auth.example.com",
    });
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.ownerId).toBe("as-user");
  });
});

describe("strict multi-user isolation", () => {
  it("does not allow X-Memory-Owner to cross JWT user boundaries", async () => {
    const secret = "isolation-secret-value-32chars!!!!";
    const tokenA = await new SignJWT({
      sub: "alice",
      iss: "https://auth.example.com",
      aud: "memory-mcp",
    })
      .setProtectedHeader({ alg: "HS256" })
      .setExpirationTime("1h")
      .sign(new TextEncoder().encode(secret));

    const tokenB = await new SignJWT({
      sub: "bob",
      iss: "https://auth.example.com",
      aud: "memory-mcp",
    })
      .setProtectedHeader({ alg: "HS256" })
      .setExpirationTime("1h")
      .sign(new TextEncoder().encode(secret));

    const env = {
      JWT_SECRET: secret,
      JWT_ISSUER: "https://auth.example.com",
      JWT_AUDIENCE: "memory-mcp",
      AUTH_TOKEN: "gateway-static-token",
    };

    const alice = await authenticate(
      new Request("https://example.com/mcp", {
        headers: {
          Authorization: `Bearer ${tokenA}`,
          "X-Memory-Owner": "bob",
        },
      }),
      env,
    );
    const bob = await authenticate(
      new Request("https://example.com/mcp", {
        headers: {
          Authorization: `Bearer ${tokenB}`,
          "X-Memory-Owner": "alice",
        },
      }),
      env,
    );

    expect(alice.ok && alice.ownerId).toBe("alice");
    expect(bob.ok && bob.ownerId).toBe("bob");

    // Static gateway token still honors X-Memory-Owner
    const gateway = await authenticate(
      new Request("https://example.com/mcp", {
        headers: {
          Authorization: "Bearer gateway-static-token",
          "X-Memory-Owner": "tenant-9",
        },
      }),
      env,
    );
    expect(gateway.ok && gateway.mode).toBe("static");
    expect(gateway.ok && gateway.ownerId).toBe("tenant-9");
  });
});

describe("isPublicPath", () => {
  it("marks health, root, and OAuth discovery public", () => {
    expect(isPublicPath("/")).toBe(true);
    expect(isPublicPath("/health")).toBe(true);
    expect(isPublicPath("/.well-known/oauth-protected-resource")).toBe(true);
    expect(isPublicPath("/.well-known/oauth-protected-resource/mcp")).toBe(
      true,
    );
    expect(isPublicPath("/mcp")).toBe(false);
  });
});

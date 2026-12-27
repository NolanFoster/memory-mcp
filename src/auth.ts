/**
 * Simple bearer-token authentication.
 *
 * Accepts either AUTH_TOKEN or MEMORY_MCP_TOKEN worker secrets.
 * For production multi-user setups, put Cloudflare Access or an OAuth
 * provider in front and treat this token as a service credential.
 */

export interface AuthEnv {
  AUTH_TOKEN?: string;
  MEMORY_MCP_TOKEN?: string;
}

export type AuthResult =
  | { ok: true; ownerId: string }
  | { ok: false; response: Response };

function configuredToken(env: AuthEnv): string | null {
  const token = env.AUTH_TOKEN || env.MEMORY_MCP_TOKEN;
  if (!token || !token.trim()) {
    return null;
  }
  return token.trim();
}

function unauthorized(message: string): Response {
  return new Response(JSON.stringify({ error: "unauthorized", message }), {
    status: 401,
    headers: {
      "content-type": "application/json",
      "www-authenticate": 'Bearer realm="memory-mcp"',
    },
  });
}

function timingSafeEqual(a: string, b: string): boolean {
  const encoder = new TextEncoder();
  const aa = encoder.encode(a);
  const bb = encoder.encode(b);
  if (aa.byteLength !== bb.byteLength) {
    // Still compare to reduce trivial timing leaks on length
    let diff = aa.byteLength ^ bb.byteLength;
    const len = Math.max(aa.byteLength, bb.byteLength);
    for (let i = 0; i < len; i++) {
      diff |= (aa[i] ?? 0) ^ (bb[i] ?? 0);
    }
    return diff === 0 && aa.byteLength === bb.byteLength;
  }
  let out = 0;
  for (let i = 0; i < aa.byteLength; i++) {
    out |= aa[i]! ^ bb[i]!;
  }
  return out === 0;
}

/**
 * Authenticate a request.
 * Owner id defaults to "default"; override with X-Memory-Owner when
 * running behind Access / a multi-tenant gateway.
 */
export function authenticate(request: Request, env: AuthEnv): AuthResult {
  const expected = configuredToken(env);
  if (!expected) {
    return {
      ok: false,
      response: unauthorized(
        "Server is missing AUTH_TOKEN (or MEMORY_MCP_TOKEN) secret. " +
          "Set it with: npx wrangler secret put AUTH_TOKEN",
      ),
    };
  }

  const header = request.headers.get("authorization");
  if (!header) {
    return {
      ok: false,
      response: unauthorized(
        "Missing Authorization header. Send: Authorization: Bearer <token>",
      ),
    };
  }

  const match = /^Bearer\s+(.+)$/i.exec(header.trim());
  if (!match) {
    return {
      ok: false,
      response: unauthorized(
        "Invalid Authorization header. Expected: Bearer <token>",
      ),
    };
  }

  const presented = match[1]!.trim();
  if (!timingSafeEqual(presented, expected)) {
    return {
      ok: false,
      response: unauthorized("Invalid bearer token."),
    };
  }

  const ownerHeader = request.headers.get("x-memory-owner")?.trim();
  const ownerId =
    ownerHeader && /^[a-zA-Z0-9_.:-]{1,128}$/.test(ownerHeader)
      ? ownerHeader
      : "default";

  return { ok: true, ownerId };
}

/** Health and root are public; MCP requires auth. */
export function isPublicPath(pathname: string): boolean {
  return pathname === "/" || pathname === "/health";
}

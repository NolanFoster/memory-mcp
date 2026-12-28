/**
 * Authentication for the Memory MCP Worker.
 *
 * Modes (can be combined):
 * 1. Static gateway bearer — AUTH_TOKEN / MEMORY_MCP_TOKEN
 *    Optional X-Memory-Owner for trusted multi-tenant routing.
 * 2. End-user JWT — JWT_SECRET (HS256) and/or OAUTH_JWKS_URL / OAUTH_ISSUER
 *    Owner id is derived strictly from the verified JWT claim (default: sub).
 *    X-Memory-Owner is ignored in JWT mode.
 *
 * When OAUTH_ISSUER or OAUTH_AUTHORIZATION_SERVERS is set, 401 responses
 * include WWW-Authenticate resource_metadata for RFC 9728 discovery.
 */

import { permissionsFor, type Permissions } from "./oauth/permissions.js";
import {
  isJwtAuthConfigured,
  tokenLooksLikeJwt,
  verifyJwt,
  type JwtAuthEnv,
} from "./oauth/jwt.js";
import {
  isOAuthDiscoveryConfigured,
  isProtectedResourceMetadataPath,
  scopesSupported,
  type OAuthMetadataEnv,
} from "./oauth/metadata.js";

export type AuthEnv = AuthTokenEnv & JwtAuthEnv & OAuthMetadataEnv;

export interface AuthTokenEnv {
  AUTH_TOKEN?: string;
  MEMORY_MCP_TOKEN?: string;
}

export type AuthSuccess = {
  ok: true;
  ownerId: string;
  mode: "static" | "jwt";
  permissions: Permissions;
};

export type AuthFailure = {
  ok: false;
  response: Response;
};

export type AuthResult = AuthSuccess | AuthFailure;

function configuredToken(env: AuthTokenEnv): string | null {
  const token = env.AUTH_TOKEN || env.MEMORY_MCP_TOKEN;
  if (!token || !token.trim()) {
    return null;
  }
  return token.trim();
}

function timingSafeEqual(a: string, b: string): boolean {
  const encoder = new TextEncoder();
  const aa = encoder.encode(a);
  const bb = encoder.encode(b);
  if (aa.byteLength !== bb.byteLength) {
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

function ownerFromStaticHeader(request: Request): string {
  const ownerHeader = request.headers.get("x-memory-owner")?.trim();
  if (ownerHeader && /^[a-zA-Z0-9_.:-]{1,128}$/.test(ownerHeader)) {
    return ownerHeader;
  }
  return "default";
}

function resourceMetadataUrl(request: Request): string {
  const url = new URL(request.url);
  return `${url.origin}/.well-known/oauth-protected-resource`;
}

/**
 * Build a 401 response. When OAuth discovery is configured, include
 * RFC 9728 `resource_metadata` on WWW-Authenticate so MCP clients can
 * locate the authorization server.
 */
export function unauthorized(
  message: string,
  env: AuthEnv,
  request?: Request,
): Response {
  const headers = new Headers({
    "content-type": "application/json",
  });

  if (isOAuthDiscoveryConfigured(env) && request) {
    const metadata = resourceMetadataUrl(request);
    const scopes = env.OAUTH_REQUIRED_SCOPES?.trim() || env.OAUTH_SCOPES?.trim();
    let challenge = `Bearer realm="memory-mcp", resource_metadata="${metadata}"`;
    if (scopes) {
      // Advertise space-separated scopes per RFC 6750 / MCP guidance
      const scopeParam = scopes
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean)
        .join(" ");
      if (scopeParam) {
        challenge += `, scope="${scopeParam}"`;
      }
    }
    headers.set("www-authenticate", challenge);
  } else {
    headers.set("www-authenticate", 'Bearer realm="memory-mcp"');
  }

  return new Response(JSON.stringify({ error: "unauthorized", message }), {
    status: 401,
    headers,
  });
}

/** 403 step-up challenge (RFC 6750) for a valid token with no usable scope. */
function insufficientScope(env: AuthEnv, request: Request): Response {
  const scope = (scopesSupported(env) ?? []).join(" ");
  return new Response(
    JSON.stringify({
      error: "insufficient_scope",
      message: `Token grants no memory access. Reconnect and allow at least one of: ${scope}`,
    }),
    {
      status: 403,
      headers: {
        "content-type": "application/json",
        "www-authenticate": `Bearer error="insufficient_scope", scope="${scope}", resource_metadata="${resourceMetadataUrl(request)}"`,
      },
    },
  );
}

function staticAuth(
  request: Request,
  env: AuthEnv,
  presented: string,
): AuthResult | null {
  const expected = configuredToken(env);
  if (!expected) return null;
  if (!timingSafeEqual(presented, expected)) return null;
  return {
    ok: true,
    ownerId: ownerFromStaticHeader(request),
    mode: "static",
    permissions: permissionsFor(undefined, env),
  };
}

/**
 * Authenticate a request.
 *
 * Priority:
 * 1. If the bearer looks like a JWT and JWT auth is configured → verify JWT
 *    (owner from sub / JWT_OWNER_CLAIM; X-Memory-Owner ignored).
 * 2. Else if AUTH_TOKEN / MEMORY_MCP_TOKEN matches → static mode
 *    (X-Memory-Owner honored for trusted gateways).
 * 3. Else 401.
 */
export async function authenticate(
  request: Request,
  env: AuthEnv,
): Promise<AuthResult> {
  const jwtConfigured = isJwtAuthConfigured(env);
  const staticConfigured = Boolean(configuredToken(env));

  if (!jwtConfigured && !staticConfigured) {
    return {
      ok: false,
      response: unauthorized(
        "Server auth is not configured. Set AUTH_TOKEN (static bearer), " +
          "and/or JWT_SECRET / OAUTH_JWKS_URL / OAUTH_ISSUER (JWT mode).",
        env,
        request,
      ),
    };
  }

  const header = request.headers.get("authorization");
  if (!header) {
    return {
      ok: false,
      response: unauthorized(
        "Missing Authorization header. Send: Authorization: Bearer <token>",
        env,
        request,
      ),
    };
  }

  const match = /^Bearer\s+(.+)$/i.exec(header.trim());
  if (!match) {
    return {
      ok: false,
      response: unauthorized(
        "Invalid Authorization header. Expected: Bearer <token>",
        env,
        request,
      ),
    };
  }

  const presented = match[1]!.trim();

  if (jwtConfigured && tokenLooksLikeJwt(presented)) {
    const jwt = await verifyJwt(presented, env);
    if (jwt.ok) {
      const permissions = permissionsFor(jwt.scopes, env);
      if (!permissions.read && !permissions.write) {
        return { ok: false, response: insufficientScope(env, request) };
      }
      return { ok: true, ownerId: jwt.ownerId, mode: "jwt", permissions };
    }
    // If static token is also configured, allow a non-matching JWT-shaped
    // static secret only when it exactly equals the gateway token (rare).
    const asStatic = staticAuth(request, env, presented);
    if (asStatic) return asStatic;

    return {
      ok: false,
      response: unauthorized(jwt.message, env, request),
    };
  }

  const asStatic = staticAuth(request, env, presented);
  if (asStatic) return asStatic;

  if (jwtConfigured && !tokenLooksLikeJwt(presented)) {
    return {
      ok: false,
      response: unauthorized(
        staticConfigured
          ? "Invalid bearer token."
          : "Expected a JWT bearer token.",
        env,
        request,
      ),
    };
  }

  return {
    ok: false,
    response: unauthorized("Invalid bearer token.", env, request),
  };
}

/** Health, root, and OAuth discovery documents are public. */
export function isPublicPath(pathname: string): boolean {
  return (
    pathname === "/" ||
    pathname === "/health" ||
    isProtectedResourceMetadataPath(pathname)
  );
}

export {
  isOAuthDiscoveryConfigured,
  isProtectedResourceMetadataPath,
} from "./oauth/metadata.js";
export { buildProtectedResourceMetadata } from "./oauth/metadata.js";
export { isJwtAuthConfigured } from "./oauth/jwt.js";
export { resetJwksCache, setJwksFetch } from "./oauth/jwks.js";

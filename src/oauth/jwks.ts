/**
 * In-memory JWKS cache with discovery and safe refresh on unknown kid.
 */

import {
  createRemoteJWKSet,
  customFetch,
  type JWTVerifyGetKey,
} from "jose";

export interface JwksEnv {
  OAUTH_ISSUER?: string;
  OAUTH_JWKS_URL?: string;
}

const ASYMMETRIC_ALGS = ["RS256", "ES256", "PS256", "EdDSA"] as const;

/** Cache entries keyed by JWKS URL. */
const cache = new Map<
  string,
  {
    getKey: JWTVerifyGetKey;
    resolvedAt: number;
  }
>();

/** Optional fetch override for tests. */
let fetchImpl: typeof fetch = globalThis.fetch.bind(globalThis);

export function setJwksFetch(fn: typeof fetch): void {
  fetchImpl = fn;
}

export function resetJwksCache(): void {
  cache.clear();
}

export function isAsymmetricAlg(alg: string | undefined): boolean {
  return Boolean(alg && (ASYMMETRIC_ALGS as readonly string[]).includes(alg));
}

export function allowedAsymmetricAlgs(): readonly string[] {
  return ASYMMETRIC_ALGS;
}

/**
 * Discover `jwks_uri` from OIDC or OAuth Authorization Server metadata.
 */
export async function discoverJwksUrl(env: JwksEnv): Promise<string> {
  const explicit = env.OAUTH_JWKS_URL?.trim();
  if (explicit) return explicit;

  const issuer = env.OAUTH_ISSUER?.trim();
  if (!issuer) {
    throw new Error(
      "JWKS discovery requires OAUTH_JWKS_URL or OAUTH_ISSUER to be configured.",
    );
  }

  const base = issuer.replace(/\/$/, "");
  const candidates = [
    `${base}/.well-known/openid-configuration`,
    `${base}/.well-known/oauth-authorization-server`,
  ];

  const errors: string[] = [];
  for (const url of candidates) {
    try {
      const res = await fetchImpl(url, {
        headers: { accept: "application/json" },
      });
      if (!res.ok) {
        errors.push(`${url} → HTTP ${res.status}`);
        continue;
      }
      const body = (await res.json()) as { jwks_uri?: unknown };
      if (typeof body.jwks_uri === "string" && body.jwks_uri.trim()) {
        return body.jwks_uri.trim();
      }
      errors.push(`${url} → missing jwks_uri`);
    } catch (err) {
      errors.push(
        `${url} → ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }

  throw new Error(
    `Could not discover JWKS URL from issuer ${base}. Tried: ${errors.join("; ")}`,
  );
}

function remoteJwks(jwksUrl: string): JWTVerifyGetKey {
  const existing = cache.get(jwksUrl);
  if (existing) return existing.getKey;

  const getKey = createRemoteJWKSet(new URL(jwksUrl), {
    [customFetch]: (
      url: string | URL | Request,
      options: RequestInit | undefined,
    ) => fetchImpl(url, options),
  });

  cache.set(jwksUrl, {
    getKey,
    resolvedAt: Date.now(),
  });
  return getKey;
}

/**
 * Resolve a JWKS key getter for the given env.
 */
export async function getJwksKeyGetter(
  env: JwksEnv,
): Promise<{ jwksUrl: string; getKey: JWTVerifyGetKey }> {
  const jwksUrl = await discoverJwksUrl(env);
  return { jwksUrl, getKey: remoteJwks(jwksUrl) };
}

/**
 * Force-refresh cached JWKS for a URL (e.g. after unknown kid).
 */
export function refreshJwks(jwksUrl: string): JWTVerifyGetKey {
  cache.delete(jwksUrl);
  return remoteJwks(jwksUrl);
}

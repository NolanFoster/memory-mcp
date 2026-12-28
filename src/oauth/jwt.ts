/**
 * Standards-based JWT verification for multi-user MCP auth.
 *
 * Supports:
 * - Asymmetric JWKS (RS256, ES256, PS256, EdDSA)
 * - Symmetric HS256 via JWT_SECRET
 *
 * Strict algorithm allowlists prevent `alg: "none"` and
 * symmetric/asymmetric algorithm confusion attacks.
 */

import {
  decodeProtectedHeader,
  errors as JoseErrors,
  jwtVerify,
  type JWTPayload,
  type JWK,
} from "jose";
import {
  allowedAsymmetricAlgs,
  getJwksKeyGetter,
  isAsymmetricAlg,
  refreshJwks,
  type JwksEnv,
} from "./jwks.js";

/** Clock skew tolerance for exp/nbf (seconds). */
export const JWT_CLOCK_TOLERANCE_SECONDS = 60;

const HS_ALGS = new Set(["HS256"]);

export interface JwtAuthEnv extends JwksEnv {
  JWT_SECRET?: string;
  /** Preferred issuer claim; falls back to OAUTH_ISSUER. */
  JWT_ISSUER?: string;
  OAUTH_ISSUER?: string;
  /** Accepted audiences, comma-separated; falls back to OAUTH_AUDIENCE. */
  JWT_AUDIENCE?: string;
  OAUTH_AUDIENCE?: string;
  /** Claim used as Durable Object owner id (default: sub). */
  JWT_OWNER_CLAIM?: string;
  /** Comma-separated scopes that must all be present. */
  OAUTH_REQUIRED_SCOPES?: string;
}

export type JwtVerifySuccess = {
  ok: true;
  payload: JWTPayload;
  ownerId: string;
  scopes: string[];
  mode: "jwt";
};

export type JwtVerifyFailure = {
  ok: false;
  message: string;
};

export type JwtVerifyResult = JwtVerifySuccess | JwtVerifyFailure;

export function isJwtAuthConfigured(env: JwtAuthEnv): boolean {
  return Boolean(
    (env.JWT_SECRET && env.JWT_SECRET.trim()) ||
      (env.OAUTH_JWKS_URL && env.OAUTH_JWKS_URL.trim()) ||
      (env.OAUTH_ISSUER && env.OAUTH_ISSUER.trim()),
  );
}

export function tokenLooksLikeJwt(token: string): boolean {
  // Allow an empty signature segment so `alg: "none"` tokens are still
  // recognized and explicitly rejected (rather than treated as opaque bearers).
  const parts = token.split(".");
  return parts.length === 3 && parts[0]!.length > 0 && parts[1]!.length > 0;
}

function configuredIssuer(env: JwtAuthEnv): string | undefined {
  return env.JWT_ISSUER?.trim() || env.OAUTH_ISSUER?.trim() || undefined;
}

function configuredAudience(env: JwtAuthEnv): string | undefined {
  return env.JWT_AUDIENCE?.trim() || env.OAUTH_AUDIENCE?.trim() || undefined;
}

function splitCsv(value: string | undefined): string[] {
  if (!value) return [];
  return value
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

function extractScopes(payload: JWTPayload): string[] {
  const scopes = new Set<string>();
  if (typeof payload.scope === "string") {
    for (const s of payload.scope.split(/\s+/)) {
      if (s) scopes.add(s);
    }
  }
  const scp = (payload as { scp?: unknown }).scp;
  if (Array.isArray(scp)) {
    for (const s of scp) {
      if (typeof s === "string" && s) scopes.add(s);
    }
  }
  return [...scopes];
}

function validateAudience(
  payload: JWTPayload,
  expected: string | undefined,
): string | null {
  if (!expected) return null;
  // One per address this server is reached at.
  const accepted = splitCsv(expected);
  const aud = payload.aud;
  if (typeof aud === "string") {
    return accepted.includes(aud) ? null : "Invalid token audience.";
  }
  if (Array.isArray(aud)) {
    return aud.some((a) => accepted.includes(a)) ? null : "Invalid token audience.";
  }
  return "Token is missing audience claim.";
}

function validateScopes(
  payload: JWTPayload,
  required: string[],
): string | null {
  if (required.length === 0) return null;
  const have = new Set(extractScopes(payload));
  const missing = required.filter((s) => !have.has(s));
  if (missing.length > 0) {
    return `Token is missing required scope(s): ${missing.join(", ")}`;
  }
  return null;
}

function ownerFromPayload(
  payload: JWTPayload,
  claim: string,
): string | null {
  const raw = payload[claim];
  if (typeof raw !== "string" || !raw.trim()) {
    return null;
  }
  const ownerId = raw.trim();
  if (!/^[a-zA-Z0-9_.:@-]{1,128}$/.test(ownerId)) {
    return null;
  }
  return ownerId;
}

function mapJoseError(err: unknown): string {
  if (err instanceof JoseErrors.JWTExpired) {
    return "Token has expired.";
  }
  if (err instanceof JoseErrors.JWTClaimValidationFailed) {
    if (err.claim === "nbf") return "Token is not yet valid (nbf).";
    if (err.claim === "iss") {
      return `Invalid token issuer (expected ${String(err.payload?.iss ?? "configured issuer")}).`;
    }
    if (err.claim === "aud") return "Invalid token audience.";
    return err.message;
  }
  if (err instanceof JoseErrors.JWSSignatureVerificationFailed) {
    return "JWT signature verification failed.";
  }
  if (err instanceof JoseErrors.JWKSNoMatchingKey) {
    return "No matching key in JWKS for token kid.";
  }
  if (err instanceof JoseErrors.JOSEAlgNotAllowed) {
    return `Rejected JWT alg: ${err.message}`;
  }
  return err instanceof Error ? err.message : "JWT verification failed.";
}

async function verifyHs256(
  token: string,
  secret: string,
  env: JwtAuthEnv,
): Promise<{ payload: JWTPayload } | { error: string }> {
  let header: ReturnType<typeof decodeProtectedHeader>;
  try {
    header = decodeProtectedHeader(token);
  } catch {
    return { error: "Malformed JWT header." };
  }

  if (!header.alg || !HS_ALGS.has(header.alg)) {
    return {
      error: `Rejected JWT alg "${header.alg ?? "missing"}" for HS256 secret mode. Allowed: HS256.`,
    };
  }

  try {
    const key = new TextEncoder().encode(secret);
    const { payload } = await jwtVerify(token, key, {
      algorithms: ["HS256"],
      issuer: configuredIssuer(env),
      clockTolerance: JWT_CLOCK_TOLERANCE_SECONDS,
    });
    return { payload };
  } catch (err) {
    return { error: mapJoseError(err) };
  }
}

async function verifyAsymmetric(
  token: string,
  env: JwtAuthEnv,
): Promise<{ payload: JWTPayload } | { error: string }> {
  let header: ReturnType<typeof decodeProtectedHeader>;
  try {
    header = decodeProtectedHeader(token);
  } catch {
    return { error: "Malformed JWT header." };
  }

  if (!isAsymmetricAlg(header.alg)) {
    return {
      error: `Rejected JWT alg "${header.alg ?? "missing"}" for JWKS mode. Allowed: ${allowedAsymmetricAlgs().join(", ")}.`,
    };
  }

  // Reject embedded symmetric keys / algorithm confusion via jwk header
  if (header.jwk) {
    const jwk = header.jwk as JWK;
    if (jwk.kty === "oct" || typeof jwk.k === "string") {
      return { error: "Rejected JWT with embedded symmetric JWK header." };
    }
  }

  try {
    const { jwksUrl, getKey } = await getJwksKeyGetter(env);
    const options = {
      algorithms: [...allowedAsymmetricAlgs()],
      issuer: configuredIssuer(env),
      clockTolerance: JWT_CLOCK_TOLERANCE_SECONDS,
    };
    try {
      const { payload } = await jwtVerify(token, getKey, options);
      return { payload };
    } catch (err) {
      if (err instanceof JoseErrors.JWKSNoMatchingKey) {
        const refreshed = refreshJwks(jwksUrl);
        const { payload } = await jwtVerify(token, refreshed, options);
        return { payload };
      }
      throw err;
    }
  } catch (err) {
    return { error: mapJoseError(err) };
  }
}

/**
 * Verify a bearer token as a JWT using configured HS256 and/or JWKS modes.
 */
export async function verifyJwt(
  token: string,
  env: JwtAuthEnv,
): Promise<JwtVerifyResult> {
  if (!tokenLooksLikeJwt(token)) {
    return { ok: false, message: "Bearer token is not a JWT." };
  }

  // Hard-reject alg none before any crypto
  let headerAlg: string | undefined;
  try {
    const header = decodeProtectedHeader(token);
    headerAlg = header.alg;
    if (!header.alg || header.alg === "none") {
      return { ok: false, message: 'Rejected JWT with alg "none".' };
    }
  } catch {
    return { ok: false, message: "Malformed JWT header." };
  }

  const hasHs = Boolean(env.JWT_SECRET?.trim());
  const hasJwks = Boolean(
    env.OAUTH_JWKS_URL?.trim() || env.OAUTH_ISSUER?.trim(),
  );

  if (!hasHs && !hasJwks) {
    return { ok: false, message: "JWT authentication is not configured." };
  }

  let payload: JWTPayload;

  if (headerAlg && HS_ALGS.has(headerAlg)) {
    if (!hasHs) {
      return {
        ok: false,
        message:
          "HS256 token presented but JWT_SECRET is not configured (algorithm confusion rejected).",
      };
    }
    const result = await verifyHs256(token, env.JWT_SECRET!.trim(), env);
    if ("error" in result) return { ok: false, message: result.error };
    payload = result.payload;
  } else if (isAsymmetricAlg(headerAlg)) {
    if (!hasJwks) {
      return {
        ok: false,
        message:
          "Asymmetric JWT presented but JWKS / OAUTH_ISSUER is not configured.",
      };
    }
    const result = await verifyAsymmetric(token, env);
    if ("error" in result) return { ok: false, message: result.error };
    payload = result.payload;
  } else {
    return {
      ok: false,
      message: `Unsupported JWT alg "${headerAlg ?? "missing"}".`,
    };
  }

  // Audience validated manually so both string and array aud claims work
  // consistently whether or not jose options were used.
  const audErr = validateAudience(payload, configuredAudience(env));
  if (audErr) return { ok: false, message: audErr };

  const requiredScopes = splitCsv(env.OAUTH_REQUIRED_SCOPES);
  const scopeErr = validateScopes(payload, requiredScopes);
  if (scopeErr) return { ok: false, message: scopeErr };

  const claim = env.JWT_OWNER_CLAIM?.trim() || "sub";
  const ownerId = ownerFromPayload(payload, claim);
  if (!ownerId) {
    return {
      ok: false,
      message: `Token is missing a valid "${claim}" claim required for owner isolation.`,
    };
  }

  return {
    ok: true,
    payload,
    ownerId,
    scopes: extractScopes(payload),
    mode: "jwt",
  };
}

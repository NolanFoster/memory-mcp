import type { MemoryScope, MemoryTier } from "./types.js";

export const SECOND_MS = 1000;
export const HOUR_MS = 60 * 60 * SECOND_MS;
export const DAY_MS = 24 * HOUR_MS;

/** Default hard TTL for scratchpad tier or run scope. */
export const SCRATCHPAD_OR_RUN_TTL_SECONDS = 24 * 60 * 60;

/** Default sliding TTL for session scope. */
export const SESSION_TTL_SECONDS = 7 * 24 * 60 * 60;

/**
 * Resolve default hard TTL (seconds) for a tier/scope combination.
 * Returns null when there is no default hard TTL.
 *
 * Rules:
 * - scratchpad tier OR run scope → 24h
 * - session scope → 7d (sliding; refreshed on access)
 * - procedural / semantic / personal / project → none
 * - episodic → none (soft recency decay only)
 */
export function defaultTtlSeconds(
  tier: MemoryTier,
  scope: MemoryScope,
): number | null {
  if (tier === "scratchpad" || scope === "run") {
    return SCRATCHPAD_OR_RUN_TTL_SECONDS;
  }
  if (scope === "session") {
    return SESSION_TTL_SECONDS;
  }
  return null;
}

export function computeExpiresAt(
  now: number,
  ttlSeconds: number | null | undefined,
): number | null {
  if (ttlSeconds === null || ttlSeconds === undefined) {
    return null;
  }
  if (!Number.isFinite(ttlSeconds) || ttlSeconds <= 0) {
    return null;
  }
  return now + Math.floor(ttlSeconds) * SECOND_MS;
}

export function isExpired(
  expiresAt: number | null | undefined,
  now: number,
): boolean {
  if (expiresAt === null || expiresAt === undefined) {
    return false;
  }
  return expiresAt <= now;
}

/**
 * Session-scoped entries use a sliding TTL: refresh expiresAt on access
 * relative to the original TTL window (default 7d when unknown).
 */
export function refreshSlidingExpiry(
  scope: MemoryScope,
  currentExpiresAt: number | null,
  accessedAt: number,
  now: number,
): number | null {
  if (scope !== "session") {
    return currentExpiresAt;
  }
  if (currentExpiresAt === null) {
    return now + SESSION_TTL_SECONDS * SECOND_MS;
  }
  const windowMs = Math.max(currentExpiresAt - accessedAt, DAY_MS);
  return now + windowMs;
}

export function expiresInSeconds(
  expiresAt: number | null,
  now: number,
): number | null {
  if (expiresAt === null) {
    return null;
  }
  return Math.max(0, Math.ceil((expiresAt - now) / SECOND_MS));
}

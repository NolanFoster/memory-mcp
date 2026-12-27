import type { MemoryScope, MemoryTier } from "./types.js";

/** Normalize content for stable duplicate hashing. */
export function normalizeContent(content: string): string {
  return content.trim().replace(/\s+/g, " ");
}

/**
 * Build the duplicate-detection fingerprint string.
 * Same content under the same tier + scope + scopeKey is a duplicate.
 */
export function duplicateFingerprint(
  content: string,
  tier: MemoryTier,
  scope: MemoryScope,
  scopeKey: string | null | undefined,
): string {
  const key = scopeKey?.trim() ? scopeKey.trim() : "";
  return `${tier}|${scope}|${key}|${normalizeContent(content)}`;
}

/** SHA-256 hex digest (Workers / Node Web Crypto). */
export async function sha256Hex(value: string): Promise<string> {
  const data = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return [...new Uint8Array(digest)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export async function contentHash(
  content: string,
  tier: MemoryTier,
  scope: MemoryScope,
  scopeKey: string | null | undefined,
): Promise<string> {
  return sha256Hex(duplicateFingerprint(content, tier, scope, scopeKey));
}

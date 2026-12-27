import type { MemoryRecord, MemoryScope, MemoryTier } from "./types.js";

export interface ListFilter {
  tiers?: MemoryTier[];
  scopes?: MemoryScope[];
  scopeKey?: string | null;
  namespace?: string | null;
  pinned?: boolean;
  /** When false (default), exclude expired. */
  includeExpired?: boolean;
  /** Only entries with expiresAt <= now + withinMs (and expiresAt not null). */
  expiringWithinMs?: number;
  contentHash?: string;
  now: number;
  limit?: number;
  offset?: number;
}

export interface SearchFilter extends ListFilter {
  query: string;
  candidateLimit?: number;
}

/**
 * Storage-agnostic persistence port.
 * Implementations: in-memory (tests), Durable Object SQLite + FTS5 (prod).
 */
export interface MemoryStore {
  getById(id: string): Promise<MemoryRecord | null>;
  findByContentHash(
    contentHash: string,
    now: number,
  ): Promise<MemoryRecord | null>;
  insert(record: MemoryRecord): Promise<MemoryRecord>;
  update(record: MemoryRecord): Promise<MemoryRecord>;
  deleteById(id: string): Promise<boolean>;
  deleteByScope(scope: "run" | "session", scopeKey: string): Promise<string[]>;
  list(filter: ListFilter): Promise<{ rows: MemoryRecord[]; total: number }>;
  /**
   * Candidate search for recall. Implementations may use FTS5 or
   * fall back to filtered list + lexical ranking in the service layer.
   */
  searchCandidates(filter: SearchFilter): Promise<MemoryRecord[]>;
  deleteExpired(now: number): Promise<string[]>;
  touchAccess(ids: string[], accessedAt: number, expiresAtUpdates: Map<string, number | null>): Promise<void>;
}

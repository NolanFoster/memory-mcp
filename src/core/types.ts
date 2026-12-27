/** Memory tiers — what kind of knowledge an entry holds. */
export type MemoryTier = "procedural" | "scratchpad" | "semantic" | "episodic";

/** Visibility / lifetime scope for an entry. */
export type MemoryScope = "run" | "session" | "personal" | "project";

/**
 * Optional retention class (schema-ready for future lifecycle policies).
 * Not required on writes today; stored when provided.
 */
export type RetentionClass = "role" | "task" | "session";

/**
 * Optional namespace kind (schema-ready for agent / shared namespaces).
 */
export type NamespaceKind = "agent" | "shared";

export const MEMORY_TIERS: readonly MemoryTier[] = [
  "procedural",
  "scratchpad",
  "semantic",
  "episodic",
] as const;

export const MEMORY_SCOPES: readonly MemoryScope[] = [
  "run",
  "session",
  "personal",
  "project",
] as const;

export const RETENTION_CLASSES: readonly RetentionClass[] = [
  "role",
  "task",
  "session",
] as const;

export const NAMESPACE_KINDS: readonly NamespaceKind[] = [
  "agent",
  "shared",
] as const;

/** Persisted memory record. */
export interface MemoryRecord {
  id: string;
  content: string;
  tier: MemoryTier;
  scope: MemoryScope;
  /** Correlates run/session/project identifiers when applicable. */
  scopeKey: string | null;
  /** Optional agent/shared namespace label. */
  namespace: string | null;
  namespaceKind: NamespaceKind | null;
  retentionClass: RetentionClass | null;
  /** Importance in [0, 1]. */
  importance: number;
  pinned: boolean;
  /** Optimistic concurrency token; starts at 1. */
  version: number;
  /** SHA-256 hex of normalized content + tier + scope + scopeKey. */
  contentHash: string;
  createdAt: number;
  updatedAt: number;
  /** Sliding-TTL refresh timestamp (ms since epoch). */
  accessedAt: number;
  /** Absolute expiry (ms since epoch); null = never expires. */
  expiresAt: number | null;
  metadata: Record<string, unknown> | null;
}

export interface RememberInput {
  content: string;
  tier: MemoryTier;
  scope: MemoryScope;
  scopeKey?: string | null;
  namespace?: string | null;
  namespaceKind?: NamespaceKind | null;
  retentionClass?: RetentionClass | null;
  importance?: number;
  pinned?: boolean;
  /** Explicit TTL in seconds; overrides scope/tier defaults when set. */
  ttlSeconds?: number | null;
  /** Clear any expiry (durable forever). */
  noExpire?: boolean;
  metadata?: Record<string, unknown> | null;
  /**
   * When true, return a conflict instead of inserting if an active duplicate
   * (same contentHash) already exists.
   * Default: true.
   */
  detectDuplicates?: boolean;
}

export interface ReviseInput {
  id: string;
  expectedVersion: number;
  content?: string;
  importance?: number;
  pinned?: boolean;
  /** Set a new TTL from now (seconds). */
  ttlSeconds?: number | null;
  /** When true, clear expiresAt (no expiry). */
  clearTtl?: boolean;
  metadata?: Record<string, unknown> | null;
}

export interface RecallQuery {
  /** Free-text task / query for relevance ranking. */
  query: string;
  tiers?: MemoryTier[];
  scopes?: MemoryScope[];
  scopeKey?: string | null;
  namespace?: string | null;
  pinnedOnly?: boolean;
  /** Max characters of selected memory content. Default 4096. */
  budgetChars?: number;
  /** Soft limit on number of entries considered before ranking. Default 200. */
  candidateLimit?: number;
  now?: number;
}

export interface RankedMemory {
  memory: MemoryRecord;
  score: number;
  relevance: number;
  recency: number;
  /** True when this entry was selected into the budgeted slice. */
  selected: boolean;
}

export interface RecallResult {
  memories: Array<{
    id: string;
    content: string;
    tier: MemoryTier;
    scope: MemoryScope;
    scopeKey: string | null;
    importance: number;
    pinned: boolean;
    version: number;
    score: number;
    expiresAt: number | null;
    expiresInSeconds: number | null;
    updatedAt: number;
  }>;
  budgetChars: number;
  usedChars: number;
  selectedCount: number;
  /** Additional ranked matches that did not fit the character budget. */
  omittedCount: number;
  truncated: boolean;
}

export interface ReviewQuery {
  tiers?: MemoryTier[];
  scopes?: MemoryScope[];
  scopeKey?: string | null;
  namespace?: string | null;
  pinned?: boolean;
  /** Only entries with expiresAt set and within this many seconds. */
  expiringWithinSeconds?: number;
  includeExpired?: boolean;
  limit?: number;
  offset?: number;
  now?: number;
}

export interface ReviewResult {
  memories: MemoryRecord[];
  total: number;
  limit: number;
  offset: number;
  hasMore: boolean;
}

export interface ForgetByIdInput {
  id: string;
}

export interface ForgetScopeInput {
  /** Purge an ended run or session (and matching scratchpad working state). */
  scope: "run" | "session";
  scopeKey: string;
}

export type ForgetInput = ForgetByIdInput | ForgetScopeInput;

export interface RememberResult {
  status: "created" | "duplicate";
  memory: MemoryRecord;
  /** Present when status is duplicate — the existing active entry. */
  existing?: MemoryRecord;
  message: string;
}

export interface ReviseResult {
  status: "updated" | "conflict" | "not_found" | "expired";
  memory?: MemoryRecord;
  /** Current server state when status is conflict. */
  current?: MemoryRecord;
  message: string;
}

export interface ForgetResult {
  status: "forgotten" | "purged" | "not_found";
  forgottenIds: string[];
  count: number;
  message: string;
}

export interface CheckpointInput {
  content: string;
  /** Defaults to "run". */
  scope?: "run" | "session";
  scopeKey?: string | null;
  namespace?: string | null;
  importance?: number;
  pinned?: boolean;
  ttlSeconds?: number | null;
  metadata?: Record<string, unknown> | null;
  /** When set, revise this scratchpad id instead of inserting. */
  id?: string;
  expectedVersion?: number;
}

export interface SweepResult {
  deletedCount: number;
  deletedIds: string[];
  sweptAt: number;
}

export interface RetrievalBudget {
  totalChars: number;
  /** Reserved character slice for pinned procedural rules. */
  pinnedProceduralReserve: number;
  /** Reserved character slice for scratchpad working state. */
  scratchpadReserve: number;
}

export const DEFAULT_RETRIEVAL_BUDGET: RetrievalBudget = {
  totalChars: 4096,
  pinnedProceduralReserve: 1024,
  scratchpadReserve: 768,
};

/** Ranking weights: relevance / recency / importance. */
export const RANK_WEIGHTS = {
  relevance: 0.6,
  recency: 0.25,
  importance: 0.15,
} as const;

/** Soft ranking decay half-life (does not delete). */
export const RECENCY_HALF_LIFE_MS = 14 * 24 * 60 * 60 * 1000;

export const TIER_WEIGHTS: Record<MemoryTier, number> = {
  procedural: 1.2,
  scratchpad: 1.15,
  semantic: 1.0,
  episodic: 0.9,
};

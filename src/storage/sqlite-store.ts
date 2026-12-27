import type { MemoryRecord } from "../core/types.js";
import { isExpired } from "../core/ttl.js";
import type { ListFilter, MemoryStore, SearchFilter } from "../core/store.js";

type SqlStorage = DurableObjectStorage["sql"];

function rowToMemory(row: Record<string, unknown>): MemoryRecord {
  return {
    id: String(row.id),
    content: String(row.content),
    tier: row.tier as MemoryRecord["tier"],
    scope: row.scope as MemoryRecord["scope"],
    scopeKey: row.scope_key === null || row.scope_key === undefined ? null : String(row.scope_key),
    namespace: row.namespace === null || row.namespace === undefined ? null : String(row.namespace),
    namespaceKind:
      row.namespace_kind === null || row.namespace_kind === undefined
        ? null
        : (row.namespace_kind as MemoryRecord["namespaceKind"]),
    retentionClass:
      row.retention_class === null || row.retention_class === undefined
        ? null
        : (row.retention_class as MemoryRecord["retentionClass"]),
    importance: Number(row.importance),
    pinned: Number(row.pinned) === 1,
    version: Number(row.version),
    contentHash: String(row.content_hash),
    createdAt: Number(row.created_at),
    updatedAt: Number(row.updated_at),
    accessedAt: Number(row.accessed_at),
    expiresAt:
      row.expires_at === null || row.expires_at === undefined
        ? null
        : Number(row.expires_at),
    metadata: parseJsonObject(row.metadata),
  };
}

function parseJsonObject(value: unknown): Record<string, unknown> | null {
  if (value === null || value === undefined || value === "") {
    return null;
  }
  if (typeof value === "object" && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  try {
    const parsed = JSON.parse(String(value)) as unknown;
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  } catch {
    return null;
  }
  return null;
}

function buildWhere(
  filter: ListFilter,
  { forFts = false }: { forFts?: boolean } = {},
): { clause: string; binds: unknown[] } {
  const parts: string[] = [];
  const binds: unknown[] = [];
  const table = forFts ? "m" : "memories";

  if (!filter.includeExpired) {
    parts.push(`(${table}.expires_at IS NULL OR ${table}.expires_at > ?)`);
    binds.push(filter.now);
  }
  if (filter.tiers && filter.tiers.length > 0) {
    parts.push(
      `${table}.tier IN (${filter.tiers.map(() => "?").join(", ")})`,
    );
    binds.push(...filter.tiers);
  }
  if (filter.scopes && filter.scopes.length > 0) {
    parts.push(
      `${table}.scope IN (${filter.scopes.map(() => "?").join(", ")})`,
    );
    binds.push(...filter.scopes);
  }
  if (filter.scopeKey !== undefined && filter.scopeKey !== null) {
    parts.push(`${table}.scope_key = ?`);
    binds.push(filter.scopeKey);
  }
  if (filter.namespace !== undefined && filter.namespace !== null) {
    parts.push(`${table}.namespace = ?`);
    binds.push(filter.namespace);
  }
  if (filter.pinned !== undefined) {
    parts.push(`${table}.pinned = ?`);
    binds.push(filter.pinned ? 1 : 0);
  }
  if (filter.contentHash) {
    parts.push(`${table}.content_hash = ?`);
    binds.push(filter.contentHash);
  }
  if (filter.expiringWithinMs !== undefined) {
    parts.push(`${table}.expires_at IS NOT NULL`);
    parts.push(`${table}.expires_at <= ?`);
    binds.push(filter.now + filter.expiringWithinMs);
  }

  return {
    clause: parts.length > 0 ? `WHERE ${parts.join(" AND ")}` : "",
    binds,
  };
}

/**
 * Durable Object SQLite + FTS5-backed MemoryStore.
 */
export class SqliteMemoryStore implements MemoryStore {
  constructor(private readonly sql: SqlStorage) {}

  /** Idempotent schema bootstrap. */
  migrate(): void {
    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS memories (
        id TEXT PRIMARY KEY NOT NULL,
        content TEXT NOT NULL,
        tier TEXT NOT NULL,
        scope TEXT NOT NULL,
        scope_key TEXT,
        namespace TEXT,
        namespace_kind TEXT,
        retention_class TEXT,
        importance REAL NOT NULL DEFAULT 0.5,
        pinned INTEGER NOT NULL DEFAULT 0,
        version INTEGER NOT NULL DEFAULT 1,
        content_hash TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        accessed_at INTEGER NOT NULL,
        expires_at INTEGER,
        metadata TEXT
      );

      CREATE INDEX IF NOT EXISTS idx_memories_hash ON memories(content_hash);
      CREATE INDEX IF NOT EXISTS idx_memories_scope ON memories(scope, scope_key);
      CREATE INDEX IF NOT EXISTS idx_memories_tier ON memories(tier);
      CREATE INDEX IF NOT EXISTS idx_memories_expires ON memories(expires_at);
      CREATE INDEX IF NOT EXISTS idx_memories_updated ON memories(updated_at DESC);
      CREATE INDEX IF NOT EXISTS idx_memories_pinned ON memories(pinned);

      CREATE VIRTUAL TABLE IF NOT EXISTS memories_fts USING fts5(
        content,
        tier UNINDEXED,
        scope UNINDEXED,
        content='memories',
        content_rowid='rowid'
      );
    `);

    // Triggers keep FTS in sync with the base table
    this.sql.exec(`
      CREATE TRIGGER IF NOT EXISTS memories_ai AFTER INSERT ON memories BEGIN
        INSERT INTO memories_fts(rowid, content, tier, scope)
        VALUES (new.rowid, new.content, new.tier, new.scope);
      END;

      CREATE TRIGGER IF NOT EXISTS memories_ad AFTER DELETE ON memories BEGIN
        INSERT INTO memories_fts(memories_fts, rowid, content, tier, scope)
        VALUES ('delete', old.rowid, old.content, old.tier, old.scope);
      END;

      CREATE TRIGGER IF NOT EXISTS memories_au AFTER UPDATE ON memories BEGIN
        INSERT INTO memories_fts(memories_fts, rowid, content, tier, scope)
        VALUES ('delete', old.rowid, old.content, old.tier, old.scope);
        INSERT INTO memories_fts(rowid, content, tier, scope)
        VALUES (new.rowid, new.content, new.tier, new.scope);
      END;
    `);
  }

  async getById(id: string): Promise<MemoryRecord | null> {
    const cursor = this.sql.exec(
      `SELECT * FROM memories WHERE id = ? LIMIT 1`,
      id,
    );
    const row = [...cursor][0] as Record<string, unknown> | undefined;
    return row ? rowToMemory(row) : null;
  }

  async findByContentHash(
    contentHash: string,
    now: number,
  ): Promise<MemoryRecord | null> {
    const cursor = this.sql.exec(
      `SELECT * FROM memories
       WHERE content_hash = ?
         AND (expires_at IS NULL OR expires_at > ?)
       ORDER BY updated_at DESC
       LIMIT 1`,
      contentHash,
      now,
    );
    const row = [...cursor][0] as Record<string, unknown> | undefined;
    return row ? rowToMemory(row) : null;
  }

  async insert(record: MemoryRecord): Promise<MemoryRecord> {
    this.sql.exec(
      `INSERT INTO memories (
        id, content, tier, scope, scope_key, namespace, namespace_kind, retention_class,
        importance, pinned, version, content_hash, created_at, updated_at, accessed_at,
        expires_at, metadata
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      record.id,
      record.content,
      record.tier,
      record.scope,
      record.scopeKey,
      record.namespace,
      record.namespaceKind,
      record.retentionClass,
      record.importance,
      record.pinned ? 1 : 0,
      record.version,
      record.contentHash,
      record.createdAt,
      record.updatedAt,
      record.accessedAt,
      record.expiresAt,
      record.metadata ? JSON.stringify(record.metadata) : null,
    );
    return record;
  }

  async update(record: MemoryRecord): Promise<MemoryRecord> {
    this.sql.exec(
      `UPDATE memories SET
        content = ?,
        tier = ?,
        scope = ?,
        scope_key = ?,
        namespace = ?,
        namespace_kind = ?,
        retention_class = ?,
        importance = ?,
        pinned = ?,
        version = ?,
        content_hash = ?,
        created_at = ?,
        updated_at = ?,
        accessed_at = ?,
        expires_at = ?,
        metadata = ?
      WHERE id = ?`,
      record.content,
      record.tier,
      record.scope,
      record.scopeKey,
      record.namespace,
      record.namespaceKind,
      record.retentionClass,
      record.importance,
      record.pinned ? 1 : 0,
      record.version,
      record.contentHash,
      record.createdAt,
      record.updatedAt,
      record.accessedAt,
      record.expiresAt,
      record.metadata ? JSON.stringify(record.metadata) : null,
      record.id,
    );
    return record;
  }

  async deleteById(id: string): Promise<boolean> {
    const existing = await this.getById(id);
    if (!existing) {
      return false;
    }
    this.sql.exec(`DELETE FROM memories WHERE id = ?`, id);
    return true;
  }

  async deleteByScope(
    scope: "run" | "session",
    scopeKey: string,
  ): Promise<string[]> {
    const cursor = this.sql.exec(
      `SELECT id FROM memories WHERE scope = ? AND scope_key = ?`,
      scope,
      scopeKey,
    );
    const ids = [...cursor].map((r) => String((r as { id: string }).id));
    if (ids.length === 0) {
      return [];
    }
    this.sql.exec(
      `DELETE FROM memories WHERE scope = ? AND scope_key = ?`,
      scope,
      scopeKey,
    );
    return ids;
  }

  async list(filter: ListFilter): Promise<{ rows: MemoryRecord[]; total: number }> {
    const { clause, binds } = buildWhere(filter);
    const countCursor = this.sql.exec(
      `SELECT COUNT(*) AS n FROM memories ${clause}`,
      ...binds,
    );
    const countRow = [...countCursor][0] as { n: number };
    const total = Number(countRow.n);

    const limit = filter.limit ?? 50;
    const offset = filter.offset ?? 0;
    const cursor = this.sql.exec(
      `SELECT * FROM memories ${clause}
       ORDER BY pinned DESC, updated_at DESC
       LIMIT ? OFFSET ?`,
      ...binds,
      limit,
      offset,
    );
    const rows = [...cursor].map((r) => rowToMemory(r as Record<string, unknown>));
    return { rows, total };
  }

  async searchCandidates(filter: SearchFilter): Promise<MemoryRecord[]> {
    const limit = filter.candidateLimit ?? 200;
    const q = filter.query.trim();
    const { clause, binds } = buildWhere(filter, { forFts: true });

    const listFallback = (): MemoryRecord[] => {
      const cursor = this.sql.exec(
        `SELECT m.* FROM memories m
         ${clause}
         ORDER BY m.pinned DESC, m.updated_at DESC
         LIMIT ?`,
        ...binds,
        limit,
      );
      return [...cursor].map((r) => rowToMemory(r as Record<string, unknown>));
    };

    if (!q) {
      return listFallback();
    }

    // Sanitize FTS query: keep alnum tokens, join with OR
    const tokens = q
      .toLowerCase()
      .split(/[^a-z0-9_]+/i)
      .map((t) => t.trim())
      .filter((t) => t.length > 1)
      .slice(0, 12);

    if (tokens.length === 0) {
      return listFallback();
    }

    const ftsQuery = tokens.map((t) => `"${t.replaceAll('"', "")}"*`).join(" OR ");
    const filterSql = clause ? `AND ${clause.replace(/^WHERE\s+/i, "")}` : "";

    const cursor = this.sql.exec(
      `SELECT m.* FROM memories m
       JOIN memories_fts ON memories_fts.rowid = m.rowid
       WHERE memories_fts MATCH ?
       ${filterSql}
       ORDER BY m.pinned DESC, bm25(memories_fts) ASC, m.updated_at DESC
       LIMIT ?`,
      ftsQuery,
      ...binds,
      limit,
    );

    const byId = new Map<string, MemoryRecord>();
    for (const r of cursor) {
      const mem = rowToMemory(r as Record<string, unknown>);
      byId.set(mem.id, mem);
    }

    // Ensure pinned / scratchpad candidates are present even without FTS hit
    const boostWhere = clause
      ? `${clause} AND (m.pinned = 1 OR m.tier = 'scratchpad')`
      : `WHERE (m.pinned = 1 OR m.tier = 'scratchpad')`;
    const boostCursor = this.sql.exec(
      `SELECT m.* FROM memories m
       ${boostWhere}
       ORDER BY m.pinned DESC, m.updated_at DESC
       LIMIT ?`,
      ...binds,
      Math.min(50, limit),
    );
    for (const r of boostCursor) {
      const mem = rowToMemory(r as Record<string, unknown>);
      if (!byId.has(mem.id)) {
        byId.set(mem.id, mem);
      }
    }

    return [...byId.values()].slice(0, limit);
  }

  async deleteExpired(now: number): Promise<string[]> {
    const cursor = this.sql.exec(
      `SELECT id FROM memories WHERE expires_at IS NOT NULL AND expires_at <= ?`,
      now,
    );
    const ids = [...cursor].map((r) => String((r as { id: string }).id));
    if (ids.length === 0) {
      return [];
    }
    this.sql.exec(
      `DELETE FROM memories WHERE expires_at IS NOT NULL AND expires_at <= ?`,
      now,
    );
    return ids;
  }

  async touchAccess(
    ids: string[],
    accessedAt: number,
    expiresAtUpdates: Map<string, number | null>,
  ): Promise<void> {
    for (const id of ids) {
      if (expiresAtUpdates.has(id)) {
        this.sql.exec(
          `UPDATE memories SET accessed_at = ?, expires_at = ? WHERE id = ?`,
          accessedAt,
          expiresAtUpdates.get(id) ?? null,
          id,
        );
      } else {
        this.sql.exec(
          `UPDATE memories SET accessed_at = ? WHERE id = ?`,
          accessedAt,
          id,
        );
      }
    }
  }

  /** Used by tests / diagnostics. */
  countActive(now: number): number {
    const cursor = this.sql.exec(
      `SELECT COUNT(*) AS n FROM memories WHERE expires_at IS NULL OR expires_at > ?`,
      now,
    );
    const row = [...cursor][0] as { n: number };
    return Number(row.n);
  }

  /** Filter helper for expired checks in diagnostics. */
  static isExpired = isExpired;
}

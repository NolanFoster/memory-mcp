import type { MemoryRecord } from "./types.js";
import { isExpired } from "./ttl.js";
import type { ListFilter, MemoryStore, SearchFilter } from "./store.js";
import { tokenize } from "./ranking.js";

function matchesFilter(row: MemoryRecord, filter: ListFilter): boolean {
  if (!filter.includeExpired && isExpired(row.expiresAt, filter.now)) {
    return false;
  }
  if (filter.tiers && filter.tiers.length > 0 && !filter.tiers.includes(row.tier)) {
    return false;
  }
  if (filter.scopes && filter.scopes.length > 0 && !filter.scopes.includes(row.scope)) {
    return false;
  }
  if (filter.scopeKey !== undefined && filter.scopeKey !== null) {
    if (row.scopeKey !== filter.scopeKey) {
      return false;
    }
  }
  if (filter.namespace !== undefined && filter.namespace !== null) {
    if (row.namespace !== filter.namespace) {
      return false;
    }
  }
  if (filter.pinned !== undefined && row.pinned !== filter.pinned) {
    return false;
  }
  if (filter.contentHash && row.contentHash !== filter.contentHash) {
    return false;
  }
  if (filter.expiringWithinMs !== undefined) {
    if (row.expiresAt === null) {
      return false;
    }
    if (row.expiresAt > filter.now + filter.expiringWithinMs) {
      return false;
    }
  }
  return true;
}

export class InMemoryStore implements MemoryStore {
  private readonly rows = new Map<string, MemoryRecord>();

  async getById(id: string): Promise<MemoryRecord | null> {
    return this.rows.get(id) ?? null;
  }

  async findByContentHash(
    contentHash: string,
    now: number,
  ): Promise<MemoryRecord | null> {
    for (const row of this.rows.values()) {
      if (row.contentHash === contentHash && !isExpired(row.expiresAt, now)) {
        return row;
      }
    }
    return null;
  }

  async insert(record: MemoryRecord): Promise<MemoryRecord> {
    if (this.rows.has(record.id)) {
      throw new Error(`Memory id already exists: ${record.id}`);
    }
    const copy = structuredClone(record);
    this.rows.set(record.id, copy);
    return structuredClone(copy);
  }

  async update(record: MemoryRecord): Promise<MemoryRecord> {
    if (!this.rows.has(record.id)) {
      throw new Error(`Memory not found: ${record.id}`);
    }
    const copy = structuredClone(record);
    this.rows.set(record.id, copy);
    return structuredClone(copy);
  }

  async deleteById(id: string): Promise<boolean> {
    return this.rows.delete(id);
  }

  async deleteByScope(
    scope: "run" | "session",
    scopeKey: string,
  ): Promise<string[]> {
    const deleted: string[] = [];
    for (const [id, row] of this.rows) {
      if (row.scope === scope && row.scopeKey === scopeKey) {
        this.rows.delete(id);
        deleted.push(id);
      }
    }
    return deleted;
  }

  async list(filter: ListFilter): Promise<{ rows: MemoryRecord[]; total: number }> {
    const all = [...this.rows.values()]
      .filter((row) => matchesFilter(row, filter))
      .sort((a, b) => b.updatedAt - a.updatedAt);

    const total = all.length;
    const offset = filter.offset ?? 0;
    const limit = filter.limit ?? 50;
    const rows = all.slice(offset, offset + limit).map((r) => structuredClone(r));
    return { rows, total };
  }

  async searchCandidates(filter: SearchFilter): Promise<MemoryRecord[]> {
    const limit = filter.candidateLimit ?? 200;
    const tokens = new Set(tokenize(filter.query));
    const q = filter.query.trim().toLowerCase();

    const scored: Array<{ row: MemoryRecord; hits: number }> = [];
    for (const row of this.rows.values()) {
      if (!matchesFilter(row, filter)) {
        continue;
      }
      const content = row.content.toLowerCase();
      let hits = 0;
      if (q && content.includes(q)) {
        hits += 10;
      }
      for (const token of tokens) {
        if (content.includes(token)) {
          hits += 1;
        }
      }
      // Always include pinned + scratchpad even with zero lexical hits
      if (hits > 0 || row.pinned || row.tier === "scratchpad" || !q) {
        scored.push({ row, hits });
      }
    }

    scored.sort((a, b) => {
      if (a.row.pinned !== b.row.pinned) {
        return a.row.pinned ? -1 : 1;
      }
      if (b.hits !== a.hits) {
        return b.hits - a.hits;
      }
      return b.row.updatedAt - a.row.updatedAt;
    });

    return scored.slice(0, limit).map((s) => structuredClone(s.row));
  }

  async deleteExpired(now: number): Promise<string[]> {
    const deleted: string[] = [];
    for (const [id, row] of this.rows) {
      if (isExpired(row.expiresAt, now)) {
        this.rows.delete(id);
        deleted.push(id);
      }
    }
    return deleted;
  }

  async touchAccess(
    ids: string[],
    accessedAt: number,
    expiresAtUpdates: Map<string, number | null>,
  ): Promise<void> {
    for (const id of ids) {
      const row = this.rows.get(id);
      if (!row) continue;
      row.accessedAt = accessedAt;
      if (expiresAtUpdates.has(id)) {
        row.expiresAt = expiresAtUpdates.get(id) ?? null;
      }
    }
  }

  /** Test helper. */
  size(): number {
    return this.rows.size;
  }
}

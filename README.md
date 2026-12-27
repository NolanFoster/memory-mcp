# memory-mcp

LLM-first **Memory MCP server** on Cloudflare Workers.

Persistent, ranked, budget-capped memory for agents — across **procedural**, **scratchpad**, **semantic**, and **episodic** tiers — with Durable Object SQLite + FTS5, TTL lifecycle, duplicate detection, and optimistic concurrency.

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/NolanFoster/memory-mcp)

[![CI](https://github.com/NolanFoster/memory-mcp/actions/workflows/ci.yml/badge.svg)](https://github.com/NolanFoster/memory-mcp/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)

## Why LLM-first (not thin CRUD)

Agents do not need a generic key-value API. They need **intent-shaped tools** that:

- return a **bounded context slice** for the current task (`recall`)
- save knowledge with **conflict awareness** (`remember` / `revise`)
- checkpoint **working state** cheaply (`checkpoint`)
- purge ended **run/session** scopes (`forget`)
- inspect inventory when auditing (`review`)

Every tool returns actionable messages (what happened, what to do next) and progressive detail — not opaque storage errors.

## Architecture

```
MCP client ──Streamable HTTP──▶ Worker (/mcp)
                                   │ bearer auth
                                   ▼
                            MemoryOwner DO (per owner)
                                   │
                            SQLite + FTS5
                                   │
                         storage-agnostic core
                    (ranking · TTL · validation)
```

- **Core** (`src/core`): tiers, scopes, ranking, TTL defaults, duplicate hashing, optimistic concurrency — no Cloudflare imports.
- **Storage**: in-memory (tests) or Durable Object SQLite + FTS5 (production).
- **Worker**: Hono + `@modelcontextprotocol/sdk` `WebStandardStreamableHTTPServerTransport`.
- **Auth**: `AUTH_TOKEN` / `MEMORY_MCP_TOKEN` bearer secret. Optional Cloudflare Access or OAuth can sit in front; pass `X-Memory-Owner` for multi-tenant routing.

## Memory model

| Tier | Purpose |
|------|---------|
| `procedural` | Rules, preferences, standing instructions |
| `scratchpad` | Working state for the current run/session |
| `semantic` | Durable facts and knowledge |
| `episodic` | Summaries of past runs / events |

| Scope | Typical use |
|-------|-------------|
| `run` | Single agent run (requires `scopeKey`) |
| `session` | Multi-turn session (requires `scopeKey`, sliding TTL) |
| `personal` | Long-lived user/owner memory |
| `project` | Project-scoped knowledge |

Schema also stores optional `namespace` / `namespaceKind` (`agent` \| `shared`) and `retentionClass` (`role` \| `task` \| `session`) for future policies.

### Ranking & budget

```
score = (0.60 * relevance + 0.25 * recency + 0.15 * importance) * tierWeight
```

- Recency uses a **14-day half-life** (soft decay — ranking only, never deletes).
- **Pinned** entries are prioritized.
- Selection takes **whole entries** up to a character budget (default **4096**), with reserved slices for pinned procedural rules and scratchpad.
- Response includes `omittedCount` when more matches did not fit.

### TTL & retention

| Condition | Default hard TTL |
|-----------|------------------|
| `scratchpad` tier **or** `run` scope | **24h** (+ purge on run/session end via `forget`) |
| `session` scope | **7d sliding** (refreshed on recall access) + purge on session end |
| `procedural` / `semantic` / `personal` / `project` | none |
| `episodic` | no hard TTL (soft recency decay only) |

Optional `ttlSeconds` / `noExpire` on write; `clearTtl` / `ttlSeconds` on `revise`. Expired rows are excluded from reads and removed by a Durable Object alarm sweep.

## MCP tools

| Tool | Intent |
|------|--------|
| `recall` | Ranked, budget-capped slice for the current task |
| `remember` | Save with validation, defaults, duplicate detection |
| `revise` | Optimistic update by `id` + `expectedVersion` |
| `forget` | Delete by `id`, or purge ended `run`/`session` |
| `checkpoint` | Fast scratchpad save (24h TTL by default) |
| `review` | Paginated audit by scope/tier/pinned/expiring |

## Deploy

1. Click **Deploy to Cloudflare** above (or clone and `npm run deploy`).
2. Set the auth secret:

```bash
npx wrangler secret put AUTH_TOKEN
```

3. Point your MCP client at `https://<your-worker>.workers.dev/mcp` with `Authorization: Bearer <token>`.

Health check (no auth): `GET /health`.

> Optional frontends: put the Worker behind **Cloudflare Access**, or terminate OAuth at a gateway and forward a service bearer token. For multiple logical owners behind one deployment, send `X-Memory-Owner: <id>`.

## MCP client config

### Cursor

```json
{
  "mcpServers": {
    "memory": {
      "url": "https://<your-worker>.workers.dev/mcp",
      "headers": {
        "Authorization": "Bearer <AUTH_TOKEN>"
      }
    }
  }
}
```

### Claude Desktop (custom connector / remote MCP)

Use the Streamable HTTP URL `https://<your-worker>.workers.dev/mcp` with header:

```http
Authorization: Bearer <AUTH_TOKEN>
```

### Generic Streamable HTTP

```bash
curl -s https://<your-worker>.workers.dev/health
# MCP JSON-RPC over Streamable HTTP at /mcp with bearer auth
```

## Local development

```bash
npm install
cp .env.example .dev.vars   # set AUTH_TOKEN
npm run dev                 # wrangler dev → http://127.0.0.1:8787
```

```bash
npm run typecheck
npm run lint
npm test
npm run deploy:dry-run
# or everything:
npm run check
```

## Project layout

```
src/core/           Storage-agnostic memory engine
src/storage/        Durable Object SQLite + FTS5 adapter
src/mcp/            MCP tool registration (LLM-first surface)
src/owner.ts        MemoryOwner Durable Object
src/index.ts        Worker entry (auth, /health, /mcp)
tests/              Unit + MCP integration tests
```

## Security

- Never commit secrets or Cloudflare account IDs.
- Rotate `AUTH_TOKEN` if exposed.
- See [SECURITY.md](./SECURITY.md) for reporting vulnerabilities.

## Contributing

See [CONTRIBUTING.md](./CONTRIBUTING.md) and the [Code of Conduct](./CODE_OF_CONDUCT.md).

## License

MIT © memory-mcp contributors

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
                                   │ OAuth JWT or static bearer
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
- **Auth**: OAuth 2.1 / OIDC JWTs (JWKS or HS256) with strict per-user Durable Object isolation, or a static `AUTH_TOKEN` for single-user / trusted gateways.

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

## Authentication

Three supported modes (see `.dev.vars.example` and [SECURITY.md](./SECURITY.md)):

### (a) OAuth 2.1 / OIDC multi-user (JWKS)

```bash
npx wrangler secret put OAUTH_ISSUER          # https://auth.example.com
# optional explicit JWKS (otherwise discovered from OIDC / OAuth AS metadata):
npx wrangler secret put OAUTH_JWKS_URL
npx wrangler secret put OAUTH_AUDIENCE        # expected aud claim; comma-separate several
```

When `OAUTH_ISSUER` or `OAUTH_AUTHORIZATION_SERVERS` is set, the Worker serves RFC 9728 metadata:

- `GET /.well-known/oauth-protected-resource`
- `GET /.well-known/oauth-protected-resource/mcp`

Unauthenticated `/mcp` responses include:

```http
WWW-Authenticate: Bearer resource_metadata="https://<worker>/.well-known/oauth-protected-resource"
```

Verified JWTs (RS256 / ES256 / PS256 / EdDSA) map each user to their own Durable Object via the `sub` claim (`JWT_OWNER_CLAIM` to override). **`X-Memory-Owner` is ignored** in JWT mode.

#### Read and write permissions

Set `OAUTH_SCOPES=memory:read,memory:write` to advertise and enforce per-token permissions:

| Scope | Tools |
|-------|-------|
| `memory:read` | `recall`, `review` |
| `memory:write` | `remember`, `revise`, `forget`, `checkpoint` |

Tools outside the granted scopes are not listed and cannot be called; a token with neither scope gets a `403 insufficient_scope`. A write-only client can still see existing content in duplicate and conflict responses. If `OAUTH_SCOPES` lists neither scope, every valid token has full access. Static tokens always have full access.

#### "My memories" web page

`/memories` lets users view, search, edit, pin, export and delete their own entries in a browser. It signs in through `OAUTH_ISSUER`, so it needs its own OAuth client there:

1. Create a public client (`token_endpoint_auth_method: none`) with the redirect URI `https://<your-worker>/memories/callback`. If the issuer deletes idle self-registered clients, add this one directly instead.
2. Set its id: `wrangler secret put WEB_CLIENT_ID`.

The page is off until `WEB_CLIENT_ID` is set. Tokens are kept in `HttpOnly` cookies, and the read and write permissions above apply: without `memory:write` the page is view only.

### (b) HS256 JWT auth server

```bash
npx wrangler secret put JWT_SECRET
npx wrangler secret put JWT_ISSUER      # or OAUTH_ISSUER
npx wrangler secret put JWT_AUDIENCE    # or OAUTH_AUDIENCE
```

Same isolation rules as JWKS mode. `alg: "none"` and algorithm-confusion attempts are rejected.

### (c) Single-user / trusted-gateway static bearer

```bash
npx wrangler secret put AUTH_TOKEN
```

Optional `X-Memory-Owner: <id>` is honored **only** for static gateway tokens (never for end-user JWTs).

## Deploy

1. Click **Deploy to Cloudflare** above (or clone and `npm run deploy`).
2. Configure one of the auth modes above.
3. Point your MCP client at `https://<your-worker>.workers.dev/mcp` with a bearer token or OAuth client flow.

Health check (no auth): `GET /health`.

## MCP client config

### Cursor (static token)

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

OAuth-capable MCP clients discover the authorization server from `401` + `/.well-known/oauth-protected-resource` when OAuth mode is configured.

### Claude Desktop (custom connector / remote MCP)

Use the Streamable HTTP URL `https://<your-worker>.workers.dev/mcp` with a bearer JWT or static token.

### Generic Streamable HTTP

```bash
curl -s https://<your-worker>.workers.dev/health
curl -s https://<your-worker>.workers.dev/.well-known/oauth-protected-resource
# MCP JSON-RPC over Streamable HTTP at /mcp with bearer auth
```

## Local development

```bash
npm install
cp .dev.vars.example .dev.vars   # configure auth mode
npm run dev                      # wrangler dev → http://127.0.0.1:8787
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
src/oauth/          JWT verification + RFC 9728 metadata
src/owner.ts        MemoryOwner Durable Object
src/auth.ts         Auth orchestration (static + JWT)
src/index.ts        Worker entry (auth, /health, /mcp, well-known)
tests/              Unit + MCP integration tests
```

## Security

- Never commit secrets or Cloudflare account IDs.
- Prefer JWT/OAuth mode for multi-user deployments; static tokens are for single-user or trusted gateways only.
- Rotate `AUTH_TOKEN` / `JWT_SECRET` / signing keys if exposed.
- See [SECURITY.md](./SECURITY.md) for auth mode details and vulnerability reporting.

## Contributing

See [CONTRIBUTING.md](./CONTRIBUTING.md) and the [Code of Conduct](./CODE_OF_CONDUCT.md).

## License

MIT © memory-mcp contributors

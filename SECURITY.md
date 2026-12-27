# Security Policy

## Supported versions

Security fixes are applied to the latest commit on the default branch.

## Reporting a vulnerability

Please **do not** open a public GitHub issue for security vulnerabilities.

Use GitHub's **Security Advisories** for this repository:

https://github.com/NolanFoster/memory-mcp/security/advisories/new

Include:

- A description of the issue and its impact
- Steps to reproduce (PoC if possible)
- Affected commit / release if known

We will acknowledge the report and work on a fix. Please give maintainers a
reasonable window before any public disclosure.

## Authentication modes

### OAuth 2.1 / OIDC (JWKS) — multi-user

Configure `OAUTH_ISSUER` (and/or `OAUTH_JWKS_URL`, `OAUTH_AUTHORIZATION_SERVERS`).
The Worker serves RFC 9728 Protected Resource Metadata and verifies asymmetric
JWTs (RS256, ES256, PS256, EdDSA) against JWKS. Each Durable Object namespace is
keyed by the verified JWT `sub` claim (or `JWT_OWNER_CLAIM`). Clients cannot
select another user's namespace via `X-Memory-Owner`.

### HS256 JWT — auth-server issued tokens

Configure `JWT_SECRET` with `JWT_ISSUER` / `OAUTH_ISSUER` and
`JWT_AUDIENCE` / `OAUTH_AUDIENCE`. Same per-user isolation rules as JWKS mode.
`alg: "none"` and algorithm-confusion attempts are rejected.

### Static bearer — single-user or trusted gateway

Configure `AUTH_TOKEN` (or `MEMORY_MCP_TOKEN`). Optional `X-Memory-Owner` is
honored **only** in this mode for trusted multi-tenant gateways. Never treat
end-user JWTs as gateway tokens.

## Deployment hardening

- Prefer OAuth/OIDC JWT mode for any multi-user internet-facing deployment.
- Set secrets via `wrangler secret put` (or `.dev.vars` locally); never commit them.
- Restrict JWT audience (`OAUTH_AUDIENCE` / `JWT_AUDIENCE`) to this resource.
- Require least-privilege scopes with `OAUTH_REQUIRED_SCOPES` when applicable.
- Rotate tokens and signing keys if they may have been exposed.
- Do not commit `.dev.vars`, account IDs, or API tokens.

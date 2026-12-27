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

## Deployment hardening

- Set a strong `AUTH_TOKEN` (or `MEMORY_MCP_TOKEN`) via `wrangler secret put`.
- Prefer Cloudflare Access or an OAuth frontend for human-facing multi-user access.
- Do not commit `.dev.vars`, account IDs, or API tokens.
- Rotate tokens if they may have been exposed in logs or client configs.

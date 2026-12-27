# Contributing to memory-mcp

Thanks for helping improve this project.

## Development

1. Fork and clone the repository.
2. Install dependencies with `npm install`.
3. Copy `.dev.vars.example` to `.dev.vars` and configure an auth mode (static token and/or JWT/OAuth).
4. Run `npm run dev` for a local Worker, or `npm test` / `npm run typecheck` / `npm run lint`.

Please keep changes focused. The storage-agnostic core (`src/core`) should stay free of Cloudflare-specific imports so it remains testable and portable.

## Pull requests

- Include tests for ranking, TTL, duplicates, concurrency, or MCP tool behavior when you change those paths.
- Run `npm run check` before opening a PR.
- Use the pull request template.
- Do not commit secrets, account IDs, or personal/private context.

## Reporting issues

Use GitHub Issues with the bug or feature templates. For security-sensitive reports, follow [SECURITY.md](./SECURITY.md).

## Code of conduct

Participation is governed by the [Code of Conduct](./CODE_OF_CONDUCT.md).

# Repository Guidelines

## Project Structure & Module Organization

This is a Bun-managed Turborepo. Application code lives in `apps/`: `web/` is the Next.js frontend, and `backend/` is the Hono/Bun API. Reusable workspace packages live in `packages/`, including `auth/`, `db/` (Prisma schema and database utilities), `env/`, `config/`, and `vad/`. Keep frontend code under `apps/web/src`, API code under `apps/backend/src`, and co-locate tests in `__tests__/` directories (for example, `apps/backend/src/services/__tests__/`). Put static web assets in `apps/web/public/`.

## Build, Test, and Development Commands

Use Bun 1.3.5:

- `bun install` installs workspace dependencies.
- `bun run dev` starts the web and backend development services; use `bun run dev:web` or `bun run dev:backend` for one app.
- `bun run build` builds all Turbo tasks; `bun run check-types` runs TypeScript validation.
- `bun run test` runs all Vitest suites. To target an app, use `bun --filter web test` or `bun --filter backend test`.
- `bun run check` checks formatting and lint rules; `bun run fix` applies automatic fixes.
- `bun run db:start`, `bun run db:migrate`, and `bun run db:generate` manage the local PostgreSQL/Prisma workflow.

## Coding Style & Naming Conventions

Write TypeScript with tabs, double quotes, and `const` by default; Biome and Ultracite enforce these conventions. Prefer explicit, narrow types and `unknown` over `any`. Use `camelCase` for variables and functions, `PascalCase` for React components and types, and descriptive kebab-case filenames where the surrounding code does so. Build accessible React function components, use semantic HTML, and avoid committed debug output. Run `bun run fix` before committing.

## Testing Guidelines

Vitest is the test runner. Name tests `*.test.ts` and keep them beside the code they exercise in `__tests__/`. Cover changed behavior, error paths, and regressions; do not commit `.only` or `.skip`. The pre-commit hook runs lint-staged and the full test suite, so ensure `bun run test` passes locally.

## Commit & Pull Request Guidelines

Use concise Conventional Commit-style subjects, such as `feat: add doctor notes` or `fix: handle empty transcript`; `chore:` and `refactor:` are also established patterns. Keep each commit focused. Pull requests should explain the user-visible or architectural change, link the relevant issue when available, list validation performed, and include screenshots for web UI changes. Call out database migrations, environment-variable changes, and generated Prisma artifacts explicitly.

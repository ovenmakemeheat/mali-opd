# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Mali OPD is an **ambient clinical intelligence** tool for OPD (outpatient) consultations. It listens to doctor-patient conversations via speech-to-text, extracts clinical facts in real time, suggests differential diagnoses, and generates SOAP notes — all powered by an LLM via OpenRouter.

## Workflow

Model assignment: the top-level orchestrator session runs on **Fable** and stays thin — it plans, routes, and reviews, but does not do complex coding itself. Complex or non-trivial coding (architecture, debugging, non-mechanical implementation) is delegated to `deep-reasoner` (opus). Only genuinely mechanical work (boilerplate, tests, scaffolding, formatting) goes to `fast-executor` (sonnet). Model per agent is set in each agent's frontmatter in `.claude/agents/`. Note: this is a convention, not enforceable from this file — switch the orchestrator's model with `/model` if it drifts.

For non-trivial multi-step tasks: state the goal and key files/specs involved, delegate to the agents above as appropriate (defaulting to `deep-reasoner` for anything not purely mechanical), show a short plan before executing, then implement.

## Test-Driven Development

For pure logic and services — anything in `store/merge.ts`-style state mergers, `prompts/parse-utils.ts`, `prompts/schemas.ts`, `services/knowledge-base.ts`, and similar deterministic modules with no LLM/network/DOM dependency — TDD is mandatory:

1. Write a failing test first (`bun run test` red) that captures the behavior or bug.
2. Write the minimum code to make it pass (green).
3. Refactor with tests green throughout.

For LLM-calling code, prompt templates, UI components, and glue/orchestration code, a test is still required for new logic or bugfixes, but it may be written alongside or immediately after the implementation rather than strictly before — non-determinism and integration surface make strict red-green impractical there. Never skip the test entirely; use judgment only on ordering.

Co-locate tests in a sibling `__tests__/` folder next to the source file (e.g. `src/prompts/__tests__/builders.test.ts`), matching the existing convention. Run `bun run test` before considering any task involving logic changes complete — this also runs in the pre-commit hook.

**Always use `bun run test`, not `bun test`.** The test command is `bun run test` → `turbo test` → each app's `vitest run` (scoped to `src/**/*.test.ts`, with `vi.mock` and per-app `.env` loading). `bun test` invokes Bun's *separate native* runner, which ignores the vitest config and mocks and loads only the root env — so backend tests that transitively import `@mali-opd/env` fail env validation (`DATABASE_URL`/`BETTER_AUTH_SECRET`/`CORS_ORIGIN` undefined). This is a Bun quirk (`test` is a built-in subcommand and can't be rebound to the script), not a broken test.

## Documentation Maintenance — LLM Flows (mandatory)

`docs/flow/` is the authoritative source of truth for every LLM call path in the system (6 flows: transcription extraction, chat Q&A, SOAP generation, refine note, Whisper STT, LLM-judge eval). Each flow doc ends with a **"Files touched when this flow changes"** list — that is the canonical mapping from source file → doc.

**Rule: every edit to an LLM-flow file MUST be accompanied by an update to the matching doc(s) under `docs/flow/`.** This is non-negotiable and applies to *any* kind of change — behavior, prompt wording, schema shape, model env var, retry/parse logic, merge strategy, route contract, or error handling. A change is not complete until the doc reflects the code.

### What counts as an LLM-flow file

If a file appears in *any* "Files touched when this flow changes" list in `docs/flow/`, it is in scope. Concretely, this covers (non-exhaustive — the per-flow lists win on conflict):

- **Backend LLM core**: `apps/backend/src/services/llm.ts`, `services/llm-client.ts`, `services/knowledge-base.ts`, `services/consultation-store.ts`, `services/stt.ts`, `services/llm-judge.ts`, `services/eval-runner.ts`
- **Prompts**: everything under `apps/backend/src/prompts/` — `builders.ts`, `render.ts`, `schemas.ts`, `parse-utils.ts`, and every `templates/*.hbs`
- **Routes**: the LLM-touching route handlers in `apps/backend/src/routes/sessions.ts` (`/transcribe`, `/chat`, `/soap`, `/refine`, `/knowledge`), `routes/audio.ts` (`/transcribe-audio`), `routes/eval.ts` (`/eval/judge/:resultId`)
- **Schemas**: `apps/backend/src/schemas/index.ts` (`AIResponse`, `TranscriptionResponseSchema`, `ChatInputSchema`, `SoapInputSchema`/`SoapResponseSchema`, `RefineNote*Schema`, `KnowledgeBase*Schema`) and `apps/backend/src/eval/types.ts`
- **Frontend triggers/mergers**: `apps/web/src/store/consultation.ts` (`processTranscription`, `updateFromAI`), `store/merge.ts`, `store/settings.ts` (`llmLanguage`), `services/consultation.ts`, `services/stt.ts`, `lib/audio.ts`, and the components that fire LLM calls (`chat-drawer.tsx`, `soap-tab.tsx`, `doctor-note-tab.tsx`)
- **Env**: `packages/env/src/backend.ts` (`PUBLIC_OPENROUTER_MODEL`, `PUBLIC_STT_MODEL`, `OPENROUTER_API_KEY`) and `packages/env/src/web.ts` (`NEXT_PUBLIC_STT_PROVIDER`, `NEXT_PUBLIC_MOCK_MODE`)

### How to satisfy the rule

1. Identify which flow(s) the edited file belongs to (check each doc's "Files touched" list, or `docs/flow/README.md`).
2. Update the matching `docs/flow/NN-*.md` doc — refresh `file:line` references, the prompt construction description, LLM call parameters, response parsing, output effect, and error handling so they match the new code.
3. If the change is cross-cutting (e.g. `buildKnowledgeBaseContext`, model env var, `parseLLMJson`), also update `docs/flow/shared-infrastructure.md`.
4. If the change alters the system diagram or adds/removes a flow, update `docs/flow/README.md`.
5. If you add a *new* LLM call path (a 7th flow), create `docs/flow/07-*.md`, add it to the table in `docs/flow/README.md`, and add its source files to the list above.

**Do not skip this step, even for "small" or "obvious" changes.** Stale flow docs are worse than no docs because they actively mislead. If you are unsure which doc to touch, update `docs/flow/shared-infrastructure.md` and call it out in your commit message.

## Commands

```bash
# Development
bun run dev           # Start web (port 3001) + backend (port 8000) together
bun run dev:web       # Start only the Next.js frontend
bun run dev:backend   # Start only the Hono backend

# Build & type-check
bun run build
bun run check-types

# Code quality (run before committing)
bun x ultracite fix   # Auto-fix formatting and lint issues
bun x ultracite check # Check without fixing

# Database
bun run db:push       # Push schema to DB
bun run db:generate   # Regenerate Prisma client
bun run db:migrate    # Run migrations
bun run db:studio     # Open Prisma Studio
```

## Architecture

### Monorepo Structure

```
mali-opd/
├── apps/
│   ├── web/        # Next.js 16 frontend (port 3001) — main app
│   └── backend/    # Hono API server (port 8000) — AI + STT processing
├── packages/
│   ├── env/        # Typed env vars via @t3-oss/env — src/web.ts, src/server.ts, src/backend.ts
│   ├── auth/       # Better Auth configuration (basePath: /v1/auth)
│   ├── db/         # Prisma schema + generated client (PostgreSQL via Supabase)
│   └── config/     # Shared tooling config (Biome, TypeScript)
```

### Backend (`apps/backend`)

Hono app with OpenAPIHono, basePath `/v1`. Routes:

| Method | Path | Description |
|--------|------|-------------|
| GET | `/health` | Health check |
| GET | `/patients` | List all patients |
| GET | `/patients/:patientId` | Get patient by ID |
| POST | `/patients` | Create patient |
| PUT | `/patients/:patientId` | Update patient |
| DELETE | `/patients/:patientId` | Delete patient |
| GET | `/sessions` | List all sessions |
| POST | `/sessions` | Create consultation session |
| GET | `/sessions/:id` | Get session state |
| DELETE | `/sessions/:id` | End/delete session |
| POST | `/sessions/:id/transcribe` | Process transcript chunk through LLM |
| POST | `/sessions/:id/chat` | Chat Q&A |
| POST | `/sessions/:id/soap` | Generate SOAP note |
| POST | `/sessions/:id/refine` | AI-refine a clinical note |
| GET | `/sessions/:id/knowledge` | Get knowledge base |
| POST | `/transcribe-audio` | Whisper STT via OpenRouter |
| GET | `/eval/test-cases` | List eval test cases |
| POST | `/eval/run/:testCaseId` | Run eval for a test case |
| GET | `/eval/results` | List eval results |

Auth is handled via Better Auth at `/v1/auth/*` (mounted on the raw Hono app, not OpenAPIHono).

All AI calls go through OpenRouter via the OpenAI SDK (`openai` package) with `baseURL` pointed at `https://openrouter.ai/api/v1`. The client is configured in `services/llm-client.ts`.

Scalar API docs available at `/v1/docs`.

**Prompt architecture**: `src/prompts/` contains structured prompt builders (`builders.ts`), template rendering (`render.ts`), and response schemas (`schemas.ts`). `src/services/llm.ts` orchestrates LLM calls for transcription, chat, SOAP, and refine. `src/services/knowledge-base.ts` manages the in-memory clinical knowledge base (checklist, default items).

> **Authoritative LLM flow docs**: every LLM call path is documented under `docs/flow/` (6 flows + shared infrastructure). Editing any LLM-flow file requires updating the matching doc there — see the **"Documentation Maintenance — LLM Flows"** section above for the full rule and file list.

**Persistence**: Patients and sessions are stored in Supabase PostgreSQL via Prisma (`packages/db`). Knowledge base state is ephemeral (in-memory), rehydrated from DB on demand when a session is accessed.

### Frontend (`apps/web`)

Next.js App Router with `typedRoutes: true` and React Compiler enabled.

**URL routing**:
- `/` — Dashboard (greeting, patient list, new consultation form)
- `/patients` — Patient directory with CRUD
- `/patients/[patientId]` — Patient detail
- `/consultation` — Landing page (auto-resumes most recent session)
- `/consultation/[sessionId]` — Active consultation (4 tabs: Mali / Notes / SOAP / Knowledge Base)
- `/consultation/[sessionId]/soap` — SOAP note view
- `/consultation/[sessionId]/summary` — Post-visit summary
- `/login` — Auth page
- `/eval` — LLM evaluation dashboard (dev tool)
- `/materials` — UI component showcase (dev tool)

**State management** — Zustand stores:
- `store/consultation.ts` — session lifecycle, STT recording, AI response merging, transcript segments
- `store/settings.ts` — `uiLanguage` / `llmLanguage` (`"th"` | `"en"`), persisted
- `store/auth.ts` — authentication state

**Service layer** (`src/services/`):
- `index.ts` — unified entry point; switches between real and mock based on `NEXT_PUBLIC_MOCKUP_MODE`
- `consultation.ts` — raw HTTP calls to the Hono backend via `ApiClient`
- `stt.ts` — `startWhisperRecording` and `startHybridRecording` (browser MediaRecorder → backend Whisper)
- `mock.ts` — fully offline mock data for UI development

**Consultation layout**: `consultation-layout.tsx` is the shared shell for the active consultation view — renders the tab bar (Mali / Notes / KB / Settings), transcript panel (`MessageDrawer`), clinical panels, and chat drawer. Used by `/consultation/[sessionId]` page.

**UI flow**:
1. Dashboard → select patient → `startSession()` → creates backend session → navigates to `/consultation/:sessionId`
2. Consultation view (4 tabs: Mali / Notes / SOAP / Knowledge Base)
3. Recording toggle → STT → `processTranscription()` → LLM → `updateFromAI()` merges into store
4. Direct URL access → `restoreSession()` fetches state from backend

**STT modes** (set via `NEXT_PUBLIC_STT_PROVIDER`):
- `webspeech` — browser Web Speech API only
- `whisper` — MediaRecorder chunks → backend `/transcribe-audio`
- `hybrid` (default) — Web Speech for interim display + Whisper for accurate final text

**i18n** — `lib/i18n.ts` contains all UI strings in `th` / `en`. Access via `useSettingsStore(s => s.t)`.

### Database

Prisma with multi-file schema in `packages/db/prisma/schema/`:
- `schema.prisma` — generator + datasource config (PostgreSQL, Bun runtime, ESM)
- `auth.prisma` — Better Auth tables (user, session, account, verification)
- `consultation.prisma` — `Patient` (→ `patient` table), `ConsultationSession` (→ `consultation_session` table) with JSON columns for evidences/symptoms/differentials/etc.

### Environment Variables

**Frontend** (`apps/web/.env`):
```
NEXT_PUBLIC_API_URL=http://localhost:8000/v1
NEXT_PUBLIC_SERVER_URL=http://localhost:3000
NEXT_PUBLIC_WS_URL=ws://localhost:8000
NEXT_PUBLIC_MOCKUP_MODE=false          # "true" for offline dev (no backend needed)
NEXT_PUBLIC_STT_PROVIDER=hybrid        # webspeech | whisper | hybrid
```

**Backend** (`apps/backend/.env`):
```
OPENROUTER_API_KEY=...                 # Required for LLM + Whisper
PUBLIC_OPENROUTER_MODEL=google/gemini-2.5-flash-lite
PUBLIC_STT_MODEL=openai/whisper-large-v3-turbo
PORT=8000
CORS_ORIGIN=http://localhost:3001
DATABASE_URL=postgresql://...          # Supabase pooler (pgbouncer)
DIRECT_URL=postgresql://...            # Supabase direct connection
BETTER_AUTH_SECRET=...                 # 32+ char random secret
```

### Key Patterns

- **Mock mode**: Set `NEXT_PUBLIC_MOCKUP_MODE=true` to run the frontend with no backend. All service calls go to `services/mock.ts`.
- **AI response merging**: `updateFromAI()` in the consultation store merges evidences, symptoms, and checklist items by ID/name — it does not replace arrays wholesale.
- **Typed routes**: Next.js `typedRoutes: true` means dynamic route strings like `` `/consultation/${id}` `` need `import type { Route } from "next"` with an `as Route` cast.
- **Auth client**: `createAuthClient` in `lib/auth.ts` uses `baseURL` (backend origin without `/v1`) and `basePath: "/v1/auth"`.
- **Packages import path**: Use `@mali-opd/env/web` or `@mali-opd/env/backend` — not the package root.
- **No barrel files**: Import directly from specific modules, not re-export indexes.
- **`apps/web/src/app/backup/`**: Legacy backup pages — do not modify or use as reference.
- **Eval system**: `apps/backend/src/eval/` contains test case fixtures (JSON) and types. `services/eval-runner.ts` + `services/eval-scoring.ts` + `services/llm-judge.ts` run LLM evaluation pipelines. Frontend at `/eval` visualizes results. Test cases define multi-step transcript scenarios with expected symptoms, differentials, and facts.
- **`apps/backend/api/index.js`**: Compiled bundle for Vercel deployment — never edit or lint-fix directly.
- **Pre-commit hook**: Husky + lint-staged runs `ultracite fix` on staged files automatically.
- **All consultation-store functions are async** (Prisma-backed, return Promises).

---

# Ultracite Code Standards

This project uses **Ultracite** (Biome-based) for formatting and linting. Run `bun x ultracite fix` before committing. Indent style is **tabs** (not spaces). Double quotes for strings.

## Key Rules

- `const` by default, `let` when needed, never `var`
- Arrow functions for callbacks; `for...of` over `.forEach()`
- Optional chaining (`?.`) and nullish coalescing (`??`)
- Template literals over string concatenation
- `unknown` over `any`; leverage type narrowing over assertions
- `async/await` over promise chains; always `await` in async functions
- React: function components, hooks at top level, proper `key` props, semantic HTML
- Next.js: use `<Image>`, App Router metadata API, Server Components for data fetching
- React 19+: use ref as a prop instead of `React.forwardRef`
- No `console.log`/`debugger`/`alert` in production code
- Throw `Error` objects, not strings

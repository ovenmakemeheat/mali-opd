# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Mali OPD is an **ambient clinical intelligence** tool for OPD (outpatient) consultations. It listens to doctor-patient conversations via speech-to-text, extracts clinical facts in real time, suggests differential diagnoses, and generates SOAP notes — all powered by an LLM via OpenRouter.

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
│   ├── env/        # Typed env vars via @t3-oss/env — src/web.ts and src/backend.ts
│   ├── auth/       # Better Auth configuration
│   ├── db/         # Prisma schema + generated client (PostgreSQL)
│   └── config/     # Shared tooling config
```

### Backend (`apps/backend`)

Hono app with OpenAPIHono. Routes under `/v1/`:
- `GET /health` — health check
- `GET/POST /patients` — patient CRUD
- `POST /sessions` — create consultation session
- `GET /sessions/:id` — get session state
- `POST /sessions/:id/transcribe` — process transcript chunk through LLM
- `POST /sessions/:id/soap` — generate SOAP note
- `POST /sessions/:id/chat` — chat Q&A
- `POST /transcribe-audio` — Whisper STT via OpenRouter

All AI calls go through OpenRouter (not OpenAI SDK directly — uses raw `fetch`).

Swagger UI available at `/v1/docs`.

### Frontend (`apps/web`)

Next.js App Router. The entire UI is a single-page consultation flow:

**State management** — Zustand stores:
- `store/consultation.ts` — session lifecycle, STT recording, AI response merging, transcript segments
- `store/settings.ts` — `uiLanguage` / `llmLanguage` (`"th"` | `"en"`), persisted

**Service layer** (`src/services/`):
- `index.ts` — unified entry point; switches between real and mock based on `NEXT_PUBLIC_MOCKUP_MODE`
- `consultation.ts` — raw HTTP calls to the Hono backend via `ApiClient`
- `stt.ts` — `startWhisperRecording` and `startHybridRecording` (browser MediaRecorder → backend Whisper)
- `mock.ts` — fully offline mock data for UI development

**UI flow**:
1. Patient select screen → `startSession()` → creates backend session
2. Consultation view (4 tabs: Mali / Notes / SOAP / Knowledge Base)
3. Recording toggle → STT → `processTranscription()` → LLM → `updateFromAI()` merges into store

**STT modes** (set via `NEXT_PUBLIC_STT_PROVIDER`):
- `webspeech` — browser Web Speech API only
- `whisper` — MediaRecorder chunks → backend `/transcribe-audio`
- `hybrid` (default) — Web Speech for interim display + Whisper for accurate final text

**i18n** — `lib/i18n.ts` contains all UI strings in `th` / `en`. Access via `useSettingsStore(s => s.t)`.

### Environment Variables

**Frontend** (`apps/web/.env.local`):
```
NEXT_PUBLIC_API_URL=http://localhost:8000/v1
NEXT_PUBLIC_SERVER_URL=http://localhost:3000
NEXT_PUBLIC_WS_URL=ws://localhost:8000/api/ws
NEXT_PUBLIC_MOCKUP_MODE=false          # "true" for offline dev (no backend needed)
NEXT_PUBLIC_STT_PROVIDER=hybrid        # webspeech | whisper | hybrid
```

**Backend** (`.env` in root or `apps/backend`):
```
OPENROUTER_API_KEY=...                 # Required for LLM + Whisper
PUBLIC_OPENROUTER_MODEL=google/gemini-2.5-flash-lite
PUBLIC_STT_MODEL=openai/whisper-large-v3
PORT=8000
CORS_ORIGIN=*
```

See `.env.example` at the root for the full reference.

### Key Patterns

- **Mock mode**: Set `NEXT_PUBLIC_MOCKUP_MODE=true` to run the frontend with no backend. All service calls go to `services/mock.ts`.
- **AI response merging**: `updateFromAI()` in the consultation store merges evidences, symptoms, and checklist items by ID/name — it does not replace arrays wholesale.
- **Packages import path**: Use `@mali-opd/env/web` or `@mali-opd/env/backend` — not the package root.
- **No barrel files**: Import directly from specific modules, not re-export indexes.
- **`apps/web/src/app/backup/`**: Legacy backup pages — do not modify or use as reference.
- **`apps/backend/api/index.js`**: Compiled bundle for Vercel deployment — never edit or lint-fix directly.
- **Pre-commit hook**: Husky + lint-staged runs `ultracite fix` on staged files automatically.

---

# Ultracite Code Standards

This project uses **Ultracite**, a zero-config preset that enforces strict code quality standards through automated formatting and linting.

## Quick Reference

- **Format code**: `bun x ultracite fix`
- **Check for issues**: `bun x ultracite check`
- **Diagnose setup**: `bun x ultracite doctor`

Biome (the underlying engine) provides robust linting and formatting. Most issues are automatically fixable.

---

## Core Principles

Write code that is **accessible, performant, type-safe, and maintainable**. Focus on clarity and explicit intent over brevity.

### Type Safety & Explicitness

- Use explicit types for function parameters and return values when they enhance clarity
- Prefer `unknown` over `any` when the type is genuinely unknown
- Use const assertions (`as const`) for immutable values and literal types
- Leverage TypeScript's type narrowing instead of type assertions
- Use meaningful variable names instead of magic numbers - extract constants with descriptive names

### Modern JavaScript/TypeScript

- Use arrow functions for callbacks and short functions
- Prefer `for...of` loops over `.forEach()` and indexed `for` loops
- Use optional chaining (`?.`) and nullish coalescing (`??`) for safer property access
- Prefer template literals over string concatenation
- Use destructuring for object and array assignments
- Use `const` by default, `let` only when reassignment is needed, never `var`

### Async & Promises

- Always `await` promises in async functions - don't forget to use the return value
- Use `async/await` syntax instead of promise chains for better readability
- Handle errors appropriately in async code with try-catch blocks
- Don't use async functions as Promise executors

### React & JSX

- Use function components over class components
- Call hooks at the top level only, never conditionally
- Specify all dependencies in hook dependency arrays correctly
- Use the `key` prop for elements in iterables (prefer unique IDs over array indices)
- Nest children between opening and closing tags instead of passing as props
- Don't define components inside other components
- Use semantic HTML and ARIA attributes for accessibility:
  - Provide meaningful alt text for images
  - Use proper heading hierarchy
  - Add labels for form inputs
  - Include keyboard event handlers alongside mouse events
  - Use semantic elements (`<button>`, `<nav>`, etc.) instead of divs with roles

### Error Handling & Debugging

- Remove `console.log`, `debugger`, and `alert` statements from production code
- Throw `Error` objects with descriptive messages, not strings or other values
- Use `try-catch` blocks meaningfully - don't catch errors just to rethrow them
- Prefer early returns over nested conditionals for error cases

### Code Organization

- Keep functions focused and under reasonable cognitive complexity limits
- Extract complex conditions into well-named boolean variables
- Use early returns to reduce nesting
- Prefer simple conditionals over nested ternary operators
- Group related code together and separate concerns

### Security

- Add `rel="noopener"` when using `target="_blank"` on links
- Avoid `dangerouslySetInnerHTML` unless absolutely necessary
- Don't use `eval()` or assign directly to `document.cookie`
- Validate and sanitize user input

### Performance

- Avoid spread syntax in accumulators within loops
- Use top-level regex literals instead of creating them in loops
- Prefer specific imports over namespace imports
- Avoid barrel files (index files that re-export everything)
- Use proper image components (e.g., Next.js `<Image>`) over `<img>` tags

### Framework-Specific Guidance

**Next.js:**

- Use Next.js `<Image>` component for images
- Use `next/head` or App Router metadata API for head elements
- Use Server Components for async data fetching instead of async Client Components

**React 19+:**

- Use ref as a prop instead of `React.forwardRef`

**Solid/Svelte/Vue/Qwik:**

- Use `class` and `for` attributes (not `className` or `htmlFor`)

---

## Testing

- Write assertions inside `it()` or `test()` blocks
- Avoid done callbacks in async tests - use async/await instead
- Don't use `.only` or `.skip` in committed code
- Keep test suites reasonably flat - avoid excessive `describe` nesting

## When Biome Can't Help

Biome's linter will catch most issues automatically. Focus your attention on:

1. **Business logic correctness** - Biome can't validate your algorithms
2. **Meaningful naming** - Use descriptive names for functions, variables, and types
3. **Architecture decisions** - Component structure, data flow, and API design
4. **Edge cases** - Handle boundary conditions and error states
5. **User experience** - Accessibility, performance, and usability considerations
6. **Documentation** - Add comments for complex logic, but prefer self-documenting code

---

Most formatting and common issues are automatically fixed by Biome. Run `bun x ultracite fix` before committing to ensure compliance.

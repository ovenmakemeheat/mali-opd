# Mali OPD

Mali OPD is a self-hosted outpatient consultation workspace. It combines patient
and visit records with live transcription and AI-assisted consultation notes.
The web client is built with Next.js; a Hono API on Bun handles authentication,
consultation state, persistence, and inference requests.

AI output is a draft for clinician review. It is not a diagnosis or treatment
instruction. Use synthetic data for development and evaluation.

## What it does

- Organizes patient records and consultation sessions.
- Captures speech with browser Web Speech or sends audio to the backend for
  hosted transcription.
- Tracks transcript evidence, symptoms, clinical facts, questions, and
  differentials during a consultation.
- Helps prepare and refine consultation notes, including SOAP-style notes.
- Persists patient and session state in PostgreSQL so sessions can reopen after
  an application restart.

## Architecture

```mermaid
flowchart LR
    Clinician --> Web[Next.js web app]
    Web -->|REST and WebSocket| API[Hono API on Bun]
    API --> DB[(PostgreSQL)]
    API -->|chat and hosted transcription| AI[OpenRouter]
    Web -->|optional browser speech| Speech[Web Speech API]
```

| Path | Role |
| --- | --- |
| `apps/web` | Next.js consultation, patient, sign-in, and evaluation pages |
| `apps/backend` | Hono API, auth routes, consultation services, and OpenAPI docs |
| `packages/db` | Prisma schema, migrations, and PostgreSQL client |
| `packages/auth`, `packages/env`, `packages/vad`, `packages/config` | Shared auth, environment validation, voice activity detection, and tooling |
| `deploy` | K3s base, production, platform, and optional manifests |
| `analytics` | Synthetic event contract, Hive-backed Iceberg lake manifests, dbt models, and related tooling |
| `docs` | Architecture, evaluation, operations, and implementation guides |

OpenRouter is the default backend inference route. The current default chat
model is `google/gemini-2.5-flash-lite`; hosted transcription uses
`openai/whisper-large-v3-turbo`. Browser speech is available as a transcription
option. Local inference experiments are optional and are not part of the
default deployment.

## Local development

### Requirements

- Bun 1.3.5
- Docker with Docker Compose
- An OpenRouter API key for AI extraction, chat, and hosted audio transcription

### Setup

Install dependencies and create local environment files:

```sh
bun install
cp packages/db/.env.example packages/db/.env
cp apps/backend/.env.example apps/backend/.env
cp apps/web/.env.example apps/web/.env
```

Generate an auth secret and put it in `apps/backend/.env`:

```sh
openssl rand -base64 32
```

Set `OPENROUTER_API_KEY` in `apps/backend/.env` to enable AI features. Keep the
key on the backend; never add it to a `NEXT_PUBLIC_*` variable or commit an
`.env` file. The database and backend examples use matching local-only
PostgreSQL credentials. Change both files together if you choose a different
local password.

Start PostgreSQL, create the Prisma client, and apply development migrations:

```sh
bun run db:start
bun run db:generate
bun run db:migrate
```

Start the web and API apps:

```sh
bun run dev
```

Open the web app at [http://localhost:3001](http://localhost:3001). The API
runs at [http://localhost:8000](http://localhost:8000); its health endpoint is
`/v1/health` and its interactive API reference is `/v1/docs`.

Stop the local database container when you are finished:

```sh
bun run db:stop
```

### Speech configuration

Set `NEXT_PUBLIC_STT_PROVIDER` in `apps/web/.env`:

| Value | Behavior |
| --- | --- |
| `hybrid` | Browser speech for quick interim text plus backend transcription for the final text |
| `webspeech` | Browser Web Speech API only |
| `whisper` | Backend audio transcription through the configured hosted endpoint |

The web example uses `hybrid`. For remote microphone access, serve the app over
trusted HTTPS; browsers restrict microphone access on insecure origins.

## Common commands

| Command | Purpose |
| --- | --- |
| `bun run dev` | Start web and backend development servers |
| `bun run dev:web` | Start only the web app |
| `bun run dev:backend` | Start only the API |
| `bun run build` | Build workspace packages and apps |
| `bun run check-types` | Check TypeScript types across the workspace |
| `bun run check` | Check formatting and lint rules |
| `bun run fix` | Apply formatting and lint fixes |
| `bun run test` | Run workspace Vitest suites |
| `bun run db:generate` | Generate the Prisma client |
| `bun run db:migrate` | Create and apply a development migration |
| `bun run db:migrate:deploy` | Apply existing migrations in deployment |
| `bun run db:studio` | Open Prisma Studio for the configured database |

## Self-hosted deployment

The production deployment uses Kubernetes manifests under `deploy/`, with
PostgreSQL persistence and OpenRouter configured as the default inference
provider. Secrets such as `OPENROUTER_API_KEY`, database passwords, auth
secrets, and TLS keys are provisioned outside Git.

- [Self-hosted implementation plan](docs/self-hosted-implementation-plan.md)
- [Recovery runbook](docs/recovery-runbook.md)
- [AI gateway, telemetry and model comparison](docs/ai-platform.md)
- [Evaluation runbook](docs/evaluation-runbook.md)
- [Observability runbook](docs/observability-runbook.md)
- [Analytics deployment notes](deploy/optional/analytics/README.md)
- [Hive and RustFS analytics lake runbook](deploy/optional/analytics/downstream/README.md)
- [Platform and release setup](deploy/platform/README.md)

Analytics and local-model manifests are optional and excluded from the default
production apply path. Review the implementation plan before enabling them.

## Data and secrets

Patient records and consultation sessions are stored in PostgreSQL. Configure
database access, ingress, backups, and retention for the environment where the
app runs. Keep API keys, auth secrets, TLS material, and backup identities out
of source control. The local RustFS recovery target is on the same CachyOS host
as the app, so it does not protect against host loss.

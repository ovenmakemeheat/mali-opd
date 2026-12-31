# Mali OPD

**A self-hosted outpatient consultation workspace with a working AI gateway and telemetry lab.**

Mali OPD turns a live conversation into a transcript, tracks evidence for symptoms and clinical facts, and drafts a SOAP note for clinician review. Save a visit in PostgreSQL and reopen it later with its transcript and notes.

[Run locally](#local-development) · [Explore the AI platform](#ai-platform-lab) · [Review benchmark evidence](docs/ai-platform.md) · [Deploy and operate](#self-hosted-deployment)

> Use synthetic data for development and evaluation. AI-generated notes require clinician review. The default configuration sends inference requests and hosted transcription audio to OpenRouter.

## Architecture

The web app and API run independently of the optional lab. By default, the API calls OpenRouter directly. Configure the gateway to trace chat requests or compare models on synthetic fixtures.

```mermaid
flowchart LR
    Web["Next.js consultation workspace"] -->|REST and WebSocket| API["Hono API · Bun"]
    Web -->|Browser speech| Speech["Web Speech API"]
    API --> DB[(PostgreSQL)]
    API -->|Default inference and hosted audio| OR[OpenRouter]
    API -. Optional chat route .-> GW[AI gateway]
    Eval[Evaluation runner] --> GW
    GW --> OR
    GW -->|Traces| OT[OpenTelemetry]
    OT --> Tempo
    OT --> Langfuse
    GW -->|Logs| Loki
    Prometheus -->|Scrape| GW
    Grafana --> Prometheus
    Grafana --> Tempo
    Grafana --> Loki
    Eval --> MLflow
```

## AI platform lab

Follow a single request from the [gateway](apps/backend/src/gateway) to a provider attempt, then use its trace ID to connect a Loki log, a Tempo trace and a Langfuse generation. The lab exports operational metadata and excludes raw prompts and responses.

| Engineering question | Where to look |
| --- | --- |
| Why did a request slow down? | [Grafana dashboard](deploy/optional/ai-platform/gateway.json) for latency, retries, tokens and cost, then Tempo for individual attempts |
| Did a model change break a fixture? | [Paired evaluation](scripts/ai-comparison.py) for MLflow scores and the [Forgejo release gate](scripts/ai-gate.py) for missing, stale or failing evidence |
| Has the language mix changed? | [Gateway monitor](apps/backend/src/gateway/monitor.ts) for Thai-script share by workload and [Prometheus rules](deploy/optional/ai-platform/alerts.yml) for alerts |
| What happens if a candidate returns malformed JSON? | [Gateway tests](apps/backend/src/gateway/__tests__/gateway.test.ts) for synthetic routing and rollback that survives restarts |

### Model comparison

In the December 31, 2026 replay, both models correctly identified the language of four English transcripts and one Thai transcript. The candidate was faster in this run and cost **3.9×** as much. The baseline remains the default.

| OpenRouter model | Correct | Mean gateway latency | Total reported cost |
| --- | ---: | ---: | ---: |
| Gemini 2.5 Flash Lite · baseline | 5/5 | 2.152 s | $0.0000379 |
| Gemini 3.5 Flash Lite · candidate | 5/5 | 1.086 s | $0.0001482 |

This small sample measures language identification only. See the [AI lab runbook](docs/ai-platform.md) for setup and reproduction, the [recorded scores](docs/ai-evidence.json) for the exact run, and the [extraction evaluation guide](docs/evaluation-runbook.md) for clinical-state scoring.

## Repository map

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

### 1. Install dependencies

Install dependencies and create local environment files:

```sh
bun install
cp packages/db/.env.example packages/db/.env
cp apps/backend/.env.example apps/backend/.env
cp apps/web/.env.example apps/web/.env
```

### 2. Configure the backend

Generate a secret and replace the `BETTER_AUTH_SECRET` placeholder in `apps/backend/.env` with the output.

```sh
openssl rand -base64 32
```

Set `OPENROUTER_API_KEY` in `apps/backend/.env` to enable AI features. Keep the
key on the backend; never add it to a `NEXT_PUBLIC_*` variable or commit an
`.env` file. The database and backend examples use matching local-only
PostgreSQL credentials. Change both files together if you choose a different
local password.

### 3. Start the application

Start PostgreSQL, generate the Prisma client and apply the checked-in migrations.

```sh
bun run db:start
bun run db:generate
bun run db:migrate:deploy
bun run dev
```

Open the web app at [http://localhost:3001](http://localhost:3001). The API
exposes a [health check](http://localhost:8000/v1/health) and [interactive API reference](http://localhost:8000/v1/docs).

For a first visit, create a synthetic patient, start a consultation and say “I have had a cough for two days.” Review the transcript, save a draft note and reopen the visit from the patient record.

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

# Level 3 — Component — MALI OPD API Application

> **Diagram type**: Component
> **Scope**: The internal components of the API Application that authenticate requests, orchestrate consultation state, build prompts, invoke models, persist data, and evaluate the clinical AI pipeline.
> **Audience**: Backend developers, AI engineers, clinical-evaluation developers, and technical reviewers.

## Overview

The MALI OPD API is a modular monolith running as one Hono/Bun process. HTTP routes and Better Auth middleware delegate patient and consultation work to the consultation orchestrator. That orchestrator coordinates PostgreSQL persistence, a per-session in-memory Knowledge Base, prompt construction, LLM processing, and serialized transcript ingestion.

The Knowledge Base is a runtime `Map<string, KnowledgeBase>` containing transcript entries, evidence, symptoms, clinical facts, differential diagnoses, and checklist state. Prompt builders materialize it into a five-section text context and inject it into cached Handlebars templates. Zod schemas and parsing helpers validate model responses before the orchestrator merges them back into the Knowledge Base and PostgreSQL.

The evaluation harness is part of the same API process but remains isolated from clinical persistence. It loads versioned JSON fixtures, reuses production extraction and Knowledge Base functions directly, computes deterministic quality metrics, optionally invokes an LLM judge, and retains results in memory.

## Diagram

```mermaid
C4Component
    title Component diagram for MALI OPD API Application

    Container(web, "Web Application", "Next.js 16, React 19, TypeScript", "Sends clinical, audio, authentication, and evaluation requests.")
    ContainerDb(db, "Operational Database", "PostgreSQL, Prisma 7", "Stores Better Auth, patient, consultation, transcript, clinical-state, and note records.")
    System_Ext(openrouter, "OpenRouter API", "Provides hosted chat completions and Whisper-compatible speech-to-text.")

    Container_Boundary(api, "API Application") {
        Component(routes, "HTTP Routing and Authentication", "Hono, Zod/OpenAPI, Better Auth", "Validates requests, resolves authenticated users, publishes OpenAPI routes, and dispatches clinical or evaluation operations.")
        Component(orchestrator, "Consultation Orchestrator", "TypeScript, Prisma client, per-session Promise queue", "Coordinates patient/session operations, transcript ingestion, persistence, Knowledge Base updates, and AI workflows.")
        ComponentDb(kb, "Session Knowledge Base", "In-memory TypeScript Map", "Maintains accumulated transcript evidence and structured clinical context for each session.")
        Component(prompts, "Prompt and Response Contract Pipeline", "Handlebars .hbs, TypeScript builders, Zod schemas", "Builds prompts from patient and Knowledge Base context and validates or repairs structured responses.")
        Component(llm, "LLM Processing Gateway", "OpenAI SDK, OpenRouter, TypeScript", "Runs clinical extraction, chat, SOAP, transcript refinement, note refinement, and LLM-judge completions.")
        Component(stt, "Speech-to-Text Gateway", "Fetch API, OpenRouter Whisper", "Encodes uploaded WAV bytes and submits Thai speech-to-text requests.")
        Component(eval, "Evaluation Harness", "TypeScript, deterministic metrics, LLM-as-judge", "Replays clinical fixtures through production extraction, scores outcomes, and coordinates qualitative judging.")
        ComponentDb(eval_state, "Evaluation Fixtures and Results", "Versioned JSON files, in-memory Maps", "Provides test cases and holds ephemeral evaluation Knowledge Bases and scored results.")
    }

    Rel(web, routes, "Submits authentication, clinical, audio, and evaluation requests to", "HTTPS/JSON or multipart/form-data with cookies")
    Rel(routes, db, "Validates authentication sessions against", "Better Auth via Prisma")
    Rel(routes, orchestrator, "Dispatches patient, session, transcript, chat, SOAP, and note operations to", "In-process TypeScript calls")
    Rel(routes, stt, "Dispatches uploaded audio for transcription to", "In-process File object")
    Rel(routes, eval, "Dispatches dry-run, fixture, scoring, and judge operations to", "In-process TypeScript calls")
    Rel(orchestrator, db, "Persists and reloads patient and consultation state in", "PostgreSQL wire protocol via Prisma")
    Rel(orchestrator, kb, "Initializes, rehydrates, merges, and removes session clinical context in", "In-process TypeScript calls")
    Rel(orchestrator, llm, "Requests extraction, chat, SOAP, and refinement completions from", "In-process async calls")
    Rel(llm, prompts, "Builds prompts and validates structured model responses through", "In-process TypeScript calls")
    Rel(prompts, kb, "Builds five-section prompt context from", "In-process TypeScript calls")
    Rel(llm, openrouter, "Submits clinical prompts for model processing to", "HTTPS/JSON, OpenAI-compatible API")
    Rel(openrouter, llm, "Returns generated text or structured clinical data to", "HTTPS/JSON")
    Rel(stt, openrouter, "Submits base64-encoded WAV audio for transcription to", "HTTPS/JSON, Whisper endpoint")
    Rel(eval, eval_state, "Loads fixtures and stores ephemeral results in", "Filesystem reads and in-memory Map operations")
    Rel(eval, kb, "Reuses Knowledge Base initialization, context, and merge behavior from", "In-process TypeScript API")
    Rel(eval, llm, "Replays production extraction and requests qualitative judging through", "In-process async calls")
```

## Legend

- **Container**: a separately deployable neighboring application or data store.
- **Component**: a logical grouping of code inside the API Application container.
- **ComponentDb**: state managed inside the API component boundary; it is not independently deployed.
- **External system**: a hosted service outside the MALI OPD boundary.
- **AI** means artificial intelligence; **API** means application programming interface; **HTTP** means Hypertext Transfer Protocol; **HTTPS** means HTTP Secure; **SDK** means software development kit; **LLM** means large language model; **STT** means speech-to-text; **SOAP** means Subjective, Objective, Assessment, Plan; **OPD** means outpatient department; **JSON** means JavaScript Object Notation; **WAV** means Waveform Audio File Format.
- No custom colors, icons, dashed relationships, or special border semantics are used.

## Elements

| Element | Type | Technology | Responsibility |
|---|---|---|---|
| Web Application | Container | Next.js 16, React 19, TypeScript | Sends authenticated clinical, audio, and evaluation requests. |
| Operational Database | ContainerDb | PostgreSQL, Prisma 7 | Durably stores authentication, patient, consultation, transcript, clinical-state, and note records. |
| OpenRouter API | External system | OpenAI-compatible chat API and Whisper endpoint | Executes hosted LLM and speech-to-text models. |
| HTTP Routing and Authentication | Component | Hono, Zod/OpenAPI, Better Auth | Validates requests, resolves users from cookies, exposes API documentation, and dispatches work. |
| Consultation Orchestrator | Component | TypeScript, Prisma client, per-session Promise queue | Coordinates persistence, Knowledge Base lifecycle, transcript processing, and clinical AI workflows. |
| Session Knowledge Base | ComponentDb | `Map<string, KnowledgeBase>` in Bun memory | Stores transcript entries, evidence, symptoms, facts, differentials, and checklist state for active sessions. |
| Prompt and Response Contract Pipeline | Component | Handlebars `.hbs`, cached TypeScript renderers, Zod schemas and parse utilities | Injects language, patient, evidence, and Knowledge Base context into prompts and validates model output. |
| LLM Processing Gateway | Component | OpenAI SDK, OpenRouter, TypeScript | Executes extraction, chat, SOAP, refinement, and LLM-judge completions. |
| Speech-to-Text Gateway | Component | Fetch API, base64 WAV, OpenRouter Whisper | Converts uploaded audio bytes into OpenRouter transcription requests. |
| Evaluation Harness | Component | TypeScript runner, deterministic scoring, LLM-as-judge | Replays fixtures through production logic and produces quantitative and qualitative evaluation results. |
| Evaluation Fixtures and Results | ComponentDb | JSON fixture files, `Map<string, EvalResult>` and isolated evaluation maps | Provides versioned clinical scenarios and holds ephemeral test state and results. |

## Key relationships

| From | To | Intent | Protocol / Technology |
|---|---|---|---|
| Web Application | HTTP Routing and Authentication | Submits authentication, clinical, audio, and evaluation requests to | HTTPS/JSON or multipart/form-data; cookies |
| HTTP Routing and Authentication | Operational Database | Validates authentication sessions against | Better Auth via Prisma |
| HTTP Routing and Authentication | Consultation Orchestrator | Dispatches patient, session, transcript, chat, SOAP, and note operations to | In-process TypeScript calls |
| HTTP Routing and Authentication | Speech-to-Text Gateway | Dispatches uploaded audio for transcription to | In-process File object |
| HTTP Routing and Authentication | Evaluation Harness | Dispatches dry-run, fixture, scoring, and judge operations to | In-process TypeScript calls |
| Consultation Orchestrator | Operational Database | Persists and reloads patient and consultation state in | PostgreSQL wire protocol via Prisma |
| Consultation Orchestrator | Session Knowledge Base | Initializes, rehydrates, and merges session context in | In-process TypeScript calls |
| Consultation Orchestrator | LLM Processing Gateway | Requests extraction, chat, SOAP, and refinement completions from | In-process async calls |
| LLM Processing Gateway | Prompt and Response Contract Pipeline | Builds prompts and validates structured responses through | In-process TypeScript calls |
| Prompt and Response Contract Pipeline | Session Knowledge Base | Builds accumulated five-section prompt context from | In-process TypeScript calls |
| LLM Processing Gateway | OpenRouter API | Submits clinical prompts for model processing to | HTTPS/JSON; OpenAI-compatible API |
| OpenRouter API | LLM Processing Gateway | Returns generated text or structured clinical data to | HTTPS/JSON |
| Speech-to-Text Gateway | OpenRouter API | Submits base64-encoded WAV audio for transcription to | HTTPS/JSON; Whisper endpoint |
| Evaluation Harness | Evaluation Fixtures and Results | Loads scenarios and stores ephemeral outcomes in | Filesystem reads and in-memory Map operations |
| Evaluation Harness | Session Knowledge Base | Reuses session initialization, context construction, and merge behavior from | In-process TypeScript API |
| Evaluation Harness | LLM Processing Gateway | Replays production extraction and requests qualitative judging through | In-process async calls |

## Notable architectural decisions

- The API remains a modular monolith. These components are logical code boundaries inside one Bun process, not independently deployable services.
- The Session Knowledge Base is optimized for repeated prompt construction during an active consultation. `ensureKnowledgeBase()` rehydrates it from the persisted `ConsultationState` after a cache miss or process restart.
- `buildKnowledgeBaseContext()` recomputes a five-section prompt context containing prior transcript history, symptoms, clinical facts, differential diagnoses, and checklist status. The current implementation has no truncation, recency window, cache, or token budget.
- Knowledge Base merges preserve continuity: symptoms merge by name, clinical facts prefer equal-or-higher confidence, differentials replace only when a non-empty set arrives, and checklist updates apply to existing IDs.
- Handlebars templates are loaded synchronously from `.hbs` files, compiled with `noEscape: true`, and cached by template name. TypeScript builders inject patient, language, evidence, transcript, Knowledge Base, and evaluation data.
- Zod schemas define extraction, SOAP, and judge response contracts. Transcription parsing can repair fenced or truncated JSON and retry up to two times; SOAP and judge parsing currently use stricter raw `JSON.parse` behavior.
- The consultation orchestrator serializes transcription processing per session with a Promise queue, protecting the Knowledge Base and PostgreSQL read-modify-write sequence from overlapping audio chunks.
- The evaluation harness calls production extraction and Knowledge Base functions directly rather than going through clinical HTTP routes or PostgreSQL. Deterministic recall, precision, ranking, completion, parse-success, and hallucination metrics are combined with an optional LLM judge.
- Evaluation fixtures are version-controlled JSON files and evaluation results are in memory. The currently mounted `/v1/eval/*` routes are public and are not gated by `NODE_ENV`, despite older design documentation suggesting otherwise.
- Chat-style model calls share one OpenAI SDK client configured for OpenRouter. Speech-to-text deliberately uses a separate direct `fetch` path to the OpenRouter audio endpoint.

## Assumptions

- OpenRouter remains the only hosted model provider. Model names are runtime configuration, currently defaulting to a Gemini-family chat model and Whisper Large V3 Turbo for speech-to-text.
- The Session Knowledge Base and evaluation state are ephemeral process memory. PostgreSQL is the durable source for clinical sessions, while evaluation runs are lost on restart.
- The evaluation harness is developer tooling even though its routes are present in the deployed API and currently public.
- Component boundaries follow modules and runtime responsibilities in the current source tree; they do not imply separate deployment or scaling units.

## Links to other levels

- ↑ [Container diagram](./02-container.md) — API Application within the complete MALI OPD runtime.
- ↔ [Web Application components](./03-component-web-application.md) — browser components that call this API.
- See also: [Shared LLM infrastructure](../flow/shared-infrastructure.md).
- See also: [LLM evaluation design](../llm_eval_design.md).
- See also: [LLM judge flow](../flow/06-llm-judge-eval.md).

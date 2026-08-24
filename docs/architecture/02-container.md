# Level 2 — Container — MALI OPD

> **Diagram type**: Container
> **Scope**: The independently deployable applications and data store that make up the current MALI OPD system.
> **Audience**: Developers, operators, and architects.

## Overview

MALI OPD is implemented as a small TypeScript monorepo with two application containers and one PostgreSQL data store. The Next.js web application provides the doctor-facing experience and performs optional browser-local voice activity detection with Silero VAD through ONNX Runtime Web. The Hono API running on Bun owns authentication integration, patient and consultation-session operations, AI orchestration, speech-to-text proxying, and evaluation routes. PostgreSQL stores durable user, patient, consultation, transcript, clinical-state, and doctor-note data through Prisma.

The API also maintains an in-process `Map<sessionId, KnowledgeBase>` for accumulated clinical context. That map is an internal runtime component of the API, not an independently deployable container, and is rehydrated from persisted consultation state when necessary.

Within the API, Handlebars templates assemble prompts from patient and Knowledge Base context, Zod schemas validate structured model responses, and an evaluation harness replays versioned clinical fixtures against the same production extraction and Knowledge Base functions. These are expanded in the Level 3 component views.

## Diagram

```mermaid
C4Container
    title Container diagram for MALI OPD

    Person(doctor, "Doctor", "Conducts outpatient consultations and reviews or edits AI-assisted clinical outputs.")

    System_Boundary(mali_opd, "MALI OPD") {
        Container(web, "Web Application", "Next.js 16, React 19, Zustand, Silero VAD, ONNX Runtime Web", "Provides the doctor-facing consultation, browser-local speech segmentation, patient, notes, authentication, and evaluation interfaces.")
        Container(api, "API Application", "Bun, Hono, Better Auth, Handlebars, Zod/OpenAPI, OpenAI SDK", "Provides authenticated patient and session APIs, Knowledge Base and prompt orchestration, speech-to-text proxying, API documentation, and public evaluation routes.")
        ContainerDb(db, "Operational Database", "PostgreSQL 18 locally, Prisma 7", "Stores Better Auth records, patients, consultation sessions, transcript segments, clinical JSON state, and doctor notes.")
    }

    System_Ext(openrouter, "OpenRouter API", "Hosted HTTPS API providing chat completions and Whisper-compatible speech-to-text.")
    System_Ext(browser_speech, "Browser Speech Services", "Browser-provided Web Speech API used for interim speech recognition when configured.")

    Rel(doctor, web, "Records consultations and reviews clinical assistance through")
    Rel(web, api, "Submits authentication, patient, session, AI, note, and audio requests to", "HTTPS/JSON or multipart/form-data with cookies")
    Rel(api, web, "Returns session state, transcripts, clinical results, and generated notes to", "HTTPS/JSON")
    Rel(browser_speech, web, "Provides interim speech-recognition text to", "Web Speech API")
    Rel(api, db, "Persists users, patients, sessions, transcripts, clinical state, and notes in", "PostgreSQL wire protocol via Prisma")
    Rel(api, openrouter, "Sends transcript context and WAV audio for extraction, generation, refinement, judging, and transcription", "HTTPS/JSON, OpenAI-compatible API")
```

## Legend

- **Person**: a human actor using the system.
- **Container**: an independently deployable application or data store. Shared workspace packages such as `@mali-opd/auth`, `@mali-opd/db`, `@mali-opd/env`, and `@mali-opd/vad` are libraries, not containers.
- **External system**: a service or platform capability outside the MALI OPD deployment boundary.
- **AI** means artificial intelligence; **API** means application programming interface; **SDK** means software development kit; **LLM** means large language model; **STT** means speech-to-text; **VAD** means voice activity detection; **SOAP** means Subjective, Objective, Assessment, Plan; **OPD** means outpatient department; **ONNX** means Open Neural Network Exchange; **WASM** means WebAssembly; **JSON** means JavaScript Object Notation; **WAV** means Waveform Audio File Format; **HTTPS** means HTTP Secure.
- No custom colors, icons, dashed relationships, or special border semantics are used.

## Elements

| Element                 | Type            | Technology                                                     | Responsibility                                                                                                                                               |
| ----------------------- | --------------- | -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Doctor                  | Person          | Browser user                                                   | Captures consultation input and consumes or edits the resulting clinical assistance.                                                                         |
| Web Application         | Container       | Next.js 16, React 19, Zustand, Silero VAD, ONNX Runtime Web    | Renders consultation and patient workflows, manages client state, segments speech locally, captures audio, and calls the API with cookie credentials.        |
| API Application         | Container       | Bun, Hono, Better Auth, Handlebars, Zod/OpenAPI, OpenAI SDK    | Enforces authentication, coordinates Knowledge Base and prompt processing, invokes external AI services, persists state, and exposes evaluation tooling.     |
| Operational Database    | ContainerDb     | PostgreSQL 18 locally, Prisma 7                                | Persists Better Auth entities, patient records, consultation sessions, transcripts, clinical JSON arrays, and doctor notes.                                  |
| OpenRouter API          | External system | Hosted HTTPS API; OpenAI-compatible chat and Whisper endpoints | Provides LLM responses for extraction, chat, SOAP generation, refinement, evaluation judging, and speech-to-text results.                                    |
| Browser Speech Services | External system | Browser Web Speech API                                         | Supplies interim speech-recognition text to the web application when Web Speech or hybrid mode is selected.                                                  |

## Key relationships

| From                    | To                   | Intent                                                                                                  | Protocol / Technology                                 |
| ----------------------- | -------------------- | ------------------------------------------------------------------------------------------------------- | ----------------------------------------------------- |
| Doctor                  | Web Application      | Records consultations and reviews or edits clinical assistance through                                  | Browser interaction                                   |
| Web Application         | API Application      | Submits authentication, patient, session, AI, note, and audio requests to                               | HTTPS/JSON or multipart/form-data; cookie credentials |
| API Application         | Web Application      | Returns session state, transcript text, structured clinical results, and generated notes to             | HTTPS/JSON                                            |
| Browser Speech Services | Web Application      | Provides interim recognition text for live recording feedback                                           | Web Speech API                                        |
| API Application         | Operational Database | Persists user, patient, session, transcript, clinical-state, and note records in                        | PostgreSQL wire protocol via Prisma                   |
| API Application         | OpenRouter API       | Sends transcript context for extraction, chat, SOAP generation, note refinement, and evaluation judging | HTTPS/JSON; OpenAI-compatible chat API                |
| API Application         | OpenRouter API       | Sends base64-encoded WAV audio for speech-to-text transcription                                         | HTTPS/JSON; Whisper endpoint                          |

## Notable architectural decisions

- The web and API applications are separate workspace applications with separate development and build scripts (`apps/web` and `apps/backend`).
- The web application supports Web Speech, Whisper, hybrid, and VAD-assisted recording paths. The VAD path runs Silero locally through ONNX Runtime Web, with the legacy model selected by default and V5 assets also bundled.
- The API is a modular monolith: route groups delegate to consultation, knowledge-base, LLM, speech-to-text, and evaluation services within one Bun process.
- The session Knowledge Base is deliberately in memory for prompt context. It is rehydrated from the PostgreSQL-backed consultation state after a process restart or cache miss; it is not a separate cache service.
- Prompt construction is file-backed and explicit: TypeScript builders inject patient and Knowledge Base context into cached Handlebars `.hbs` templates, while Zod schemas define structured response contracts.
- Transcription processing is serialized per session inside the API to avoid concurrent read-modify-write loss when audio chunks overlap.
- OpenRouter is used for both text generation and speech transcription, but the API uses two integration styles: the OpenAI SDK for chat completions and direct `fetch` for the audio endpoint.
- The evaluation harness directly reuses the production extraction, prompt, parsing, and Knowledge Base functions. Versioned JSON fixtures drive deterministic scoring and an optional LLM judge; results remain in memory, and the currently public `/v1/eval` routes stay inside the API container.

## Assumptions

- The two application containers are intended to deploy independently, based on their separate package scripts and runtime entrypoints. The repository does not include a complete production deployment topology.
- PostgreSQL 18 is the local development database defined by Docker Compose. The actual production provider may be Supabase or another managed PostgreSQL service, as suggested by existing documentation.
- HTTPS is the production protocol; local examples use `http://localhost` URLs. Cookie-based authentication is inferred directly from `credentials: "include"` and Better Auth configuration.
- The WebSocket client helper (`/v1/ws/:sessionId`) is not included in the active container relationships because the current API entrypoint registers no matching WebSocket route.
- The README's `apps/server` reference is stale relative to the current repository tree and is excluded from the container set.

## Links to other levels

- ↑ [System Context diagram](./01-context.md) — people, MALI OPD, and external systems.
- ↓ [Web Application components](./03-component-web-application.md) — consultation UI, recording modes, Silero VAD, audio transport, and evaluation UI.
- ↓ [API Application components](./03-component-api-application.md) — routing, Knowledge Base, Handlebars prompts, LLM/STT gateways, persistence, and evaluation harness.
- See also: [Existing architecture flow notes](../ARCHITECTURE_FLOW.md).
- See also: [LLM flow index](../flow/README.md).
- See also: [Shared LLM infrastructure](../flow/shared-infrastructure.md).

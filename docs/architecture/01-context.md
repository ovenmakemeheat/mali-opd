# Level 1 — System Context — MALI OPD

> **Diagram type**: System Context
> **Scope**: The current MALI OPD system and the people and external services it interacts with.
> **Audience**: Clinical stakeholders, product owners, developers, and operations teams.

## Overview

MALI OPD is an ambient outpatient-department (OPD) clinical assistant. A doctor uses the system to capture consultation evidence, manage patients and consultation sessions, and review or edit AI-assisted clinical outputs such as symptoms, clinical facts, differential diagnoses, suggested questions, and SOAP notes.

The system relies on OpenRouter for hosted large-language-model (LLM) processing and Whisper-compatible speech-to-text (STT). Browser speech recognition is an optional platform capability used for interim text in the web experience; the backend remains responsible for the authoritative transcription and clinical processing flows.

This context view reflects the current source tree. PostgreSQL persistence and the in-process session knowledge base are internal parts of MALI OPD and are expanded in the Container diagram.

## Diagram

```mermaid
C4Context
    title System Context diagram for MALI OPD

    Person(doctor, "Doctor", "Conducts outpatient consultations and reviews or edits AI-assisted clinical outputs.")

    System(mali_opd, "MALI OPD", "Captures consultation evidence, manages patient and session state, and provides AI-assisted clinical support.")

    System_Ext(openrouter, "OpenRouter API", "Hosted HTTPS API providing chat completions and Whisper-compatible speech-to-text.")
    System_Ext(browser_speech, "Browser Speech Services", "Browser-provided Web Speech API used for interim speech recognition when configured.")

    Rel(doctor, mali_opd, "Records consultations, manages patients, and reviews clinical assistance through")
    Rel(mali_opd, openrouter, "Sends transcript context and audio for clinical generation and transcription", "HTTPS/JSON")
    Rel(browser_speech, mali_opd, "Provides interim speech-recognition text to", "Web Speech API")
```

## Legend

- **Person**: a human actor interacting with the system.
- **System (in scope)**: the MALI OPD product represented by this repository.
- **External system**: a service or platform capability outside the repository boundary.
- No colors, icons, custom border styles, or dashed relationships are used; Mermaid's default C4 shapes and solid directed arrows apply.
- **AI** means artificial intelligence; **API** means application programming interface; **LLM** means large language model; **STT** means speech-to-text; **SOAP** means Subjective, Objective, Assessment, Plan; **OPD** means outpatient department; **HTTPS** means HTTP Secure; **JSON** means JavaScript Object Notation.

## Elements

| Element | Type | Technology | Responsibility |
|---|---|---|---|
| Doctor | Person | Browser user | Records a consultation, manages patient/session information, and reviews or edits AI-assisted outputs. |
| MALI OPD | System | Next.js, Hono/Bun, Prisma, PostgreSQL, OpenRouter integration | Coordinates the consultation workflow from capture through persistence and AI-assisted clinical support. |
| OpenRouter API | External system | Hosted HTTPS API; OpenAI-compatible chat interface and Whisper model endpoint | Processes clinical prompts, generates structured or free-text assistance, and transcribes uploaded audio. |
| Browser Speech Services | External system | Browser Web Speech API | Produces interim speech-recognition text for the configured web recording experience. |

## Key relationships

| From | To | Intent | Protocol / Technology |
|---|---|---|---|
| Doctor | MALI OPD | Records consultations, manages patients, and reviews clinical assistance through | Browser interaction |
| MALI OPD | OpenRouter API | Sends transcript context and audio for clinical generation and transcription | HTTPS/JSON |
| Browser Speech Services | MALI OPD | Provides interim speech-recognition text to the web experience | Web Speech API |

## Notable architectural decisions

- The context boundary treats persistence as an internal implementation detail. The PostgreSQL database is therefore shown at Container level rather than as an external system here.
- OpenRouter is the single external AI boundary currently visible in the code. Chat-style calls use the OpenAI SDK against OpenRouter's compatible endpoint; audio transcription uses a direct HTTP request to its transcription endpoint.
- Browser speech recognition is represented as an external platform capability because it is supplied by the user's browser rather than implemented by this repository. The configured Whisper path remains the backend transcription boundary.
- Evaluation is an auxiliary capability of the MALI OPD system, not a separate business system or deployable service in the current source tree.

## Assumptions

- The production database is PostgreSQL. Existing documentation refers to Supabase PostgreSQL, while `packages/db/docker-compose.yml` provides local PostgreSQL; the deployment provider is not encoded in the application boundary.
- Browser Web Speech behavior may be implemented by the browser or its vendor's speech service. The source code only depends on the browser API and does not identify a specific vendor endpoint.
- The diagram describes the current repository state. The README's reference to an `apps/server` application and the frontend WebSocket helper are not treated as active systems because no matching current backend container or route was found.

## Links to other levels

- ↓ [Container diagram](./02-container.md) — deployable applications, database, and external integrations.
- See also: [Existing architecture flow notes](../ARCHITECTURE_FLOW.md).
- See also: [LLM flow index](../flow/README.md).

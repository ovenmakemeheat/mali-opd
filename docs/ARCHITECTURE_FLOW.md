# Mali OPD — Architecture & Data Flow

## System Overview

```mermaid
flowchart TD
    DOC["🎤 Doctor Speech"]
    STT_FE["Browser STT Layer<br/>(Web Speech + MediaRecorder)"]
    WAV["In-browser WAV conversion<br/>(16kHz mono PCM16)"]
    STT_BE["Backend: /v1/transcribe-audio<br/>OpenRouter Whisper"]
    HONO["Backend: Hono API /v1<br/>(Bun runtime)"]
    LLM["OpenRouter LLM<br/>(gemini-2.5-flash-lite)"]
    KB["In-Memory Knowledge Base<br/>(per-session context)"]
    DB["Supabase PostgreSQL<br/>(Prisma ORM)"]
    ZUSTAND["Zustand Store<br/>(consultation state)"]
    UI["Next.js Frontend<br/>(React UI)"]

    DOC --> STT_FE
    STT_FE --> WAV --> STT_BE
    STT_BE -->|transcript text| ZUSTAND
    ZUSTAND -->|POST /sessions/:id/transcribe| HONO
    HONO --> KB
    KB -->|full context| LLM
    LLM -->|JSON: symptoms, differentials, etc.| HONO
    HONO --> KB
    HONO --> DB
    HONO -->|AIResponse| ZUSTAND
    ZUSTAND --> UI
    DB -.->|rehydrate on access| KB
```

## Frontend Data Flow

```
useConsultationStore (Zustand)
  ├── sessionId, patient
  ├── transcriptSegments[]     ← rendered in MessageDrawer with evidence tags
  ├── evidences[]              ← source of truth for evidence linking
  ├── differentials[]          ← confidence, supportingEvidence, missingEvidence
  ├── suggestedQuestions[]     ← rendered in DynamicSection suggestion list
  ├── symptoms[]
  ├── clinicalFacts[]
  ├── checklist[]
  └── isRecording, isProcessing, interimText
```

State updates flow through `updateFromAI(AIResponse)` which merges new data into the store:
- **Evidences, symptoms**: merge by id/name
- **Checklist**: merge by question
- **Differentials, suggestedQuestions**: replace wholesale

Transcript segments carry an `evidenceId` that links them to `Evidence` records. Differentials reference the same `evidenceId` values in their `supportingEvidence`, enabling the transcript tag UI.

## AI Pipeline

Current: **single-model architecture**. One LLM call per transcript chunk extracts everything (symptoms, facts, differentials, checklist, questions). The LLM sees the full accumulated Knowledge Base as prompt context, so differentials are refined across the entire session.

- **Model**: `PUBLIC_OPENROUTER_MODEL` (default: `google/gemini-2.5-flash-lite`)
- **Response format**: `json_object` (structured JSON output)
- **Context**: Full KB (prior transcripts, symptoms, facts, differentials, checklist)

See [transcript-pipeline.md](./transcript-pipeline.md) for detailed Mermaid diagrams, prompt structure, merge strategies, and improvement proposals (including two-model split, streaming, and error recovery).

## API Contracts

Backend: Hono + OpenAPIHono, basePath `/v1`. Scalar docs at `/v1/docs`.

| Method | Path | Description |
|--------|------|-------------|
| GET | `/health` | Health check |
| GET/POST/PUT/DELETE | `/patients[/:id]` | Patient CRUD |
| GET | `/sessions` | List sessions |
| POST | `/sessions` | Create session |
| GET | `/sessions/:id` | Get session state |
| DELETE | `/sessions/:id` | End session |
| POST | `/sessions/:id/transcribe` | Process transcript → LLM → AIResponse |
| POST | `/sessions/:id/chat` | Clinical Q&A |
| POST | `/sessions/:id/soap` | Generate SOAP note |
| POST | `/sessions/:id/refine` | AI-refine a clinical note |
| GET | `/sessions/:id/knowledge` | Get knowledge base |
| POST | `/transcribe-audio` | Whisper STT (WAV → text) |

## Persistence

- **PostgreSQL (Supabase)**: Patients and consultation sessions with JSON columns for evidences, symptoms, differentials, etc.
- **In-memory Map**: Knowledge Base per session. Rehydrated from DB on demand when a session is accessed after server restart.
- **Prisma ORM**: Schema in `packages/db/prisma/schema/` (multi-file: `schema.prisma`, `auth.prisma`, `consultation.prisma`)

## STT Modes

Configured via `NEXT_PUBLIC_STT_PROVIDER`:

| Mode | How it works |
|------|-------------|
| `webspeech` | Browser Web Speech API only (fast, less accurate) |
| `whisper` | MediaRecorder 5s chunks → backend Whisper (accurate, slower) |
| `hybrid` (default) | Web Speech for instant interim display + Whisper for accurate final text |

Audio is converted from webm/opus to 16kHz mono WAV entirely in the browser (`lib/audio.ts`), no ffmpeg on the server.

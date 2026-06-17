# Mali OPD — Route Design

## Overview

Mali OPD is a single-page ambient clinical intelligence tool. The frontend (Next.js) communicates with a Hono backend via REST API. This document describes both frontend pages and backend API routes.

---

## Frontend Routes (Next.js App Router)

| Route          | Description                                     | Auth | Notes                                                                                       |
| -------------- | ----------------------------------------------- | ---- | ------------------------------------------------------------------------------------------- |
| `/`          | Main app — patient select → consultation flow | No   | Single-page: renders `PatientSelectScreen` or `ConsultationPage` based on session state |
| `/materials` | Design system showcase                          | No   | Dev-only — displays UI components (buttons, cards, badges, etc.)                           |

### Page: `/` — Consultation Flow

The root page manages two views via Zustand state (no URL routing between them):

#### 1. Patient Select Screen

Shown when no active session (`sessionId` is null, `phase === "start"`).

- Fetches preset patients from `GET /api/patients`
- New patient form: name, age, gender, vitals (weight, height, pulse, BP, SpO2, temp)
- On select/submit → calls `POST /api/sessions` → transitions to consultation view

#### 2. Consultation View

Shown when session is active. Three-column layout:

| Column | Component         | Description                                                   |
| ------ | ----------------- | ------------------------------------------------------------- |
| Left   | `MessageDrawer` | Transcript display, record/stop button, STT provider selector |
| Center | `Tabs` (4 tabs) | Mali (evidences + suggestions), Notes, SOAP, Knowledge Base   |
| Right  | `ChatDrawer`    | AI Q&A chat about the current patient                         |

**Tab Details:**

| Tab   | Component                              | Description                                                                              |
| ----- | -------------------------------------- | ---------------------------------------------------------------------------------------- |
| Mali  | `StaticSection` + `DynamicSection` | Patient info card (editable vitals) + collected clinical data & differential suggestions |
| Notes | `DoctorNoteTab`                      | Free-text doctor notes (CC, HPI, PMH, Meds, FH, PE, Assessment, Plan)                    |
| SOAP  | `SoapTab`                            | AI-generated SOAP summary via `POST /api/sessions/{id}/soap`                           |
| KB    | `KnowledgeBaseTab`                   | Knowledge base built from the conversation via `GET /api/sessions/{id}/knowledge`      |

### Proposed Future Routes

| Route                                 | Description                                        | Notes                                                            |
| ------------------------------------- | -------------------------------------------------- | ---------------------------------------------------------------- |
| `/consultation/[sessionId]`         | Dedicated consultation page with URL-based session | Enables deep-linking, browser back/forward, sharing session URLs |
| `/consultation/[sessionId]/soap`    | Standalone SOAP view                               | Printable/exportable SOAP note                                   |
| `/consultation/[sessionId]/summary` | Post-consultation summary                          | End-of-visit summary with all findings                           |
| `/patients`                         | Patient list/management                            | CRUD for patient records                                         |
| `/patients/[patientId]`             | Patient detail                                     | History of consultations for a patient                           |
| `/patients/[patientId]/history`     | Consultation history                               | Past sessions and SOAP notes                                     |
| `/settings`                         | App settings page                                  | Language, STT provider, API config                               |
| `/login`                            | Authentication                                     | When auth (Better Auth) is enabled                               |

---

## Backend API Routes (Hono)

Base URL: `/api` (e.g., `http://localhost:8000/api`)

### Health

| Method  | Path        | Description  | Request | Response                                |
| ------- | ----------- | ------------ | ------- | --------------------------------------- |
| `GET` | `/health` | Health check | —      | `{ status: string, version: string }` |

### Patients

| Method  | Path          | Description              | Request | Response          |
| ------- | ------------- | ------------------------ | ------- | ----------------- |
| `GET` | `/patients` | List all preset patients | —      | `PatientInfo[]` |

### Sessions

| Method     | Path                      | Description                 | Request Body                                  | Response                  |
| ---------- | ------------------------- | --------------------------- | --------------------------------------------- | ------------------------- |
| `POST`   | `/sessions`             | Create consultation session | `{ patientId, patientName, age?, gender? }` | `{ sessionId, status }` |
| `GET`    | `/sessions/{sessionId}` | Get full session state      | —                                            | `ConsultationState`     |
| `DELETE` | `/sessions/{sessionId}` | End/delete session          | —                                            | `{ status }`            |

### Session — AI Processing

| Method   | Path                                 | Description                         | Request Body               | Response                                                                  |
| -------- | ------------------------------------ | ----------------------------------- | -------------------------- | ------------------------------------------------------------------------- |
| `POST` | `/sessions/{sessionId}/transcribe` | Process transcript text through LLM | `{ text, llmLanguage? }` | `AIResponse` (evidences, symptoms, differentials, checklist, questions) |
| `POST` | `/sessions/{sessionId}/chat`       | Ask AI a clinical question          | `{ question }`           | `{ answer }`                                                            |
| `POST` | `/sessions/{sessionId}/soap`       | Generate SOAP note                  | `{ llmLanguage? }`       | `{ subjective, objective, assessment, plan }`                           |
| `GET`  | `/sessions/{sessionId}/knowledge`  | Get session knowledge base          | —                         | Knowledge base object                                                     |

### Audio

| Method   | Path                  | Description              | Request                                           | Response     |
| -------- | --------------------- | ------------------------ | ------------------------------------------------- | ------------ |
| `POST` | `/transcribe-audio` | Speech-to-text (Whisper) | `multipart/form-data` with `audio` file (WAV) | `{ text }` |

### Documentation

| Method  | Path              | Description      |
| ------- | ----------------- | ---------------- |
| `GET` | `/openapi.json` | OpenAPI 3.0 spec |
| `GET` | `/docs`         | Swagger UI       |

---

## Data Flow

```
┌─────────────────────────────────────────────────────────┐
│                      Frontend                            │
│                                                          │
│  Microphone                                              │
│     │                                                    │
│     ▼                                                    │
│  MediaRecorder ──► blobToWav() ──► POST /transcribe-audio│
│     │                                    │               │
│     │                                    ▼               │
│     │                              { text: "..." }       │
│     │                                    │               │
│     │              POST /sessions/{id}/transcribe ◄──────┘
│     │                        │                           │
│     │                        ▼                           │
│     │                   AIResponse                       │
│     │              (evidences, symptoms,                  │
│     │               differentials, etc.)                  │
│     │                        │                           │
│     ▼                        ▼                           │
│  Web Speech API ──► Zustand Store ──► UI Components      │
│  (interim text)     (consultation.ts)                    │
│                                                          │
└──────────────────────────────────────────────────────────┘

┌──────────────────────────────────────────────────────────┐
│                      Backend                              │
│                                                           │
│  /transcribe-audio ──► OpenRouter Whisper ──► text        │
│                                                           │
│  /sessions/{id}/transcribe ──► OpenRouter LLM ──►         │
│     Extract symptoms, clinical facts, differentials,      │
│     checklist updates, suggested questions                 │
│     + Update in-memory knowledge base                     │
│                                                           │
│  /sessions/{id}/soap ──► OpenRouter LLM ──► SOAP note     │
│                                                           │
│  /sessions/{id}/chat ──► OpenRouter LLM ──► answer        │
│                                                           │
│  All sessions stored in-memory (Map). Lost on restart.    │
└───────────────────────────────────────────────────────────┘
```

---

## Implementation Checklist

### Phase 1: Core (Current — Implemented)

- [X] Patient select screen with preset patients
- [X] New patient form with vitals (weight, height, pulse, BP, SpO2, temp)
- [X] Create consultation session (`POST /sessions`)
- [X] Get session state (`GET /sessions/{sessionId}`)
- [X] End/delete session (`DELETE /sessions/{sessionId}`)
- [X] STT recording (webspeech, whisper, hybrid modes)
- [X] Browser-side webm → WAV conversion (`lib/audio.ts`)
- [X] Audio transcription via Whisper (`POST /transcribe-audio`)
- [X] LLM transcript processing (`POST /sessions/{id}/transcribe`)
- [X] AI response merging into Zustand store (evidences, symptoms, differentials, checklist)
- [X] Consultation view with 4 tabs (Mali, Notes, SOAP, KB)
- [X] Patient info card with editable vitals
- [X] Dynamic section (collected data + differential suggestions)
- [X] Doctor notes tab (free-text CC, HPI, PMH, etc.)
- [X] SOAP generation (`POST /sessions/{id}/soap`)
- [X] Knowledge base display (`GET /sessions/{id}/knowledge`)
- [X] AI chat Q&A (`POST /sessions/{id}/chat`)
- [X] Transcript drawer with evidence-to-diagnosis linking
- [X] i18n (Thai + English) for UI and LLM
- [X] Dark mode support
- [X] Fullscreen mode (header hides)
- [X] Mock mode for offline development
- [X] Negative value validation on numeric inputs
- [X] Chrome caution banner for non-Chrome browsers
- [X] Biome linter (relaxed config)
- [X] OpenAPI spec + Swagger UI (`/api/docs`)

### Phase 2: Persistence & Auth

- [ ] Database integration (Prisma/PostgreSQL) for sessions, patients, SOAP notes
- [ ] Replace in-memory session store with DB persistence
- [ ] Better Auth integration (login, registration, session tokens)
- [ ] Protected routes (redirect unauthenticated users to `/login`)
- [ ] Patient CRUD (`POST /patients`, `PUT /patients/{id}`, `DELETE /patients/{id}`)
- [ ] Consultation history per patient

### Phase 3: URL-Based Routing

- [ ] `/consultation/[sessionId]` — dedicated consultation page with deep-linking
- [ ] `/consultation/[sessionId]/soap` — standalone printable SOAP view
- [ ] `/consultation/[sessionId]/summary` — post-visit summary
- [ ] `/patients` — patient list/management page
- [ ] `/patients/[patientId]` — patient detail with consultation history
- [ ] `/settings` — dedicated settings page
- [ ] `/login` — authentication page
- [ ] Browser back/forward navigation between sessions

### Phase 4: Real-Time & Collaboration

- [ ] WebSocket support (`ws://api/ws/{sessionId}`) for live transcript streaming
- [ ] Real-time AI response updates via WebSocket (replace polling)
- [ ] Multi-user session support (doctor + assistant)
- [ ] Session sharing via URL

### Phase 5: Export & Integration

- [ ] SOAP note export (PDF, print)
- [ ] Doctor notes export
- [ ] HL7 FHIR integration for patient data
- [ ] EMR/EHR system integration hooks
- [ ] Consultation report generation

### Phase 6: Quality & Polish

- [ ] Comprehensive error handling with user-friendly messages
- [ ] Offline resilience (queue failed API calls, retry on reconnect)
- [ ] Audio recording quality indicator
- [ ] Session auto-save and recovery
- [ ] Performance optimization (lazy loading tabs, virtualized transcript list)
- [ ] Automated testing (unit tests for services, E2E for consultation flow)
- [ ] Deployment CI/CD pipeline (Vercel for frontend, Vercel/Railway for backend)

---

## Schemas

### PatientInfo

```typescript
{
  id: string
  name: string
  age: number | null
  gender: "male" | "female" | "other" | null
  history: string[]
  vitals?: {
    weight?: string
    height?: string
    bmi?: string
    pulse?: string
    sysBP?: string
    diasBP?: string
    spo2?: string
    temp?: string
  }
}
```

### ConsultationState

```typescript
{
  sessionId: string
  patient: PatientInfo | null
  evidences: Evidence[]
  symptoms: Symptom[]
  clinicalFacts: ClinicalFact[]
  checklist: ChecklistItem[]
  differentials: DifferentialDiagnosis[]
  transcriptSegments: TranscriptSegment[]
  suggestedQuestions: string[]
  createdAt: string
  updatedAt: string
}
```

### AIResponse

```typescript
{
  evidences?: Evidence[]
  extractedSymptoms: Symptom[]
  clinicalFacts: ClinicalFact[]
  suggestedQuestions: string[]
  differentials: DifferentialDiagnosis[]
  checklistUpdates: ChecklistItem[]
}
```

### SoapNote

```typescript
{
  subjective: string
  objective: string
  assessment: string
  plan: string
}
```

---

## STT Modes

| Mode          | Provider               | How it works                                                                                                                    |
| ------------- | ---------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `webspeech` | Browser Web Speech API | Real-time interim + final text, no backend call                                                                                 |
| `whisper`   | OpenRouter Whisper     | MediaRecorder chunks → WAV →`POST /transcribe-audio` every 5s                                                               |
| `hybrid`    | Both                   | Web Speech for interim display, Whisper for accurate final text. Recorder stops+restarts per flush to ensure valid webm headers |

---

## Environment Variables

### Frontend (`apps/web/.env.local`)

| Variable                     | Description              | Example                        |
| ---------------------------- | ------------------------ | ------------------------------ |
| `NEXT_PUBLIC_API_URL`      | Backend API base URL     | `http://localhost:8000/api`  |
| `NEXT_PUBLIC_SERVER_URL`   | Frontend server URL      | `http://localhost:3001`      |
| `NEXT_PUBLIC_WS_URL`       | WebSocket URL            | `ws://localhost:8000/api/ws` |
| `NEXT_PUBLIC_MOCKUP_MODE`  | Enable offline mock mode | `false`                      |
| `NEXT_PUBLIC_STT_PROVIDER` | Default STT mode         | `hybrid`                     |

### Backend (`.env`)

| Variable                    | Description        | Example                           |
| --------------------------- | ------------------ | --------------------------------- |
| `OPENROUTER_API_KEY`      | OpenRouter API key | `sk-or-v1-...`                  |
| `PUBLIC_OPENROUTER_MODEL` | LLM model          | `google/gemini-2.5-flash-lite`  |
| `PUBLIC_STT_MODEL`        | Whisper model      | `openai/whisper-large-v3-turbo` |
| `PORT`                    | Server port        | `8000`                          |
| `CORS_ORIGIN`             | Allowed origins    | `*`                             |

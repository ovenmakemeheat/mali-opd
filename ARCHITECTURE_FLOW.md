# Mali OPD — Architecture & Data Flow

## System Overview

```
Doctor speech
     │
     ▼
[Browser: Web Speech API]
     │  transcript text chunks
     ▼
[Frontend: Next.js]
     │  POST /sessions/:id/transcribe
     ▼
[Backend: FastAPI]
     │
     ├──► Extraction Agent (fast LLM)
     │       Input:  transcript snippet + current session state
     │       Output: symptom deltas, clinical facts (JSON)
     │
     └──► Clinical Agent (reasoning LLM)
             Input:  structured facts + patient history
             Output: differentials, checklist status, next question, missing evidence
                 │
                 ▼
         [Session State DB]
                 │
                 ▼
         WebSocket push → Frontend → Zustand store → UI re-renders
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
  ├── checklist[]
  └── isRecording, isProcessing
```

State updates flow through `updateFromAI(AIResponse)` which merges new data into the store without full replacement.

Transcript segments carry an `evidenceId` that links them to `Evidence` records. Differentials reference the same `evidenceId` values in their `supportingEvidence`, enabling the transcript tag UI.

## AI Pipeline Design

Two-agent split to balance latency and reasoning quality:

**Extraction Agent** (called every ~10s on new transcript)
- Model: fast (e.g. Haiku, GPT-4o-mini)
- Task: NER — extract symptoms, characteristics, duration, negation
- Output schema: `Symptom[]`, `ClinicalFact[]`, `Evidence[]`

**Clinical Agent** (called after extraction, or on demand)
- Model: reasoning (e.g. Claude Sonnet/Opus)
- Task: differential ranking, checklist gap analysis, next question suggestion
- Input: full structured session state + patient history
- Output schema: `DifferentialDiagnosis[]`, `ChecklistItem[]`, `string[]` (suggested questions)

Using delta updates (new snippet + current state) rather than re-processing full transcripts keeps latency acceptable during live consultation.

## API Contracts

### POST /sessions
```json
{ "patientId": "string", "patientName": "string", "age": number, "gender": "male|female|other" }
→ { "sessionId": "string", "status": "created" }
```

### POST /sessions/:id/transcribe
```json
{ "sessionId": "string", "text": "string" }
→ AIResponse (see types/index.ts)
```

### POST /sessions/:id/chat
```json
{ "question": "string" }
→ { "answer": "string" }
```

### DELETE /sessions/:id
```json
→ { "status": "ended" }
```

## Scaling Phases

### Phase 1 — Mock (current)
- In-memory Zustand state
- Hardcoded mock responses with realistic data shapes
- Goal: UI/UX validation

### Phase 2 — POC
- FastAPI backend (already scaffolded in `apps/backend`)
- Web Speech API for browser-side transcription
- OpenRouter or Anthropic API for LLM calls
- PostgreSQL for session persistence
- Goal: real doctor testing, latency validation

### Phase 3 — Production
- Dedicated streaming backend (WebSocket-native)
- Deepgram or Whisper for low-latency ASR
- Worker queue (Redis) for LLM task decoupling
- Vector DB for RAG on patient history and hospital protocols
- HIPAA-compliant infrastructure

# Transcript Ingestion Pipeline

How audio goes from doctor speech → STT → LLM → recommendations, knowledge base, and UI.

## End-to-End Flow

```mermaid
flowchart TD
    MIC["🎤 Microphone"]
    WS["Web Speech API<br/>(interim display)"]
    MR["MediaRecorder<br/>(audio capture)"]
    WAV["blobToWav()<br/>webm → 16kHz mono WAV"]
    BE_STT["/v1/transcribe-audio<br/>Backend STT endpoint"]
    WHISPER["OpenRouter Whisper<br/>whisper-large-v3-turbo"]
    STORE["Zustand Store<br/>addTranscriptSegment()"]
    PROCESS["processTranscription()<br/>POST /v1/sessions/:id/transcribe"]
    KB_LOAD["Load/Rehydrate<br/>Knowledge Base"]
    CTX["buildKnowledgeBaseContext()<br/>Serialize KB → prompt text"]
    LLM["OpenRouter LLM<br/>gemini-2.5-flash-lite"]
    PARSE["JSON.parse()<br/>Extract structured output"]
    INGEST["ingestIntoKnowledgeBase()<br/>Merge into in-memory KB"]
    PERSIST["Prisma DB Update<br/>consultation_session"]
    UI["Frontend UI<br/>updateFromAI()"]

    MIC -->|getUserMedia| WS
    MIC -->|getUserMedia| MR

    WS -->|interim text| UI
    WS -->|final text triggers| MR

    MR -->|stop + collect blob| WAV
    WAV -->|FormData POST| BE_STT
    BE_STT -->|base64 JSON| WHISPER
    WHISPER -->|transcribed text| STORE

    STORE -->|text| PROCESS
    PROCESS --> KB_LOAD
    KB_LOAD --> CTX
    CTX -->|system + user prompt| LLM
    LLM -->|JSON response| PARSE
    PARSE --> INGEST
    INGEST --> PERSIST
    PARSE -->|AIResponse| UI
```

## STT Layer (Speech-to-Text)

Three modes configured via `NEXT_PUBLIC_STT_PROVIDER`:

```mermaid
flowchart LR
    subgraph webspeech ["webspeech mode"]
        WS1["Web Speech API"] -->|final text| T1["onTranscript()"]
    end

    subgraph whisper ["whisper mode"]
        MR1["MediaRecorder<br/>5s chunks"] --> WAV1["blobToWav()"] --> API1["/transcribe-audio"] --> T2["onTranscript()"]
    end

    subgraph hybrid ["hybrid mode (default)"]
        direction TB
        WS2["Web Speech API"]
        MR2["MediaRecorder<br/>continuous"]
        WS2 -->|interim| INT["onInterim()<br/>live display"]
        WS2 -->|final| FLUSH["flushToWhisper()<br/>stop recorder"]
        FLUSH --> MR2
        MR2 -->|complete webm| WAV2["blobToWav()"]
        WAV2 --> API2["/transcribe-audio"]
        API2 -->|Whisper text| T3["onTranscript()"]
        API2 -.->|fallback on error| WS2
    end
```

### Hybrid Mode Detail

The default `hybrid` mode runs two processes in parallel:

1. **Web Speech API** — instant interim text for live display. When it produces a `final` result, it triggers a flush.
2. **MediaRecorder** — captures actual audio. On flush, the recorder is stopped (so the webm blob has a proper container header), the blob is converted to WAV, and sent to Whisper for accurate transcription. A fresh recorder starts immediately for the next segment.

**Fallback**: If the Whisper API call fails (network error, rate limit), the Web Speech draft text is used instead.

### Audio Conversion (`lib/audio.ts`)

Browser-only, no ffmpeg:

```
webm/opus blob
    → AudioContext.decodeAudioData()
    → OfflineAudioContext (resample to 16kHz mono)
    → PCM16 samples
    → WAV header (44 bytes RIFF) + samples
    → Blob("audio/wav")
```

### Backend STT (`services/stt.ts`)

```
WAV File
    → arrayBuffer → base64 encode
    → POST openrouter.ai/api/v1/audio/transcriptions
        model: whisper-large-v3-turbo
        language: "th"
        input_audio: { data: base64, format: "wav" }
    → { text: string }
```

## LLM Processing Layer

### Single-Call Architecture (Current)

Every transcript chunk triggers one LLM call that extracts **everything** at once:

```mermaid
flowchart TD
    INPUT["New transcript snippet"]
    KB["In-memory Knowledge Base<br/>(accumulated state)"]
    BUILD["buildKnowledgeBaseContext()"]
    PROMPT["Compose prompt:<br/>system + KB context + new snippet"]
    LLM["OpenRouter LLM<br/>response_format: json_object"]

    INPUT --> PROMPT
    KB --> BUILD --> PROMPT
    PROMPT --> LLM

    LLM --> SYM["extractedSymptoms[]<br/>name, severity, duration, confidence"]
    LLM --> FACTS["clinicalFacts[]<br/>key, value, source, confidence"]
    LLM --> DX["differentials[]<br/>diagnosis, confidence,<br/>supporting/missing evidence"]
    LLM --> CL["checklistUpdates[]<br/>id, status, answer"]
    LLM --> QS["suggestedQuestions[]<br/>up to 5 follow-up questions"]
```

### LLM Prompt Structure

```
┌─────────────────────────────────────────────────┐
│ SYSTEM MESSAGE                                  │
│                                                 │
│ Role: Clinical AI assistant for OPD             │
│ Language: Thai or English                       │
│ Output: Raw JSON only (no markdown)             │
│ Schema: {                                       │
│   extractedSymptoms, clinicalFacts,             │
│   suggestedQuestions, differentials,            │
│   checklistUpdates                              │
│ }                                               │
├─────────────────────────────────────────────────┤
│ USER MESSAGE                                    │
│                                                 │
│ Patient: age on file / unknown                  │
│                                                 │
│ === KNOWLEDGE BASE ===                          │
│ Prior transcript history:                       │
│   • (all previous transcript entries)           │
│ Known symptoms:                                 │
│   - name: severity, duration, confidence        │
│ Clinical facts:                                 │
│   - key: value                                  │
│ Current differentials:                          │
│   - diagnosis (conf%): supports=[], missing=[]  │
│ Checklist status:                               │
│   - [status] (id:X) question                    │
│                                                 │
│ === NEW TRANSCRIPT SNIPPET ===                  │
│ evidenceId: "ev_..."                            │
│ "actual transcript text here"                   │
│                                                 │
│ Instructions:                                   │
│ - Refine existing differentials                 │
│ - Only add new symptoms from this snippet       │
│ - Update checklist by exact ID                  │
│ - Link evidence to evidenceId                   │
│ - ≤5 differentials, ≤5 questions                │
└─────────────────────────────────────────────────┘
```

### Knowledge Base Merge Strategy

```mermaid
flowchart TD
    LLM_OUT["LLM JSON Output"]

    LLM_OUT --> SYM_MERGE["Symptoms<br/>merge by name<br/>(update existing, append new)"]
    LLM_OUT --> FACT_MERGE["Clinical Facts<br/>merge by key<br/>(keep highest confidence)"]
    LLM_OUT --> DX_REPLACE["Differentials<br/>replace wholesale<br/>(LLM sees full KB, so cumulative)"]
    LLM_OUT --> CL_MERGE["Checklist<br/>merge by id<br/>(update status/answer)"]
    LLM_OUT --> EV_APPEND["Evidences<br/>append if not duplicate"]

    SYM_MERGE --> KB["Updated Knowledge Base"]
    FACT_MERGE --> KB
    DX_REPLACE --> KB
    CL_MERGE --> KB
    EV_APPEND --> KB

    KB --> DB["Persist to Prisma<br/>(consultation_session JSON columns)"]
    KB --> FRONTEND["Return AIResponse<br/>→ frontend updateFromAI()"]
```

### Frontend Merge (`updateFromAI`)

The frontend performs its own merge on the Zustand store:

| Field | Strategy |
|-------|----------|
| `evidences` | Merge by `id` (update existing, append new) |
| `symptoms` | Merge by `name` |
| `checklist` | Merge by `question` |
| `clinicalFacts` | Append all |
| `differentials` | **Replace wholesale** |
| `suggestedQuestions` | **Replace wholesale** |

## Data Persistence

```mermaid
flowchart LR
    subgraph memory ["In-Memory (ephemeral)"]
        KB["KnowledgeBase<br/>Map&lt;sessionId, KB&gt;"]
    end

    subgraph db ["Supabase PostgreSQL"]
        CS["consultation_session<br/>- evidences (JSON)<br/>- symptoms (JSON)<br/>- clinicalFacts (JSON)<br/>- differentials (JSON)<br/>- checklist (JSON)<br/>- transcriptSegments (JSON)<br/>- suggestedQuestions (JSON)"]
        PT["patient<br/>- name, age, gender<br/>- history, vitals"]
    end

    KB -->|persist after each LLM call| CS
    CS -->|rehydrate on session access| KB
    CS ---|FK: patientId| PT
```

**Rehydration**: When a session is accessed and no in-memory KB exists, `getSession()` reads from Prisma and rebuilds the KB (evidences, symptoms, facts, differentials, entries).

---

## Improvement Proposals

### 1. Split into Two Specialized Models

**Problem**: One LLM call does extraction (NER) + reasoning (differential diagnosis) simultaneously. This is a heavy prompt that:
- Uses a single model for both fast extraction and complex reasoning
- Grows linearly with KB context size (all prior transcripts, symptoms, differentials)
- Has high latency (~3–5s) blocking the UI

**Proposal**: Split into two parallel calls with different models:

```mermaid
flowchart TD
    SNIPPET["New transcript snippet"]

    SNIPPET --> EXTRACT["Extraction Agent<br/>Model: fast (Haiku / GPT-4o-mini)<br/>Task: NER only"]
    SNIPPET --> REASON["Reasoning Agent<br/>Model: capable (Sonnet / Gemini Flash)<br/>Task: differential ranking"]

    EXTRACT --> SYM["symptoms, clinicalFacts"]
    REASON --> DX["differentials, checklist,<br/>suggestedQuestions"]

    SYM --> MERGE["Merge into KB"]
    DX --> MERGE
```

**Benefits**:
- Extraction agent is fast (~500ms) — UI shows symptoms immediately
- Reasoning agent runs in parallel with full KB context
- Can use cheaper model for NER, better model for reasoning
- Extraction results can feed into reasoning agent for same-turn refinement

**Implementation**:
- `processTranscriptionWithLLM()` → `Promise.all([extractWithLLM(), reasonWithLLM()])`
- Two different system prompts, two different models (env: `PUBLIC_EXTRACTION_MODEL`, `PUBLIC_REASONING_MODEL`)
- Extraction returns `{ extractedSymptoms, clinicalFacts }` only
- Reasoning returns `{ differentials, checklistUpdates, suggestedQuestions }` only

### 2. Reduce Redundant KB Context in Prompt

**Problem**: `buildKnowledgeBaseContext()` includes ALL prior transcript entries in the prompt. As the consultation grows (10+ snippets), this wastes tokens and increases latency without adding proportional value — symptoms and facts are already deduplicated in the KB.

**Current prompt context includes**:
```
Prior transcript history:
  • (entry 1 full text)
  • (entry 2 full text)
  • (entry 3 full text)
  ...
Known symptoms: (already extracted from above)
Clinical facts: (already extracted from above)
```

The raw transcript is redundant because the structured data (symptoms, facts) already captures the key information.

**Proposal**: Remove raw transcript from context. Keep only structured KB + last 2–3 entries for recency:

```mermaid
flowchart LR
    subgraph current ["Current Context (grows unbounded)"]
        ALL["All prior transcripts<br/>+ All symptoms<br/>+ All facts<br/>+ All differentials<br/>+ Checklist"]
    end

    subgraph proposed ["Proposed Context (bounded)"]
        RECENT["Last 3 transcripts only<br/>+ All symptoms<br/>+ All facts<br/>+ All differentials<br/>+ Checklist"]
    end

    current -->|"reduce"| proposed
```

**Implementation change** in `buildKnowledgeBaseContext()`:
```
// Before
kb.entries.slice(0, -1)  // all entries except current

// After
kb.entries.slice(-4, -1)  // last 3 entries only
```

**Savings**: For a 15-entry consultation, this drops ~12 transcript paragraphs from the prompt. At ~50 tokens/entry, that's ~600 tokens saved per call.

### 3. Stream LLM Response for Progressive UI Updates

**Problem**: The frontend waits for the entire LLM JSON response before updating the UI. For complex cases, this can be 3–5 seconds of "Processing..." with no feedback.

**Proposal**: Stream the JSON response and parse progressively:

```mermaid
sequenceDiagram
    participant FE as Frontend
    participant BE as Backend
    participant LLM as OpenRouter

    FE->>BE: POST /sessions/:id/transcribe
    BE->>LLM: chat.completions.create(stream: true)
    LLM-->>BE: {"extractedSymptoms": [...
    BE-->>FE: SSE: symptoms extracted
    Note over FE: UI shows symptoms immediately
    LLM-->>BE: ..."differentials": [...
    BE-->>FE: SSE: differentials updated
    Note over FE: UI shows differentials
    LLM-->>BE: ...]}
    BE-->>FE: SSE: complete
```

**Implementation**:
- Backend: Use `stream: true` in OpenAI SDK, parse streaming JSON with a partial parser
- Transport: Server-Sent Events (SSE) or chunked response
- Frontend: Process partial updates as they arrive, call `updateFromAI()` incrementally

### 4. Deduplicate KB Rehydration Code

**Problem**: The KB rehydration pattern (load from DB → init KB → copy arrays → push entries) is duplicated 5 times across `consultation-store.ts`:

```
processTranscription()  → lines 323–338
answerChat()            → lines 417–431
generateSoap()          → lines 450–465
refineNote()            → lines 487–501
getSession()            → lines 281–296
```

Each copy is identical:
```typescript
let kb = getKnowledgeBase(sessionId);
if (!kb) {
    const state = dbSessionToState(session);
    kb = initKnowledgeBase(sessionId, state.checklist);
    kb.evidences = state.evidences;
    kb.symptoms = state.symptoms;
    kb.clinicalFacts = state.clinicalFacts;
    kb.differentials = state.differentials;
    for (const ev of state.evidences) {
        kb.entries.push({ ... });
    }
}
```

**Proposal**: Extract to a single helper:

```typescript
function ensureKnowledgeBase(
    sessionId: string,
    session: PrismaSession
): KnowledgeBase {
    const existing = getKnowledgeBase(sessionId);
    if (existing) return existing;

    const state = dbSessionToState(session);
    const kb = initKnowledgeBase(sessionId, state.checklist);
    kb.evidences = state.evidences;
    kb.symptoms = state.symptoms;
    kb.clinicalFacts = state.clinicalFacts;
    kb.differentials = state.differentials;
    for (const ev of state.evidences) {
        kb.entries.push({
            evidenceId: ev.id,
            text: ev.text,
            timestamp: ev.timestamp ?? new Date().toISOString(),
        });
    }
    return kb;
}
```

This eliminates ~75 lines of duplicated code and ensures consistent rehydration.

### 5. Add Error Recovery for Partial LLM Failures

**Problem**: If `JSON.parse()` fails on the LLM response, the entire result is discarded (returns empty arrays). But partial JSON can still contain valid data before the parse error point.

**Current behavior** (in `llm.ts`):
```typescript
try {
    parsed = JSON.parse(raw);
} catch {
    console.error("[llm] Failed to parse transcription response:", raw);
    parsed = {};  // everything lost
}
```

**Proposal**: Use a lenient JSON parser that recovers partial data:

```mermaid
flowchart TD
    RAW["Raw LLM output string"]
    PARSE["JSON.parse()"]
    SUCCESS["Full parsed result"]
    FAIL["Parse error"]
    PARTIAL["Partial recovery:<br/>regex extract valid arrays<br/>from raw string"]
    FALLBACK["Return whatever was recovered<br/>+ log warning"]

    RAW --> PARSE
    PARSE -->|success| SUCCESS
    PARSE -->|error| FAIL
    FAIL --> PARTIAL
    PARTIAL --> FALLBACK
```

**Implementation**: Try `JSON.parse()` first. On failure, use regex to extract individual array fields (e.g., `/"extractedSymptoms"\s*:\s*(\[.*?\])/s`) and parse them individually. This recovers symptoms even if differentials JSON is malformed.

### 6. Batch Whisper Requests During Continuous Speech

**Problem**: In Whisper-only mode, audio is sent every 5 seconds regardless of speech activity. Silent chunks still hit the API (filtered only by `blob.size < 1000` bytes, which catches near-zero audio but not ambient noise).

**Proposal**: Add voice activity detection (VAD) before sending:

```mermaid
flowchart LR
    CHUNK["5s audio chunk"]
    VAD["Voice Activity Detection<br/>(Web Audio API analyser)"]
    SEND["Send to Whisper"]
    SKIP["Skip chunk"]

    CHUNK --> VAD
    VAD -->|speech detected| SEND
    VAD -->|silence/noise only| SKIP
```

**Implementation**: Use `AnalyserNode.getByteFrequencyData()` to check RMS energy level. If below threshold for the entire chunk, skip the API call. This reduces unnecessary Whisper calls by ~30–50% during pauses in conversation.

### 7. Cache KB Context String

**Problem**: `buildKnowledgeBaseContext()` is called on every LLM interaction (transcribe, chat, SOAP, refine). It rebuilds the entire context string from arrays each time, including `Array.map().join()` operations on symptoms, facts, differentials, and entries.

**Proposal**: Cache the context string on the KB object and invalidate only when `ingestIntoKnowledgeBase()` modifies the KB:

```typescript
interface KnowledgeBase {
    // ... existing fields
    _cachedContext?: string;
}

export function buildKnowledgeBaseContext(kb: KnowledgeBase): string {
    if (kb._cachedContext) return kb._cachedContext;
    const ctx = /* ... build string ... */;
    kb._cachedContext = ctx;
    return ctx;
}

export function ingestIntoKnowledgeBase(...) {
    // ... merge logic ...
    kb._cachedContext = undefined; // invalidate
}
```

Minor optimization, but eliminates redundant string building for chat/SOAP/refine calls that happen between transcription ingestions.

---

## Current Known Issues

### 1. No Retry Logic on LLM Failure

If the OpenRouter API returns a 5xx or rate limit error, the entire transcription is lost. The transcript segment is added to the store, but no AI analysis is generated for it. There is no retry mechanism.

**Fix**: Add exponential backoff retry (max 2 retries) in `processTranscriptionWithLLM()`. If all retries fail, persist the evidence and transcript segment without AI analysis, and flag the segment as `unprocessed` so it can be re-processed later.

### 2. Race Condition on Rapid Sequential Transcripts

If two transcript chunks arrive within seconds of each other, both read the same KB state, and both send it to the LLM. The second response may overwrite differentials from the first without seeing its results.

**Fix**: Add a per-session processing queue (simple async mutex). Each session processes transcripts sequentially:

```typescript
const sessionLocks = new Map<string, Promise<void>>();

async function withSessionLock(sessionId: string, fn: () => Promise<void>) {
    const prev = sessionLocks.get(sessionId) ?? Promise.resolve();
    const next = prev.then(fn, fn);
    sessionLocks.set(sessionId, next);
    return next;
}
```

### 3. KB Memory Leak

In-memory `knowledgeBases` Map is never cleaned up for inactive sessions. If the server runs for days without restart, old session KBs accumulate.

**Fix**: Add a TTL-based cleanup. On each access, check last `updatedAt`. If older than 1 hour, delete. Or use a periodic cleanup interval.

### 4. Frontend Double-Merge

Both the backend (`ingestIntoKnowledgeBase`) and frontend (`updateFromAI`) perform merge logic on symptoms, facts, and checklist. This means the same deduplication runs twice. The frontend merge is necessary because the Zustand store is the UI source of truth, but the backend merge could be simplified since it only needs to maintain the KB for the next LLM call.

**Impact**: Low — the merges are idempotent. But it's conceptually confusing and could diverge if merge logic is updated in one place but not the other.

# Shared LLM Infrastructure

Cross-cutting components used by every flow in this directory. Read this before
the per-flow docs.

## LLM client & model selection

**Single shared client** — `apps/backend/src/services/llm-client.ts`:

```ts
import { env } from "@mali-opd/env/backend";
import { OpenAI } from "openai";

export const client = new OpenAI({
	baseURL: "https://openrouter.ai/api/v1",
	apiKey: env.OPENROUTER_API_KEY,
});

export const MODEL = env.PUBLIC_OPENROUTER_MODEL;

const CEREBRAS_ONLY_ROUTING = { only: ["cerebras"], allow_fallbacks: false };

export function createChatCompletion(params) {
	return client.chat.completions.create({
		...params,
		provider: CEREBRAS_ONLY_ROUTING,
	});
}
```

- Every chat-style call (flows 1–4 and 6) calls `createChatCompletion(...)`
  (importing `MODEL` alongside it) instead of `client.chat.completions.create`
  directly.
- `createChatCompletion` injects OpenRouter's `provider` routing field to pin
  every completion to the Cerebras endpoint, with `allow_fallbacks: false` so a
  Cerebras outage surfaces as a request error rather than silently serving from
  a different provider/quantization. To change or lift this pin, edit
  `CEREBRAS_ONLY_ROUTING` in `llm-client.ts`.
- The OpenAI SDK is used purely as an HTTP client against the OpenRouter
  endpoint; no OpenAI account is involved.
- Whisper STT (flow 5) bypasses this client and calls OpenRouter via `fetch`
  (unaffected by the Cerebras pin — Cerebras does not serve Whisper).

### Model env vars

Defined in `packages/env/src/backend.ts`:

| Var | Scope | Default | Used by |
|-----|-------|---------|---------|
| `OPENROUTER_API_KEY` | server | (required) | `llm-client.ts`, `services/stt.ts` |
| `PUBLIC_OPENROUTER_MODEL` | client | `google/gemini-2.5-flash-lite` | Flows 1, 2, 3, 4, 6 |
| `PUBLIC_STT_MODEL` | client | `openai/whisper-large-v3-turbo` | Flow 5 only |

There is **no two-model split** (extraction vs. reasoning). Any such design is a
proposal only — see `docs/transcript-pipeline.md` § "Improvement Proposals".

## The Knowledge Base

The KB is the accumulated clinical state for a session, held in an in-memory
`Map<string, KnowledgeBase>` keyed by `sessionId`
(`knowledge-base.ts:71`). It is the prompt context for flows 1–4 and is mutated
only by flow 1 (transcription extraction).

### Shape — `services/knowledge-base.ts:54`

```ts
interface KnowledgeBase {
	sessionId: string;
	entries: KnowledgeEntry[];      // raw transcript log: { evidenceId, text, timestamp }
	symptoms: Symptom[];
	clinicalFacts: ClinicalFact[];
	differentials: DifferentialDiagnosis[];
	evidences: Evidence[];
	checklist: ChecklistItem[];
	updatedAt: string;
}
```

### Rehydration

`ensureKnowledgeBase(sessionId, state)` (`knowledge-base.ts:251`) rebuilds the
in-memory KB from a persisted `ConsultationState` if the map has no entry
(e.g. after a backend restart). Called from `getSession`, `processTranscription`,
`answerChat`, `generateSoap`, and `refineNote`. If you add a new LLM-touching
route, call `ensureKnowledgeBase` before reading the KB.

### Default checklist

`DEFAULT_CHECKLIST` (`knowledge-base.ts:10`) seeds 5 HPI/History/Safety
questions (`c1`–`c5`) into every new KB. The LLM updates these by **exact `id`**
in flow 1 — unknown IDs are silently dropped by the merge.

## `buildKnowledgeBaseContext(kb)` — the shared prompt injector

`knowledge-base.ts:190`. Called by **every** prompt builder (transcription, chat,
SOAP, refine). Produces a single text block with 5 sections, in this order:

1. **Prior transcript history** — every `kb.entries`, each prefixed
   `[evidenceId]`. **Unbounded** — there is no truncation, recency window, or
   token budget.
2. **Known symptoms** — `name: severity=…, duration=…, confidence=…%, evidenceId=…`
3. **Clinical facts** — `key: value`
4. **Current differentials** — `diagnosis (conf%): supports=[…], missing=[…]`
5. **Checklist status** — `[status] (id:X) question`

The context is built **before** a new transcript snippet is ingested, so every
entry already in the KB is treated as prior history. This is what makes the LLM
"refine across the whole session" rather than re-derive from scratch each turn.

> No caching of this string is implemented — it is recomputed on every call.

## Central data shapes

Defined in `apps/backend/src/schemas/index.ts`.

### `AIResponse` (the wire format returned to the frontend, `:332`)

```ts
{
	evidences?: Evidence[];               // only the single new evidence on transcribe
	extractedSymptoms: Symptom[];
	clinicalFacts: ClinicalFact[];
	suggestedQuestions: string[];
	differentials: DifferentialDiagnosis[];
	checklistUpdates: ChecklistItem[];
}
```

On the transcribe route the arrays are populated with the **merged KB state**
(not the raw per-chunk LLM output), so the frontend always receives the full
post-merge snapshot.

### `TranscriptionResponseSchema` (LLM output contract, `prompts/schemas.ts:60`)

Same shape as `AIResponse` minus `evidences`. Crucially:
- `extractedSymptoms`, `clinicalFacts`, `differentials`, `checklistUpdates` use
  `safeArray(...)` which **silently drops** items that fail inner validation
  rather than failing the whole parse.
- `suggestedQuestions` uses plain `.default([])`.

### Sub-types

| Type | Key fields |
|------|-----------|
| `Symptom` | `id?, name, duration\|null, severity("mild"\|"moderate"\|"severe")\|null, notes\|null, confidence(0–1), evidenceId?` |
| `ClinicalFact` | `key, value, source("conversation"\|"exam"\|"history"), confidence(0–1)` |
| `DifferentialDiagnosis` | `id, diagnosis, confidence(0–1), supportingEvidence[{text, evidenceId?}], missingEvidence[{text, priority("high"\|"medium"\|"low"), mappedQuestion?}]` |
| `ChecklistItem` | `id, question, category, status("answered"\|"partial"\|"not_asked"), answer\|null, evidenceId?` |
| `Evidence` | `id, text, timestamp?, source("transcript"\|"manual")` |

## Merge strategies

### Backend — `ingestIntoKnowledgeBase` (`knowledge-base.ts:99`)

Runs after a successful flow-1 parse, before the response is built.

| Field | Strategy |
|-------|---------|
| `entries` | Append raw (always) |
| `evidences` | Append if `id` not already present |
| `symptoms` | Merge by `name`; keep first-mention `evidenceId`; update `duration`/`severity`/`notes` only if new value is non-null (`?? existing`); **always overwrite `confidence`** |
| `clinicalFacts` | Merge by `key`; replace only if `fact.confidence >= existing.confidence` |
| `differentials` | **Replace wholesale** if non-empty; keep previous if empty (parse-failure guard) |
| `checklist` | Merge by `id` — **existing IDs only**, unknown IDs ignored; always update `status`; `answer ?? existing.answer`; link `evidenceId` when newly answered |

### Frontend — `store/merge.ts`, called from `updateFromAI`

| Field | Function | Strategy |
|-------|----------|---------|
| `evidences` | `mergeEvidences` (`:4`) | By `id`; spread-merge |
| `symptoms` | `mergeSymptoms` (`:19`) | By `name`; same null-guard as backend |
| `clinicalFacts` | `mergeClinicalFacts` (`:73`) | By `key`; replace if `confidence >=` |
| `checklist` | `mergeChecklist` (`:43`) | By `id`, **then fallback to `question` match**; spread-merge |
| `differentials` | `preferNonEmpty` (`:89`) | Replace if non-empty, else keep previous |
| `suggestedQuestions` | `preferNonEmpty` | Replace if non-empty, else keep previous |

> Note the backend merges checklist by `id` only; the frontend also falls back
> to a `question` match. This is intentional (the frontend is more forgiving of
> LLM-generated IDs) but means the two layers can diverge.

## Concurrency: per-session transcription queue

`consultation-store.ts:281` maintains `transcriptionQueues: Map<string, Promise>`.
`processTranscription` chains each new chunk onto the previous promise for that
session, so overlapping STT chunks process sequentially. This protects the KB
read-modify-write cycle. Other flows (chat, SOAP, refine) do **not** serialize
against transcription — they read the KB as-is.

## Response parsing utilities — `prompts/parse-utils.ts`

- **`parseLLMJson(raw)`** (`:35`): strips markdown fences, tries `JSON.parse`;
  on failure tries `repairTruncated()` (closes unclosed braces/brackets, fixes
  unmatched quotes); on failure returns `{}`. **Used by flow 1 only.**
- **`safeArray(schema)`** (`prompts/schemas.ts`): wraps a `schema.array()` so
  items that fail inner validation are filtered out instead of failing the
  array parse.

Flows 3 (SOAP) and 6 (Judge) use raw `JSON.parse` with no fence stripping or
truncation repair. This inconsistency is flagged in
[README.md § Scope notes](./README.md).

## Auth posture

- `authMiddleware` (`index.ts:44`) guards `/sessions/*`, `/patients/*`, and
  `/transcribe-audio`. A valid Better Auth session is required for all clinical
  flows.
- `/eval/*` and `/health` are **public** — there is no `NODE_ENV` gate. See
  [06-llm-judge-eval.md](./06-llm-judge-eval.md).

## Mock mode

When `NEXT_PUBLIC_MOCK_MODE === "true"` (frontend env), `services/index.ts`
short-circuits every clinical call to local mocks — **no backend or LLM is
contacted**. This is for UI development only and bypasses all the flows in this
directory.

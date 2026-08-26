# Flow 1 — Transcription Extraction

The core clinical intelligence flow. Turns a transcript chunk into structured
clinical data (symptoms, facts, differentials, checklist updates, suggested
questions), merges it into the Knowledge Base, persists it, and ships the merged
snapshot to the frontend.

See [shared-infrastructure.md](./shared-infrastructure.md) for the KB, data
shapes, and merge strategies this flow relies on.

## Call chain

```
STT onTranscript callback
  └─ apps/web/src/store/consultation.ts:196   useConsultationStore.processTranscription(text)
       └─ apps/web/src/services/index.ts:51    processTranscription()
            └─ apps/web/src/services/consultation.ts:34  apiProcessTranscription()
                 └─ POST /v1/sessions/:id/transcribe
                      └─ apps/backend/src/routes/sessions.ts:187   route (operationId "processTranscription")
                           └─ apps/backend/src/services/consultation-store.ts:283  processTranscription() [queued]
                                └─ :299  processTranscriptionUnqueued()
                                     └─ apps/backend/src/services/llm.ts:22  processTranscriptionWithLLM()  ← THE LLM CALL
```

## Trigger

Every finalized STT transcript chunk, regardless of STT mode (webspeech /
whisper / hybrid). Also triggered manually by the eval runner
(`eval-runner.ts:37` `runSingleStep`) using an isolated KB map and no DB.

## Input

`processTranscriptionWithLLM(kb, newText, evidenceId, llmLanguage, patient)` —
`llm.ts:22`:

| Arg | Source |
|-----|--------|
| `kb` | Full accumulated KB (after `ensureKnowledgeBase`) |
| `newText` | The transcript chunk (`input.text`) |
| `evidenceId` | Pre-generated `ev_<timestamp>_<random>` from `processTranscriptionUnqueued:316` |
| `llmLanguage` | `input.llmLanguage ?? "th"` — passed from the frontend settings store |
| `patient` | `state.patient` from the persisted session |

## Prompt construction

Both rendered through Handlebars via `prompts/render.ts`.

### System — `builders.ts:39` → `templates/transcription-system.hbs`

`buildTranscriptionSystemPrompt(lang)` injects `langInstruction` (Thai or
English). States the JSON contract inline:
`extractedSymptoms`, `clinicalFacts`, `suggestedQuestions`, `differentials`,
`checklistUpdates` — and the rules for `evidenceId` linkage (every extracted
item may reference the current `evidenceId` so it can be tied back to this
transcript snippet).

### User — `builders.ts:45` → `templates/transcription-user.hbs`

`buildTranscriptionUserPrompt(kb, newText, evidenceId, patient)` injects:
- `patientCtx` — formatted patient (`Patient: name, age y/o gender. History: …`)
- `kbContext` — output of `buildKnowledgeBaseContext(kb)` (full KB, 5 sections —
  see [shared-infrastructure.md](./shared-infrastructure.md))
- `evidenceId` — the ID to attach to new items
- `newText` — the transcript chunk

Instructions: refine differentials against prior context, add only genuinely
new symptoms, update checklist items by exact `id`, cap differentials and
suggested questions at 5 each.

## LLM call — `llm.ts:42`

```ts
createChatCompletion({
	model: MODEL,                                   // PUBLIC_OPENROUTER_MODEL
	response_format: { type: "json_object" },
	messages,
	// max_tokens is commented out (line 44)
	// temperature: provider default
	// stream: false
});
// createChatCompletion (llm-client.ts) pins provider routing to Cerebras —
// see docs/flow/shared-infrastructure.md § "LLM client & model selection"
```

### Retry loop — `llm.ts:41`, `MAX_RETRIES = 2`

Up to **3 attempts**. A retry happens when:
- `parseTranscriptionResponse(lastRaw)` throws, **or**
- `finish_reason !== "stop"` **and** no useful data was extracted
  (empty `extractedSymptoms` **and** empty `differentials`).

Returns on the first attempt that either finishes cleanly or yields any
symptoms/differentials. Each retry is logged to stderr.

## Response parsing — `prompts/schemas.ts:70`

`parseTranscriptionResponse(lastRaw)`:
1. `parseLLMJson(raw)` (`parse-utils.ts:35`) — strips markdown fences, attempts
   `JSON.parse`, on failure runs `repairTruncated()` (closes unclosed
   braces/brackets, fixes unmatched quotes), on failure returns `{}`.
2. `TranscriptionResponseSchema.parse(...)` (`schemas.ts:60`) — validates
   structure. Uses `safeArray(...)` so items failing inner validation are
   **silently dropped** rather than failing the whole parse.

## Output effect

Back in `processTranscriptionUnqueued` (`consultation-store.ts:299`):

1. `ingestIntoKnowledgeBase(...)` (`knowledge-base.ts:99`) merges the parsed
   result into the in-memory KB. See
   [shared-infrastructure.md § Merge strategies](./shared-infrastructure.md#merge-strategies).
2. If `suggestedQuestions` is empty (e.g. parse fallback), the previous
   persisted suggestions are reused (`consultation-store.ts:348`).
3. The response built at `:355` contains the **merged KB arrays** (not the raw
   per-chunk LLM output), with `evidences: [evidence]` carrying only the single
   new evidence.
4. State is persisted to Prisma at `:373` (evidences, transcriptSegments,
   symptoms, clinicalFacts, checklist, differentials, suggestedQuestions).
5. Frontend `updateFromAI()` (`store/consultation.ts:415`) merges the response
   into Zustand. The last transcript segment also has its `evidenceId` patched
   in (`consultation.ts:212`) so transcript bubbles can show evidence tags.

## Error handling

| Condition | Behavior |
|-----------|----------|
| Parse fails after all 3 attempts | Returns all-empty `AIResponse` payload (no throw) — `llm.ts:82`. The empty differentials array is rejected by the merge guard, so the prior KB state survives. |
| `processTranscription` throws | Route handler catches → `500 { error: "LLM processing failed" }` (`sessions.ts:246`) |
| Session not found | Returns `null` → `404 { error: "Session not found" }` |
| Rapid overlapping chunks | Serialized per-session by `transcriptionQueues` (`consultation-store.ts:281`); no lost evidences |

## Files touched when this flow changes

If you edit any of these, update this doc — see `.claude/CLAUDE.md` →
"Documentation Maintenance":

- `apps/backend/src/services/llm.ts` (the LLM call + retry loop)
- `apps/backend/src/services/consultation-store.ts` (queue + ingestion + persistence)
- `apps/backend/src/services/knowledge-base.ts` (KB shape, merge, context builder)
- `apps/backend/src/prompts/builders.ts` (`buildTranscription*Prompt`)
- `apps/backend/src/prompts/templates/transcription-system.hbs`
- `apps/backend/src/prompts/templates/transcription-user.hbs`
- `apps/backend/src/prompts/schemas.ts` (`TranscriptionResponseSchema`, `parseTranscriptionResponse`)
- `apps/backend/src/prompts/parse-utils.ts` (`parseLLMJson`, `repairTruncated`)
- `apps/backend/src/routes/sessions.ts` (the `/sessions/:id/transcribe` route)
- `apps/web/src/store/consultation.ts` (`processTranscription`, `updateFromAI`)
- `apps/web/src/store/merge.ts` (frontend merge functions)
- `apps/web/src/services/consultation.ts` (`apiProcessTranscription`)

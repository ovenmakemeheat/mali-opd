# Flow 4 — Refine Note

Rewrites an existing free-text note according to a doctor's instruction, using
the session KB as context.

## Call chain

```
DoctorNoteTab.handleRefine()
  └─ apps/web/src/components/doctor-note-tab.tsx:62   handleRefine()
       └─ apps/web/src/services/consultation.ts:135   refineNote()
            └─ POST /v1/sessions/:id/refine
                 └─ apps/backend/src/routes/sessions.ts:413   route (operationId "refineNote")
                      └─ apps/backend/src/services/consultation-store.ts:425  refineNote()
                           └─ apps/backend/src/services/llm.ts:119  refineNoteWithLLM()  ← THE LLM CALL
```

## Trigger

Doctor types an instruction in the note-tab's AI-refine bar (e.g. "make it
more concise", "add dosing") and hits Enter/Send.

## Input

`refineNoteWithLLM(session, kb, noteContent, prompt, llmLanguage)` — `llm.ts:119`:

| Arg | Source |
|-----|--------|
| `session` | Persisted `ConsultationState` |
| `kb` | Full KB after `ensureKnowledgeBase` |
| `noteContent` | `body.noteContent` — the current note text (may be empty) |
| `prompt` | `body.prompt` — the refinement instruction |
| `llmLanguage` | `body.llmLanguage ?? "th"` — from the frontend settings store |

## Prompt construction

### System — `builders.ts:79` → `templates/refine-note-system.hbs`

`buildRefineNoteSystemPrompt(lang)` injects `langSuffix` (e.g.
`" Respond in English."`). Instructs: "Return ONLY the refined note text — no
JSON, no markdown fences."

### User — `builders.ts:83` → `templates/refine-note-user.hbs`

`buildRefineNoteUserPrompt(session, kb, noteContent, instruction)` injects:
- `patientCtx` — formatted patient
- `kbContext` — full KB via `buildKnowledgeBaseContext` (5 sections)
- `noteContent` — the current note text, or `"(empty)"` if blank
- `instruction` — the refinement instruction

## LLM call — `llm.ts:126`

```ts
client.chat.completions.create({
	model: MODEL,
	messages: [
		{ role: "system", content: buildRefineNoteSystemPrompt(llmLanguage) },
		{ role: "user",   content: buildRefineNoteUserPrompt(session, kb, noteContent, prompt) },
	],
});
```

- **No `response_format`** — free text.
- **No `max_tokens`, `temperature`, `stream`.**
- **No retry loop.**

## Response parsing

None — `response.choices[0]?.message?.content?.trim() ?? "Unable to generate a response."`
(`llm.ts:140`). Plain string.

## Output effect

- Route returns `{ result: string }` (`sessions.ts:464`).
- Frontend `DoctorNoteTab` replaces the active note tab's content with `result`
  (`doctor-note-tab.tsx:75`).
- **Not persisted to DB by this flow.** The note itself is later saved through
  the note editor's own persistence path; the refine call only produces the new
  text.
- **Not merged into the KB.**

## Error handling

| Condition | Behavior |
|-----------|----------|
| LLM throws | Route catches → `500 { error: "Note refinement failed" }` (`sessions.ts:465`) |
| Frontend fetch fails | `DoctorNoteTab` shows `t.refineError` banner |
| Session not found | Returns `null` → `404` |

## Files touched when this flow changes

- `apps/backend/src/services/llm.ts` (`refineNoteWithLLM`)
- `apps/backend/src/services/consultation-store.ts` (`refineNote`)
- `apps/backend/src/prompts/builders.ts` (`buildRefineNote*Prompt`)
- `apps/backend/src/prompts/templates/refine-note-system.hbs`
- `apps/backend/src/prompts/templates/refine-note-user.hbs`
- `apps/backend/src/routes/sessions.ts` (the `/sessions/:id/refine` route)
- `apps/backend/src/schemas/index.ts` (`RefineNoteInputSchema`, `RefineNoteResponseSchema`)
- `apps/web/src/components/doctor-note-tab.tsx`
- `apps/web/src/services/consultation.ts` (`refineNote`)

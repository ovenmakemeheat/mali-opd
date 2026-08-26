# Flow 4 — Refine Note

Rewrites an existing free-text note according to a doctor's instruction, using
the session KB as context.

## Call chain

```
DoctorNoteTab.runInstruction(instruction)
  └─ apps/web/src/components/doctor-note-tab.tsx:71   runInstruction()
       └─ apps/web/src/services/consultation.ts:135   refineNote()
            └─ POST /v1/sessions/:id/refine
                 └─ apps/backend/src/routes/sessions.ts:413   route (operationId "refineNote")
                      └─ apps/backend/src/services/consultation-store.ts:425  refineNote()
                           └─ apps/backend/src/services/llm.ts:119  refineNoteWithLLM()  ← THE LLM CALL
```

## Trigger

Two entry points, both funnel through `runInstruction(instruction, newLabel?)`
(`doctor-note-tab.tsx:71`):

1. **Freeform refine** — doctor types an instruction in the note-tab's AI-refine
   bar (e.g. "make it more concise", "add dosing") and hits Enter/Send
   (`handleRefine` → `:105`).
2. **Note presets (templates)** — doctor picks a preset from the "Templates"
   dropdown in the note-tab header (`handlePreset` → `:113`). Presets are defined
   in `apps/web/src/lib/note-presets.ts` as precise instruction strings with
   exact heading structures (OPD Card, Consultation Note, SOAP Progress Note,
   Referral Letter, Discharge Summary). Selecting one runs `refineNote` with the
   preset's instruction and renames the active tab to the preset label.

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
`" Respond in English."`). Instructs the model to produce a **well-structured,
formal clinical document in GitHub-flavored Markdown**: `#`/`##`/`###` headings
for sections, `**bold**` for field labels/values, and `-`/`1.` lists for
enumerations. It returns ONLY the Markdown document — no code fences, no JSON,
no commentary. The markdown is what round-trips through the Lexical editor
(`$convertFromMarkdownString`), so headings/bold/lists render styled on reload.

### User — `builders.ts:83` → `templates/refine-note-user.hbs`

`buildRefineNoteUserPrompt(session, kb, noteContent, instruction)` injects:
- `patientCtx` — formatted patient
- `kbContext` — full KB via `buildKnowledgeBaseContext` (5 sections)
- `noteContent` — the current note text, or `"(empty)"` if blank
- `instruction` — the refinement instruction

## LLM call — `llm.ts:126`

```ts
createChatCompletion({
	model: MODEL,
	messages: [
		{ role: "system", content: buildRefineNoteSystemPrompt(llmLanguage) },
		{ role: "user",   content: buildRefineNoteUserPrompt(session, kb, noteContent, prompt) },
	],
});
// createChatCompletion (llm-client.ts) pins provider routing to Cerebras —
// see docs/flow/shared-infrastructure.md § "LLM client & model selection"
```

- **No `response_format`** — free text.
- **No `max_tokens`, `temperature`, `stream`.**
- **No retry loop.**

## Response parsing

None — `response.choices[0]?.message?.content?.trim() ?? "Unable to generate a response."`
(`llm.ts:140`). Plain string (markdown-formatted).

## Output effect

- Route returns `{ result: string }` (markdown) (`sessions.ts:464`).
- Frontend `DoctorNoteTab` replaces the active note tab's content with `result`
  and (for presets) renames the tab. Because note content is now stored/edited
  as **markdown**, `RichEditor` parses it via `$convertFromMarkdownString` and
  the refined document renders with headings/bold/lists.
- **Not persisted to DB by this flow.** Notes are persisted separately through
  `PUT /v1/sessions/:id/notes` (`saveDoctorNotes` in `services/consultation.ts`
  → `saveDoctorNotes` in `consultation-store.ts` → the `doctorNotes` JSON column
  on `ConsultationSession`). `DoctorNoteTab` triggers this on manual Save and a
  debounced autosave; it also loads persisted notes on mount via `getSession`.
  The refine call only produces the new text.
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
- `apps/backend/src/routes/sessions.ts` (the `/sessions/:id/refine` and
  `/sessions/:id/notes` routes)
- `apps/backend/src/schemas/index.ts` (`RefineNoteInputSchema`,
  `RefineNoteResponseSchema`, `DoctorNoteSchema`, `SaveNotesInputSchema`,
  `SaveNotesResponseSchema`)
- `apps/backend/src/services/consultation-store.ts` (`refineNote`,
  `saveDoctorNotes`, `dbSessionToState.doctorNotes`)
- `apps/backend/src/services/note-utils.ts` (`normalizeDoctorNotes`)
- `packages/db/prisma/schema/consultation.prisma` (`doctorNotes` JSON column)
- `apps/web/src/components/doctor-note-tab.tsx`
- `apps/web/src/components/rich-editor.tsx` (markdown round-trip:
  `$convertToMarkdownString` / `$convertFromMarkdownString`)
- `apps/web/src/lib/note-presets.ts` (`NOTE_PRESETS` — preset instruction templates)
- `apps/web/src/lib/note-export.ts` + `note-export-client.ts` (markdown →
  HTML/docx export used by the note-tab Export dropdown)
- `apps/web/src/services/consultation.ts` (`refineNote`, `saveDoctorNotes`)
- `apps/web/src/types/index.ts` (`DoctorNoteSchema`, `ConsultationState.doctorNotes`)

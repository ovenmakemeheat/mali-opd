# Flow 3 — SOAP Generation

Synthesizes the accumulated KB into a four-section SOAP clinical note.

## Call chain

```
SoapTab.handleGenerate()
  └─ apps/web/src/components/soap-tab.tsx:46   handleGenerate()
       └─ apps/web/src/services/consultation.ts:126  generateSoap()
            └─ POST /v1/sessions/:id/soap
                 └─ apps/backend/src/routes/sessions.ts:361   route (operationId "generateSoap")
                      └─ apps/backend/src/services/consultation-store.ts:407  generateSoap()
                           └─ apps/backend/src/services/llm.ts:152  generateSoapWithLLM()  ← THE LLM CALL
```

## Trigger

Doctor clicks **Generate** on the SOAP tab.

## Input

`generateSoapWithLLM(session, kb, llmLanguage)` — `llm.ts:152`:

| Arg | Source |
|-----|--------|
| `session` | Persisted `ConsultationState` |
| `kb` | Full KB after `ensureKnowledgeBase` |
| `llmLanguage` | `body.llmLanguage ?? "th"` — passed from the frontend settings store |

## Prompt construction

### System — `builders.ts:99` → `templates/soap-system.hbs`

`buildSoapSystemPrompt(lang)` injects `langInstruction` (`SOAP_LANG[lang]`).
States the inline JSON contract: `{ subjective, objective, assessment, plan }`.

### User — `builders.ts:103` → `templates/soap-user.hbs`

`buildSoapUserPrompt(session, kb)` injects:
- `patientCtx` — formatted patient
- `kbContext` — full KB via `buildKnowledgeBaseContext` (5 sections)
- An instruction to "Generate a complete SOAP note"

## LLM call — `llm.ts:157`

```ts
createChatCompletion({
	model: MODEL,
	response_format: { type: "json_object" },
	messages: [
		{ role: "system", content: buildSoapSystemPrompt(llmLanguage) },
		{ role: "user",   content: buildSoapUserPrompt(session, kb) },
	],
});
// createChatCompletion (llm-client.ts) pins provider routing to Cerebras —
// see docs/flow/shared-infrastructure.md § "LLM client & model selection"
```

- **No `max_tokens`, `temperature`, `stream`.**
- **No retry loop.**

## Response parsing — `llm.ts:168`

```ts
const raw = response.choices[0]?.message?.content ?? "{}";
try {
	return SoapResponseSchema.parse(JSON.parse(raw));
} catch {
	return { subjective: "", objective: "", assessment: "", plan: "" };
}
```

> **Inconsistency:** SOAP uses raw `JSON.parse` — no markdown-fence stripping
> and no `repairTruncated()` like flow 1. If the model wraps output in fences or
> truncates, this silently returns empty sections. See
> [README.md § Scope notes](./README.md#scope-notes--known-inconsistencies).

## Output effect

- Route returns the `{ subjective, objective, assessment, plan }` object
  (`sessions.ts:404`).
- Frontend `SoapTab` holds it in local `soap` state (`soap-tab.tsx:54`),
  editable in textareas.
- **Not persisted to DB. Not merged into the KB.** Ephemeral — regenerating
  overwrites the previous draft.

## Error handling

| Condition | Behavior |
|-----------|----------|
| Zod parse fails | Returns all-empty SOAP object (`llm.ts:170`) |
| LLM throws | Route catches → `500 { error: "SOAP generation failed" }` (`sessions.ts:405`) |
| Frontend fetch fails | `SoapTab` shows `t.soapError` banner |
| Session not found | Returns `null` → `404` |

## Files touched when this flow changes

- `apps/backend/src/services/llm.ts` (`generateSoapWithLLM`, `SoapResponse`)
- `apps/backend/src/services/consultation-store.ts` (`generateSoap`)
- `apps/backend/src/prompts/builders.ts` (`buildSoap*Prompt`)
- `apps/backend/src/prompts/templates/soap-system.hbs`
- `apps/backend/src/prompts/templates/soap-user.hbs`
- `apps/backend/src/prompts/schemas.ts` (`SoapResponseSchema`)
- `apps/backend/src/routes/sessions.ts` (the `/sessions/:id/soap` route)
- `apps/backend/src/schemas/index.ts` (`SoapInputSchema`, `SoapResponseSchema`)
- `apps/web/src/components/soap-tab.tsx`
- `apps/web/src/services/consultation.ts` (`generateSoap`)

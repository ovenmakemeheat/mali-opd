# Flow 2 — Chat Q&A

Free-text clinical decision support. The doctor types a question in the chat
drawer; the LLM answers using the full session KB as context.

## Call chain

```
ChatDrawer.sendMessage()
  └─ apps/web/src/components/chat-drawer.tsx:41   sendMessage()
       └─ apps/web/src/services/index.ts:83       chatWithSession()
            └─ apps/web/src/services/consultation.ts:105  chatSession()
                 └─ POST /v1/sessions/:id/chat
                      └─ apps/backend/src/routes/sessions.ts:254   route (operationId "chatQA")
                           └─ apps/backend/src/services/consultation-store.ts:389  answerChat()
                                └─ apps/backend/src/services/llm.ts:94  answerChatWithLLM()  ← THE LLM CALL
```

## Trigger

Doctor types a question (or clicks a starter question) in the right-rail
`ChatDrawer`.

## Input

`answerChatWithLLM(session, kb, question, llmLanguage)` — `llm.ts:94`:

| Arg | Source |
|-----|--------|
| `session` | Persisted `ConsultationState` |
| `kb` | Full KB after `ensureKnowledgeBase` |
| `question` | `body.question` |
| `llmLanguage` | **Always `"th"`** — see "Known issues" below |

## Prompt construction

### System — `builders.ts:61` → `templates/chat-system.hbs`

`buildChatSystemPrompt(lang)` injects `langSuffix` (e.g. `" Respond in Thai."`).
Defines the clinical assistant role and instructs the model to base its answer
on the full session knowledge base.

### User — `builders.ts:65` → `templates/chat-user.hbs`

`buildChatUserPrompt(session, kb, question)` injects:
- `patientCtx` — formatted patient
- `kbContext` — full KB via `buildKnowledgeBaseContext` (5 sections)
- `question` — the doctor's question

## LLM call — `llm.ts:100`

```ts
createChatCompletion({
	model: MODEL,
	messages: [
		{ role: "system", content: buildChatSystemPrompt(llmLanguage) },
		{ role: "user",   content: buildChatUserPrompt(session, kb, question) },
	],
});
// createChatCompletion (llm-client.ts) pins provider routing to Cerebras —
// see docs/flow/shared-infrastructure.md § "LLM client & model selection"
```

- **No `response_format`** — free text.
- No `max_tokens`, `temperature`, `stream`.
- **No retry loop** (unlike flow 1).

## Response parsing

None — `response.choices[0]?.message?.content?.trim() ?? "Unable to generate a response."`
(`llm.ts:111`). Plain string returned to the client.

## Output effect

- Route returns `{ answer: string }` (`sessions.ts:312`).
- Frontend `ChatDrawer` appends it to a local `messages` array
  (`chat-drawer.tsx`).
- **Not persisted to DB. Not merged into the KB.** The chat history lives only
  in component state for the lifetime of the consultation view.

## Error handling

| Condition | Behavior |
|-----------|----------|
| LLM throws | Route handler catches → `500 { error: "LLM processing failed" }` (`sessions.ts:313`) |
| Frontend fetch fails | `ChatDrawer` catches → shows `"Sorry, I couldn't process your question."` (`chat-drawer.tsx:58`) |
| Session not found | `answerChat` returns `null` → `404` |

## Known issues

- **`llmLanguage` is not wired through.** `ChatInputSchema`
  (`schemas/index.ts`) only declares `question`. The route handler
  (`sessions.ts:304`) passes only `body.question`; `answerChat`
  (`consultation-store.ts:389`) has no language parameter; `answerChatWithLLM`
  therefore always uses the `"th"` default. This is inconsistent with flows 1, 3,
  and 4, which all honor the frontend settings-store language. If you fix this,
  update this doc and [shared-infrastructure.md § Scope notes](./README.md#scope-notes--known-inconsistencies).

## Files touched when this flow changes

- `apps/backend/src/services/llm.ts` (`answerChatWithLLM`)
- `apps/backend/src/services/consultation-store.ts` (`answerChat`)
- `apps/backend/src/prompts/builders.ts` (`buildChat*Prompt`)
- `apps/backend/src/prompts/templates/chat-system.hbs`
- `apps/backend/src/prompts/templates/chat-user.hbs`
- `apps/backend/src/routes/sessions.ts` (the `/sessions/:id/chat` route)
- `apps/backend/src/schemas/index.ts` (`ChatInputSchema`)
- `apps/web/src/components/chat-drawer.tsx`
- `apps/web/src/services/consultation.ts` (`chatSession`)

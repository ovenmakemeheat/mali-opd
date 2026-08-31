# Flow 2 — Chat Q&A

Free-text clinical decision support. The doctor types a question in the chat
drawer; the LLM answers using the full session KB as context.

## Call chain

```
ChatDrawer.sendMessage()
  └─ apps/web/src/components/chat-drawer.tsx:41   sendMessage()
       └─ apps/web/src/services/index.ts:154      chatWithSession()
            └─ apps/web/src/services/consultation.ts:138  chatSession()
                 └─ POST /v1/sessions/:id/chat
                      └─ apps/backend/src/routes/sessions.ts:254   route (operationId "chatQA")
                           └─ apps/backend/src/services/consultation-store.ts:389  answerChat()
                                └─ apps/backend/src/services/llm.ts:94  answerChatWithLLM()  ← THE LLM CALL
```

## Trigger

Doctor types a question (or clicks a starter question) in the right-rail
`ChatDrawer`.

### Client-side seeded answers (bypass the LLM call)

`chatWithSession` (`apps/web/src/services/index.ts`) calls
`getSeededDemoAnswer(question)`, a local helper that checks four
detector/builder pairs in order, *before* the `MOCKUP_MODE` branch. If any
detector matches, it resolves with that builder's canned string after a fake
600ms delay and **never calls the backend** — this applies in both mock and
real (`MOCKUP_MODE=false`) modes. Each pair lives in its own `lib/*-demo.ts`
file and follows the same shape: a keyword-regex detector plus a builder that
returns markdown text ending in a fenced JSON block matched to a schema in
`lib/chat-markdown.ts`.

| Detector | File | Trigger keywords (Thai/English) | Fence | Card |
|---|---|---|---|---|
| `isHeatstrokeTrendQuestion` | `lib/heatstroke-trend.ts` | "ลมแดด", "ฮีทสโตรก", "heat stroke", "heat exhaustion" | ` ```trend ` | Local case-count bar chart |
| `isGeoTrendQuestion` | `lib/geo-trend-demo.ts` | a trend word ("เทรนด์"/"แนวโน้ม"/"trend") **and** an area/cardiac word ("พื้นที่"/"เขต"/"กรุงเทพ"/"cardiac event") | ` ```geo-trend ` | Bar chart + nearby-district comparison |
| `isHospitalDbQuestion` | `lib/hospital-db-demo.ts` | "ประวัติ...รพ.อื่น", "ฐานข้อมูลกลาง/โรงพยาบาล", "central (hospital) db", "cross-hospital" | ` ```hospital-db ` | Cross-hospital record list |
| `isPharmacyQuestion` | `lib/pharmacy-demo.ts` | "ร้านยา", "เภสัชกรรม", "มีในคลัง", "คลังยา", "pharmacy", "stock ... ยา/drug" | ` ```pharmacy ` | Per-drug stock status list |

None of these are real data sources — they're demo seeds that frame the
answer as if a database/pharmacy/network search happened (e.g. "จากการค้นข้อมูล
OPD ในเครือข่ายพื้นที่ พบว่า..."). The heatstroke and geo-trend demos keep case
counts single-digit (2→9 over 4 weeks) and state deltas as raw counts rather
than percentages, so the numbers read as a plausible single-clinic trend
rather than an implausible spike. The hospital-db demo attaches a
`matchConfidence` and `lastSyncedAt` to every record so it doesn't read as an
unverified/complete result. Add a new seeded demo by creating another
`lib/<name>-demo.ts` detector/builder pair, adding its schema + `ChatBlock`
variant + fence handling in `chat-markdown.ts`, a render view in
`chat-message-content.tsx`, and wiring the pair into
`getSeededDemoAnswer` in `services/index.ts`.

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
on the full session knowledge base. Also gives an itemized, example-driven
markdown formatting spec (rewritten from an earlier one-paragraph version
after observing real failures — see below) targeting a ~380px chat panel:

- `**bold**` for key terms/diagnoses/values, `*italic*` for secondary emphasis.
- `"- "`/`"1. "` lists, one item per real line break.
- A `(NN%)` suffix on a differential's name, e.g. `"- CVS (55%)"`, renders
  automatically as a colored likelihood badge.
- GFM pipe tables **only** for a short side-by-side comparison (differentials
  vs. 1-2 short columns) — the prompt spells out the exact required shape
  (header row, `---` separator row, data rows) with a worked example, and
  says every cell must be one short single-line phrase.
- Broad multi-category summaries (patient overview, history across several
  topics) must **not** use a table — a table cell can't hold multi-line
  content — and instead use a `**bold**` category label on its own line
  followed by a short bullet list, repeated per category, with a worked
  Thai-language example in the prompt itself.
- A blockquote callout: `"> ⚠️ "` for urgent/red-flag emphasis, plain `"> "`
  for other notable notes.
- No markdown headers, code blocks, HTML tags, or CSS/style attributes.

This spec must stay in sync with what `apps/web/src/lib/chat-markdown.ts`
(`parseChatMarkdown`) can actually parse, and the panel width note must stay
in sync with the `w-96` drawer width in `chat-drawer.tsx`. Two rules exist
specifically because the model doesn't reliably follow plain instructions on
its own, so the parser also defends against the failure defensively rather
than only prompting against it:
- Tables: the model reaches for a table on comparison *and* broad-summary
  questions regardless of instruction, and has been observed emitting a
  table with no `---` separator row (silently unparseable) or with multiple
  facts crammed into one cell — hence the explicit shape example and the
  "no table for broad summaries" rule above, on top of `parseChatMarkdown`
  already requiring the separator row to recognize a table at all.
- `<br>` tags: observed emitting a whole numbered list as one line joined by
  literal `<br>` tags instead of real line breaks. `parseChatMarkdown`
  normalizes `<br>`/`<br/>` (any case) to a real line break before parsing as
  a defensive fallback; this is consumed purely as a line-break signal and
  never reaches the DOM as markup.

Raw HTML/CSS is never supported regardless of how the request is framed:
it's an XSS/style-injection vector on untrusted model output, so all visual
variety (badge, table, callout, bold/italic) comes from structured node/block
types that we parse and style ourselves — e.g. badge tone/color is computed
from the parsed percentage (`badgeTone`: ≥60% high/red, ≥40% medium/yellow,
else low/green — same breakpoints as `toPriority` in `dynamic-section.tsx`)
— never from model-provided markup or styles.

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
- AI-role messages are rendered through `ChatMessageContent`
  (`chat-message-content.tsx`), which runs the raw answer string through
  `parseChatMarkdown` (`lib/chat-markdown.ts`) and renders the resulting
  blocks as JSX (`<p>`/`<ul>`/`<ol>`/`<table>`/`<strong>`/`<em>` — tables
  wrapped in a horizontally scrolling container since the drawer is `w-96`
  (widened from `w-72`) — plus a
  callout block for blockquotes: warning tone, `AlertTriangle` icon, when the
  quoted text starts with `⚠️`/`🚩`, otherwise an `Info`-icon neutral tone).
  Within list items only, a `(NN%)` pattern is extracted by `extractBadges`
  into a standalone `badge` inline node and rendered as a colored pill
  (`BADGE_STYLE` in `chat-message-content.tsx`: high/red ≥60%, medium/yellow
  ≥40%, low/green otherwise) — this is auto-detected from the model's own
  differential-diagnosis-with-percentage phrasing, not a new syntax the model
  has to learn.
  A ` ```trend ` fenced JSON block (validated against `TrendCardSchema` in
  `chat-markdown.ts`) renders as a small bar-chart card (`TrendCardView` in
  `chat-message-content.tsx`) — title, optional location, a bar per data
  point, and an optional delta line. Three sibling fence types follow the
  same mechanism, each validated against its own schema in
  `chat-markdown.ts` and rendered by its own view in
  `chat-message-content.tsx`: ` ```geo-trend ` (`GeoTrendCardSchema` →
  `GeoTrendCardView` — the trend bar chart plus a nearby-district comparison
  strip), ` ```hospital-db ` (`HospitalDbCardSchema` → `HospitalDbCardView` —
  a list of cross-hospital records with date/finding/match-confidence), and
  ` ```pharmacy ` (`PharmacyCardSchema` → `PharmacyCardView` — a per-drug
  stock-status list with a colored pill for good/low/out). None of these four
  fence types are part of the LLM's prompted markdown spec above; they only
  exist for the client-seeded demo answers (see "Client-side seeded answers"
  above). Invalid JSON, or JSON that fails the matching schema, in any of
  these fences falls back to a plain paragraph rather than throwing, since a
  real model answer could in theory contain one of these fence sequences.
  **Never rendered via `dangerouslySetInnerHTML`, and no model-provided CSS
  is ever applied** — chat answers are untrusted model output, so only this
  fixed, hand-parsed subset is ever turned into markup; all class names/icons
  are chosen by our code from the block's `type`/`tone`, never from the
  model's text. Arbitrary HTML/CSS in a response is displayed as literal
  text, not executed or applied. Doctor-role messages (the typed question)
  are rendered as plain text, unparsed.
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
- `apps/web/src/components/chat-message-content.tsx`
- `apps/web/src/lib/chat-markdown.ts` (`parseChatMarkdown`, `parseCardFenceBlock`)
- `apps/web/src/services/consultation.ts` (`chatSession`)
- `apps/web/src/services/index.ts` (`chatWithSession`, `getSeededDemoAnswer`)
- `apps/web/src/lib/heatstroke-trend.ts`
- `apps/web/src/lib/geo-trend-demo.ts`
- `apps/web/src/lib/hospital-db-demo.ts`
- `apps/web/src/lib/pharmacy-demo.ts`

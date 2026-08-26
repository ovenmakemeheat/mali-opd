# Flow 6 — LLM Judge (Eval Only)

Scores a stored eval result with an LLM acting as a senior clinical evaluator.
**Not part of the clinical pipeline** — dev tool only.

## Call chain

```
Eval Results UI
  └─ apps/web/src/services/eval.ts:136   runJudge()
       └─ POST /v1/eval/judge/:resultId
            └─ apps/backend/src/routes/eval.ts:110   route (operationId implicit)
                 └─ apps/backend/src/services/llm-judge.ts:9  evaluateWithLlmJudge()  ← THE LLM CALL
```

## Trigger

User clicks **Run Judge** on a stored eval result in the `/eval` dashboard.

## Auth posture

`/eval/*` is **public** — no Better Auth session required, and **not gated by
`NODE_ENV`** despite what older design docs may claim. The eval router is
mounted unconditionally. See
[README.md § Scope notes](./README.md#scope-notes--known-inconsistencies).

## Input

`evaluateWithLlmJudge(testCase, result)` — `llm-judge.ts:9`:

| Arg | Source |
|-----|--------|
| `testCase` | The `EvalTestCase` fixture (steps, patient, expected outcome) |
| `result` | The `EvalResult` whose `finalState` (symptoms, differentials, facts, checklist) is being judged |

## Prompt construction

### System — `builders.ts:115` → `templates/judge-system.hbs`

`buildJudgeSystemPrompt()`. Defines the senior clinical evaluator role, the
three scoring axes — **Clinical Accuracy / Completeness / Relevance** (each
1–5), and the JSON output shape.

### User — `builders.ts:119` → `templates/judge-user.hbs`

`buildJudgeUserPrompt(testCase, result)` injects:
- `steps` — each transcript step (`stepNumber`, `label`, `transcript`)
- `patient` + `patientHistory`
- `symptomsJson`, `differentialsJson`, `clinicalFactsJson`, `checklistJson` —
  the AI's actual output, pretty-printed
- `expectedSymptoms`, `expectedDifferentials`, `expectedClinicalFacts`,
  `expectedChecklist` — the ground truth
- `shouldNotContain` — optional negative expectations

## LLM call — `llm-judge.ts:13`

```ts
createChatCompletion({
	model: MODEL,                                   // shares PUBLIC_OPENROUTER_MODEL with flows 1–4
	response_format: { type: "json_object" },
	messages: [
		{ role: "system", content: buildJudgeSystemPrompt() },
		{ role: "user",   content: buildJudgeUserPrompt(testCase, result) },
	],
});
// createChatCompletion (llm-client.ts) pins provider routing to Cerebras —
// see docs/flow/shared-infrastructure.md § "LLM client & model selection"
```

- **No `max_tokens`, `temperature`, `stream`.**
- **No retry loop.**

## Response parsing — `llm-judge.ts:25`

`parseJudgeResponse(raw)` (`prompts/schemas.ts:102`) →
`JudgeResponseSchema.parse(JSON.parse(raw))`.

> **Inconsistency:** like SOAP (flow 3), this uses raw `JSON.parse` with no
> fence-stripping or truncation repair — unlike flow 1.

## Output effect

- The parsed result is merged with `{ model: MODEL }` and stored on the
  in-memory eval result via `setEvalResultJudge` (`eval-runner.ts:215`).
- Returned to the frontend and shown in the judge card UI.
- **Never touches the clinical KB or the database.** Eval state is in-memory
  only.

On parse failure (`llm-judge.ts:30`): returns grade `"F"`, all scores `0`,
`reasoning: "Failed to parse judge response"`,
`concerns: ["LLM judge returned invalid JSON"]`.

## Relationship to flow 1

The eval runner **reuses** flow 1's LLM call. `runSingleStep`
(`eval-runner.ts:37`) and `runTestCase` (`:135`) call
`processTranscriptionWithLLM` directly with an isolated `evalKbs` Map — no DB,
no HTTP. So changes to flow 1's prompt or parsing also affect eval runs; update
[01-transcription-extraction.md](./01-transcription-extraction.md) when those
change.

## Error handling

| Condition | Behavior |
|-----------|----------|
| Zod parse fails | Returns grade "F" with zeros (`llm-judge.ts:30`) |
| LLM throws | Route catches → `500` |

## Files touched when this flow changes

- `apps/backend/src/services/llm-judge.ts` (`evaluateWithLlmJudge`)
- `apps/backend/src/services/eval-runner.ts` (`setEvalResultJudge`, `runSingleStep`)
- `apps/backend/src/prompts/builders.ts` (`buildJudge*Prompt`)
- `apps/backend/src/prompts/templates/judge-system.hbs`
- `apps/backend/src/prompts/templates/judge-user.hbs`
- `apps/backend/src/prompts/schemas.ts` (`JudgeResponseSchema`, `parseJudgeResponse`)
- `apps/backend/src/routes/eval.ts` (the `/eval/judge/:resultId` route)
- `apps/backend/src/eval/types.ts` (`LlmJudgeResult`, `EvalResult`, `EvalTestCase`)
- `apps/web/src/services/eval.ts` (`runJudge`)

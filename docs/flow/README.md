# LLM Flow Documentation

This directory is the **authoritative source of truth** for every LLM call path in
Mali OPD. Each flow is documented with its entry points, inputs, prompt
construction, LLM call parameters, response parsing, output effect, and error
handling, with `file:line` references into the implementation.

> **Rule (see `.claude/CLAUDE.md` → "Documentation Maintenance"):** any change
> to a file that participates in an LLM flow **must** be accompanied by an
> update to the matching doc here. Do not let these docs drift from the code.

## System at a Glance

All AI traffic is routed through **OpenRouter** (`https://openrouter.ai/api/v1`).
There are exactly **6 distinct LLM touchpoints**:

| # | Flow | Purpose | Format | Output effect |
|---|------|---------|---------|---------------|
| 1 | [Transcription extraction](./01-transcription-extraction.md) | Turn a transcript chunk into structured clinical data | `json_object` | Merge into KB → Zustand `updateFromAI()` |
| 2 | [Chat Q&A](./02-chat-qa.md) | Answer a free-text doctor question | free text | Return string to chat drawer (ephemeral) |
| 3 | [SOAP generation](./03-soap-generation.md) | Produce a full SOAP note | `json_object` | Return to SOAP tab (ephemeral, editable) |
| 4 | [Refine note](./04-refine-note.md) | Rewrite a note per instruction | free text | Replace active note content |
| 5 | [Whisper STT](./05-whisper-stt.md) | Audio → transcript text | audio→text | Feeds flow #1 |
| 6 | [LLM Judge (eval)](./06-llm-judge-eval.md) | Score an eval run | `json_object` | Stored on in-memory eval result (dev only) |

Flows **1–4 and 6** share one OpenAI SDK `client` and one `MODEL`
(`PUBLIC_OPENROUTER_MODEL`, default `google/gemini-2.5-flash-lite`). Flow **5**
uses a separate `PUBLIC_STT_MODEL` (default `openai/whisper-large-v3-turbo`) and
a direct `fetch` (not the SDK).

## High-Level Pipeline

```mermaid
flowchart TD
    MIC["🎤 Doctor audio"]
    STT_FE["Browser STT layer<br/>Web Speech + MediaRecorder → 16kHz WAV"]
    STT_BE["POST /v1/transcribe-audio<br/>(flow #5 — Whisper)"]
    FE_STORE["Zustand store<br/>processTranscription()"]
    TRANS["POST /v1/sessions/:id/transcribe<br/>(flow #1 — extraction)"]
    KB[("In-memory KnowledgeBase<br/>Map<sessionId>")]
    LLM["OpenRouter LLM<br/>MODEL = gemini-2.5-flash-lite"]
    DB[("Supabase Postgres<br/>via Prisma")]
    UI["Next.js UI<br/>updateFromAI()"]
    CHAT["POST /v1/sessions/:id/chat<br/>(flow #2)"]
    SOAP["POST /v1/sessions/:id/soap<br/>(flow #3)"]
    REFINE["POST /v1/sessions/:id/refine<br/>(flow #4)"]

    MIC --> STT_FE --> STT_BE --> FE_STORE
    FE_STORE -->|transcript chunk + evidenceId| TRANS
    TRANS --> KB
    KB -->|full context| LLM
    LLM -->|JSON| TRANS
    TRANS --> KB
    TRANS --> DB
    TRANS -->|merged KB snapshot| UI
    UI -.->|doctor question| CHAT --> LLM
    UI -.->|generate| SOAP --> LLM
    UI -.->|refine instruction| REFINE --> LLM
    DB -.->|rehydrate on access| KB
```

## Files in this directory

| File | Covers |
|------|--------|
| [README.md](./README.md) | This index + system diagram |
| [shared-infrastructure.md](./shared-infrastructure.md) | LLM client, model env vars, `buildKnowledgeBaseContext`, central data shapes (`AIResponse`, `KnowledgeBase`, sub-types), backend + frontend merge strategies, retry/queue/error patterns |
| [01-transcription-extraction.md](./01-transcription-extraction.md) | The core clinical extraction flow |
| [02-chat-qa.md](./02-chat-qa.md) | Free-text clinical Q&A |
| [03-soap-generation.md](./03-soap-generation.md) | SOAP note generation |
| [04-refine-note.md](./04-refine-note.md) | AI note refinement |
| [05-whisper-stt.md](./05-whisper-stt.md) | Audio → text via OpenRouter Whisper |
| [06-llm-judge-eval.md](./06-llm-judge-eval.md) | Eval judge (dev tool) |

## Scope notes & known inconsistencies

These are real, current behaviors — not bugs to fix silently, but worth flagging
when reading or editing the flows:

- **Chat ignores `llmLanguage`.** Flows 1, 3, 4 accept a language argument from
  the frontend settings store. The chat route does not — it always passes the
  `"th"` default. See [02-chat-qa.md](./02-chat-qa.md) § "Known issues".
- **Inconsistent JSON repair.** Flow 1 parses with `parseLLMJson` (strips
  markdown fences, repairs truncated output). Flows 3 and 6 use raw `JSON.parse`
  with no repair. See [shared-infrastructure.md](./shared-infrastructure.md)
  § "Response parsing utilities".
- **SOAP/refine results are ephemeral.** They are held in component state and
  are not written to the DB or merged into the KB.
- **Eval is public.** `NODE_ENV` does not gate the eval router — it is mounted
  unconditionally. Eval reuses flow #1's LLM call with an isolated KB map.
- **`/sessions/:id/knowledge` response schema is stale.** The declared Zod
  schema (`KnowledgeBaseSchema` = `{ articles: [] }`) does not match the actual
  returned `KnowledgeBase` object. The route returns the real object regardless.

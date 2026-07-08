# 02 — Derived Metric Keys

Metrics computed *from* the raw events in [`01-event-keys.md`](./01-event-keys.md).
Most are materialized nightly into `session_metrics` (one row per consultation)
so the dashboard reads pre-aggregated rows. **No PHI.**

## Per-session rollup (`session_metrics` row)

| Key | Definition | Derived from |
|-----|------------|--------------|
| `sessionId` | consultation id (PK) | — |
| `userId` | doctor id | — |
| `durationMs` | session.start → session.end | session lifecycle |
| `recordingMs` | total mic-on time | `recording.stop.durationMs` sum |
| `segmentCount` | transcript chunks | `stt.chunk` count |
| `extractCount` | LLM extraction calls | `extract.result` count |
| `extractP50Ms` | median extract latency (server leg) | `extract.result.serverLatencyMs` |
| `soapGenerated` | did doctor generate a SOAP? | `soap.generate` present |
| `soapNormEditDist` | normalized SOAP edit distance (0–1) | `soap.edit_finalize.normalizedEditDistance` |
| `chatCount` | chat questions asked | `chat.ask` count |
| `errorCount` | total errors this session | `*.error` + `error.*` |
| `thumbsUp` / `thumbsDown` | feedback tally | `feedback` rows |
| `abandoned` | started, never finalized | rollup logic |

## AI-quality metrics (the ones that decide "is the AI good enough?")

| Key | Definition | Good direction |
|-----|------------|----------------|
| `soapNormEditDist` (median/day) | how much doctors rewrite the AI SOAP note | ↓ lower = more trust |
| `soapTrustRate` | % of SOAP notes finalized with < 10% edit distance | ↑ higher |
| `thumbsUpRatio[target]` | up / (up+down) per target (evidence/symptom/differential/soap/chat) | ↑ higher |
| `parseFailRate` | `llm.parse_fail` / total LLM calls | ↓ lower |
| `refineAcceptRate` | `refine.accept.accepted=true` / total refines | ↑ higher |

## Performance metrics (percentiles p50/p90/p99)

| Key | Source event | Split |
|-----|--------------|-------|
| `sttLatency` | `stt.chunk.latencyMs` | by provider |
| `extractLatency` | `extract.result` | **client round-trip vs server LLM-leg** |
| `soapLatency` | `soap.generate.latencyMs` | — |
| `chatLatency` | `chat.ask.latencyMs` | — |

## Reliability metrics

| Key | Definition |
|-----|------------|
| `apiErrorRate` | `error.api` / total requests |
| `sttErrorRate` | `stt.error` / `stt.chunk` |
| `llmErrorRate` | (`extract.error` + `chat.error` + `refine.error` + `llm.parse_fail`) / LLM calls |
| `errorsByEndpoint` | `error.api` grouped by `endpoint` |
| `errorsByCode` | errors grouped by `code` |

## Adoption / engagement metrics

| Key | Definition |
|-----|------------|
| `dauDoctors` / `wauDoctors` | distinct doctors with ≥1 `session.start` per day / 7-day window |
| `sessionsPerDay` | `session.start` count per day |
| `sessionsPerDoctor` | `session.start` grouped by `userId` |
| `recordingAdoption` | `recording.start` sessions / `session.start` sessions |
| **Funnel** | distinct sessions reaching: start → recording → extract(≥1) → soap.generate → soap.edit_finalize |

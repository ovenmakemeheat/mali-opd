# Mali OPD — Pilot Data Collection Catalog

Single source of truth for **everything collected during the doctor pilot**:
every behavioral event, every latency/quality metric, and every feedback signal.
This complements the design docs in
[`../implementation_plan/`](../implementation_plan/README.md) — that folder is
*how* it's built; this folder is *what* we collect.

## Privacy line (read first)

- **No PHI in any metric.** No transcript text, SOAP/note bodies, patient names,
  or free clinical text is ever stored as an event property. Only derived
  numbers, enum labels, ids, and durations.
- `sessionId` / `patientId` / `userId` are stored as **ids only**.
- IP is **hashed**; raw User-Agent is parsed then dropped.
- The only free text collected is doctor **feedback** (opt-in, team-read, own
  retention window). See [`03-feedback-keys.md`](./03-feedback-keys.md).

## What we collect (index)

| Doc | Category | Count |
|-----|----------|-------|
| [`01-event-keys.md`](./01-event-keys.md) | Behavioral events (usage) | ~30 events across 7 domains |
| [`02-metric-keys.md`](./02-metric-keys.md) | Derived metrics & KPIs | latency, AI-quality, reliability, rollups |
| [`03-feedback-keys.md`](./03-feedback-keys.md) | Feedback signals | thumbs, micro-survey, SUS, freeform |
| [`04-kpi-targets.md`](./04-kpi-targets.md) | Pilot success KPIs | 12 KPIs with targets |

## Legend

- **Type:** `event` (behavioral) · `metric` (derived) · `feedback` (doctor input)
- **Source:** where the value originates (client store, STT service, backend
  middleware, nightly rollup, doctor tap)
- **PHI:** always **No** for events/metrics; **Free-text (consented)** only for
  some feedback fields.
- Durations are **milliseconds** unless noted.

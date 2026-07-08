# 04 — Rollout, KPIs & Ops

## 1. Phased rollout

Ordered so the pilot starts **collecting data before the dashboard exists** —
data is irrecoverable if not captured; the dashboard can be built while events
accumulate.

### Phase 1 — Core events + feedback (must ship before pilot day 1)
**Goal:** capture everything; give doctors a voice. Nothing to *view* yet.
- Prisma: add `analytics.prisma` (`AnalyticsEvent`, `Feedback`,
  `SessionMetrics`), add `User.role`, `db:generate` + `db:push`.
- Backend: `routes/analytics.ts` (ingest), `routes/feedback.ts`,
  `services/analytics-store.ts`, `services/feedback-store.ts`,
  `middleware/timing.ts` (server latency + `error.api`), parse-fail hook.
- Frontend: `services/analytics.ts` (batched emitter + offline queue),
  `services/feedback.ts`, wire `track()` into `store/consultation.ts`,
  `services/stt.ts`, `soap-tab.tsx`, `doctor-note-tab.tsx`, `chat-drawer.tsx`,
  `consultation-layout.tsx`; add `lib/edit-distance.ts` (TDD).
- Feedback UI: per-output thumbs, post-consult micro-survey, freeform drawer
  (Thai copy in `lib/i18n.ts`).
- **Update `docs/flow/` docs** for every LLM-flow file touched (CLAUDE.md rule).
- **Scope:** ~1.5–2 weeks. This is the critical path.

### Phase 2 — Dashboard (during pilot, week 1–2)
**Goal:** the team can see adoption/friction/quality live.
- Add `recharts` to `apps/web`.
- Backend: `routes/admin.ts` + `middleware/admin.ts` + aggregation functions in
  `analytics-store.ts`; nightly rollup cron → `SessionMetrics` + `session.abandon`.
- Frontend: `/admin/pilot` route + the six tabs (doc 03).
- **Scope:** ~1.5 weeks.

### Phase 3 — Alerts, exports, hardening (mid-pilot)
**Goal:** the team is *notified* of problems and can export for analysis.
- CSV export endpoints (§Export).
- LINE/Discord alerting cron (§Alerting).
- SUS survey banner (weekly), retention/cleanup cron (§Privacy).
- **Scope:** ~1 week.

## 2. Pilot success criteria (KPIs)

Define these up front so “did the pilot succeed?” is answerable from the
dashboard. Targets are starting proposals — tune with the clinical team.

| Dimension | KPI | Proposed target |
|-----------|-----|-----------------|
| **Adoption** | % of enrolled doctors using Mali ≥3 days/week (WAU/enrolled) | ≥ 60% by week 3 |
| Adoption | Median sessions/doctor/clinic-day | ≥ 3 |
| **Engagement** | Funnel: session.start → soap.edit_finalize completion | ≥ 50% of started sessions reach a finalized SOAP |
| Engagement | Recording actually used (recording.start / session.start) | ≥ 70% |
| **AI quality** | Median normalized SOAP edit distance | ≤ 0.30 (doctors keep ≥70% of AI note) |
| AI quality | Thumbs-up ratio on SOAP + differentials | ≥ 70% up |
| AI quality | LLM parse-fail rate | < 2% of LLM calls |
| **Performance** | Extract p90 latency (server leg) | < 4 s |
| Performance | STT chunk p90 latency | < 6 s |
| **Reliability** | API error rate | < 2% |
| Reliability | STT error rate | < 5% |
| **Satisfaction** | Mean SUS score | ≥ 68 (industry “above average”) |
| Satisfaction | Mean daily-help micro rating | ≥ 3.8 / 5 |

## 3. Ops — watching pilot health

Reuse infra already in place; add nothing heavy.

- **Vercel** — backend runtime logs (`logger()` is already registered in
  `apps/backend/src/index.ts`) for request-level debugging and crash traces.
  The `error.api` events (doc 01 §5) are the aggregate view; Vercel logs are the
  drill-down.
- **Supabase** — the `analytics_event` / `feedback` / `session_metrics` tables
  are queryable directly in the Supabase SQL editor for ad-hoc questions the
  dashboard doesn't answer. Watch table growth (§Retention).
- **Sentry (optional)** — if adopted, it holds the stack traces behind
  `error.client` / `error.api`. Scrub PHI in `beforeSend` (drop transcript,
  note bodies, patient names).
- **Nightly rollup cron** — recomputes `SessionMetrics`, emits
  `session.abandon`, and runs retention cleanup. Implement as a **Vercel Cron**
  hitting an admin-only `POST /v1/admin/cron/rollup` (guarded by a cron secret
  header), since the backend is a Vercel-deployed Hono bundle.

## 4. Alerting

Doctors and team in Thailand → **LINE** is the natural channel; Discord as
fallback. Keep it dead simple, no paging infra:

- A cron (`POST /v1/admin/cron/health-check`, same Vercel Cron mechanism) runs
  every ~15 min, queries the last 15 min of `analytics_event`, and posts to a
  **LINE Notify** (or LINE Messaging API) / **Discord webhook** when a threshold
  trips:
  - API error rate > 5% over 15 min
  - LLM parse-fail rate > 5%
  - STT error rate > 15%
  - Zero successful `extract.result` in 15 min during clinic hours (backend down)
- Message is a short Thai/English summary + a link to `/admin/pilot`.
- Webhook URL stored in backend env (`packages/env/src/backend.ts`), e.g.
  `ALERT_WEBHOOK_URL`, `CRON_SECRET`. Never commit the URL.

## 5. Data export (for research analysis)

The team will want raw data for offline stats/write-up:
- `GET /v1/admin/export/events.csv?from&to` and
  `GET /v1/admin/export/feedback.csv?from&to` (doc 03 §3), admin-only.
- Stream CSV (Hono streaming) so large exports don't buffer in memory.
- CSV contains **only** the analytics/feedback columns — **no PHI**, since
  events never held any. Feedback free-text is included (it's consented team-read
  data); a separate `--no-freetext` query flag can exclude it for shareable
  exports.
- A CSV serialization util (`services/csv.ts`) → pure logic → **TDD**.

## 6. Privacy & retention (PDPA)

This section is binding across all four docs.

**Collection minimization**
- No raw transcript, SOAP/note body, patient name, or free clinical text in any
  `analytics_event`. Only derived numbers/enums (enforced by the Zod ingest
  schema, doc 01 §6.1, with a test).
- Events reference `sessionId`/`patientId`/`userId` by id; the id→PHI mapping
  stays in the access-controlled clinical tables.
- IP stored **hashed** (`ipHash`), never raw. Raw User-Agent parsed then dropped.

**The one free-text surface** — `Feedback.text`
- Doctors are told in-app (one line under the drawer / micro-survey) that written
  feedback is read by the team.
- Retained for the pilot analysis window, then deleted or anonymized.

**Retention windows (proposed)**
| Data | Retention | Mechanism |
|------|-----------|-----------|
| `analytics_event` (raw) | 90 days | nightly cron deletes `serverTs < now-90d` |
| `session_metrics` (rollup) | pilot duration + 1 yr | kept for analysis (no PHI) |
| `feedback` (structured) | pilot + analysis | kept |
| `feedback.text` (free) | pilot + analysis, then reviewed/purged | manual + cron |

**Right to erasure / withdrawal**
- All analytics + feedback rows relate to `User` with `onDelete: Cascade`, so
  deleting/withdrawing a doctor removes their rows automatically.
- The dashboard defaults to **anonymized doctor labels** (`Doctor A/B/…`);
  de-anonymizing is an explicit admin toggle, logged.

**Third-party (Sentry, if used)** — PHI scrubbed in `beforeSend`; Sentry sees
stack traces and non-PHI breadcrumbs only.

## 7. Effort summary

| Phase | Deliverable | Rough scope |
|-------|-------------|-------------|
| 1 | Events + feedback capture (critical path) | ~1.5–2 wk |
| 2 | Dashboard + rollup cron | ~1.5 wk |
| 3 | Alerts + export + SUS + retention | ~1 wk |

Total ≈ 4–4.5 weeks of focused work; Phase 1 must land before pilot day 1.

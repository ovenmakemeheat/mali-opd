# Pilot-Testing Monitoring System — Implementation Plan

> **Status:** Design proposal. No code has been written. This directory is the
> authoritative spec for the pilot monitoring/feedback/dashboard work.
> Implement directly from these docs.

## 1. Context

Mali OPD is being deployed for a **hospital pilot** in Thailand: real doctors
run outpatient (OPD) consultations with the app live during clinic. We need to
know whether the tool is *adopted*, where it creates *friction*, whether the
*AI output is good enough*, and whether it is *reliable* — all without
interrupting a busy doctor mid-consultation.

The consultation data is **PHI** (transcripts of doctor-patient conversations,
symptoms, diagnoses, SOAP notes). The pilot is in Thailand, so **PDPA** (Thai
Personal Data Protection Act) governs what we may collect and where it may live.
This constraint drives the entire stack decision below.

## 2. Goals

| # | Goal | How we measure it |
|---|------|-------------------|
| G1 | Understand doctor **usage behavior** | Event stream (session/recording/tab/chat/SOAP events) |
| G2 | Collect **structured + freeform feedback** | Thumbs on AI output, micro-survey, SUS survey, feedback drawer |
| G3 | Judge **AI quality** in the field | SOAP edit-distance, thumbs ratios, LLM parse-failure rate |
| G4 | Track **reliability & performance** | API/STT/LLM error rates and latency percentiles |
| G5 | Give the team a **single dashboard** | `/admin/pilot` internal Next.js page |
| G6 | Stay **PDPA-compliant** | PHI never leaves first-party Supabase; no raw transcript in any event |

## 3. Stack decision (summary)

**Recommendation: first-party events table in the existing Supabase Postgres,
surfaced through an internal Next.js dashboard — reusing the exact patterns the
codebase already has (Prisma models, OpenAPIHono routes, the `/eval` dashboard
page, `ApiClient`, Zustand stores). Third-party tools are used *only* where no
PHI flows.**

| Option | Verdict | Rationale |
|--------|---------|-----------|
| **First-party Supabase events table + internal dashboard** | ✅ **Core choice** | PHI-adjacent data (session ids, patient ids, transcript-derived metrics) already lives in this Supabase project. Keeping analytics in the same DB means **zero new data processor**, no cross-border transfer, no new PDPA consent surface. The team already ships Prisma models, OpenAPIHono routes, and an internal `/eval` dashboard — this is a *pattern we already run in production*, not new infra. |
| Self-hosted PostHog | ⚠️ Overkill for pilot | Powerful, but adds a container/service to operate on Vercel+Supabase infra that has none today. Autocapture would ingest PHI-laden DOM by default — high PDPA risk unless heavily locked down. Revisit post-pilot if event volume explodes. |
| PostHog Cloud (with scrubbing) | ❌ Rejected for core | Sends behavioral data to a third-party processor abroad. Scrubbing is best-effort; one misconfigured autocapture leaks a transcript. Not worth the PDPA exposure for a small pilot. |
| Sentry | ✅ **Adopt for errors only** | Best-in-class error tracking. Use **only** on the frontend and backend for exceptions/stack traces, with `beforeSend` scrubbing of any PHI (transcript text, patient names, note bodies). No behavioral events, no PHI payloads. Optional — the first-party `analytics_event` table already captures error *counts*; Sentry adds stack traces for debugging. |
| OpenTelemetry | ❌ Rejected for pilot | Correct long-term answer for distributed tracing, but the pilot is a single Hono backend + Next.js app. The operational cost (collector, backend, retention) far exceeds the pilot's needs. First-party latency columns cover the requirement. |

**Net:** one new Prisma schema file (`analytics.prisma`), a batched event
ingest endpoint, feedback endpoints, an admin metrics API, and one dashboard
page. Sentry is an optional add-on for stack traces only. Everything else
reuses existing patterns.

### Why first-party wins here specifically

1. **PDPA / data residency** — PHI and PHI-derived metrics never leave the
   Supabase project the hospital already agreed to. No new processor to
   disclose in the consent/DPA.
2. **Zero new infra to operate** — the team runs Vercel + Supabase + Prisma.
   No PostHog/OTel collector to babysit during a pilot.
3. **Precedent already exists** — `apps/backend/src/routes/eval.ts` +
   `apps/web/src/app/eval/page.tsx` are literally an internal analytics
   dashboard. We copy that shape.
4. **Joins for free** — metrics can join `analytics_event` ↔
   `consultation_session` ↔ `user` in one SQL query for funnels and per-doctor
   rollups. A third-party tool can't join against the clinical DB.

## 4. Document index

| Doc | Contents |
|-----|----------|
| [`01-monitoring-events.md`](./01-monitoring-events.md) | Event taxonomy, schema, client + backend emission architecture, batching/offline strategy |
| [`02-feedback-system.md`](./02-feedback-system.md) | In-app feedback UX (thumbs, micro-survey, SUS, drawer), Thai copy, data model |
| [`03-dashboard.md`](./03-dashboard.md) | `/admin/pilot` dashboard spec, panels, API routes, charting lib, access control |
| [`04-rollout-and-ops.md`](./04-rollout-and-ops.md) | Phased rollout, pilot KPIs / success criteria, alerting, CSV export, retention/anonymization |

## 5. New/changed surface (at a glance)

**New Prisma schema** — `packages/db/prisma/schema/analytics.prisma`
(`AnalyticsEvent`, `Feedback`, `SessionMetrics`), plus a `role` field added to
`User` in `packages/db/prisma/schema/auth.prisma`.

**New backend** — `apps/backend/src/routes/analytics.ts` (ingest),
`apps/backend/src/routes/feedback.ts`, `apps/backend/src/routes/admin.ts`
(metrics + export), `apps/backend/src/middleware/admin.ts`,
`apps/backend/src/middleware/timing.ts`, and
`apps/backend/src/services/analytics-store.ts`.

**New frontend** — `apps/web/src/services/analytics.ts` (batched emitter),
`apps/web/src/store/analytics.ts`, feedback components, and the
`apps/web/src/app/admin/pilot/` dashboard route.

**Reused as-is** — `ApiClient` (`apps/web/src/services/api.ts`), Better Auth
session middleware (`apps/backend/src/middleware/auth.ts`), the OpenAPIHono
router style, the `/eval` page layout, `useSettingsStore(s => s.t)` for i18n.

## 6. Non-negotiable privacy rules (apply to every doc)

- **No raw transcript, note body, patient name, or free-text clinical content
  is ever written to an analytics event.** Only *derived* metrics
  (lengths, edit distances, counts, latencies, enum labels).
- Events reference `sessionId` / `patientId` / `userId` by **id only**. The
  id → PHI mapping already lives in the clinical tables and is access-controlled.
- Feedback free-text *is* stored (it's the point), but in a dedicated `Feedback`
  table with its own retention policy, and doctors are told in-app that their
  written feedback is read by the team.
- Any third-party (Sentry) gets **scrubbed** payloads via `beforeSend`.

See [`04-rollout-and-ops.md`](./04-rollout-and-ops.md) §Privacy & Retention for
the full policy and retention windows.

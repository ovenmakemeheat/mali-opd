# 03 — Pilot Dashboard

Internal team dashboard at **`/admin/pilot`** (Next.js App Router route,
`apps/web/src/app/admin/pilot/`). Team-facing → **English UI** (unlike the
doctor surfaces, which are Thai). Reuses the layout/tab pattern already proven
in `apps/web/src/app/eval/page.tsx`.

## 1. Charting library decision

**Checked `apps/web/package.json`: there is no charting library installed.**
The app has `lucide-react` (icons), `recharts` is **not** present.

**Recommendation: add `recharts`.** Rationale:
- React 19 / Next 16 compatible, SVG-based (works with the React Compiler),
  declarative — fits the existing component style.
- Zero-config, small enough for an internal dashboard, no license cost.
- Alternative considered: hand-rolled SVG (no dep, but reinvents axes/tooltips
  for ~8 panels — not worth it); `visx`/`nivo` (heavier). Recharts is the
  pragmatic middle.

Add to `apps/web` deps: `recharts`. Confine imports to the dashboard route so it
never ships in the consultation bundle (it's an admin-only page).

## 2. Access control

The dashboard and its APIs must be **admin-only**. Two layers:

1. **Backend** — new `apps/backend/src/middleware/admin.ts`: runs *after*
   `authMiddleware`, reads the user (or `c.get("session").user.role`), and
   returns `403` unless `role === "admin"`. Register on the admin router:
   `api.use("/admin", authMiddleware); api.use("/admin/*", authMiddleware);`
   then the admin router additionally applies `adminMiddleware`.
   (`role` field added to `User` in [`02-feedback-system.md`](./02-feedback-system.md) §4.)
2. **Frontend** — the `/admin/pilot` page checks the session's role via the
   existing auth client (`lib/auth.ts` / `store/auth.ts`) and redirects
   non-admins to `/`. This is UX only; the backend is the real gate.

> Note: unlike `/eval` (intentionally public, per the comment in
> `apps/backend/src/index.ts`), the pilot dashboard exposes per-doctor behavioral
> data and **must not** be public.

## 3. API routes

New router `apps/backend/src/routes/admin.ts` (OpenAPIHono), mounted at
`/v1/admin`, behind `authMiddleware` + `adminMiddleware`. All read queries live
in `apps/backend/src/services/analytics-store.ts` (aggregations) so routes stay
thin (same split as `sessions.ts` ↔ `consultation-store.ts`).

| Method | Path | Returns |
|--------|------|---------|
| GET | `/v1/admin/metrics/adoption?from&to` | DAU/WAU doctor counts, sessions/day series, active doctors list |
| GET | `/v1/admin/metrics/funnel?from&to` | counts at each funnel stage (§4.2) |
| GET | `/v1/admin/metrics/ai-quality?from&to` | edit-distance trend, thumbs ratios by target, parse-fail rate |
| GET | `/v1/admin/metrics/performance?from&to` | STT / extract / soap latency percentiles (p50/p90/p99), client vs server |
| GET | `/v1/admin/metrics/reliability?from&to` | error counts by `endpoint`/`code`, error rate over time |
| GET | `/v1/admin/feedback?type&from&to&cursor` | paginated feedback browser (thumbs, micro, SUS, freeform) |
| GET | `/v1/admin/export/events.csv?from&to` | CSV export (doc 04 §Export) |
| GET | `/v1/admin/export/feedback.csv?from&to` | CSV export |

Query strategy: most panels aggregate over `SessionMetrics` (pre-rolled,
doc 01 §7) for speed; time-series that need finer granularity fall back to
`analytics_event` filtered on the `@@index([name, serverTs])`. Percentiles via
Postgres `percentile_cont` over `props->>'latencyMs'`.

Frontend service: `apps/web/src/services/admin.ts` using `apiClient.get`
(same `credentials:"include"` flow as everything else).

## 4. Dashboard panels

Page layout mirrors `eval/page.tsx`: a header + top tab bar. Tabs:
**Adoption · Funnel · AI Quality · Performance · Reliability · Feedback**, plus a
global date-range picker (default: last 14 days) in the header.

### 4.1 Adoption
- **KPI tiles:** DAU doctors, WAU doctors, total sessions today, sessions/doctor avg.
- **Line chart:** sessions/day (Recharts `LineChart`) over the range.
- **Bar chart:** sessions per doctor (anonymized to `Doctor A/B/…` in UI unless
  admin toggles names — see doc 04 privacy).
- Source: `session.start` counts grouped by day / userId.

### 4.2 Engagement funnel
Ordered conversion funnel (Recharts `FunnelChart` or a stacked bar):
```
session.start → recording.start → extract.result(≥1) → soap.generate → soap.edit_finalize
```
Shows count + % drop at each stage. This directly answers “where do doctors give
up?” Source: distinct `sessionId` reaching each stage.

### 4.3 AI Quality
- **Line chart:** median `normalizedEditDistance` of SOAP notes per day
  (from `soap.edit_finalize` / `SessionMetrics.soapNormEditDist`). Rising =
  doctors editing AI output more = quality concern.
- **Stacked bar:** thumbs up/down ratio per `target`
  (evidence/symptom/differential/soap/chat) from `Feedback` type `thumb`.
- **KPI tile:** `llm.parse_fail` rate = parse-fails / total LLM calls.
- **KPI tile:** % of SOAP notes finalized with < 10% edit distance (trust proxy).

### 4.4 Performance
- **Latency percentile table + line chart:** p50/p90/p99 for `stt.chunk`,
  `extract.result`, `soap.generate`, split **client round-trip vs server LLM-leg**
  (the `source:"server"` tag from doc 01 §5). Recharts multi-series line.

### 4.5 Reliability
- **KPI tiles:** overall error rate, STT error rate, LLM error rate (last 24h).
- **Bar chart:** errors by `endpoint` and by `code`.
- **Line chart:** error rate over time (alert threshold line overlaid, doc 04).

### 4.6 Feedback browser
- Filterable, paginated table of `Feedback` rows (type, doctor (anon),
  rating/value, reason, text, date). Free-text feedback is the highest-signal
  qualitative data — make it easy to read and filter by `type` and `target`.
- **SUS score tile:** mean SUS across submissions (0–100) with n.
- **Micro-survey tile:** mean daily-help rating (1–5) trend.

## 5. Component structure

Follow the `eval/` component split (`apps/web/src/components/eval/*`):
```
apps/web/src/app/admin/pilot/page.tsx        // tab shell (copy eval/page.tsx)
apps/web/src/components/admin/adoption-tab.tsx
apps/web/src/components/admin/funnel-tab.tsx
apps/web/src/components/admin/ai-quality-tab.tsx
apps/web/src/components/admin/performance-tab.tsx
apps/web/src/components/admin/reliability-tab.tsx
apps/web/src/components/admin/feedback-tab.tsx
apps/web/src/components/admin/kpi-tile.tsx    // shared stat tile
apps/web/src/components/admin/chart-card.tsx  // Recharts wrapper w/ theme colors
```
Use the existing Tailwind theme tokens (`bg-background`, `text-muted-foreground`,
`text-primary`) so charts respect light/dark like the rest of the app.

## 6. Testing

- `analytics-store.ts` aggregation functions (funnel counts, percentile SQL,
  edit-distance trend) — deterministic → **TDD**, co-located tests with seeded
  fixture rows.
- CSV serialization util → TDD.
- Dashboard components — test alongside implementation (charting UI).

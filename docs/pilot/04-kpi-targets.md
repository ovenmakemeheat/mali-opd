# 04 — Pilot Success KPIs

The keys above roll up into these 12 KPIs. Targets are starting proposals —
tune with the clinical team. "Did the pilot succeed?" is answerable from the
`/admin/pilot` dashboard.

| # | Dimension | KPI | Built from | Target |
|---|-----------|-----|-----------|--------|
| 1 | Adoption | % enrolled doctors using Mali ≥3 days/week | `wauDoctors` / enrolled | ≥ 60% by week 3 |
| 2 | Adoption | Median sessions/doctor/clinic-day | `sessionsPerDoctor` | ≥ 3 |
| 3 | Engagement | Funnel start → finalized SOAP | funnel metric | ≥ 50% |
| 4 | Engagement | Recording actually used | `recordingAdoption` | ≥ 70% |
| 5 | AI quality | Median normalized SOAP edit distance | `soapNormEditDist` | ≤ 0.30 |
| 6 | AI quality | Thumbs-up ratio (SOAP + differentials) | `thumbsUpRatio` | ≥ 70% up |
| 7 | AI quality | LLM parse-fail rate | `parseFailRate` | < 2% |
| 8 | Performance | Extract p90 latency (server leg) | `extractLatency` | < 4 s |
| 9 | Performance | STT chunk p90 latency | `sttLatency` | < 6 s |
| 10 | Reliability | API error rate | `apiErrorRate` | < 2% |
| 11 | Reliability | STT error rate | `sttErrorRate` | < 5% |
| 12 | Satisfaction | Mean SUS score | `payload.susScore` | ≥ 68 |
| — | Satisfaction | Mean daily-help micro rating | `micro.rating` | ≥ 3.8 / 5 |

## How each KPI maps to collected keys

- **Adoption (1–2)** ← `session.start` events grouped by `userId` / day.
- **Engagement (3–4)** ← funnel over `session.start` → `recording.start` →
  `extract.result` → `soap.generate` → `soap.edit_finalize`.
- **AI quality (5–7)** ← `soap.edit_finalize.normalizedEditDistance`,
  `feedback` thumbs, `llm.parse_fail`.
- **Performance (8–9)** ← `extract.result` / `stt.chunk` latency percentiles.
- **Reliability (10–11)** ← `error.api`, `stt.error`.
- **Satisfaction (12 + micro)** ← `feedback` SUS + micro-survey rows.

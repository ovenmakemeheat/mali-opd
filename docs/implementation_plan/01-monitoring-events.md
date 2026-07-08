# 01 — Monitoring & Event Taxonomy

Behavioral instrumentation for the pilot. First-party events written to a
Supabase Postgres table via a batched ingest endpoint. **No PHI in any event.**

## 1. Event envelope (schema)

Every event, regardless of type, shares this envelope. Emitted client-side and
buffered; server stamps authoritative fields on ingest.

```ts
interface AnalyticsEventInput {
  name: EventName;              // enum, see §3
  ts: string;                  // ISO8601, client clock (for offline ordering)
  sessionId?: string;          // ConsultationSession.id, if in a consultation
  patientId?: string;          // Patient.id, if applicable
  props?: Record<string, JsonScalar>; // typed per event, NO free text
  clientEventId: string;       // uuid v4 — idempotency key (dedupe on retry)
}
```

Server adds on ingest (never trusted from client):

| Field | Source |
|-------|--------|
| `id` | cuid |
| `userId` | `c.get("userId")` from Better Auth (`middleware/auth.ts`) |
| `serverTs` | `new Date()` — authoritative time |
| `ipHash` | sha256(ip + salt), for coarse device/network dedup — **hashed, not raw** |
| `userAgent` | parsed to `{ browser, os, deviceType }` and stored as props; raw UA dropped |

`JsonScalar` = `string | number | boolean | null`. Property values are **enum
labels, ids, counts, durations, and booleans only**. Enforced by the Zod schema
per event name (§3) — a `text: "patient has chest pain..."` prop is a schema
violation, not just discouraged.

## 2. Prisma model

Add to new file `packages/db/prisma/schema/analytics.prisma`
(full model incl. `Feedback`, `SessionMetrics`, and the `User.role` change in
[`02-feedback-system.md`](./02-feedback-system.md) §4).

```prisma
model AnalyticsEvent {
  id            String   @id @default(cuid())
  clientEventId String   @unique          // idempotency: dedupe retried batches
  name          String                     // EventName enum value
  userId        String
  user          User     @relation(fields: [userId], references: [id], onDelete: Cascade)
  sessionId     String?
  patientId     String?
  props         Json     @default("{}")
  clientTs      DateTime                    // client clock
  serverTs      DateTime @default(now())    // authoritative
  ipHash        String?
  createdAt     DateTime @default(now())

  @@index([name, serverTs])                 // dashboard time-series scans
  @@index([userId, serverTs])               // per-doctor rollups
  @@index([sessionId])                       // funnel joins
  @@map("analytics_event")
}
```

`props` stays JSON (matches the existing `consultation_session` JSON-column
convention). Time-series and funnel queries filter on `name` + `serverTs` and
join on `sessionId`, so those get compound indexes.

## 3. Event catalog

Names are `domain.action` dot-namespaced. `props` columns list the **only**
allowed keys. Durations are **milliseconds**. Every event carries the envelope.

### 3.1 Session lifecycle
| Event | Props | Emit site |
|-------|-------|-----------|
| `session.start` | `patientAgePresent:bool`, `patientHasHistory:bool`, `sttProvider` | `store/consultation.ts` → `startSession()` on success |
| `session.resume` | `secondsSinceCreate:number` | `restoreSession()` success |
| `session.end` | `durationMs`, `segmentCount`, `evidenceCount`, `differentialCount`, `soapGenerated:bool` | `endSession()` |
| `session.abandon` | `durationMs`, `lastPhase` | derived server-side (session with no `session.end` after 24h) — see §7 |

### 3.2 Recording / STT
| Event | Props | Emit site |
|-------|-------|-----------|
| `recording.start` | `sttProvider` (`webspeech`\|`whisper`\|`hybrid`), `vadEnabled:bool` | `toggleRecording()` START branch |
| `recording.stop` | `durationMs`, `provider`, `reason` (`user`\|`error`\|`session_switch`) | `toggleRecording()` STOP branch |
| `stt.chunk` | `provider`, `latencyMs` (blob→final text), `charCount`, `wasEmpty:bool` | `services/stt.ts` per finalized chunk (backend measures Whisper leg; see §5) |
| `stt.error` | `provider`, `code` (`no-speech`\|`mic`\|`network`\|`http_<status>`) | `onError` callbacks in `toggleRecording()` / `services/stt.ts` |

`charCount` (length only) is allowed; the transcript text is **never** sent.

### 3.3 LLM extraction pipeline
| Event | Props | Emit site |
|-------|-------|-----------|
| `extract.request` | `inputCharCount` | client, before `processTranscriptionService` |
| `extract.result` | `latencyMs`, `evidenceDelta`, `symptomDelta`, `differentialCount`, `checklistUpdated:bool` | client, in `processTranscription()` after `updateFromAI` |
| `extract.error` | `code` (`http_<status>`\|`parse_fail`\|`timeout`) | `processTranscription()` catch; backend also emits (§5) |

`latencyMs` on the client is round-trip; the backend emits an authoritative
server-side `extract.result` with LLM-only latency (see §5) so we can separate
network from model time.

### 3.4 Navigation / engagement
| Event | Props | Emit site |
|-------|-------|-----------|
| `tab.switch` | `from`, `to` (`mali`\|`notes`\|`soap`\|`kb`), `dwellMsPrev` | consultation layout tab bar (`consultation-layout.tsx`) |
| `chat.open` | — | `chat-drawer.tsx` open |
| `chat.ask` | `questionCharCount`, `latencyMs` | `chat-drawer.tsx` on send / response |
| `chat.error` | `code` | chat catch |
| `checklist.toggle` | `itemId`, `checked:bool` | checklist interaction handler |
| `evidence.edit` | `charDelta` (abs length change) | `editEvidence()` in store |
| `evidence.delete` | — | `deleteEvidence()` in store |

### 3.5 SOAP + AI-quality proxy (the important one)
| Event | Props | Emit site |
|-------|-------|-----------|
| `soap.generate` | `latencyMs`, `language`, `charCount` (of generated note) | `soap-tab.tsx` after `generateSoap` |
| `soap.edit_finalize` | `aiCharCount`, `finalCharCount`, `levenshtein`, `normalizedEditDistance` (0–1), `editedSections` (count 0–4), `timeToFinalizeMs` | `soap-tab.tsx` / `doctor-note-tab.tsx` on **finalize/save** |
| `refine.request` | `promptCharCount`, `noteCharCount` | `doctor-note-tab.tsx` refine action |
| `refine.result` | `latencyMs`, `resultCharCount` | after `refineNote` |
| `refine.accept` | `accepted:bool` (did doctor keep the refined text?) | after refine, on apply/discard |
| `refine.error` | `code` | refine catch |

**Edit distance as AI-quality proxy** — when the doctor finalizes a SOAP note,
compute Levenshtein distance between the AI-generated text and the final saved
text, plus a **normalized** distance (`levenshtein / max(aiLen, finalLen)`,
range 0–1). Low normalized distance ⇒ doctor trusted the AI. Trending up ⇒ AI
quality regressing or drifting from doctor expectations. Compute **client-side**
so the note bodies never leave the browser for analytics — only the two lengths
and the distance number are emitted. Reuse a small Levenshtein util (add
`apps/web/src/lib/edit-distance.ts`; this is pure logic → **TDD per CLAUDE.md**,
co-locate `__tests__/edit-distance.test.ts`).

### 3.6 Errors / reliability (cross-cutting)
| Event | Props | Emit site |
|-------|-------|-----------|
| `error.api` | `endpoint`, `status`, `latencyMs` | backend timing middleware (§5) for any 4xx/5xx |
| `error.client` | `code`, `where` | frontend global handler / store catches |
| `llm.parse_fail` | `flow` (`extract`\|`soap`\|`refine`\|`chat`), `model` | backend, where `parseLLMJson` throws (see `docs/flow/shared-infrastructure.md`) |

### 3.7 Device/browser (once per session)
| Event | Props | Emit site |
|-------|-------|-----------|
| `client.env` | `browser`, `os`, `deviceType` (`desktop`\|`tablet`\|`mobile`), `viewportW`, `speechApiSupported:bool`, `micPermission` | emitted once on first consultation load |

**Total: ~30 event types across 7 domains.**

## 4. Client-side emission architecture

### 4.1 The emitter — `apps/web/src/services/analytics.ts`
A thin, dependency-free buffer. Mirrors the `ApiClient` style but does **not**
throw on failure (analytics must never break a consultation).

```ts
// pseudocode
const buffer: AnalyticsEventInput[] = [];
export function track(name: EventName, props?, ids?) {
  if (config.NEXT_PUBLIC_MOCKUP_MODE) return;          // no-op in mock/dev
  buffer.push({ name, ts: new Date().toISOString(),
    clientEventId: crypto.randomUUID(), props, ...ids });
  scheduleFlush();
}
```

- **Flush triggers:** whichever comes first — buffer ≥ 20 events, 10 s timer,
  `visibilitychange`→hidden, or `pagehide`/`beforeunload`.
- **Transport:** `navigator.sendBeacon("/v1/analytics/events", blob)` on
  unload; otherwise `fetch` with `keepalive:true`, `credentials:"include"`
  (matches `ApiClient`). POST the whole batch as `{ events: [...] }`.
- **Never throws.** On network failure the batch stays in the buffer and is
  retried on the next flush; `clientEventId` makes retries idempotent server-side.
- **Offline tolerance:** persist the buffer to `localStorage`
  (`mali.analytics.queue`) on each enqueue; on app boot, drain any queued events.
  Cap the queue at ~500 events (drop oldest) so a long offline stretch can't
  balloon storage.

### 4.2 Where emission is wired (interception points)

Prefer **service-layer + store hooks** over sprinkling `track()` in components,
so instrumentation stays close to the state transitions it measures:

| Signal | Wire it in |
|--------|-----------|
| Session lifecycle | `store/consultation.ts` — inside `startSession`, `restoreSession`, `endSession` (already the choke points) |
| Recording / STT errors | `store/consultation.ts` `toggleRecording` branches + `services/stt.ts` callbacks |
| Extraction latency | `store/consultation.ts` `processTranscription` (wrap the `processTranscriptionService` call) |
| Tab dwell | `consultation-layout.tsx` tab bar onClick |
| Chat | `chat-drawer.tsx` |
| SOAP edit distance | `soap-tab.tsx` / `doctor-note-tab.tsx` finalize handler |
| Refine | `doctor-note-tab.tsx` |
| `client.env` | consultation page mount (`/consultation/[sessionId]`) |

Because every LLM-flow file above appears in `docs/flow/*`, **any edit made to
wire in `track()` must also update the matching flow doc** per the CLAUDE.md
"Documentation Maintenance — LLM Flows" rule. Adding a `track()` call to
`processTranscription`/`soap-tab.tsx`/`chat-drawer.tsx` touches flows 01/02/03/04.

## 5. Backend emission (authoritative latency + errors)

Client latency conflates network + server. For real performance percentiles we
emit server-side too.

### 5.1 Timing middleware — `apps/backend/src/middleware/timing.ts`
A Hono middleware registered on the `/v1` app (alongside `logger()` in
`apps/backend/src/index.ts`). For each request it records
`start = performance.now()`, awaits `next()`, then:

- On any AI route (`/sessions/:id/transcribe|chat|soap|refine`,
  `/transcribe-audio`), write a server-side event with the **LLM-leg latency**
  (`extract.result` / `soap.generate` / etc.) carrying `serverLatencyMs`.
- On any `status >= 400`, write `error.api` with `{ endpoint, status,
  serverLatencyMs }`.

Middleware writes go through the same `analytics-store.ts` (§6), tagged
`source:"server"` in props so the dashboard can distinguish client vs server
latency.

### 5.2 Parse-failure hook
Where the LLM JSON parser throws (`parseLLMJson` in `prompts/parse-utils.ts`,
consumed by `services/llm.ts` — see `docs/flow/shared-infrastructure.md`), emit
`llm.parse_fail` with the `flow` label. This is the single most important
AI-reliability signal and must be server-emitted (the client only sees a 500).

## 6. Backend ingest + store

### 6.1 Route — `apps/backend/src/routes/analytics.ts`
OpenAPIHono router, mounted at `/v1/analytics`, **behind `authMiddleware`**
(register in `index.ts` next to the other `api.use("/analytics*", authMiddleware)`
lines).

```
POST /v1/analytics/events   body: { events: AnalyticsEventInput[] }  (max 50/batch)
```

Handler:
1. Validate batch with a Zod schema (`schemas/analytics.ts`) — reject if any
   event carries a disallowed prop key or a string prop longer than, say, 200
   chars (defense-in-depth against accidental PHI).
2. Stamp `userId` from `c.get("userId")`, `serverTs`, `ipHash`, parsed UA.
3. `insertEvents()` with `skipDuplicates` on `clientEventId` (idempotent).
4. Return `202 { accepted: n }` fast — never block the client.

### 6.2 Store — `apps/backend/src/services/analytics-store.ts`
Thin Prisma wrapper (mirrors `consultation-store.ts`): `insertEvents()`,
`recordServerEvent()` (used by middleware), and the **read** aggregations used
by the admin dashboard (§ moved to [`03-dashboard.md`](./03-dashboard.md)).
Uses `createMany({ skipDuplicates: true })`.

## 7. Derived / rollup events

`session.abandon` and per-session rollups aren't emitted live — they're computed
by a **cron** (see [`04-rollout-and-ops.md`](./04-rollout-and-ops.md) §Ops):
a nightly job scans sessions with a `session.start` but no `session.end` within
24h → writes `session.abandon`, and materializes a `SessionMetrics` row
(§ model in doc 02) so the dashboard reads pre-aggregated rows instead of
scanning raw events every load.

## 8. Testing

- `lib/edit-distance.ts` — **strict TDD** (pure logic, CLAUDE.md mandates
  red-green). Co-locate `__tests__/edit-distance.test.ts`.
- `analytics-store.ts` aggregation SQL — test alongside implementation.
- Zod ingest schema — test that PHI-shaped props (long strings, unknown keys)
  are rejected. This is a privacy guardrail, so it gets an explicit test.
- The emitter's buffering/flush/offline-drain — unit test with a fake transport.

## 9. Files touched (for the LLM-flow doc rule)

Wiring `track()` into these LLM-flow files **requires** updating the matching
`docs/flow/` doc in the same change:
- `apps/web/src/store/consultation.ts` (`processTranscription`) → flow 01
- `apps/web/src/components/chat-drawer.tsx` → flow 02
- `apps/web/src/components/soap-tab.tsx` → flow 03
- `apps/web/src/components/doctor-note-tab.tsx` → flow 04
- `apps/web/src/services/stt.ts` → flow 05
- backend timing/parse-fail hooks touching `services/llm.ts`,
  `prompts/parse-utils.ts` → `docs/flow/shared-infrastructure.md`

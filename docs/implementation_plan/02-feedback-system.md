# 02 — Feedback Collection

In-app feedback designed for a doctor **mid-clinic**: the default cost of giving
feedback must be **1–2 taps**. Longer instruments are opt-in and infrequent.
All doctor-facing copy is **Thai first** (pilot is in Thailand); strings go
through `useSettingsStore(s => s.t)` / `lib/i18n.ts` like the rest of the app.

## 1. Feedback surfaces (UX)

### 1.1 Per-AI-output thumbs (primary signal)
A tiny 👍/👎 pair rendered inline next to each AI-generated artifact:

| Where | Target | Component |
|-------|--------|-----------|
| Extracted evidence / symptom cards | `target:"evidence"` / `"symptom"` | evidence list in `consultation-layout.tsx` panels |
| Differential diagnosis list | `target:"differential"` | differentials panel |
| Generated SOAP note | `target:"soap"` | `soap-tab.tsx` |
| Chat answer | `target:"chat"` | `chat-drawer.tsx` |

- **1 tap.** Tapping 👎 optionally expands a 3-chip reason picker
  (`ไม่ถูกต้อง` / `ไม่ครบ` / `ไม่เกี่ยวข้อง` = wrong / incomplete / irrelevant) — still
  optional, dismissible. No free-text required.
- Optimistic UI; POST is fire-and-forget (never blocks). Re-tapping toggles.
- Emits a `feedback` row (§4) **and** an analytics event
  (`feedback.thumb`, props `{target, value, reason?}`) so the dashboard can
  show thumbs both as counts and in the funnel.

### 1.2 Post-consultation micro-survey (1–2 taps)
On `session.end` (the summary screen at `/consultation/[sessionId]/summary`),
show one Thai question with an emoji/number scale:

> **“Mali ช่วยงานคุณหมอวันนี้แค่ไหน?”** (How much did Mali help you today?)
> `😖 1  🙁 2  😐 3  🙂 4  😄 5`

- One tap dismisses and records. A second optional line appears after tapping:
  “อยากบอกอะไรเพิ่มไหม?” (anything to add?) → optional one-line text.
- Skippable. Never shown more than once per session. Rate-limited so a doctor
  running 30 consults/day isn't nagged every time — show at most every Nth
  session or once/day (configurable; default: every session but one-tap).
- Stored as `type:"micro"`, `rating:1..5`.

### 1.3 Periodic longer survey — SUS (opt-in, low frequency)
The **System Usability Scale** (10 items, 5-point Likert) — the standard for
usability pilots, and it yields a single comparable 0–100 score. Translated to
Thai. Surfaced:
- As a dismissible banner on the dashboard/home **once per week per doctor**, or
- Triggered manually by the team via a flag.

Stored as `type:"sus"` with the 10 item scores in `payload` (JSON) plus the
computed SUS score. Do **not** block clinic work; it lives on the home screen,
not in the consultation flow.

### 1.4 Freeform feedback drawer (always available)
A persistent, low-friction “ส่งความเห็น” (Send feedback) entry point — a small
button in the consultation layout header / settings tab that opens a drawer
(reuse the existing drawer pattern, cf. `chat-drawer.tsx` /
`message-drawer.tsx`):
- One textarea + optional category chips (`บั๊ก` bug / `ข้อเสนอแนะ` suggestion /
  `AI ผิด` AI-wrong).
- Optional “แนบบริบทหน้านี้” (attach page context) toggle → attaches
  **non-PHI** context only: current tab, sessionId, event of last error. Never
  the transcript or note body.
- Stored as `type:"freeform"`.

## 2. Copy language rule

Every string above is **Thai for the doctor UI**. Add keys to `lib/i18n.ts`
under a `feedback.*` namespace with both `th` and `en` (en for the team/dev and
`uiLanguage:"en"` users). The dashboard (team-facing, doc 03) can stay English.

## 3. Emission & transport

Feedback uses its **own** endpoint (not the analytics batch) because it's
low-volume, higher-value, and sometimes contains free text that needs its own
retention policy:

```
POST /v1/feedback     (authMiddleware)   body: FeedbackInput
GET  /v1/feedback/mine (optional)        doctor sees their own submissions
```

Route: `apps/backend/src/routes/feedback.ts` (OpenAPIHono, behind
`authMiddleware`), service `apps/backend/src/services/feedback-store.ts`
(Prisma wrapper mirroring `consultation-store.ts`). Frontend service
`apps/web/src/services/feedback.ts` using `apiClient.post`.

`FeedbackInput` (Zod in `apps/backend/src/schemas/feedback.ts`):
```ts
{
  type: "thumb" | "micro" | "sus" | "freeform";
  sessionId?: string;
  target?: "evidence" | "symptom" | "differential" | "soap" | "chat";
  value?: "up" | "down";        // thumbs
  rating?: number;              // 1..5 micro
  reason?: string;              // enum chip label (not free text)
  text?: string;               // free text (micro extra / freeform) — max 2000
  payload?: Json;              // SUS item scores, page-context (non-PHI)
}
```

## 4. Data model

Add to `packages/db/prisma/schema/analytics.prisma` (same file as
`AnalyticsEvent`). Also shown here: the **`role` field on `User`** needed for
dashboard access control (doc 03) and the `SessionMetrics` rollup referenced in
doc 01 §7.

```prisma
model Feedback {
  id         String   @id @default(cuid())
  type       String                          // thumb | micro | sus | freeform
  userId     String
  user       User     @relation(fields: [userId], references: [id], onDelete: Cascade)
  sessionId  String?
  target     String?                          // evidence|symptom|differential|soap|chat
  value      String?                          // up|down
  rating     Int?                             // 1..5
  reason     String?                          // enum chip
  text       String?                          // free text (own retention window)
  payload    Json     @default("{}")          // SUS scores, non-PHI page context
  createdAt  DateTime @default(now())

  @@index([type, createdAt])
  @@index([userId, createdAt])
  @@index([sessionId])
  @@map("feedback")
}

model SessionMetrics {                         // nightly rollup (doc 01 §7)
  sessionId          String   @id             // == ConsultationSession.id
  userId             String
  durationMs         Int?
  recordingMs        Int?
  segmentCount       Int      @default(0)
  extractCount       Int      @default(0)
  extractP50Ms       Int?
  soapGenerated      Boolean  @default(false)
  soapNormEditDist   Float?                    // AI-quality proxy, per session
  chatCount          Int      @default(0)
  errorCount         Int      @default(0)
  thumbsUp           Int      @default(0)
  thumbsDown         Int      @default(0)
  abandoned          Boolean  @default(false)
  computedAt         DateTime @default(now())

  @@index([userId, computedAt])
  @@map("session_metrics")
}
```

Change to `packages/db/prisma/schema/auth.prisma` — add a role to `User`
(Better Auth tolerates extra columns; the current schema has none):
```prisma
// in model User:
role String @default("doctor")   // "doctor" | "admin" — gates /admin/pilot
```
Also add the back-relations on `User`:
`analyticsEvents AnalyticsEvent[]` and `feedbacks Feedback[]`.

Run `bun run db:generate` then `bun run db:push` after adding the schema file.

## 5. Retention & anonymization

- **`Feedback.text`** (the only free-text PHI-risk column) — see the retention
  policy in [`04-rollout-and-ops.md`](./04-rollout-and-ops.md) §Privacy. Doctors
  are told in-app (a one-line note under the drawer) that written feedback is
  read by the team.
- Thumbs/micro/SUS carry no PHI and can be retained for the pilot's analysis
  window.
- On pilot close / doctor withdrawal, feedback rows are deleted by `userId`
  (cascade via the `User` relation).

## 6. Testing

- `feedback-store.ts` and the SUS score computation (pure arithmetic over 10
  items) → **TDD** (deterministic logic per CLAUDE.md). Co-locate tests.
- Zod `FeedbackInput` — test `text` length cap and enum validation.
- Thumbs component — test alongside implementation (UI, non-strict per CLAUDE.md).

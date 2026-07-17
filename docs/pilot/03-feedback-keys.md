# 03 — Feedback Keys

Direct doctor input. Stored in the `feedback` table (own retention window).
All doctor-facing copy is **Thai**. The only free-text we collect lives here and
is **consented, team-read**.

## Common fields (every feedback row)

| Key | Meaning |
|-----|---------|
| `id` | row id |
| `type` | `thumb` \| `micro` \| `sus` \| `freeform` |
| `userId` | doctor id |
| `sessionId` | consultation id (if applicable) |
| `createdAt` | timestamp |

## 1. Per-output thumbs (`type: "thumb"`) — 1 tap
| Key | Values | On |
|-----|--------|-----|
| `target` | `evidence` \| `symptom` \| `differential` \| `soap` \| `chat` | which AI output |
| `value` | `up` \| `down` | the vote |
| `reason` | `wrong` \| `incomplete` \| `irrelevant` (Thai chips) | optional, only on 👎 |

Thai chips: `ไม่ถูกต้อง` / `ไม่ครบ` / `ไม่เกี่ยวข้อง`.

## 2. Post-consultation micro-survey (`type: "micro"`) — 1–2 taps
Prompt (Thai): **“Mali ช่วยงานคุณหมอวันนี้แค่ไหน?”**
| Key | Values |
|-----|--------|
| `rating` | `1`–`5` (😖🙁😐🙂😄) |
| `text` | optional one-line free text (**consented free-text**, max 2000) |

Shown once per session on the summary screen; skippable.

## 3. SUS survey (`type: "sus"`) — weekly, opt-in
System Usability Scale, 10 items, 5-point Likert, translated to Thai.
| Key | Values |
|-----|--------|
| `payload.items` | array of 10 item scores (1–5) |
| `payload.susScore` | computed 0–100 |

## 4. Freeform drawer (`type: "freeform"`) — always available
Entry: **“ส่งความเห็น”** (Send feedback).
| Key | Values |
|-----|--------|
| `reason` | `bug` \| `suggestion` \| `ai_wrong` (Thai chips) |
| `text` | free text (**consented free-text**, max 2000) |
| `payload` | optional **non-PHI** page context: current tab, sessionId, last error code — never transcript/note body |

Thai chips: `บั๊ก` / `ข้อเสนอแนะ` / `AI ผิด`.

## Privacy note

`text` fields are the only free-text collected. Doctors are told in-app (one
line under the drawer/micro-survey) that written feedback is read by the team.
Retention and erasure: see
[`../implementation_plan/04-rollout-and-ops.md`](../implementation_plan/04-rollout-and-ops.md) §Privacy.

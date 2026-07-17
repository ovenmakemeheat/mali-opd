# 01 — Behavioral Event Keys

Every doctor action we capture during the pilot. ~30 events across 7 domains.
All carry the shared envelope; **no PHI** in any property. Durations in ms.

## Shared envelope (on every event)

| Key | Meaning | Source |
|-----|---------|--------|
| `name` | event name (`domain.action`) | client |
| `clientEventId` | uuid, idempotency key | client |
| `clientTs` | client clock (ISO8601) | client |
| `serverTs` | authoritative time | backend (stamped on ingest) |
| `userId` | doctor id | backend (Better Auth session) |
| `sessionId` | consultation id (if in one) | client |
| `patientId` | patient id (if applicable) | client |
| `ipHash` | sha256(ip+salt) | backend |
| `props` | per-event keys below | client/backend |

## 1. Session lifecycle
| Event | Property keys | Source |
|-------|---------------|--------|
| `session.start` | `patientAgePresent`, `patientHasHistory`, `sttProvider` | `startSession()` |
| `session.resume` | `secondsSinceCreate` | `restoreSession()` |
| `session.end` | `durationMs`, `segmentCount`, `evidenceCount`, `differentialCount`, `soapGenerated` | `endSession()` |
| `session.abandon` | `durationMs`, `lastPhase` | nightly rollup |

## 2. Recording / STT
| Event | Property keys | Source |
|-------|---------------|--------|
| `recording.start` | `sttProvider`, `vadEnabled` | `toggleRecording()` |
| `recording.stop` | `durationMs`, `provider`, `reason` | `toggleRecording()` |
| `stt.chunk` | `provider`, `latencyMs`, `charCount`, `wasEmpty` | `services/stt.ts` |
| `stt.error` | `provider`, `code` | STT callbacks |

## 3. LLM extraction pipeline
| Event | Property keys | Source |
|-------|---------------|--------|
| `extract.request` | `inputCharCount` | `processTranscription()` |
| `extract.result` | `latencyMs`, `serverLatencyMs`, `evidenceDelta`, `symptomDelta`, `differentialCount`, `checklistUpdated` | client + backend |
| `extract.error` | `code` (`http_*`\|`parse_fail`\|`timeout`) | client + backend |

## 4. Navigation / engagement
| Event | Property keys | Source |
|-------|---------------|--------|
| `tab.switch` | `from`, `to`, `dwellMsPrev` | consultation layout |
| `chat.open` | — | `chat-drawer.tsx` |
| `chat.ask` | `questionCharCount`, `latencyMs` | `chat-drawer.tsx` |
| `chat.error` | `code` | `chat-drawer.tsx` |
| `checklist.toggle` | `itemId`, `checked` | checklist handler |
| `evidence.edit` | `charDelta` | `editEvidence()` |
| `evidence.delete` | — | `deleteEvidence()` |

## 5. SOAP + AI-quality (key signals)
| Event | Property keys | Source |
|-------|---------------|--------|
| `soap.generate` | `latencyMs`, `language`, `charCount` | `soap-tab.tsx` |
| `soap.edit_finalize` | `aiCharCount`, `finalCharCount`, `levenshtein`, `normalizedEditDistance`, `editedSections`, `timeToFinalizeMs` | `soap-tab.tsx` / `doctor-note-tab.tsx` |
| `refine.request` | `promptCharCount`, `noteCharCount` | `doctor-note-tab.tsx` |
| `refine.result` | `latencyMs`, `resultCharCount` | `doctor-note-tab.tsx` |
| `refine.accept` | `accepted` | after refine |
| `refine.error` | `code` | refine catch |

## 6. Errors / reliability
| Event | Property keys | Source |
|-------|---------------|--------|
| `error.api` | `endpoint`, `status`, `serverLatencyMs` | backend timing middleware |
| `error.client` | `code`, `where` | frontend catches |
| `llm.parse_fail` | `flow`, `model` | backend `parseLLMJson` hook |

## 7. Device / browser (once per session)
| Event | Property keys | Source |
|-------|---------------|--------|
| `client.env` | `browser`, `os`, `deviceType`, `viewportW`, `speechApiSupported`, `micPermission` | consultation page mount |

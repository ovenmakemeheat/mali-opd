# Mali OPD — Project Plan

Mali is an AI-assisted OPD consultation tool that listens to doctor-patient conversations, extracts clinical facts in real time, and surfaces differential diagnoses with supporting/missing evidence.

## Problem

Doctors spend significant cognitive effort tracking what has and hasn't been asked during a consultation. Missed questions lead to incomplete differentials, extra follow-ups, and documentation burden after the patient has left.

## Solution

Ambient listening during the consultation feeds a live AI pipeline that:
- Extracts symptoms, severity, and duration from speech
- Maps conversation coverage against clinical checklists
- Generates and ranks differential diagnoses with confidence scores
- Suggests the next most clinically valuable question
- Produces a draft OPD note at session end

The doctor talks naturally. The AI tracks, not the doctor.

---

## User Journey

### 1. Start Consultation
- Select patient (existing or new)
- Session starts; ambient recording begins
- Patient history pre-loaded into AI context

### 2. Live Consultation (main screen)
- Doctor speaks naturally with patient
- Transcript appears in real time with evidence tags linking segments to differentials
- AI suggestion panel shows next best questions with priority and rationale
- Differential diagnosis panel updates continuously with confidence bars, supporting evidence, and missing evidence

### 3. AI Chat (side drawer)
- Doctor can ask the AI direct clinical questions about the current patient at any point
- Responses draw from the session's knowledge base

### 4. Diagnosis Finalization
- Doctor reviews ranked differentials
- Selects working diagnosis
- One-click confirmation; no re-entry of data

### 5. OPD Note
- Auto-generated SOAP-format note from session state
- Doctor reviews, edits if needed, and approves

### 6. Session End
- Summary of consultation
- Note saved; session closed

---

## Current Implementation Status

| Feature | Status |
|---|---|
| Zustand store for session state | Done |
| Mock data seeding on load | Done |
| Transcript viewer with evidence tags | Done |
| Suggestion panel (priority bars, detail panel) | Done |
| Differential diagnosis with confidence + evidence | Done |
| AI chat drawer | Done |
| Static patient info panel | Done |
| Recording toggle (UI only) | Done |
| Real audio transcription | Not started |
| Backend API integration | Not started |
| OPD note generation | Stubbed |

---

## Architecture

See `ARCHITECTURE_FLOW.md` for the system data flow and LLM pipeline design.

---

## Tech Stack

| Layer | Technology |
|---|---|
| Frontend | Next.js (App Router), React, Tailwind CSS v4, shadcn/ui |
| State | Zustand |
| Backend (planned) | FastAPI (Python) |
| Database (planned) | PostgreSQL + Prisma |
| AI/LLM | Claude (Anthropic) via API |
| Transcription | Web Speech API (POC) → Deepgram (production) |
| Deployment | Turborepo monorepo |

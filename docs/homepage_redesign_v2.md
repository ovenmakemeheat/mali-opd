# Mali OPD — Homepage Redesign (v2)

## Overview
The goal of this redesign is to consolidate **Greetings, Information, and Sessions Management** into a single, highly compact, and efficient dashboard page. Instead of just listing patients and a form, this design acts as a complete command center for the doctor's daily OPD workflow without requiring vertical scrolling.

---

## High-Level Layout (Grid / Compact Dashboard)

We will use a 3-column masonry or strict grid layout on desktop (flex-col on mobile) to maximize screen real estate.

```text
┌────────────────────────────────────────────────────────────────────────┐
│  Header: MALI Branding, Settings, Theme Toggle, User Profile/Logout    │
├────────────────────────────────────────────────────────────────────────┤
│  GREETING & STATS ROW (Full Width, Compact)                            │
│  "Welcome back, Dr. Name" | Today: 12 Sessions | 2 Pending Notes       │
├──────────────────────┬─────────────────────────┬───────────────────────┤
│                      │                         │                       │
│  COLUMN 1:           │  COLUMN 2:              │  COLUMN 3:            │
│  QUICK INTAKE        │  SESSION MANAGEMENT     │  INFO & MALI FEATURES │
│                      │                         │                       │
│  [New Consultation]  │  [Active/Recent]        │  [System Status]      │
│  - Name              │  - Session #1 (Active)  │  - Chrome recommended │
│  - Age / Gender      │    > Resume             │                       │
│  - Vitals (hidden    │  - Session #2 (Done)    │  [Features Guide]     │
│    behind toggle)    │    > View SOAP          │  - Real-time STT      │
│  [ Start Session ]   │  - Session #3 (Done)    │  - AI Analysis        │
│                      │                         │  - SOAP Notes         │
│  [Patient Search]    │  (Scrollable list of    │                       │
│  - Select existing   │  today's consultations) │  [Quick Tips]         │
│                      │                         │                       │
└──────────────────────┴─────────────────────────┴───────────────────────┘
```

---

## Detailed Sections & Features

### 1. Greetings & Daily Snapshot (Top Row)
*   **Greeting**: Warm, personalized "Welcome back, Dr. [Name]".
*   **Date**: Formatted to the local language settings (TH/EN).
*   **Quick Stats Badges**:
    *   `Sessions Today: [ X ]`
    *   `Pending Actions: [ Y ]` (e.g., sessions where SOAP wasn't generated yet)

### 2. Quick Intake (Left Column)
Consolidates the entry point for starting new consultations.
*   **New Patient Form**: Extremely compact inputs. Name, Age, and a Dropdown for Gender.
*   **Vitals Toggle**: A small accordion to input Weight, Height, Pulse, BP, SpO2, Temp.
*   **Primary Action**: A full-width `[ Start Consultation ]` button.
*   **Existing Patients**: A quick autocomplete search bar to select an existing patient and jump straight into a session.

### 3. Session Management (Middle Column - *New Feature Focus*)
Instead of just "Recent Patients", this becomes a timeline of the doctor's day.
*   **List of Today's Sessions**: Shows patient name, time started, and session status.
*   **Status Indicators**: 
    *   🟢 *Active* (Consultation in progress) -> Action: `Resume`
    *   🔵 *Completed* (SOAP generated) -> Action: `View Summary`
    *   🟡 *Pending* (Finished but no notes) -> Action: `Generate Note`
*   **Benefit**: This keeps the doctor organized and ensures no patient records are left incomplete before ending the shift.

### 4. Information & Mali Features (Right Column)
*   **Environment Warnings**: The "Google Chrome Recommended" warning is moved here as a compact alert box.
*   **Feature Highlights**: Small, visually appealing cards highlighting Mali's capabilities (Mic/STT, Brain/AI, FileText/SOAP).
*   **System Status**: Indicator showing if OpenRouter/Whisper APIs are online and responding (can just be a simple "All systems operational" badge based on a background health check).

---

## State & Data Requirements (Zustand & API)
To support this 1-page compact dashboard, we need to ensure the following data is fetched in `page.tsx`:
1.  **Patient List**: `getPatientList()` (Already implemented).
2.  **Sessions List** *(New)*: Need an API endpoint (e.g., `GET /v1/sessions?date=today`) to populate the Session Management column.
3.  **UI Store**: Enhance `useConsultationStore` to track `activeSessionId` globally if returning to the dashboard mid-consultation.

## i18n Additions Needed
```json
{
  "sessionsToday": "Sessions Today",
  "pendingNotes": "Pending Notes",
  "sessionManagement": "Session Management",
  "resume": "Resume",
  "viewSoap": "View SOAP",
  "systemStatus": "System Status",
  "allSystemsOperational": "All systems operational",
  "searchPatient": "Search existing patient..."
}
```

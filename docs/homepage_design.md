# Mali OPD — Homepage Design

## Overview

The homepage (`/`) is the main dashboard that greets the user after login. It consolidates greeting, quick actions, session management, and new patient intake into a single compact view.

---

## Layout

Two-column layout within the viewport (no scrolling needed on desktop):

```
┌──────────────────────────────────────────────────────────┐
│ Header (MALI branding, settings, theme, fullscreen, logout) │
├──────────────────────────┬───────────────────────────────┤
│                          │                               │
│   LEFT COLUMN (2/5)      │   RIGHT COLUMN (3/5)          │
│                          │                               │
│   ┌──────────────────┐   │   ┌───────────────────────┐   │
│   │  Greeting Card   │   │   │  New Consultation     │   │
│   │  - Welcome, Dr.  │   │   │  Patient form         │   │
│   │  - Date/time     │   │   │  - Name, Age, Gender  │   │
│   │  - Quick stats   │   │   │  - Vitals (collapsible│   │
│   └──────────────────┘   │   │    grid)              │   │
│                          │   │  - [Start] button     │   │
│   ┌──────────────────┐   │   └───────────────────────┘   │
│   │  Recent Patients │   │                               │
│   │  - Clickable list│   │   ┌───────────────────────┐   │
│   │  - Name, age,    │   │   │  Features / Tips      │   │
│   │    gender, last   │   │   │  - 3 feature cards    │   │
│   │    visit          │   │   │  - STT, AI Analysis,  │   │
│   │  - Quick-start   │   │   │    SOAP Generation    │   │
│   │    button per row │   │   └───────────────────────┘   │
│   └──────────────────┘   │                               │
│                          │                               │
├──────────────────────────┴───────────────────────────────┤
│ Footer: Chrome caution banner (subtle)                    │
└──────────────────────────────────────────────────────────┘
```

---

## Sections

### 1. Greeting Card (top-left)

- **Welcome message**: "Welcome back, Dr. [Name]" (from auth session) or generic "Welcome to MALI"
- **Date**: Current date formatted for locale (e.g., "Tuesday, 17 June 2026")
- **Quick stats row**: Total sessions today (placeholder: 0), Patients seen (placeholder: 0)
- Subtle gradient or accent border to feel warm

### 2. Recent Patients (bottom-left)

- List of preset/existing patients from `GET /v1/patients`
- Each row: patient name, age, gender badge
- Click a patient row → immediately starts session and navigates to `/consultation/:id`
- Empty state: "No patients yet" with muted text
- Max 6 visible, scrollable if more

### 3. New Consultation Form (top-right)

- **Core fields** (always visible): Name, Age, Gender
- **Vitals section** (collapsible, default collapsed): Weight, Height, Pulse, Temp, SysBP, DiasBP, SpO2
  - Toggle: "Add vitals" / "Hide vitals"
  - 2-column grid when expanded
- **Start button**: Primary action, full width
- Compact — no unnecessary spacing

### 4. Feature Highlights (bottom-right)

Three small cards in a row showing key capabilities:

| Icon | Title | Description |
|------|-------|-------------|
| Mic | Real-time STT | Listen to conversations and transcribe in real-time |
| Brain | AI Analysis | Extract symptoms, differential diagnoses, and clinical facts |
| FileText | SOAP Notes | Auto-generate structured SOAP notes from conversations |

---

## Responsive Behavior

- **Desktop (>1024px)**: Two-column layout as described
- **Tablet/Mobile (<1024px)**: Single column, stacked: Greeting → Patients → New Consultation → Features

---

## i18n Keys Needed

New keys to add to `lib/i18n.ts`:

| Key | Thai | English |
|-----|------|---------|
| `welcomeBack` | "ยินดีต้อนรับกลับ" | "Welcome back" |
| `welcomeGeneric` | "ยินดีต้อนรับสู่ MALI" | "Welcome to MALI" |
| `todayDate` | (dynamic) | (dynamic) |
| `recentPatients` | "ผู้ป่วยล่าสุด" | "Recent Patients" |
| `noPatientsYet` | "ยังไม่มีผู้ป่วย" | "No patients yet" |
| `newConsultation` | "เริ่มการตรวจใหม่" | "New Consultation" |
| `addVitals` | "เพิ่มสัญญาณชีพ" | "Add vitals" |
| `hideVitals` | "ซ่อนสัญญาณชีพ" | "Hide vitals" |
| `featureSTT` | "ถอดเสียงแบบเรียลไทม์" | "Real-time STT" |
| `featureSTTDesc` | "ฟังบทสนทนาและถอดเสียงแบบเรียลไทม์" | "Listen and transcribe conversations in real-time" |
| `featureAI` | "วิเคราะห์ด้วย AI" | "AI Analysis" |
| `featureAIDesc` | "สกัดอาการ วินิจฉัยแยกโรค และข้อเท็จจริงทางคลินิก" | "Extract symptoms, differentials, and clinical facts" |
| `featureSOAP` | "สรุป SOAP" | "SOAP Notes" |
| `featureSOAPDesc` | "สร้างบันทึก SOAP อัตโนมัติจากบทสนทนา" | "Auto-generate SOAP notes from conversations" |

---

## Interaction Flow

1. **Page load** → Fetch patients list, show greeting
2. **Click existing patient** → `startSession(patient)` → navigate to `/consultation/:sessionId`
3. **Fill new patient form + click Start** → `startSession(newPatient)` → navigate to `/consultation/:sessionId`
4. **Mock mode** → Auto-redirect to `/consultation/mock`

---

## Tech Notes

- Uses existing Zustand stores (`consultation`, `settings`, `auth`)
- Patient list from `getPatientList()` service
- Auth session name from `useAuthStore`
- All strings via `useSettingsStore.t`
- Existing UI components: `Button`, `Input`, `Label`, `Badge`, `Card`
- Icons from `lucide-react` (already a dependency)

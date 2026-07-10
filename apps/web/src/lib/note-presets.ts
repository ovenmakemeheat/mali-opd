export interface NotePreset {
	id: string;
	instruction: string;
	labelKey:
		| "presetOpdCard"
		| "presetConsultNote"
		| "presetProgressNote"
		| "presetReferral"
		| "presetDischarge";
}

const OPD_CARD = `Generate a concise OPD (outpatient) visit card from the consultation data. Use EXACTLY these headings, each on its own line, prefixed with a dash. Omit any heading whose data is absent. Keep the whole card under 200 words.

- Patient: <name>, <age>y, <gender>
- Vitals: BP <sys>/<dias> mmHg, HR <pulse> bpm, RR, Temp <temp>°C, SpO2 <spo2>%, Wt <weight>kg, Ht <height>cm, BMI <bmi>
- Chief Complaint: <one short line>
- HPI: <2-4 sentences: presenting problem, onset, course>
- Examination: <pertinent positives/negatives only>
- Assessment: <most likely diagnosis; list key differentials>
- Plan: <investigations; medications; advice; follow-up>

Plain text only. No markdown fences, no preamble, no signature.`;

const CONSULT_NOTE = `Generate a structured consultation note from the session data. Use EXACTLY these section headings (omit a section if no data). Write in professional clinical prose.

Chief Complaint
History of Present Illness
Past Medical History
Review of Systems
Physical Examination
Investigations Ordered
Assessment
Plan & Follow-up

Rules:
- Under each heading write 1-4 sentences.
- Pull specifics (symptoms, durations, red flags) from the knowledge base.
- End Plan with a concrete follow-up timeframe.
Plain text only. No markdown fences, no preamble.`;

const PROGRESS_NOTE = `Generate a SOAP progress note from the consultation data. Use EXACTLY these four headings, each followed by its content:

S — Subjective:
O — Objective:
A — Assessment:
P — Plan:

Rules:
- Subjective: patient-reported symptoms and context.
- Objective: vitals + exam findings + investigation results.
- Assessment: working diagnosis and differentials with confidence.
- Plan: investigations, treatment, patient education, follow-up.
Plain text only. No markdown fences, no preamble, no signature.`;

const REFERRAL = `Generate a formal referral letter from the consultation data. Use this EXACT structure:

Re: Referral of <patient name>, <age>y <gender>
To: <Specialist / Department>
Date: <today>

Reason for Referral: <one sentence>

Clinical Summary: <3-5 sentences covering presentation, findings, and workup done>

Current Management: <medications, investigations done>

Specific Question for Specialist: <the key question to answer>

Sign off as: [Referring Physician]

Plain text only. No markdown fences.`;

const DISCHARGE = `Generate a discharge summary from the consultation data. Use EXACTLY these headings:

Patient: <name>, <age>y <gender>
Date of Admission / Visit:
Date of Discharge:
Working Diagnosis:
Presentation & Course:
Investigations:
Treatment Given:
Condition at Discharge:
Discharge Medications:
Follow-up & Advice:

Rules:
- Keep each section to 1-3 sentences.
- If only an OPD visit exists, treat admission = visit date and discharge = today.
Plain text only. No markdown fences, no preamble.`;

export const NOTE_PRESETS: NotePreset[] = [
	{ id: "opd-card", labelKey: "presetOpdCard", instruction: OPD_CARD },
	{
		id: "consult-note",
		labelKey: "presetConsultNote",
		instruction: CONSULT_NOTE,
	},
	{
		id: "progress-note",
		labelKey: "presetProgressNote",
		instruction: PROGRESS_NOTE,
	},
	{ id: "referral", labelKey: "presetReferral", instruction: REFERRAL },
	{ id: "discharge", labelKey: "presetDischarge", instruction: DISCHARGE },
];

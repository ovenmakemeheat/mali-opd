export type Lang = "th" | "en";

const strings = {
	th: {
		// Header
		appSubtitle: "Ambient Clinical Intelligence",
		settings: "ตั้งค่า",
		// Settings
		settingsTitle: "ตั้งค่า",
		uiLanguage: "ภาษาแสดงผล",
		llmLanguage: "ภาษา AI",
		langThai: "ไทย",
		langEnglish: "English",
		// Patient select
		startConsultation: "เริ่มการตรวจ OPD",
		selectOrAdd: "เลือกผู้ป่วยหรือเพิ่มใหม่",
		existingPatients: "ผู้ป่วยที่มีในระบบ",
		newPatient: "ผู้ป่วยใหม่",
		patientName: "ชื่อ-นามสกุล",
		patientNamePlaceholder: "ชื่อผู้ป่วย",
		age: "อายุ",
		agePlaceholder: "อายุ",
		startBtn: "เริ่มการตรวจ",
		startingBtn: "กำลังเริ่ม…",
		yearsUnit: "ปี",
		// Tabs
		tabMali: "มะลิ",
		tabNote: "จดบันทึก",
		tabKB: "Knowledge Base",
		// Dynamic section
		collectedData: "ข้อมูลที่เก็บแล้ว",
		suggestions: "คำแนะนำ",
		analyzing: "กำลังวิเคราะห์…",
		startRecording: "เริ่มบันทึกเพื่อรับคำแนะนำ",
		addData: "เพิ่มข้อมูล",
		// Transcript drawer
		transcript: "Transcript",
		record: "Record",
		stop: "Stop",
		processing: "Processing…",
		listening: "Listening…",
		pressRecord: "Press Record to start transcription.",
		noLinkedDiagnosis: "no linked diagnosis",
		sttLabel: "STT",
		sttWebSpeech: "Web Speech API",
		sttHybrid: "Hybrid (Realtime + Whisper)",
		sttWhisper: "Whisper Only",
	},
	en: {
		// Header
		appSubtitle: "Ambient Clinical Intelligence",
		settings: "Settings",
		// Settings
		settingsTitle: "Settings",
		uiLanguage: "Display Language",
		llmLanguage: "AI Language",
		langThai: "Thai",
		langEnglish: "English",
		// Patient select
		startConsultation: "Start OPD Consultation",
		selectOrAdd: "Select a patient or add new",
		existingPatients: "Existing Patients",
		newPatient: "New Patient",
		patientName: "Full Name",
		patientNamePlaceholder: "Patient name",
		age: "Age",
		agePlaceholder: "Age",
		startBtn: "Start Consultation",
		startingBtn: "Starting…",
		yearsUnit: "y/o",
		// Tabs
		tabMali: "Mali",
		tabNote: "Notes",
		tabKB: "Knowledge Base",
		// Dynamic section
		collectedData: "Collected Data",
		suggestions: "Suggestions",
		analyzing: "Analyzing…",
		startRecording: "Start recording to get suggestions",
		addData: "Add Data",
		// Transcript drawer
		transcript: "Transcript",
		record: "Record",
		stop: "Stop",
		processing: "Processing…",
		listening: "Listening…",
		pressRecord: "Press Record to start transcription.",
		noLinkedDiagnosis: "no linked diagnosis",
		sttLabel: "STT",
		sttWebSpeech: "Web Speech API",
		sttHybrid: "Hybrid (Realtime + Whisper)",
		sttWhisper: "Whisper Only",
	},
} as const;

export type Strings = typeof strings.th & typeof strings.en;

export function getStrings(lang: Lang): Strings {
	return strings[lang] as Strings;
}

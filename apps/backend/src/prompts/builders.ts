import type { EvalResult, EvalTestCase } from "../eval/types";
import type { ConsultationState, PatientInfo } from "../schemas";
import type { KnowledgeBase } from "../services/knowledge-base";
import { buildKnowledgeBaseContext } from "../services/knowledge-base";
import { render } from "./render";

// ─── Language maps ──────────────────────────────────────────────────

const TRANSCRIPTION_LANG: Record<string, string> = {
	th: "Respond in Thai language for all text fields (diagnosis names, questions, evidence text, etc.).",
	en: "Respond in English for all text fields.",
};

const CHAT_LANG: Record<string, string> = {
	th: " Respond in Thai.",
	en: " Respond in English.",
};

const SOAP_LANG: Record<string, string> = {
	th: "Write all content in Thai language.",
	en: "Write all content in English.",
};

// ─── Shared helpers ─────────────────────────────────────────────────

function formatPatient(p: PatientInfo | null | undefined): string {
	if (!p) {
		return "Patient info unavailable.";
	}
	return `Patient: ${p.name}, ${p.age ?? "?"} y/o ${p.gender ?? ""}. History: ${p.history.join(", ") || "none"}.`;
}

function patientContext(session: ConsultationState): string {
	return formatPatient(session.patient);
}

// ─── Transcription ──────────────────────────────────────────────────

export function buildTranscriptionSystemPrompt(lang: "th" | "en"): string {
	return render("transcription-system", {
		langInstruction: TRANSCRIPTION_LANG[lang],
	});
}

export function buildTranscriptionUserPrompt(
	kb: KnowledgeBase,
	newText: string,
	evidenceId: string,
	patient?: PatientInfo | null
): string {
	return render("transcription-user", {
		patientCtx: formatPatient(patient),
		kbContext: buildKnowledgeBaseContext(kb),
		evidenceId,
		newText,
	});
}

// ─── Chat ───────────────────────────────────────────────────────────

export function buildChatSystemPrompt(lang: "th" | "en"): string {
	return render("chat-system", { langSuffix: CHAT_LANG[lang] });
}

export function buildChatUserPrompt(
	session: ConsultationState,
	kb: KnowledgeBase,
	question: string
): string {
	return render("chat-user", {
		patientCtx: patientContext(session),
		kbContext: buildKnowledgeBaseContext(kb),
		question,
	});
}

// ─── Refine Note ────────────────────────────────────────────────────

export function buildRefineNoteSystemPrompt(lang: "th" | "en"): string {
	return render("refine-note-system", { langSuffix: CHAT_LANG[lang] });
}

export function buildRefineNoteUserPrompt(
	session: ConsultationState,
	kb: KnowledgeBase,
	noteContent: string,
	instruction: string
): string {
	return render("refine-note-user", {
		patientCtx: patientContext(session),
		kbContext: buildKnowledgeBaseContext(kb),
		noteContent,
		instruction,
	});
}

// ─── SOAP ───────────────────────────────────────────────────────────

export function buildSoapSystemPrompt(lang: "th" | "en"): string {
	return render("soap-system", { langInstruction: SOAP_LANG[lang] });
}

export function buildSoapUserPrompt(
	session: ConsultationState,
	kb: KnowledgeBase
): string {
	return render("soap-user", {
		patientCtx: patientContext(session),
		kbContext: buildKnowledgeBaseContext(kb),
	});
}

// ─── LLM Judge ──────────────────────────────────────────────────────

export function buildJudgeSystemPrompt(): string {
	return render("judge-system", {});
}

export function buildJudgeUserPrompt(
	testCase: EvalTestCase,
	result: EvalResult
): string {
	return render("judge-user", {
		caseId: testCase.id,
		language: testCase.language,
		steps: testCase.steps.map((s, i) => ({
			stepNumber: i + 1,
			label: s.label,
			transcript: s.transcript,
		})),
		patient: {
			age: testCase.patient.age,
			gender: testCase.patient.gender,
		},
		patientHistory: testCase.patient.history.join(", ") || "none",
		symptomsJson: JSON.stringify(result.finalState.symptoms, null, 2),
		differentialsJson: JSON.stringify(result.finalState.differentials, null, 2),
		clinicalFactsJson: JSON.stringify(result.finalState.clinicalFacts, null, 2),
		checklistJson: JSON.stringify(result.finalState.checklist, null, 2),
		expectedSymptoms: JSON.stringify(testCase.expectedOutcome.symptoms),
		expectedDifferentials: JSON.stringify(
			testCase.expectedOutcome.differentials
		),
		expectedClinicalFacts: JSON.stringify(
			testCase.expectedOutcome.clinicalFacts
		),
		expectedChecklist: JSON.stringify(
			testCase.expectedOutcome.checklistAnswered
		),
		shouldNotContain: testCase.expectedOutcome.shouldNotContain
			? JSON.stringify(testCase.expectedOutcome.shouldNotContain)
			: null,
	});
}

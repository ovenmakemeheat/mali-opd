import type { EvalExpectedOutcome, EvalScores } from "../eval/types";
import type {
	ChecklistItem,
	ClinicalFact,
	DifferentialDiagnosis,
	Symptom,
} from "../schemas";

function fuzzyMatch(needle: string, haystack: string): boolean {
	return haystack.toLowerCase().includes(needle.toLowerCase());
}

function setRecall(expected: string[], actual: string[]): number {
	if (expected.length === 0) {
		return 1;
	}
	const found = expected.filter((e) =>
		actual.some((a) => fuzzyMatch(e, a) || fuzzyMatch(a, e))
	);
	return found.length / expected.length;
}

function setPrecision(
	expected: string[],
	actual: string[],
	forbidden: string[]
): number {
	if (actual.length === 0) {
		return 1;
	}
	const relevant = actual.filter(
		(a) =>
			expected.some((e) => fuzzyMatch(e, a) || fuzzyMatch(a, e)) &&
			!forbidden.some((f) => fuzzyMatch(f, a) || fuzzyMatch(a, f))
	);
	return relevant.length / actual.length;
}

function rankingScore(
	expected: Array<{ diagnosis: string; maxRank?: number }>,
	actual: DifferentialDiagnosis[]
): number {
	if (expected.length === 0) {
		return 1;
	}
	let score = 0;
	let count = 0;
	for (const exp of expected) {
		if (exp.maxRank === undefined) {
			continue;
		}
		const idx = actual.findIndex(
			(a) =>
				fuzzyMatch(exp.diagnosis, a.diagnosis) ||
				fuzzyMatch(a.diagnosis, exp.diagnosis)
		);
		if (idx === -1) {
			continue;
		}
		count++;
		const rank = idx + 1;
		score +=
			rank <= exp.maxRank ? 1 : Math.max(0, 1 - (rank - exp.maxRank) * 0.25);
	}
	return count === 0 ? 1 : score / count;
}

function factRecall(
	expected: EvalExpectedOutcome["clinicalFacts"],
	actual: ClinicalFact[]
): number {
	if (expected.length === 0) {
		return 1;
	}
	const found = expected.filter((e) =>
		actual.some(
			(a) =>
				fuzzyMatch(e.key, a.key) &&
				(!e.valueContains || fuzzyMatch(e.valueContains, a.value))
		)
	);
	return found.length / expected.length;
}

function checklistScore(
	expectedIds: string[],
	actual: ChecklistItem[]
): number {
	if (expectedIds.length === 0) {
		return 1;
	}
	const answered = expectedIds.filter((id) =>
		actual.some((c) => c.id === id && c.status === "answered")
	);
	return answered.length / expectedIds.length;
}

function hallucinationScore(
	shouldNotContain: EvalExpectedOutcome["shouldNotContain"],
	symptoms: Symptom[],
	differentials: DifferentialDiagnosis[],
	clinicalFacts: ClinicalFact[]
): number {
	if (!shouldNotContain) {
		return 1;
	}
	let violations = 0;
	let checks = 0;
	for (const s of shouldNotContain.symptoms ?? []) {
		checks++;
		if (symptoms.some((sym) => fuzzyMatch(s, sym.name))) {
			violations++;
		}
	}
	for (const d of shouldNotContain.differentials ?? []) {
		checks++;
		if (differentials.some((dx) => fuzzyMatch(d, dx.diagnosis))) {
			violations++;
		}
	}
	for (const fact of shouldNotContain.clinicalFacts ?? []) {
		checks++;
		if (
			clinicalFacts.some(
				(actual) =>
					fuzzyMatch(fact.key, actual.key) &&
					(!fact.valueContains || fuzzyMatch(fact.valueContains, actual.value))
			)
		) {
			violations++;
		}
	}
	return checks === 0 ? 1 : 1 - violations / checks;
}

export function computeScores(
	actual: {
		checklist: ChecklistItem[];
		clinicalFacts: ClinicalFact[];
		differentials: DifferentialDiagnosis[];
		symptoms: Symptom[];
	},
	expected: EvalExpectedOutcome,
	parseSuccessRate: number
): EvalScores {
	const symptomRecall = setRecall(
		expected.symptoms.map((s) => s.name),
		actual.symptoms.map((s) => s.name)
	);
	const symptomPrecision = setPrecision(
		expected.symptoms.map((s) => s.name),
		actual.symptoms.map((s) => s.name),
		expected.shouldNotContain?.symptoms ?? []
	);
	const differentialRecall = setRecall(
		expected.differentials.map((d) => d.diagnosis),
		actual.differentials.map((d) => d.diagnosis)
	);
	const differentialRanking = rankingScore(
		expected.differentials,
		actual.differentials
	);
	const clinicalFactRecall = factRecall(
		expected.clinicalFacts,
		actual.clinicalFacts
	);
	const checklistCompletion = checklistScore(
		expected.checklistAnswered,
		actual.checklist
	);
	const noHallucination = hallucinationScore(
		expected.shouldNotContain,
		actual.symptoms,
		actual.differentials,
		actual.clinicalFacts
	);

	const overallScore =
		symptomRecall * 0.2 +
		symptomPrecision * 0.1 +
		differentialRecall * 0.2 +
		differentialRanking * 0.15 +
		clinicalFactRecall * 0.1 +
		checklistCompletion * 0.1 +
		parseSuccessRate * 0.05 +
		noHallucination * 0.1;

	return {
		symptomRecall,
		symptomPrecision,
		differentialRecall,
		differentialRanking,
		clinicalFactRecall,
		checklistCompletion,
		parseSuccessRate,
		noHallucination,
		overallScore,
	};
}

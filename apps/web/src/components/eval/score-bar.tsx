import { cn } from "@/lib/utils";

const SCORE_LABELS: Record<string, string> = {
	symptomRecall: "Symptom Recall",
	symptomPrecision: "Symptom Precision",
	differentialRecall: "Dx Recall",
	differentialRanking: "Dx Ranking",
	clinicalFactRecall: "Fact Recall",
	checklistCompletion: "Checklist",
	parseSuccessRate: "Parse Rate",
	noHallucination: "No Hallucination",
};

export function ScoreBar({ label, value }: { label: string; value: number }) {
	const pct = Math.round(value * 100);
	const displayLabel =
		SCORE_LABELS[label] ?? label.replace(/([A-Z])/g, " $1").trim();

	return (
		<div className="flex items-center gap-2">
			<span className="w-28 shrink-0 truncate text-xs text-muted-foreground">
				{displayLabel}
			</span>
			<div className="h-1.5 flex-1 rounded-full bg-muted">
				<div
					className={cn(
						"h-full rounded-full transition-all duration-300",
						pct >= 80
							? "bg-green-500"
							: pct >= 50
								? "bg-yellow-500"
								: "bg-red-500"
					)}
					style={{ width: `${pct}%` }}
				/>
			</div>
			<span className="w-9 text-right font-mono text-xs tabular-nums">
				{pct}%
			</span>
		</div>
	);
}

export function ScoreGrid({
	scores,
	compact = false,
}: {
	scores: object;
	compact?: boolean;
}) {
	const entries = Object.entries(scores).filter(
		(e): e is [string, number] =>
			e[0] !== "overallScore" && typeof e[1] === "number"
	);

	return (
		<div
			className={cn(
				"grid gap-x-6 gap-y-1.5",
				compact ? "grid-cols-1" : "grid-cols-2"
			)}
		>
			{entries.map(([key, value]) => (
				<ScoreBar key={key} label={key} value={value} />
			))}
		</div>
	);
}

export function OverallScore({ value }: { value: number }) {
	const pct = Math.round(value * 100);
	const color =
		pct >= 80
			? "text-green-600"
			: pct >= 50
				? "text-yellow-600"
				: "text-red-600";

	return (
		<div className="text-right">
			<p className={cn("font-bold text-2xl tabular-nums", color)}>{pct}%</p>
			<p className="text-muted-foreground text-xs">Overall</p>
		</div>
	);
}

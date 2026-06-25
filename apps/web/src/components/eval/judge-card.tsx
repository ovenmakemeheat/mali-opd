import { cn } from "@/lib/utils";
import type { LlmJudgeResult } from "@/services/eval";

const GRADE_COLORS: Record<string, string> = {
	A: "text-green-600 bg-green-50 dark:bg-green-950",
	B: "text-blue-600 bg-blue-50 dark:bg-blue-950",
	C: "text-yellow-600 bg-yellow-50 dark:bg-yellow-950",
	D: "text-orange-600 bg-orange-50 dark:bg-orange-950",
	F: "text-red-600 bg-red-50 dark:bg-red-950",
};

export function JudgeCard({ judge }: { judge: LlmJudgeResult }) {
	const gradeStyle = GRADE_COLORS[judge.overallGrade] ?? GRADE_COLORS.F;

	return (
		<div className="rounded-lg border border-dashed p-4">
			<div className="flex items-center gap-3">
				<div
					className={cn(
						"flex size-10 items-center justify-center rounded-md font-bold text-lg",
						gradeStyle
					)}
				>
					{judge.overallGrade}
				</div>
				<div className="flex-1">
					<p className="font-medium text-sm">LLM Judge</p>
					<p className="text-muted-foreground text-xs">{judge.model}</p>
				</div>
			</div>

			<div className="mt-3 grid grid-cols-3 gap-3">
				<JudgeDimension label="Accuracy" value={judge.clinicalAccuracy} />
				<JudgeDimension label="Completeness" value={judge.completeness} />
				<JudgeDimension label="Relevance" value={judge.relevance} />
			</div>

			<p className="mt-3 text-xs leading-relaxed">{judge.reasoning}</p>

			{judge.concerns.length > 0 && (
				<div className="mt-3 rounded-md bg-red-50 p-2.5 dark:bg-red-950/50">
					<p className="font-medium text-red-700 text-xs dark:text-red-400">
						Concerns
					</p>
					<ul className="mt-1 list-inside list-disc space-y-0.5 text-red-600 text-xs dark:text-red-400">
						{judge.concerns.map((c) => (
							<li key={c}>{c}</li>
						))}
					</ul>
				</div>
			)}
		</div>
	);
}

function JudgeDimension({ label, value }: { label: string; value: number }) {
	return (
		<div className="text-center">
			<p className="font-bold text-lg tabular-nums">{value}</p>
			<p className="text-muted-foreground text-[10px]">{label}</p>
			<div className="mx-auto mt-1 flex gap-0.5">
				{[1, 2, 3, 4, 5].map((n) => (
					<div
						className={cn(
							"h-1 flex-1 rounded-full",
							n <= value ? "bg-primary" : "bg-muted"
						)}
						key={`${label}-${n}`}
					/>
				))}
			</div>
		</div>
	);
}

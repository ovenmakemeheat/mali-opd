"use client";

import {
	BloodCells,
	Diabetes,
	HeartOrgan,
	Lungs,
	Neurology,
} from "healthicons-react";
import { AlertTriangle } from "lucide-react";
import type { ComponentType } from "react";
import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useConsultationStore } from "@/store/consultation";
import type { DifferentialDiagnosis } from "@/types";
import { Button } from "./ui/button";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuGroup,
	DropdownMenuItem,
	DropdownMenuLabel,
	DropdownMenuShortcut,
	DropdownMenuTrigger,
} from "./ui/dropdown-menu";

type Priority = "high" | "medium" | "low";

interface Suggestion {
	diff: DifferentialDiagnosis | null;
	diseases: string[];
	Icon: ComponentType<{ className?: string }>;
	isRedFlag?: boolean;
	keyword: string;
	label?: string;
	priority: Priority;
	question: string;
	reason: string;
}

const RED_FLAG_REGEX = /urgent:|red flag:/i;

const FALLBACK_DIFFERENTIALS: DifferentialDiagnosis[] = [
	{
		id: "fallback-leukemia",
		diagnosis: "Acute Lymphoblastic Leukemia",
		confidence: 0.2,
		supportingEvidence: [
			{ text: "Family history query" },
			{ text: "Unexplained fatigue" },
		],
		missingEvidence: [
			{ text: "CBC with differential", priority: "high" },
			{ text: "Peripheral blood smear", priority: "medium" },
		],
	},
	{
		id: "fallback-cad",
		diagnosis: "Coronary Artery Disease",
		confidence: 0.65,
		supportingEvidence: [
			{ text: "Exertional chest pain" },
			{ text: "Risk factors present" },
		],
		missingEvidence: [
			{ text: "ECG", priority: "high" },
			{ text: "Troponin level", priority: "high" },
			{ text: "Exercise stress test", priority: "medium" },
		],
	},
	{
		id: "fallback-copd",
		diagnosis: "COPD",
		confidence: 0.45,
		supportingEvidence: [
			{ text: "Exertional dyspnea" },
			{ text: "Chronic cough" },
		],
		missingEvidence: [
			{ text: "Spirometry", priority: "high" },
			{ text: "Chest X-ray", priority: "medium" },
		],
	},
	{
		id: "fallback-t2dm",
		diagnosis: "Type 2 Diabetes Mellitus",
		confidence: 0.42,
		supportingEvidence: [
			{ text: "Polydipsia reported" },
			{ text: "Elevated BMI" },
		],
		missingEvidence: [
			{ text: "Fasting blood glucose", priority: "high" },
			{ text: "HbA1c", priority: "high" },
		],
	},
	{
		id: "fallback-migraine",
		diagnosis: "Migraine with Aura",
		confidence: 0.3,
		supportingEvidence: [
			{ text: "Recurrent headache" },
			{ text: "Photophobia" },
		],
		missingEvidence: [
			{ text: "Headache diary review", priority: "low" },
			{ text: "Neurological exam", priority: "medium" },
		],
	},
];

const FALLBACK_QUESTIONS = [
	"ครอบครัวมีประวัติเป็นมะเร็งเม็ดเลือดขาวหรือไม่?",
	"มีอาการเจ็บหน้าอกขณะออกแรงหรือไม่?",
	"เหนื่อยหอบขณะเดินขึ้นบันไดหรือออกแรงหรือไม่?",
	"มีอาการหิวน้ำบ่อย ปัสสาวะบ่อย หรืออ่อนเพลียผิดปกติไหม?",
	"ปวดหัวร่วมกับตาแพ้แสงหรือคลื่นไส้หรือไม่?",
];

const ICONS: ComponentType<{ className?: string }>[] = [
	HeartOrgan,
	Lungs,
	BloodCells,
	Diabetes,
	Neurology,
];

const collectedParams = [
	{ label: "Blood Pressure", value: "120/80 mmHg" },
	{ label: "Heart Rate", value: "72 bpm" },
	{ label: "Temperature", value: "36.8 °C" },
	{ label: "Weight", value: "65 kg" },
	{ label: "Height", value: "170 cm" },
];

function toPriority(isRedFlag: boolean, confidence: number): Priority {
	if (isRedFlag || confidence >= 0.6) {
		return "high";
	}
	if (confidence >= 0.4) {
		return "medium";
	}
	return "low";
}

function barColor(priority: Priority): string {
	if (priority === "high") {
		return "bg-destructive";
	}
	if (priority === "medium") {
		return "bg-yellow-400";
	}
	return "bg-border";
}

function missingPriorityColor(priority: "high" | "medium" | "low"): string {
	if (priority === "high") {
		return "text-destructive";
	}
	if (priority === "medium") {
		return "text-yellow-500";
	}
	return "text-muted-foreground";
}

function confidenceLabel(confidence: number): string {
	if (confidence >= 0.7) {
		return "High";
	}
	if (confidence >= 0.4) {
		return "Moderate";
	}
	return "Low";
}

export function DynamicSection() {
	const suggestedQuestions = useConsultationStore((s) => s.suggestedQuestions);
	const differentials = useConsultationStore((s) => s.differentials);

	const suggestions: Suggestion[] =
		suggestedQuestions.length > 0
			? suggestedQuestions.map((q, i) => {
					const isRedFlag = RED_FLAG_REGEX.test(q);
					const diff =
						differentials[i % Math.max(differentials.length, 1)] ?? null;
					const Icon = ICONS[i % ICONS.length];
					return {
						Icon,
						diff,
						isRedFlag,
						keyword: `q-${i}`,
						label: diff?.diagnosis ?? `Question ${i + 1}`,
						priority: toPriority(isRedFlag, diff?.confidence ?? 0),
						question: q.replace(RED_FLAG_REGEX, "").trim(),
						reason: diff
							? `${diff.diagnosis} (${Math.round(diff.confidence * 100)}% confidence) — ${diff.missingEvidence[0]?.text ?? "further history needed"}`
							: "AI-generated based on current clinical picture",
						diseases: diff?.supportingEvidence.map((e) => e.text) ?? [],
					};
				})
			: FALLBACK_QUESTIONS.map((q, i) => {
					const diff = FALLBACK_DIFFERENTIALS[i] ?? null;
					const Icon = ICONS[i % ICONS.length];
					return {
						Icon,
						diff,
						isRedFlag: false,
						keyword: `fallback-${i}`,
						label: diff?.diagnosis ?? `Question ${i + 1}`,
						priority: toPriority(false, diff?.confidence ?? 0),
						question: q,
						reason: diff
							? `${diff.diagnosis} (${Math.round(diff.confidence * 100)}% confidence) — ${diff.missingEvidence[0]?.text ?? "further history needed"}`
							: "Suggested based on common clinical patterns",
						diseases: diff?.supportingEvidence.map((e) => e.text) ?? [],
					};
				});

	const [selectedIdx, setSelectedIdx] = useState(0);
	const activeIdx = Math.min(selectedIdx, suggestions.length - 1);
	const current = suggestions[activeIdx];

	return (
		<div className="flex min-h-0 w-full flex-1 flex-row gap-4">
			{/* Column 1: Collected Parameters */}
			<Card className="flex min-h-0 w-1/4 flex-col" size="sm">
				<CardHeader>
					<CardTitle className="flex items-center justify-between">
						<div>ข้อมูลที่เก็บแล้ว</div>
						<DropdownMenu>
							<DropdownMenuTrigger
								render={<Button size={"sm"} variant={"outline"} />}
							>
								+
							</DropdownMenuTrigger>
							<DropdownMenuContent align="end" className="w-20">
								<DropdownMenuGroup>
									<DropdownMenuLabel>Add Input</DropdownMenuLabel>
									<DropdownMenuItem>
										Body Diagram
										<DropdownMenuShortcut>+</DropdownMenuShortcut>
									</DropdownMenuItem>
									<DropdownMenuItem>
										...
										<DropdownMenuShortcut>+</DropdownMenuShortcut>
									</DropdownMenuItem>
									<DropdownMenuItem>
										...
										<DropdownMenuShortcut>+</DropdownMenuShortcut>
									</DropdownMenuItem>
								</DropdownMenuGroup>
							</DropdownMenuContent>
						</DropdownMenu>
					</CardTitle>
				</CardHeader>
				<CardContent className="overflow-y-auto overscroll-contain">
					{collectedParams.map((param) => (
						<div
							className="flex items-baseline justify-between border-border border-b border-dashed py-4 last:border-0"
							key={param.label}
						>
							<span className="text-sm tracking-wide">{param.label}</span>
							<span className="font-medium text-foreground text-sm">
								{param.value}
							</span>
						</div>
					))}
				</CardContent>
			</Card>

			{/* Column 2: Suggestions */}
			<Card className="flex w-3/4 flex-col" size="sm">
				<CardHeader>
					<CardTitle>คำแนะนำ</CardTitle>
				</CardHeader>
				<CardContent className="flex min-h-0 flex-1 gap-4">
					{/* Left 2/3: suggestion list */}
					<div className="flex w-2/3 flex-col overflow-y-auto overscroll-contain">
						{suggestions.map((s, i) => {
							const isActive = i === activeIdx;
							return (
								<button
									className={`flex w-full cursor-pointer items-center gap-3 border-border border-b border-dashed py-4 text-left last:border-0 ${
										isActive ? "text-primary" : "text-foreground"
									}`}
									key={s.keyword}
									onClick={() => setSelectedIdx(i)}
									type="button"
								>
									<span
										className={`-my-4 w-0.5 self-stretch ${barColor(s.priority)}`}
									/>
									{s.isRedFlag ? (
										<AlertTriangle className="h-5 w-5 shrink-0 text-destructive opacity-70" />
									) : (
										<s.Icon className="h-5 w-5 shrink-0 opacity-70" />
									)}
									<div className="min-w-0 flex-1">
										<span className="block truncate text-sm opacity-50">
											{s.label ?? s.keyword}
										</span>
										<span className="block truncate text-sm">{s.question}</span>
									</div>
								</button>
							);
						})}
					</div>

					{/* Divider */}
					<div className="w-px shrink-0 bg-border" />

					{/* Right 1/3: detail panel */}
					<div className="flex w-1/3 flex-col gap-3 overflow-y-auto overscroll-contain py-4">
						{/* Question header */}
						<div className="flex items-start gap-2 border-border border-b border-dashed pb-3">
							{current.isRedFlag ? (
								<AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-destructive" />
							) : (
								<current.Icon className="mt-0.5 h-5 w-5 shrink-0" />
							)}
							<p className="font-medium text-sm leading-snug">
								{current.question}
							</p>
						</div>

						{/* Diagnosis + confidence */}
						{current.diff && (
							<div className="flex flex-col gap-2 border-border border-b border-dashed pb-3">
								<div className="flex items-baseline justify-between">
									<span className="font-medium text-sm">
										{current.diff.diagnosis}
									</span>
									<span
										className={`font-semibold text-xs ${barColor(current.priority) === "bg-destructive" ? "text-destructive" : barColor(current.priority) === "bg-yellow-400" ? "text-yellow-500" : "text-muted-foreground"}`}
									>
										{confidenceLabel(current.diff.confidence)}
									</span>
								</div>
								{/* Confidence bar */}
								<div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
									<div
										className={`h-full ${barColor(current.priority)}`}
										style={{
											width: `${Math.round(current.diff.confidence * 100)}%`,
										}}
									/>
								</div>
								<span className="text-muted-foreground text-xs">
									{Math.round(current.diff.confidence * 100)}% confidence
								</span>
							</div>
						)}

						{/* Supporting evidence */}
						{current.diff && current.diff.supportingEvidence.length > 0 && (
							<div className="flex flex-col gap-1.5 border-border border-b border-dashed pb-3">
								<p className="font-semibold text-muted-foreground text-xs uppercase tracking-wide">
									Supporting Evidence
								</p>
								<div className="flex flex-wrap gap-1.5">
									{current.diff.supportingEvidence.map((e) => (
										<span
											className="rounded bg-primary/10 px-1.5 py-0.5 text-primary text-xs"
											key={e.text}
										>
											{e.text}
										</span>
									))}
								</div>
							</div>
						)}

						{/* Missing evidence */}
						{current.diff && current.diff.missingEvidence.length > 0 && (
							<div className="flex flex-col gap-1.5">
								<p className="font-semibold text-muted-foreground text-xs uppercase tracking-wide">
									Missing Evidence
								</p>
								<div className="flex flex-col">
									{current.diff.missingEvidence.map((e) => (
										<div
											className="flex items-center justify-between border-border border-b border-dashed py-1.5 last:border-0"
											key={e.text}
										>
											<span className="text-sm">{e.text}</span>
											<span
												className={`font-medium text-xs capitalize ${missingPriorityColor(e.priority)}`}
											>
												{e.priority}
											</span>
										</div>
									))}
								</div>
							</div>
						)}

						{/* Fallback reason when no diff */}
						{!current.diff && (
							<p className="text-muted-foreground text-sm leading-relaxed">
								{current.reason}
							</p>
						)}
					</div>
				</CardContent>
			</Card>
		</div>
	);
}

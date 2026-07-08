"use client";

import { useCallback, useState } from "react";
import type { DryRunResponse, EvalStepResult } from "@/services/eval";
import { runStep } from "@/services/eval";
import { ClinicalStateView, StepParsedView } from "./clinical-state-view";
import {
	INITIAL_NODES,
	PipelineGraph,
	type PipelineNode,
} from "./pipeline-graph";
import { ScoreGrid } from "./score-bar";

function delay(ms: number): Promise<void> {
	return new Promise((resolve) => setTimeout(resolve, ms));
}

export function PipelineTab() {
	const [nodes, setNodes] = useState<PipelineNode[]>(INITIAL_NODES);
	const [transcript, setTranscript] = useState("");
	const [sessionId, setSessionId] = useState<string | null>(null);
	const [steps, setSteps] = useState<EvalStepResult[]>([]);
	const [kb, setKb] = useState<unknown>(null);
	const [isRunning, setIsRunning] = useState(false);
	const [error, setError] = useState<string | null>(null);

	const updateNode = useCallback((id: string, patch: Partial<PipelineNode>) => {
		setNodes((prev) => prev.map((n) => (n.id === id ? { ...n, ...patch } : n)));
	}, []);

	const processStep = async () => {
		if (!transcript.trim() || isRunning) {
			return;
		}
		setIsRunning(true);
		setError(null);
		setNodes(INITIAL_NODES);

		updateNode("input", {
			status: "active",
			detail: `${transcript.length} chars`,
		});
		await delay(100);
		updateNode("input", { status: "success" });
		updateNode("kb-ctx", { status: "active" });
		await delay(100);
		updateNode("kb-ctx", { status: "success" });
		updateNode("llm", { status: "active", detail: "Calling LLM..." });

		try {
			const result: DryRunResponse = await runStep({
				sessionId: sessionId ?? undefined,
				transcript: transcript.trim(),
			});

			updateNode("llm", {
				status: "success",
				durationMs: result.stepResult.durationMs,
			});
			updateNode("parse", {
				status: result.stepResult.parseSuccess ? "success" : "error",
				detail: result.stepResult.parseSuccess ? "Valid JSON" : "Parse failed",
			});
			updateNode("merge", {
				status: "success",
				detail: `${result.stepResult.kbSnapshotAfter.symptomCount} sym, ${result.stepResult.kbSnapshotAfter.differentialCount} dx`,
			});
			updateNode("output", { status: "success" });

			setSessionId(result.sessionId);
			setSteps((prev) => [...prev, result.stepResult]);
			setKb(result.currentKb);
			setTranscript("");
		} catch (err) {
			const msg = err instanceof Error ? err.message : "Unknown error";
			setError(msg);
			updateNode("llm", { status: "error", detail: "Failed" });
			updateNode("parse", { status: "error" });
			updateNode("merge", { status: "error" });
			updateNode("output", { status: "error" });
		}

		setIsRunning(false);
	};

	const reset = () => {
		setNodes(INITIAL_NODES);
		setSessionId(null);
		setSteps([]);
		setKb(null);
		setTranscript("");
		setError(null);
	};

	return (
		<div className="space-y-6">
			<PipelineGraph nodes={nodes} />

			{/* Input */}
			<div className="space-y-2">
				<label className="font-medium text-sm" htmlFor="transcript-input">
					Transcript Input
				</label>
				<textarea
					className="w-full rounded-lg border bg-background px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary/50"
					disabled={isRunning}
					id="transcript-input"
					onChange={(e) => setTranscript(e.target.value)}
					onKeyDown={(e) => {
						if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
							processStep();
						}
					}}
					placeholder="Enter transcript text to process... (Ctrl+Enter to submit)"
					rows={3}
					value={transcript}
				/>
				<div className="flex items-center gap-2">
					<button
						className="rounded-md bg-primary px-4 py-1.5 text-primary-foreground text-xs font-medium disabled:opacity-50"
						disabled={!transcript.trim() || isRunning}
						onClick={processStep}
						type="button"
					>
						{isRunning ? "Processing..." : "Process Step"}
					</button>
					<button
						className="rounded-md border px-4 py-1.5 text-xs font-medium hover:bg-muted"
						onClick={reset}
						type="button"
					>
						Reset
					</button>
					{sessionId && (
						<span className="text-muted-foreground text-xs">
							Session: {sessionId.slice(0, 20)}...
						</span>
					)}
				</div>
			</div>

			{/* Error */}
			{error && (
				<div className="rounded-md bg-red-50 p-3 text-red-700 text-xs dark:bg-red-950/50 dark:text-red-400">
					{error}
				</div>
			)}

			{/* Step history & KB state */}
			{steps.length > 0 && (
				<div className="grid grid-cols-2 gap-4">
					<div className="space-y-2">
						<h3 className="font-medium text-sm">
							Step History ({steps.length})
						</h3>
						<div className="max-h-[600px] space-y-2 overflow-y-auto">
							{steps.map((step, i) => (
								<StepCard index={i} key={step.stepId} step={step} />
							))}
						</div>
					</div>
					<div className="space-y-2">
						<h3 className="font-medium text-sm">Knowledge Base State</h3>
						<div className="max-h-[600px] overflow-y-auto">
							<KbStateView kb={kb} />
						</div>
					</div>
				</div>
			)}
		</div>
	);
}

function KbStateView({ kb }: { kb: unknown }) {
	const [showRaw, setShowRaw] = useState(false);

	if (!kb || typeof kb !== "object") {
		return (
			<p className="text-muted-foreground text-xs">No knowledge base data</p>
		);
	}

	const data = kb as Record<string, unknown>;

	return (
		<div className="space-y-3">
			<ClinicalStateView
				compact
				state={{
					symptoms: Array.isArray(data.symptoms) ? data.symptoms : [],
					differentials: Array.isArray(data.differentials)
						? data.differentials
						: [],
					clinicalFacts: Array.isArray(data.clinicalFacts)
						? data.clinicalFacts
						: [],
					checklist: Array.isArray(data.checklist) ? data.checklist : [],
				}}
			/>
			<button
				className="text-[10px] text-muted-foreground hover:text-foreground"
				onClick={() => setShowRaw(!showRaw)}
				type="button"
			>
				{showRaw ? "Hide Raw JSON" : "Show Raw JSON"}
			</button>
			{showRaw && (
				<pre className="max-h-60 overflow-auto rounded-lg border bg-muted/50 p-3 text-xs">
					{JSON.stringify(kb, null, 2)}
				</pre>
			)}
		</div>
	);
}

function StepCard({ step, index }: { step: EvalStepResult; index: number }) {
	const [showRaw, setShowRaw] = useState(false);

	return (
		<div className="rounded-lg border p-3 text-xs">
			<div className="flex items-center justify-between">
				<div className="flex items-center gap-2">
					<span className="font-medium">Step {index + 1}</span>
					<span
						className={
							step.parseSuccess
								? "rounded bg-green-100 px-1.5 py-0.5 text-[10px] font-medium text-green-800 dark:bg-green-900 dark:text-green-200"
								: "rounded bg-red-100 px-1.5 py-0.5 text-[10px] font-medium text-red-800 dark:bg-red-900 dark:text-red-200"
						}
					>
						{step.parseSuccess ? "Parsed" : "Parse Error"}
					</span>
				</div>
				<span className="font-mono text-muted-foreground tabular-nums">
					{step.durationMs}ms
				</span>
			</div>
			<p className="mt-1.5 line-clamp-2 text-muted-foreground">
				{step.inputText}
			</p>

			{/* Parsed clinical data */}
			{step.parseSuccess && step.parsedResponse ? (
				<div className="mt-2 border-t pt-2">
					<StepParsedView parsedResponse={step.parsedResponse} />
				</div>
			) : null}

			<div className="mt-1.5 flex items-center gap-3 text-muted-foreground">
				<span>{step.kbSnapshotAfter.symptomCount} sym</span>
				<span>{step.kbSnapshotAfter.differentialCount} dx</span>
				<span>{step.kbSnapshotAfter.factCount} facts</span>
				<button
					className="ml-auto text-[10px] hover:text-foreground"
					onClick={() => setShowRaw(!showRaw)}
					type="button"
				>
					{showRaw ? "Hide" : "Raw"}
				</button>
			</div>
			{step.stepScores && (
				<div className="mt-2 border-t pt-2">
					<ScoreGrid compact scores={step.stepScores} />
				</div>
			)}
			{showRaw && (
				<pre className="mt-2 max-h-40 overflow-auto rounded bg-muted/50 p-2 text-[10px]">
					{step.rawLlmResponse}
				</pre>
			)}
		</div>
	);
}

"use client";

import { useState } from "react";
import { PipelineTab } from "@/components/eval/pipeline-tab";
import { TestCasesTab } from "@/components/eval/test-cases-tab";
import { cn } from "@/lib/utils";

type Tab = "cases" | "pipeline";

const TABS: { id: Tab; label: string }[] = [
	{ id: "cases", label: "Test Cases" },
	{ id: "pipeline", label: "Pipeline" },
];

export default function EvalPage() {
	const [tab, setTab] = useState<Tab>("cases");

	return (
		<div className="flex h-screen flex-col bg-background">
			<header className="flex items-center gap-4 border-b px-6 py-3">
				<h1
					className="font-extrabold text-lg text-primary tracking-tight"
					style={{ fontFamily: "var(--font-syne)" }}
				>
					MALI
				</h1>
				<span className="text-muted-foreground text-sm">
					LLM Eval & Testing
				</span>
				<nav className="ml-auto flex gap-1">
					{TABS.map((t) => (
						<button
							className={cn(
								"rounded-md px-3 py-1.5 text-xs font-medium transition-colors",
								tab === t.id
									? "bg-primary text-primary-foreground"
									: "text-muted-foreground hover:bg-muted"
							)}
							key={t.id}
							onClick={() => setTab(t.id)}
							type="button"
						>
							{t.label}
						</button>
					))}
				</nav>
			</header>

			<main className="flex-1 overflow-y-auto p-6">
				<div className="mx-auto max-w-5xl">
					{tab === "cases" && <TestCasesTab />}
					{tab === "pipeline" && <PipelineTab />}
				</div>
			</main>
		</div>
	);
}

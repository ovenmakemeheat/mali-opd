"use client";

import { Check, Copy, Loader2, Sparkles } from "lucide-react";
import { useState } from "react";
import type { SoapNote } from "@/services/consultation";
import { generateSoap } from "@/services/consultation";
import { useConsultationStore } from "@/store/consultation";
import { useSettingsStore } from "@/store/settings";
import { Button } from "./ui/button";

function SoapSection({
	label,
	value,
	onChange,
}: {
	label: string;
	value: string;
	onChange: (v: string) => void;
}) {
	return (
		<div className="border-border border-b px-6 py-5 last:border-0">
			<p className="mb-2 font-semibold text-muted-foreground text-xs uppercase tracking-widest">
				{label}
			</p>
			<textarea
				className="w-full resize-none bg-transparent text-sm leading-relaxed placeholder:text-muted-foreground/40 focus:outline-none"
				onChange={(e) => onChange(e.target.value)}
				rows={5}
				value={value}
			/>
		</div>
	);
}

export function SoapTab() {
	const sessionId = useConsultationStore((s) => s.sessionId);
	const patient = useConsultationStore((s) => s.patient);
	const t = useSettingsStore((s) => s.t);
	const llmLanguage = useSettingsStore((s) => s.llmLanguage);

	const [soap, setSoap] = useState<SoapNote | null>(null);
	const [loading, setLoading] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const [copied, setCopied] = useState(false);

	const handleGenerate = async () => {
		if (!sessionId) {
			return;
		}
		setLoading(true);
		setError(null);
		try {
			const result = await generateSoap(sessionId, llmLanguage);
			setSoap(result);
		} catch {
			setError(t.soapError);
		} finally {
			setLoading(false);
		}
	};

	const handleCopy = () => {
		if (!soap) {
			return;
		}
		const text = [
			`${t.soapSubjective}\n${soap.subjective}`,
			`${t.soapObjective}\n${soap.objective}`,
			`${t.soapAssessment}\n${soap.assessment}`,
			`${t.soapPlan}\n${soap.plan}`,
		].join("\n\n");
		navigator.clipboard.writeText(text);
		setCopied(true);
		setTimeout(() => setCopied(false), 2000);
	};

	const setField = (key: keyof SoapNote) => (v: string) =>
		setSoap((prev) => (prev ? { ...prev, [key]: v } : prev));

	return (
		<div className="flex h-full flex-col overflow-y-auto">
			{/* Header */}
			<div className="sticky top-0 z-10 flex items-center justify-between border-border border-b bg-background px-6 py-3">
				<div className="flex items-center gap-2">
					<Sparkles className="h-4 w-4 text-muted-foreground" />
					<span className="font-semibold text-sm">{t.soapTitle}</span>
					{patient && (
						<span className="text-muted-foreground text-xs">
							— {patient.name}
						</span>
					)}
				</div>
				<div className="flex items-center gap-2">
					{soap && (
						<Button onClick={handleCopy} size="sm" variant="outline">
							{copied ? (
								<Check className="mr-1.5 h-3.5 w-3.5" />
							) : (
								<Copy className="mr-1.5 h-3.5 w-3.5" />
							)}
							{copied ? t.soapCopied : t.soapCopy}
						</Button>
					)}
					<Button
						disabled={loading || !sessionId}
						onClick={handleGenerate}
						size="sm"
					>
						{loading ? (
							<Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
						) : (
							<Sparkles className="mr-1.5 h-3.5 w-3.5" />
						)}
						{loading ? t.soapGenerating : t.soapGenerate}
					</Button>
				</div>
			</div>

			{/* Content */}
			{!(soap || loading) && (
				<div className="flex flex-1 items-center justify-center">
					<p className="max-w-xs text-center text-muted-foreground text-sm">
						{error ?? t.soapEmpty}
					</p>
				</div>
			)}

			{loading && (
				<div className="flex flex-1 items-center justify-center gap-2 text-muted-foreground text-sm">
					<Loader2 className="h-4 w-4 animate-spin" />
					{t.soapGenerating}
				</div>
			)}

			{soap && !loading && (
				<div className="flex flex-col divide-y divide-border">
					<SoapSection
						label={t.soapSubjective}
						onChange={setField("subjective")}
						value={soap.subjective}
					/>
					<SoapSection
						label={t.soapObjective}
						onChange={setField("objective")}
						value={soap.objective}
					/>
					<SoapSection
						label={t.soapAssessment}
						onChange={setField("assessment")}
						value={soap.assessment}
					/>
					<SoapSection
						label={t.soapPlan}
						onChange={setField("plan")}
						value={soap.plan}
					/>
				</div>
			)}
		</div>
	);
}

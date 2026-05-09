"use client";

import { ClipboardList, Save } from "lucide-react";
import { useState } from "react";
import { useConsultationStore } from "@/store/consultation";
import { useSettingsStore } from "@/store/settings";
import { Button } from "./ui/button";

export function DoctorNoteTab() {
	const patient = useConsultationStore((s) => s.patient);
	const t = useSettingsStore((s) => s.t);
	const [notes, setNotes] = useState<Record<string, string>>({});
	const [saved, setSaved] = useState(false);

	const sections = [
		{ key: "cc", label: t.ccLabel, placeholder: t.ccPlaceholder },
		{ key: "hpi", label: t.hpiLabel, placeholder: t.hpiPlaceholder },
		{ key: "pmh", label: t.pmhLabel, placeholder: t.pmhPlaceholder },
		{ key: "meds", label: t.medsLabel, placeholder: t.medsPlaceholder },
		{ key: "fh", label: t.fhLabel, placeholder: t.fhPlaceholder },
		{ key: "pe", label: t.peLabel, placeholder: t.pePlaceholder },
		{
			key: "assessment",
			label: t.assessmentLabel,
			placeholder: t.assessmentPlaceholder,
		},
		{ key: "plan", label: t.planLabel, placeholder: t.planPlaceholder },
	];

	const set = (key: string) => (e: React.ChangeEvent<HTMLTextAreaElement>) => {
		setNotes((prev) => ({ ...prev, [key]: e.target.value }));
		setSaved(false);
	};

	const handleSave = () => {
		setSaved(true);
		setTimeout(() => setSaved(false), 2000);
	};

	return (
		<div className="flex h-full flex-col overflow-y-auto">
			{/* Sticky header */}
			<div className="sticky top-0 z-10 flex items-center justify-between border-border border-b bg-background px-4 py-2">
				<div className="flex items-center gap-2">
					<ClipboardList className="h-4 w-4 text-muted-foreground" />
					<span className="font-semibold text-sm">{t.doctorNote}</span>
					{patient && (
						<span className="text-muted-foreground text-xs">
							— {patient.name}
						</span>
					)}
				</div>
				<Button
					onClick={handleSave}
					size="sm"
					variant={saved ? "default" : "outline"}
				>
					<Save className="mr-1.5 h-3.5 w-3.5" />
					{saved ? t.noteSaved : t.save}
				</Button>
			</div>

			{/* Note sections */}
			<div className="flex flex-col divide-y divide-border">
				{sections.map((section) => (
					<div className="px-4 py-4" key={section.key}>
						<p className="mb-2 font-semibold text-muted-foreground text-xs uppercase tracking-wide">
							{section.label}
						</p>
						<textarea
							className="w-full resize-none bg-transparent text-sm leading-relaxed placeholder:text-muted-foreground/50 focus:outline-none"
							onChange={set(section.key)}
							placeholder={section.placeholder}
							rows={5}
							value={notes[section.key] ?? ""}
						/>
					</div>
				))}
			</div>
		</div>
	);
}

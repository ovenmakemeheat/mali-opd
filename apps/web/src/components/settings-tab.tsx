"use client";

import { X } from "lucide-react";
import type { Lang } from "@/lib/i18n";
import { useSettingsStore } from "@/store/settings";
import { Button } from "./ui/button";
import { Checkbox } from "./ui/checkbox";

function LangToggle({
	value,
	onChange,
}: {
	value: Lang;
	onChange: (l: Lang) => void;
}) {
	return (
		<div className="flex overflow-hidden rounded border border-border text-xs">
			<button
				className={`px-3 py-1.5 transition-colors ${value === "th" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}
				onClick={() => onChange("th")}
				type="button"
			>
				ไทย
			</button>
			<button
				className={`px-3 py-1.5 transition-colors ${value === "en" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}
				onClick={() => onChange("en")}
				type="button"
			>
				EN
			</button>
		</div>
	);
}

export function SettingsTab() {
	const {
		uiLanguage,
		llmLanguage,
		autoRefineTranscripts,
		vadEnabled,
		setUiLanguage,
		setLlmLanguage,
		setAutoRefineTranscripts,
		setVadEnabled,
		setShowSettingsTab,
		t,
	} = useSettingsStore();

	return (
		<div className="flex min-h-0 flex-1 flex-col">
			<div className="flex items-center justify-between border-b px-4 py-2">
				<h2 className="font-medium text-sm">{t.settingsTitle}</h2>
				<Button
					onClick={() => setShowSettingsTab(false)}
					size="icon"
					variant="ghost"
				>
					<X className="size-4" />
				</Button>
			</div>
			<div className="flex-1 overflow-y-auto p-4">
				<div className="mx-auto max-w-md space-y-6">
					<div className="flex items-center justify-between">
						<div>
							<p className="font-medium text-sm">{t.autoRefineTranscripts}</p>
							<p className="text-muted-foreground text-xs">
								{t.autoRefineTranscriptsDescription}
							</p>
						</div>
						<Checkbox
							checked={autoRefineTranscripts}
							onCheckedChange={(checked) => setAutoRefineTranscripts(!!checked)}
						/>
					</div>
					<div className="flex items-center justify-between">
						<div>
							<p className="font-medium text-sm">{t.uiLanguage}</p>
							<p className="text-muted-foreground text-xs">
								{uiLanguage === "th"
									? "ภาษาที่แสดงบนหน้าจอ"
									: "Language displayed on screen"}
							</p>
						</div>
						<LangToggle onChange={setUiLanguage} value={uiLanguage} />
					</div>
					<div className="flex items-center justify-between">
						<div>
							<p className="font-medium text-sm">{t.llmLanguage}</p>
							<p className="text-muted-foreground text-xs">
								{uiLanguage === "th"
									? "ภาษาที่ AI ใช้ตอบ"
									: "Language used by AI responses"}
							</p>
						</div>
						<LangToggle onChange={setLlmLanguage} value={llmLanguage} />
					</div>
					<div className="flex items-center justify-between">
						<div>
							<p className="font-medium text-sm">{t.vadEnabled}</p>
							<p className="text-muted-foreground text-xs">
								{t.vadDescription}
							</p>
						</div>
						<Checkbox
							checked={vadEnabled}
							onCheckedChange={(checked) => setVadEnabled(!!checked)}
						/>
					</div>
					<div className="text-muted-foreground text-xs">{t.chromeCaution}</div>
				</div>
			</div>
		</div>
	);
}

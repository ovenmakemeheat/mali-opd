"use client";

import { Settings } from "lucide-react";
import type { Lang } from "@/lib/i18n";
import { useSettingsStore } from "@/store/settings";
import { Button } from "./ui/button";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuGroup,
	DropdownMenuLabel,
	DropdownMenuTrigger,
} from "./ui/dropdown-menu";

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
				className={`px-2.5 py-1 transition-colors ${value === "th" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}
				onClick={() => onChange("th")}
				type="button"
			>
				ไทย
			</button>
			<button
				className={`px-2.5 py-1 transition-colors ${value === "en" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}
				onClick={() => onChange("en")}
				type="button"
			>
				EN
			</button>
		</div>
	);
}

export function SettingsPanel() {
	const { uiLanguage, llmLanguage, setUiLanguage, setLlmLanguage, t } =
		useSettingsStore();

	return (
		<DropdownMenu>
			<DropdownMenuTrigger render={<Button size="icon" variant="outline" />}>
				<Settings className="h-[1.2rem] w-[1.2rem]" />
				<span className="sr-only">{t.settings}</span>
			</DropdownMenuTrigger>
			<DropdownMenuContent align="end" className="w-52">
				<DropdownMenuGroup>
					<DropdownMenuLabel>{t.settingsTitle}</DropdownMenuLabel>
					<div className="flex items-center justify-between px-2 py-1.5">
						<span className="text-sm">{t.uiLanguage}</span>
						<LangToggle onChange={setUiLanguage} value={uiLanguage} />
					</div>
					<div className="flex items-center justify-between px-2 py-1.5">
						<span className="text-sm">{t.llmLanguage}</span>
						<LangToggle onChange={setLlmLanguage} value={llmLanguage} />
					</div>
				</DropdownMenuGroup>
			</DropdownMenuContent>
		</DropdownMenu>
	);
}

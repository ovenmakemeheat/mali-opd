import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { Lang } from "@/lib/i18n";
import { getStrings } from "@/lib/i18n";

interface SettingsStore {
	llmLanguage: Lang;
	setLlmLanguage: (lang: Lang) => void;
	setShowSettingsTab: (show: boolean) => void;
	setUiLanguage: (lang: Lang) => void;
	showSettingsTab: boolean;
	t: ReturnType<typeof getStrings>;
	uiLanguage: Lang;
}

export const useSettingsStore = create<SettingsStore>()(
	persist(
		(set) => ({
			llmLanguage: "th",
			uiLanguage: "th",
			showSettingsTab: false,
			t: getStrings("th"),
			setLlmLanguage: (lang) => set({ llmLanguage: lang }),
			setUiLanguage: (lang) => set({ uiLanguage: lang, t: getStrings(lang) }),
			setShowSettingsTab: (show) => set({ showSettingsTab: show }),
		}),
		{
			name: "mali-settings",
			partialize: (state) => ({
				llmLanguage: state.llmLanguage,
				uiLanguage: state.uiLanguage,
			}),
			onRehydrateStorage: () => (state) => {
				if (state) {
					state.t = getStrings(state.uiLanguage);
				}
			},
		}
	)
);

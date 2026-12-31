import { existsSync, writeFileSync } from "node:fs";

export function monitor(marker?: string) {
	let blocked = Boolean(marker && existsSync(marker));
	const windows = new Map<
		string,
		{ reference?: number; count: number; thai: number; shift?: number }
	>();
	return {
		blocked: () => blocked,
		rollback() {
			blocked = true;
			if (marker)
				writeFileSync(marker, new Date().toISOString(), { mode: 0o600 });
		},
		observe(workload: string, content: string) {
			const window = windows.get(workload) ?? { count: 0, thai: 0 };
			window.count++;
			if (/[ก-๛]/u.test(content)) window.thai++;
			if (window.count === 100) {
				const share = window.thai / window.count;
				if (window.reference === undefined) window.reference = share;
				else window.shift = Math.abs(window.reference - share);
				window.count = 0;
				window.thai = 0;
			}
			windows.set(workload, window);
		},
		metrics() {
			return Array.from(windows, ([name, w]) =>
				w.shift === undefined
					? ""
					: `mali_ai_thai_share_shift{workload="${name}"} ${w.shift}\n`
			).join("");
		},
	};
}

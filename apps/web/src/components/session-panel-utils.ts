import type { PatientInfo } from "@/types";

export interface DemoPatient {
	age: number;
	gender: "male" | "female" | "other";
	name: string;
	vitals: NonNullable<PatientInfo["vitals"]>;
}

// Typing one of these codes as the session name auto-fills demo
// demographics/vitals so the flow can be shown without manual entry.
export const DEMO_PATIENTS: Record<string, DemoPatient> = {
	A001: {
		name: "นายสมชาย ใจดี",
		age: 52,
		gender: "male",
		vitals: {
			weight: "78",
			height: "170",
			bmi: "27.0",
			pulse: "96",
			sysBP: "148",
			diasBP: "92",
			spo2: "97",
			temp: "36.8",
		},
	},
};

export function resolveDemoPatient(
	sessionName: string
): DemoPatient | undefined {
	return DEMO_PATIENTS[sessionName.trim().toUpperCase()];
}

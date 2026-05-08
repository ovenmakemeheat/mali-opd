"use client";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useConsultationStore } from "@/store/consultation";

const GENDER_LABEL: Record<string, string> = {
	male: "ชาย",
	female: "หญิง",
	other: "อื่นๆ",
};

export function StaticSection() {
	const patient = useConsultationStore((s) => s.patient);

	const fields = [
		{ label: "ชื่อ-นามสกุล", value: patient?.name ?? "สมชาย ใจดี" },
		{
			label: "อายุ",
			value: patient?.age != null ? `${patient.age} ปี` : "45 ปี",
		},
		{
			label: "เพศ",
			value: patient?.gender
				? (GENDER_LABEL[patient.gender] ?? patient.gender)
				: "ชาย",
		},
		{ label: "HN", value: patient?.id ?? "HN-204581" },
		{ label: "น้ำหนัก", value: "72 กก." },
		{ label: "ส่วนสูง", value: "170 ซม." },
		{ label: "BMI", value: "24.9" },
		{ label: "ชีพจร", value: "78 ครั้ง/นาที" },
		{ label: "ความดัน (Sys)", value: "128 mmHg" },
		{ label: "ความดัน (Dias)", value: "82 mmHg" },
		{ label: "SpO₂", value: "98%" },
		{ label: "อุณหภูมิ", value: "36.8 °C" },
	];

	return (
		<div>
			<Card size="sm">
				<CardHeader>
					<CardTitle>ข้อมูลผู้ป่วย</CardTitle>
				</CardHeader>
				<CardContent>
					<div className="grid grid-cols-6 gap-x-4 gap-y-3">
						{fields.map((field) => (
							<div key={field.label}>
								<p className="mb-0.5 font-semibold text-muted-foreground text-xs tracking-wide">
									{field.label}
								</p>
								<p className="text-foreground text-sm">{field.value}</p>
							</div>
						))}
					</div>
				</CardContent>
			</Card>
		</div>
	);
}

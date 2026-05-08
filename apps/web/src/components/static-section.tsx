"use client";

import { Pencil, X } from "lucide-react";
import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useConsultationStore } from "@/store/consultation";
import { Button } from "./ui/button";

const GENDER_LABEL: Record<string, string> = {
	male: "ชาย",
	female: "หญิง",
	other: "อื่นๆ",
};

interface EditableFields {
	age: string;
	bmi: string;
	diasBP: string;
	gender: string;
	height: string;
	name: string;
	pulse: string;
	spo2: string;
	sysBP: string;
	temp: string;
	weight: string;
}

export function StaticSection() {
	const patient = useConsultationStore((s) => s.patient);
	const setPatient = useConsultationStore((s) => s.setPatient);

	const [editing, setEditing] = useState(false);
	const [form, setForm] = useState<EditableFields>({
		name: patient?.name ?? "สมชาย ใจดี",
		age: patient?.age != null ? String(patient.age) : "45",
		gender: patient?.gender ?? "male",
		weight: "72",
		height: "170",
		bmi: "24.9",
		pulse: "78",
		sysBP: "128",
		diasBP: "82",
		spo2: "98",
		temp: "36.8",
	});

	const handleSave = () => {
		if (patient) {
			setPatient({
				...patient,
				name: form.name,
				age: form.age ? Number(form.age) : null,
				gender: form.gender || null,
			});
		}
		setEditing(false);
	};

	const handleCancel = () => {
		setForm({
			name: patient?.name ?? "สมชาย ใจดี",
			age: patient?.age != null ? String(patient.age) : "45",
			gender: patient?.gender ?? "male",
			weight: form.weight,
			height: form.height,
			bmi: form.bmi,
			pulse: form.pulse,
			sysBP: form.sysBP,
			diasBP: form.diasBP,
			spo2: form.spo2,
			temp: form.temp,
		});
		setEditing(false);
	};

	const set =
		(key: keyof EditableFields) => (e: React.ChangeEvent<HTMLInputElement>) =>
			setForm((prev) => ({ ...prev, [key]: e.target.value }));

	const fields: { label: string; key: keyof EditableFields; unit?: string }[] =
		[
			{ label: "ชื่อ-นามสกุล", key: "name" },
			{ label: "อายุ", key: "age", unit: "ปี" },
			{ label: "เพศ", key: "gender" },
			{ label: "น้ำหนัก", key: "weight", unit: "กก." },
			{ label: "ส่วนสูง", key: "height", unit: "ซม." },
			{ label: "BMI", key: "bmi" },
			{ label: "ชีพจร", key: "pulse", unit: "ครั้ง/นาที" },
			{ label: "ความดัน (Sys)", key: "sysBP", unit: "mmHg" },
			{ label: "ความดัน (Dias)", key: "diasBP", unit: "mmHg" },
			{ label: "SpO₂", key: "spo2", unit: "%" },
			{ label: "อุณหภูมิ", key: "temp", unit: "°C" },
		];

	const displayValue = (key: keyof EditableFields) => {
		const v = form[key];
		const field = fields.find((f) => f.key === key);
		if (key === "gender") return GENDER_LABEL[v] ?? v;
		return field?.unit ? `${v} ${field.unit}` : v;
	};

	return (
		<div>
			<Card size="sm">
				<CardHeader>
					<CardTitle className="flex items-center justify-between">
						ข้อมูลผู้ป่วย
						{editing ? (
							<div className="flex gap-1">
								<Button onClick={handleSave} size="sm" variant="default">
									บันทึก
								</Button>
								<Button onClick={handleCancel} size="icon" variant="ghost">
									<X className="h-3.5 w-3.5" />
								</Button>
							</div>
						) : (
							<Button
								onClick={() => setEditing(true)}
								size="icon"
								variant="ghost"
							>
								<Pencil className="h-3.5 w-3.5" />
							</Button>
						)}
					</CardTitle>
				</CardHeader>
				<CardContent>
					<div className="grid grid-cols-6 gap-x-4 gap-y-3">
						{fields.map((field) => (
							<div key={field.label}>
								<p className="mb-0.5 font-semibold text-muted-foreground text-xs tracking-wide">
									{field.label}
								</p>
								{editing ? (
									<Input
										className="h-7 px-2 text-sm"
										onChange={set(field.key)}
										value={form[field.key]}
									/>
								) : (
									<p className="text-foreground text-sm">
										{displayValue(field.key)}
									</p>
								)}
							</div>
						))}
					</div>
				</CardContent>
			</Card>
		</div>
	);
}

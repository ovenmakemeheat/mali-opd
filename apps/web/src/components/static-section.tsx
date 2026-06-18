"use client";

import { Pencil, X } from "lucide-react";
import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useConsultationStore } from "@/store/consultation";
import { useSettingsStore } from "@/store/settings";
import { Button } from "./ui/button";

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
	const t = useSettingsStore((s) => s.t);

	const [editing, setEditing] = useState(false);
	const v = patient?.vitals;
	const [form, setForm] = useState<EditableFields>({
		name: patient?.name ?? "",
		age: patient?.age != null ? String(patient.age) : "",
		gender: patient?.gender ?? "",
		weight: v?.weight ?? "",
		height: v?.height ?? "",
		bmi: v?.bmi ?? "",
		pulse: v?.pulse ?? "",
		sysBP: v?.sysBP ?? "",
		diasBP: v?.diasBP ?? "",
		spo2: v?.spo2 ?? "",
		temp: v?.temp ?? "",
	});

	// Re-sync form when patient changes (e.g. session switch)
	useEffect(() => {
		const vt = patient?.vitals;
		setForm({
			name: patient?.name ?? "",
			age: patient?.age != null ? String(patient.age) : "",
			gender: patient?.gender ?? "",
			weight: vt?.weight ?? "",
			height: vt?.height ?? "",
			bmi: vt?.bmi ?? "",
			pulse: vt?.pulse ?? "",
			sysBP: vt?.sysBP ?? "",
			diasBP: vt?.diasBP ?? "",
			spo2: vt?.spo2 ?? "",
			temp: vt?.temp ?? "",
		});
		setEditing(false);
	}, [patient]);

	const handleSave = () => {
		if (patient) {
			setPatient({
				...patient,
				name: form.name,
				age: form.age ? Number(form.age) : null,
				gender: (form.gender as "male" | "female" | "other") || null,
			});
		}
		setEditing(false);
	};

	const handleCancel = () => {
		setForm((prev) => ({
			...prev,
			name: patient?.name ?? "",
			age: patient?.age != null ? String(patient.age) : "",
			gender: patient?.gender ?? "male",
		}));
		setEditing(false);
	};

	const numericKeys = new Set<keyof EditableFields>([
		"age",
		"weight",
		"height",
		"bmi",
		"pulse",
		"sysBP",
		"diasBP",
		"spo2",
		"temp",
	]);

	const setField =
		(key: keyof EditableFields) => (e: React.ChangeEvent<HTMLInputElement>) => {
			const val = e.target.value;
			if (numericKeys.has(key) && val !== "" && Number(val) < 0) {
				return;
			}
			setForm((prev) => ({ ...prev, [key]: val }));
		};

	const genderLabel = (v: string) => {
		if (v === "male") {
			return t.genderMale;
		}
		if (v === "female") {
			return t.genderFemale;
		}
		return t.genderOther;
	};

	const fields: { label: string; key: keyof EditableFields; unit?: string }[] =
		[
			{ label: t.fieldName, key: "name" },
			{ label: t.fieldAge, key: "age", unit: t.unitAge },
			{ label: t.fieldGender, key: "gender" },
			{ label: t.fieldWeight, key: "weight", unit: t.unitWeight },
			{ label: t.fieldHeight, key: "height", unit: t.unitHeight },
			{ label: t.fieldBmi, key: "bmi" },
			{ label: t.fieldPulse, key: "pulse", unit: t.unitPulse },
			{ label: t.fieldSysBP, key: "sysBP", unit: "mmHg" },
			{ label: t.fieldDiasBP, key: "diasBP", unit: "mmHg" },
			{ label: t.fieldSpo2, key: "spo2", unit: "%" },
			{ label: t.fieldTemp, key: "temp", unit: "°C" },
		];

	const displayValue = (key: keyof EditableFields) => {
		const val = form[key];
		if (!val) {
			return "—";
		}
		const field = fields.find((f) => f.key === key);
		if (key === "gender") {
			return genderLabel(val);
		}
		return field?.unit ? `${val} ${field.unit}` : val;
	};

	return (
		<div>
			<Card size="sm">
				<CardHeader>
					<CardTitle className="flex items-center justify-between">
						{t.patientInfo}
						{editing ? (
							<div className="flex gap-1">
								<Button onClick={handleSave} size="sm" variant="default">
									{t.save}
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
							<div key={field.key}>
								<p className="mb-0.5 font-semibold text-muted-foreground text-xs tracking-wide">
									{field.label}
								</p>
								{editing ? (
									<Input
										className="h-7 px-2 text-sm"
										onChange={setField(field.key)}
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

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

function computeBmi(weight: string, height: string): string {
	const w = Number(weight);
	const h = Number(height);
	if (!w || !h || h <= 0) {
		return "";
	}
	const meters = h / 100;
	const bmi = w / (meters * meters);
	return Number.isFinite(bmi) ? bmi.toFixed(1) : "";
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
		bmi: computeBmi(v?.weight ?? "", v?.height ?? ""),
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
			bmi: computeBmi(vt?.weight ?? "", vt?.height ?? ""),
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
				vitals: {
					weight: form.weight,
					height: form.height,
					bmi: form.bmi,
					pulse: form.pulse,
					sysBP: form.sysBP,
					diasBP: form.diasBP,
					spo2: form.spo2,
					temp: form.temp,
				},
			});
		}
		setEditing(false);
	};

	const handleCancel = () => {
		const vt = patient?.vitals;
		setForm({
			name: patient?.name ?? "",
			age: patient?.age != null ? String(patient.age) : "",
			gender: patient?.gender ?? "",
			weight: vt?.weight ?? "",
			height: vt?.height ?? "",
			bmi: computeBmi(vt?.weight ?? "", vt?.height ?? ""),
			pulse: vt?.pulse ?? "",
			sysBP: vt?.sysBP ?? "",
			diasBP: vt?.diasBP ?? "",
			spo2: vt?.spo2 ?? "",
			temp: vt?.temp ?? "",
		});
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
			setForm((prev) => {
				const next = { ...prev, [key]: val };
				if (key === "weight" || key === "height") {
					next.bmi = computeBmi(next.weight, next.height);
				}
				return next;
			});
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

	type FieldType = "text" | "number" | "select" | "computed";

	const fields: {
		inputType: FieldType;
		key: keyof EditableFields;
		label: string;
		max?: number;
		min?: number;
		step?: number;
		unit?: string;
	}[] = [
		{ inputType: "text", label: t.fieldName, key: "name" },
		{
			inputType: "number",
			label: t.fieldAge,
			key: "age",
			min: 0,
			step: 1,
			unit: t.unitAge,
		},
		{ inputType: "select", label: t.fieldGender, key: "gender" },
		{
			inputType: "number",
			label: t.fieldWeight,
			key: "weight",
			min: 0,
			step: 0.1,
			unit: t.unitWeight,
		},
		{
			inputType: "number",
			label: t.fieldHeight,
			key: "height",
			min: 0,
			step: 0.1,
			unit: t.unitHeight,
		},
		{ inputType: "computed", label: t.fieldBmi, key: "bmi" },
		{
			inputType: "number",
			label: t.fieldPulse,
			key: "pulse",
			min: 0,
			step: 1,
			unit: t.unitPulse,
		},
		{
			inputType: "number",
			label: t.fieldSysBP,
			key: "sysBP",
			min: 0,
			step: 1,
			unit: "mmHg",
		},
		{
			inputType: "number",
			label: t.fieldDiasBP,
			key: "diasBP",
			min: 0,
			step: 1,
			unit: "mmHg",
		},
		{
			inputType: "number",
			label: t.fieldSpo2,
			key: "spo2",
			max: 100,
			min: 0,
			step: 0.1,
			unit: "%",
		},
		{
			inputType: "number",
			label: t.fieldTemp,
			key: "temp",
			min: 0,
			step: 0.1,
			unit: "°C",
		},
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
									field.inputType === "select" ? (
										<select
											className="h-7 w-full border border-input bg-transparent px-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-1 focus-visible:ring-ring/50"
											onChange={(e) =>
												setForm((prev) => ({
													...prev,
													[field.key]: e.target.value,
												}))
											}
											value={form[field.key]}
										>
											<option value="">—</option>
											<option value="male">{t.genderMale}</option>
											<option value="female">{t.genderFemale}</option>
											<option value="other">{t.genderOther}</option>
										</select>
									) : field.inputType === "computed" ? (
										<Input
											className="h-7 cursor-not-allowed px-2 text-muted-foreground text-sm"
											readOnly
											value={form[field.key] || "—"}
										/>
									) : (
										<Input
											className="h-7 px-2 text-sm"
											max={field.max}
											min={field.min}
											onChange={setField(field.key)}
											step={field.step}
											type={field.inputType}
											value={form[field.key]}
										/>
									)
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

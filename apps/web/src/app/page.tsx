"use client";

import {
	Activity,
	Brain,
	CheckCircle2,
	ChevronDown,
	ChevronUp,
	Clock,
	FileText,
	Mic,
	Play,
	Server,
	User,
} from "lucide-react";
import type { Route } from "next";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { MOCKUP_MODE } from "@/lib/config";
import { getPatientList } from "@/services";
import { useAuthStore } from "@/store/auth";
import { useConsultationStore } from "@/store/consultation";
import { useSettingsStore } from "@/store/settings";
import type { PatientInfo } from "@/types";

export default function Page() {
	const router = useRouter();
	const startSession = useConsultationStore((s) => s.startSession);
	const isProcessing = useConsultationStore((s) => s.isProcessing);
	const sessionId = useConsultationStore((s) => s.sessionId);
	const error = useConsultationStore((s) => s.error);
	const t = useSettingsStore((s) => s.t);
	const uiLang = useSettingsStore((s) => s.uiLanguage);
	const session = useAuthStore((s) => s.session);

	const [patients, setPatients] = useState<PatientInfo[]>([]);
	const [showVitals, setShowVitals] = useState(false);
	const [name, setName] = useState("");
	const [age, setAge] = useState("");
	const [gender, setGender] = useState("");
	const [weight, setWeight] = useState("");
	const [height, setHeight] = useState("");
	const [pulse, setPulse] = useState("");
	const [sysBP, setSysBP] = useState("");
	const [diasBP, setDiasBP] = useState("");
	const [spo2, setSpo2] = useState("");
	const [temp, setTemp] = useState("");

	useEffect(() => {
		if (sessionId) {
			router.replace(`/consultation/${sessionId}` as Route);
			return;
		}
		getPatientList()
			.then(setPatients)
			.catch(() => {
				// backend unreachable — keep empty patient list
			});
	}, [sessionId, router]);

	if (MOCKUP_MODE) {
		router.replace("/consultation/mock" as Route);
		return null;
	}

	const nonNegative =
		(setter: (v: string) => void) =>
		(e: React.ChangeEvent<HTMLInputElement>) => {
			const v = e.target.value;
			if (v === "" || Number(v) >= 0) {
				setter(v);
			}
		};

	const handleSelect = (patient: PatientInfo) => startSession(patient);

	const handleNew = () => {
		if (!name.trim()) {
			return;
		}
		const bmi =
			weight && height
				? (Number(weight) / (Number(height) / 100) ** 2).toFixed(1)
				: undefined;
		startSession({
			id: `new_${Date.now()}`,
			name: name.trim(),
			age: age ? Number(age) : null,
			gender: (gender as "male" | "female" | "other") || null,
			history: [],
			vitals: {
				weight: weight || undefined,
				height: height || undefined,
				bmi: bmi || undefined,
				pulse: pulse || undefined,
				sysBP: sysBP || undefined,
				diasBP: diasBP || undefined,
				spo2: spo2 || undefined,
				temp: temp || undefined,
			},
		});
	};

	const userName = session?.user?.name;
	const dateStr = new Date().toLocaleDateString(
		uiLang === "th" ? "th-TH" : "en-US",
		{
			weekday: "long",
			year: "numeric",
			month: "long",
			day: "numeric",
		}
	);

	const features = [
		{ icon: Mic, title: t.featureSTT, desc: t.featureSTTDesc },
		{ icon: Brain, title: t.featureAI, desc: t.featureAIDesc },
		{ icon: FileText, title: t.featureSOAP, desc: t.featureSOAPDesc },
	];

	return (
		<div className="h-full overflow-auto bg-background p-4 sm:p-6">
			<div className="mx-auto flex h-full max-w-7xl flex-col gap-6">
				{/* ── Greeting & Stats Row ── */}
				<div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 rounded-xl border border-primary/20 bg-linear-to-br from-primary/5 to-transparent p-5">
					<div>
						<h1
							className="font-extrabold text-2xl text-primary tracking-tight"
							style={{ fontFamily: "var(--font-syne)" }}
						>
							{userName ? `${t.welcomeBack}, ${userName}` : t.welcomeGeneric}
						</h1>
						<p className="mt-1 text-muted-foreground text-sm">{dateStr}</p>
					</div>
					<div className="flex items-center gap-3">
						<Badge
							className="flex items-center gap-1.5 py-1.5 px-3"
							variant="secondary"
						>
							<CheckCircle2 className="w-3.5 h-3.5" />
							<span>0 {uiLang === "th" ? "คิวที่รอดำเนินการ" : "Pending"}</span>
						</Badge>
						<Badge
							className="flex items-center gap-1.5 py-1.5 px-3"
							variant="outline"
						>
							<User className="w-3.5 h-3.5" />
							<span>
								{patients.length}{" "}
								{uiLang === "th" ? "ผู้ป่วยในวันนี้" : "Patients Today"}
							</span>
						</Badge>
					</div>
				</div>

				{/* ── 3-Column Dashboard ── */}
				<div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 items-start">
					{/* Column 1: Quick Intake */}
					<Card className="flex flex-col shadow-xs">
						<CardHeader className="bg-muted/30 pb-4 border-b border-border/50">
							<CardTitle className="flex items-center gap-2">
								<Activity className="w-4 h-4 text-primary" />
								{t.newConsultation}
							</CardTitle>
							<CardDescription>Start a new session</CardDescription>
						</CardHeader>
						<CardContent className="pt-5 flex flex-col gap-4">
							<div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
								<div className="sm:col-span-2 flex flex-col gap-1.5">
									<Label htmlFor="patient-name">{t.patientName}</Label>
									<Input
										id="patient-name"
										onChange={(e) => setName(e.target.value)}
										placeholder={t.patientNamePlaceholder}
										value={name}
									/>
								</div>
								<div className="flex flex-col gap-1.5">
									<Label htmlFor="patient-age">{t.age}</Label>
									<Input
										id="patient-age"
										min="0"
										onChange={nonNegative(setAge)}
										placeholder={t.agePlaceholder}
										type="number"
										value={age}
									/>
								</div>
								<div className="flex flex-col gap-1.5">
									<Label htmlFor="patient-gender">{t.fieldGender}</Label>
									<select
										className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-foreground text-sm shadow-xs"
										id="patient-gender"
										onChange={(e) => setGender(e.target.value)}
										value={gender}
									>
										<option value="">—</option>
										<option value="male">{t.genderMale}</option>
										<option value="female">{t.genderFemale}</option>
										<option value="other">{t.genderOther}</option>
									</select>
								</div>
							</div>

							{/* Collapsible vitals */}
							<button
								className="flex items-center gap-1.5 text-muted-foreground text-xs transition-colors hover:text-foreground mt-2"
								onClick={() => setShowVitals(!showVitals)}
								type="button"
							>
								{showVitals ? (
									<ChevronUp className="h-3.5 w-3.5" />
								) : (
									<ChevronDown className="h-3.5 w-3.5" />
								)}
								{showVitals ? t.hideVitals : t.addVitals}
							</button>

							{showVitals && (
								<div className="grid grid-cols-2 gap-2 bg-muted/20 p-3 rounded-md border border-border/50">
									<div className="flex flex-col gap-1">
										<Label
											className="text-[10px] text-muted-foreground"
											htmlFor="patient-weight"
										>
											{t.fieldWeight} ({t.unitWeight})
										</Label>
										<Input
											className="h-7 text-xs"
											id="patient-weight"
											min="0"
											onChange={nonNegative(setWeight)}
											type="number"
											value={weight}
										/>
									</div>
									<div className="flex flex-col gap-1">
										<Label
											className="text-[10px] text-muted-foreground"
											htmlFor="patient-height"
										>
											{t.fieldHeight} ({t.unitHeight})
										</Label>
										<Input
											className="h-7 text-xs"
											id="patient-height"
											min="0"
											onChange={nonNegative(setHeight)}
											type="number"
											value={height}
										/>
									</div>
									<div className="flex flex-col gap-1">
										<Label
											className="text-[10px] text-muted-foreground"
											htmlFor="patient-pulse"
										>
											{t.fieldPulse} ({t.unitPulse})
										</Label>
										<Input
											className="h-7 text-xs"
											id="patient-pulse"
											min="0"
											onChange={nonNegative(setPulse)}
											type="number"
											value={pulse}
										/>
									</div>
									<div className="flex flex-col gap-1">
										<Label
											className="text-[10px] text-muted-foreground"
											htmlFor="patient-temp"
										>
											{t.fieldTemp} (°C)
										</Label>
										<Input
											className="h-7 text-xs"
											id="patient-temp"
											min="0"
											onChange={nonNegative(setTemp)}
											type="number"
											value={temp}
										/>
									</div>
									<div className="flex flex-col gap-1">
										<Label
											className="text-[10px] text-muted-foreground"
											htmlFor="patient-sysbp"
										>
											{t.fieldSysBP} (mmHg)
										</Label>
										<Input
											className="h-7 text-xs"
											id="patient-sysbp"
											min="0"
											onChange={nonNegative(setSysBP)}
											type="number"
											value={sysBP}
										/>
									</div>
									<div className="flex flex-col gap-1">
										<Label
											className="text-[10px] text-muted-foreground"
											htmlFor="patient-diasbp"
										>
											{t.fieldDiasBP} (mmHg)
										</Label>
										<Input
											className="h-7 text-xs"
											id="patient-diasbp"
											min="0"
											onChange={nonNegative(setDiasBP)}
											type="number"
											value={diasBP}
										/>
									</div>
									<div className="flex flex-col gap-1">
										<Label
											className="text-[10px] text-muted-foreground"
											htmlFor="patient-spo2"
										>
											{t.fieldSpo2} (%)
										</Label>
										<Input
											className="h-7 text-xs"
											id="patient-spo2"
											min="0"
											onChange={nonNegative(setSpo2)}
											type="number"
											value={spo2}
										/>
									</div>
								</div>
							)}

							{error && (
								<div className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-destructive text-xs">
									{error}
								</div>
							)}

							<Button
								className="mt-2 w-full"
								disabled={!name.trim() || isProcessing}
								onClick={handleNew}
							>
								{isProcessing ? t.startingBtn : t.startBtn}
							</Button>
						</CardContent>
					</Card>

					{/* Column 2: Session Management / Recent Patients */}
					<Card className="flex flex-col shadow-xs h-full min-h-[400px]">
						<CardHeader className="bg-muted/30 pb-4 border-b border-border/50">
							<div className="flex items-center justify-between">
								<CardTitle className="flex items-center gap-2">
									<Clock className="w-4 h-4 text-primary" />
									{uiLang === "th" ? "การตรวจล่าสุด" : "Recent Sessions"}
								</CardTitle>
								<Badge
									className="text-[10px] uppercase font-semibold"
									variant="outline"
								>
									{patients.length} Total
								</Badge>
							</div>
							<CardDescription>
								Resume or review previous patients
							</CardDescription>
						</CardHeader>
						<CardContent className="pt-4 flex-1 overflow-auto max-h-[500px]">
							{patients.length === 0 ? (
								<div className="flex flex-col items-center justify-center h-40 text-muted-foreground">
									<Clock className="w-8 h-8 mb-2 opacity-20" />
									<p className="text-sm">{t.noPatientsYet}</p>
								</div>
							) : (
								<div className="flex flex-col gap-2">
									{patients.map((p) => (
										<div
											className="group flex flex-col gap-2 rounded-lg border border-border/50 bg-card p-3 transition-colors hover:border-primary/30 hover:bg-muted/30"
											key={p.id}
										>
											<div className="flex items-center justify-between">
												<div className="flex items-center gap-3">
													<div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground group-hover:text-primary transition-colors">
														<User className="h-4 w-4" />
													</div>
													<div className="min-w-0">
														<p className="truncate font-medium text-sm text-foreground">
															{p.name}
														</p>
														<div className="flex items-center gap-2 mt-0.5">
															{p.age && (
																<span className="text-muted-foreground text-xs">
																	{p.age} {t.yearsUnit}
																</span>
															)}
															{p.gender && (
																<Badge
																	className="text-[9px] h-4 px-1.5 uppercase tracking-wider"
																	variant="secondary"
																>
																	{p.gender}
																</Badge>
															)}
														</div>
													</div>
												</div>
												<Button
													className="h-8 px-2 text-xs opacity-0 group-hover:opacity-100 transition-opacity"
													disabled={isProcessing}
													onClick={() => handleSelect(p)}
													size="sm"
													variant="ghost"
												>
													<Play className="h-3.5 w-3.5 mr-1" />
													Resume
												</Button>
											</div>
										</div>
									))}
								</div>
							)}
						</CardContent>
					</Card>

					{/* Column 3: Information & Features */}
					<div className="flex flex-col gap-6">
						{/* System Status / Warnings */}
						<Card className="border-yellow-500/30 bg-yellow-50/30 dark:bg-yellow-950/10 shadow-none">
							<CardContent className="p-4 flex gap-3 items-start">
								<div className="shrink-0 mt-0.5 text-yellow-600 dark:text-yellow-500">
									<Server className="w-4 h-4" />
								</div>
								<div>
									<h4 className="text-xs font-semibold text-yellow-800 dark:text-yellow-400 mb-1">
										System Information
									</h4>
									<p className="text-[11px] text-yellow-700/80 dark:text-yellow-500/80 leading-relaxed mt-1">
										{t.chromeCaution}
									</p>
								</div>
							</CardContent>
						</Card>

						{/* Mali Features */}
						<Card className="shadow-xs">
							<CardHeader className="bg-muted/30 pb-4 border-b border-border/50">
								<CardTitle className="text-sm">Mali Features</CardTitle>
								<CardDescription>
									How the ambient intelligence helps you
								</CardDescription>
							</CardHeader>
							<CardContent className="pt-4 flex flex-col gap-4">
								{features.map((f) => (
									<div className="flex gap-3 items-start" key={f.title}>
										<div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10">
											<f.icon className="h-4 w-4 text-primary" />
										</div>
										<div className="flex flex-col gap-0.5">
											<p className="font-semibold text-sm text-foreground">
												{f.title}
											</p>
											<p className="text-muted-foreground text-xs leading-relaxed">
												{f.desc}
											</p>
										</div>
									</div>
								))}
							</CardContent>
						</Card>
					</div>
				</div>
			</div>
		</div>
	);
}

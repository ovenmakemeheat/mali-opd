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
	Timer,
	User,
	Zap,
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
		<div className="h-full overflow-y-auto bg-background p-4 sm:p-6">
			<div className="mx-auto flex max-w-7xl flex-col gap-6">
				{/* ── Greeting & Stats Row ── */}
				<div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
					<div>
						<h1 className="font-bold text-3xl text-foreground tracking-tight">
							{userName ? `${t.welcomeBack}, ${userName}` : t.welcomeGeneric}
						</h1>
						<p className="text-base text-foreground mt-1">{dateStr}</p>
					</div>
					<div className="flex items-center gap-3">
						<Badge className="flex items-center gap-1.5" variant="secondary">
							<CheckCircle2 className="h-3.5 w-3.5" />
							<span>0 {uiLang === "th" ? "คิวที่รอดำเนินการ" : "Pending"}</span>
						</Badge>
						<Badge className="flex items-center gap-1.5" variant="outline">
							<User className="h-3.5 w-3.5" />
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
					<Card>
						<CardHeader>
							<CardTitle className="flex items-center gap-2">
								<Activity className="h-4 w-4" />
								{t.newConsultation}
							</CardTitle>
							<CardDescription>Start a new session</CardDescription>
						</CardHeader>
						<CardContent className="flex flex-col gap-4">
							<div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
								<div className="sm:col-span-2 space-y-1.5">
									<Label htmlFor="patient-name">{t.patientName}</Label>
									<Input
										id="patient-name"
										onChange={(e) => setName(e.target.value)}
										placeholder={t.patientNamePlaceholder}
										value={name}
									/>
								</div>
								<div className="space-y-1.5">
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
								<div className="space-y-1.5">
									<Label htmlFor="patient-gender">{t.fieldGender}</Label>
									<select
										className="flex h-9 w-full border border-input bg-background px-3 py-1 text-foreground text-sm"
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
							<Button
								className="flex w-fit items-center gap-1.5 text-muted-foreground"
								onClick={() => setShowVitals(!showVitals)}
								size="sm"
								variant="ghost"
							>
								{showVitals ? (
									<ChevronUp className="h-3.5 w-3.5" />
								) : (
									<ChevronDown className="h-3.5 w-3.5" />
								)}
								{showVitals ? t.hideVitals : t.addVitals}
							</Button>

							{showVitals && (
								<div className="grid grid-cols-2 gap-3 bg-muted p-4">
									<div className="space-y-1">
										<Label
											className="font-semibold text-muted-foreground text-xs uppercase tracking-wider"
											htmlFor="patient-weight"
										>
											{t.fieldWeight} ({t.unitWeight})
										</Label>
										<Input
											id="patient-weight"
											min="0"
											onChange={nonNegative(setWeight)}
											type="number"
											value={weight}
										/>
									</div>
									<div className="space-y-1">
										<Label
											className="font-semibold text-muted-foreground text-xs uppercase tracking-wider"
											htmlFor="patient-height"
										>
											{t.fieldHeight} ({t.unitHeight})
										</Label>
										<Input
											id="patient-height"
											min="0"
											onChange={nonNegative(setHeight)}
											type="number"
											value={height}
										/>
									</div>
									<div className="space-y-1">
										<Label
											className="font-semibold text-muted-foreground text-xs uppercase tracking-wider"
											htmlFor="patient-pulse"
										>
											{t.fieldPulse} ({t.unitPulse})
										</Label>
										<Input
											id="patient-pulse"
											min="0"
											onChange={nonNegative(setPulse)}
											type="number"
											value={pulse}
										/>
									</div>
									<div className="space-y-1">
										<Label
											className="font-semibold text-muted-foreground text-xs uppercase tracking-wider"
											htmlFor="patient-temp"
										>
											{t.fieldTemp} (°C)
										</Label>
										<Input
											id="patient-temp"
											min="0"
											onChange={nonNegative(setTemp)}
											type="number"
											value={temp}
										/>
									</div>
									<div className="space-y-1">
										<Label
											className="font-semibold text-muted-foreground text-xs uppercase tracking-wider"
											htmlFor="patient-sysbp"
										>
											{t.fieldSysBP} (mmHg)
										</Label>
										<Input
											id="patient-sysbp"
											min="0"
											onChange={nonNegative(setSysBP)}
											type="number"
											value={sysBP}
										/>
									</div>
									<div className="space-y-1">
										<Label
											className="font-semibold text-muted-foreground text-xs uppercase tracking-wider"
											htmlFor="patient-diasbp"
										>
											{t.fieldDiasBP} (mmHg)
										</Label>
										<Input
											id="patient-diasbp"
											min="0"
											onChange={nonNegative(setDiasBP)}
											type="number"
											value={diasBP}
										/>
									</div>
									<div className="space-y-1">
										<Label
											className="font-semibold text-muted-foreground text-xs uppercase tracking-wider"
											htmlFor="patient-spo2"
										>
											{t.fieldSpo2} (%)
										</Label>
										<Input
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
								<div className="border bg-destructive p-3 text-destructive-foreground">
									<p className="text-sm font-medium">{error}</p>
								</div>
							)}

							<Button
								className="w-full"
								disabled={!name.trim() || isProcessing}
								onClick={handleNew}
							>
								{isProcessing ? t.startingBtn : t.startBtn}
							</Button>
						</CardContent>
					</Card>

					{/* Column 2: Session Management / Recent Patients */}
					<Card>
						<CardHeader>
							<div className="flex items-center justify-between">
								<div className="flex items-center gap-2">
									<CardTitle className="flex items-center gap-2">
										<Clock className="h-4 w-4" />
										{uiLang === "th" ? "การตรวจล่าสุด" : "Recent Sessions"}
									</CardTitle>
									<Badge variant="secondary">{patients.length}</Badge>
								</div>
								<Button
									className="h-6 text-xs text-muted-foreground px-2"
									onClick={() => router.push("/patients" as Route)}
									size="sm"
									variant="ghost"
								>
									{uiLang === "th" ? "ดูทั้งหมด" : "View All"}
								</Button>
							</div>
							<CardDescription>
								Resume or review previous patients
							</CardDescription>
						</CardHeader>
						<CardContent>
							{patients.length === 0 ? (
								<div className="flex flex-col items-center justify-center py-10 text-muted-foreground">
									<Clock className="mb-2 h-8 w-8 opacity-50" />
									<p className="text-sm">{t.noPatientsYet}</p>
								</div>
							) : (
								<div className="flex flex-col gap-3">
									{patients.map((p) => {
										const timeStr = p.lastVisit
											? new Date(p.lastVisit).toLocaleTimeString(
													uiLang === "th" ? "th-TH" : "en-US",
													{ hour: "2-digit", minute: "2-digit" }
												)
											: "";

										return (
											<div
												className="flex flex-col gap-3 border border-border bg-card p-4 transition-colors hover:bg-muted"
												key={p.id}
											>
												<div className="flex items-start justify-between gap-4">
													<div className="flex items-start gap-3">
														<div className="flex h-10 w-10 shrink-0 items-center justify-center bg-muted">
															<User className="h-5 w-5 text-muted-foreground" />
														</div>
														<div className="min-w-0">
															<div className="flex items-center gap-2">
																<p className="truncate font-semibold text-foreground text-sm">
																	{p.name}
																</p>
																<span className="text-[10px] text-muted-foreground font-mono tracking-tighter">
																	#{p.id}
																</span>
																{p.status === "active" && (
																	<Badge
																		className="h-4 px-1 text-[9px] uppercase"
																		variant="default"
																	>
																		Active
																	</Badge>
																)}
																{p.status === "waiting" && (
																	<Badge
																		className="h-4 px-1 text-[9px] uppercase"
																		variant="secondary"
																	>
																		Waiting
																	</Badge>
																)}
																{p.status === "completed" && (
																	<Badge
																		className="h-4 px-1 text-[9px] uppercase text-muted-foreground"
																		variant="outline"
																	>
																		Done
																	</Badge>
																)}
															</div>
															<div className="mt-1 flex items-center gap-2">
																{p.age && (
																	<span className="text-muted-foreground text-xs">
																		{p.age} {t.yearsUnit}
																	</span>
																)}
																{p.gender && (
																	<span className="text-muted-foreground text-xs uppercase tracking-wider">
																		• {p.gender}
																	</span>
																)}
																{timeStr && (
																	<span className="text-muted-foreground text-xs">
																		• {timeStr}
																	</span>
																)}
															</div>
															{p.chiefComplaint && (
																<p className="mt-2 text-xs text-muted-foreground line-clamp-2">
																	<span className="font-semibold text-foreground">
																		CC:
																	</span>{" "}
																	{p.chiefComplaint}
																</p>
															)}
															{p.shortNote && (
																<p className="mt-2 text-xs italic text-muted-foreground/80 line-clamp-2">
																	{p.shortNote}
																</p>
															)}
														</div>
													</div>
												</div>
												<div className="flex items-center justify-between mt-1">
													<div className="flex items-center gap-3 text-muted-foreground">
														{p.sessionDuration && (
															<div className="flex items-center gap-1 text-[10px]">
																<Timer className="h-3 w-3" />
																<span>{p.sessionDuration}</span>
															</div>
														)}
														{p.tokensUsed !== undefined && (
															<div className="flex items-center gap-1 text-[10px]">
																<Zap className="h-3 w-3" />
																<span>
																	{p.tokensUsed.toLocaleString()} tokens
																</span>
															</div>
														)}
													</div>
													<div className="flex items-center gap-2">
														<Button
															className="w-full sm:w-auto"
															disabled={isProcessing}
															onClick={() =>
																router.push(`/patients/${p.id}` as Route)
															}
															size="sm"
															variant="ghost"
														>
															Details
														</Button>
														<Button
															className="w-full sm:w-auto"
															disabled={isProcessing}
															onClick={() => handleSelect(p)}
															size="sm"
															variant={
																p.status === "completed" ? "outline" : "default"
															}
														>
															<Play className="mr-2 h-4 w-4" />
															{p.status === "completed" ? "Review" : "Resume"}
														</Button>
													</div>
												</div>
											</div>
										);
									})}
								</div>
							)}
						</CardContent>
					</Card>

					{/* Column 3: Information & Features */}
					<div className="flex flex-col gap-6">
						{/* System Status / Warnings */}
						<Card className="bg-muted border-none shadow-none">
							<CardContent className="flex items-start gap-3 p-4">
								<div className="mt-0.5 shrink-0 text-foreground">
									<Server className="h-5 w-5" />
								</div>
								<div>
									<h4 className="font-semibold text-foreground text-sm">
										System Information
									</h4>
									<p className="mt-1 text-muted-foreground text-sm">
										{t.chromeCaution}
									</p>
								</div>
							</CardContent>
						</Card>

						{/* Mali Features */}
						<Card>
							<CardHeader>
								<CardTitle>Mali Features</CardTitle>
								<CardDescription>
									How the ambient intelligence helps you
								</CardDescription>
							</CardHeader>
							<CardContent className="flex flex-col gap-6">
								{features.map((f) => (
									<div className="flex items-start gap-4" key={f.title}>
										<div className="flex h-10 w-10 shrink-0 items-center justify-center bg-muted">
											<f.icon className="h-5 w-5 text-foreground" />
										</div>
										<div className="flex flex-col gap-1">
											<p className="font-semibold text-foreground text-sm">
												{f.title}
											</p>
											<p className="text-muted-foreground text-sm">{f.desc}</p>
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

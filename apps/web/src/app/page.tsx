"use client";

import { useEffect, useState } from "react";
import { ChatDrawer } from "@/components/chat-drawer";
import { EvidenceProvider } from "@/components/consultation/evidence-context";
import { DoctorNoteTab } from "@/components/doctor-note-tab";
import { DynamicSection } from "@/components/dynamic-section";
import { KnowledgeBaseTab } from "@/components/knowledge-base-tab";
import { MessageDrawer } from "@/components/message-drawer";
import { SoapTab } from "@/components/soap-tab";
import { StaticSection } from "@/components/static-section";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { MOCKUP_MODE } from "@/lib/config";
import { getPatientList } from "@/services";

import { getMockConsultationState } from "@/services/mock";
import { useConsultationStore } from "@/store/consultation";
import { useSettingsStore } from "@/store/settings";
import type { PatientInfo } from "@/types";

function PatientSelectScreen() {
	const startSession = useConsultationStore((s) => s.startSession);
	const isProcessing = useConsultationStore((s) => s.isProcessing);
	const error = useConsultationStore((s) => s.error);
	const t = useSettingsStore((s) => s.t);

	const [patients, setPatients] = useState<PatientInfo[]>([]);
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
		getPatientList()
			.then(setPatients)
			.catch(() => {
				// backend unreachable — keep empty patient list
			});
	}, []);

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

	return (
		<div className="flex h-full items-center justify-center bg-background">
			<div className="flex w-80 flex-col gap-6">
				<div className="rounded-md border border-yellow-500/50 bg-yellow-50 px-3 py-2 text-sm text-yellow-800 dark:bg-yellow-950/30 dark:text-yellow-200">
					{t.chromeCaution}
				</div>
				<div>
					<h1 className="font-semibold text-lg">{t.startConsultation}</h1>
					<p className="text-muted-foreground text-sm">{t.selectOrAdd}</p>
				</div>

				{patients.length > 0 && (
					<div className="flex flex-col gap-1">
						<p className="font-medium text-sm">{t.existingPatients}</p>
						{patients.map((p) => (
							<button
								className="flex w-full items-center justify-between rounded border border-border px-3 py-2 text-left text-sm hover:bg-muted/50 disabled:opacity-50"
								disabled={isProcessing}
								key={p.id}
								onClick={() => handleSelect(p)}
								type="button"
							>
								<span>{p.name}</span>
								<span className="text-muted-foreground text-xs">
									{p.age ? `${p.age} ${t.yearsUnit}` : ""}
									{p.gender ? ` · ${p.gender}` : ""}
								</span>
							</button>
						))}
					</div>
				)}

				<div className="flex flex-col gap-2">
					<p className="font-medium text-sm">{t.newPatient}</p>
					<div className="flex flex-col gap-1.5">
						<Label htmlFor="patient-name">{t.patientName}</Label>
						<Input
							id="patient-name"
							onChange={(e) => setName(e.target.value)}
							placeholder={t.patientNamePlaceholder}
							value={name}
						/>
					</div>
					<div className="grid grid-cols-2 gap-2">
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
					<div className="grid grid-cols-2 gap-2">
						<div className="flex flex-col gap-1.5">
							<Label htmlFor="patient-weight">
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
						<div className="flex flex-col gap-1.5">
							<Label htmlFor="patient-height">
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
					</div>
					<div className="grid grid-cols-2 gap-2">
						<div className="flex flex-col gap-1.5">
							<Label htmlFor="patient-pulse">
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
						<div className="flex flex-col gap-1.5">
							<Label htmlFor="patient-temp">{t.fieldTemp} (°C)</Label>
							<Input
								id="patient-temp"
								min="0"
								onChange={nonNegative(setTemp)}
								type="number"
								value={temp}
							/>
						</div>
					</div>
					<div className="grid grid-cols-2 gap-2">
						<div className="flex flex-col gap-1.5">
							<Label htmlFor="patient-sysbp">{t.fieldSysBP} (mmHg)</Label>
							<Input
								id="patient-sysbp"
								min="0"
								onChange={nonNegative(setSysBP)}
								type="number"
								value={sysBP}
							/>
						</div>
						<div className="flex flex-col gap-1.5">
							<Label htmlFor="patient-diasbp">{t.fieldDiasBP} (mmHg)</Label>
							<Input
								id="patient-diasbp"
								min="0"
								onChange={nonNegative(setDiasBP)}
								type="number"
								value={diasBP}
							/>
						</div>
					</div>
					<div className="flex flex-col gap-1.5">
						<Label htmlFor="patient-spo2">{t.fieldSpo2} (%)</Label>
						<Input
							id="patient-spo2"
							min="0"
							onChange={nonNegative(setSpo2)}
							type="number"
							value={spo2}
						/>
					</div>
					<Button disabled={!name.trim() || isProcessing} onClick={handleNew}>
						{isProcessing ? t.startingBtn : t.startBtn}
					</Button>
				</div>

				{error && <p className="text-destructive text-sm">{error}</p>}
			</div>
		</div>
	);
}

function ConsultationPage() {
	const [mounted, setMounted] = useState(false);
	const t = useSettingsStore((s) => s.t);
	const startSession = useConsultationStore((s) => s.startSession);
	const sessionId = useConsultationStore((s) => s.sessionId);
	const phase = useConsultationStore((s) => s.phase);
	const updateFromAI = useConsultationStore((s) => s.updateFromAI);
	const addTranscriptSegment = useConsultationStore(
		(s) => s.addTranscriptSegment
	);

	useEffect(() => {
		setMounted(true);
	}, []);

	useEffect(() => {
		if (sessionId || !MOCKUP_MODE) {
			return;
		}
		const mock = getMockConsultationState();
		const mockPatient = mock.patient;
		if (!mockPatient) {
			return;
		}
		startSession(mockPatient).then(() => {
			for (const seg of mock.transcriptSegments) {
				addTranscriptSegment(seg);
			}
			updateFromAI({
				evidences: mock.evidences,
				extractedSymptoms: mock.symptoms,
				clinicalFacts: mock.clinicalFacts,
				suggestedQuestions: mock.suggestedQuestions,
				differentials: mock.differentials,
				checklistUpdates: mock.checklist,
			});
		});
	}, [sessionId, startSession, updateFromAI, addTranscriptSegment]);

	if (!mounted) {
		return null;
	}

	if (!sessionId || phase === "start") {
		if (MOCKUP_MODE) {
			// Waiting for mock session to initialize
			return null;
		}
		return <PatientSelectScreen />;
	}

	return (
		<div className="flex h-full bg-background">
			<MessageDrawer />
			<div className="flex max-h-full min-h-0 flex-1 flex-col px-4 py-1">
				<Tabs className="flex min-h-0 flex-1 flex-col" defaultValue="tab1">
					<TabsList>
						<TabsTrigger value="tab1">{t.tabMali}</TabsTrigger>
						<TabsTrigger value="tab2">{t.tabNote}</TabsTrigger>
						<TabsTrigger value="tab3">{t.tabSoap}</TabsTrigger>
						<TabsTrigger value="tab4">{t.tabKB}</TabsTrigger>
					</TabsList>
					<TabsContent className="flex min-h-0 flex-1 flex-col" value="tab1">
						<div className="flex min-h-0 flex-1 flex-col gap-4 py-1">
							<StaticSection />
							<DynamicSection />
						</div>
					</TabsContent>
					<TabsContent className="flex min-h-0 flex-1 flex-col" value="tab2">
						<DoctorNoteTab />
					</TabsContent>
					<TabsContent className="flex min-h-0 flex-1 flex-col" value="tab3">
						<SoapTab />
					</TabsContent>
					<TabsContent className="flex min-h-0 flex-1 flex-col" value="tab4">
						<KnowledgeBaseTab />
					</TabsContent>
				</Tabs>
			</div>
			<ChatDrawer />
		</div>
	);
}

export default function Page() {
	return (
		<EvidenceProvider>
			<ConsultationPage />
		</EvidenceProvider>
	);
}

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

	useEffect(() => {
		getPatientList()
			.then(setPatients)
			.catch(() => {});
	}, []);

	const handleSelect = (patient: PatientInfo) => startSession(patient);

	const handleNew = () => {
		if (!name.trim()) {
			return;
		}
		startSession({
			id: `new_${Date.now()}`,
			name: name.trim(),
			age: age ? Number(age) : null,
			gender: null,
			history: [],
		});
	};

	return (
		<div className="flex h-full items-center justify-center bg-background">
			<div className="flex w-80 flex-col gap-6">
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
					<div className="flex flex-col gap-1.5">
						<Label htmlFor="patient-age">{t.age}</Label>
						<Input
							id="patient-age"
							onChange={(e) => setAge(e.target.value)}
							placeholder={t.agePlaceholder}
							type="number"
							value={age}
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

	if (!mounted) return null;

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

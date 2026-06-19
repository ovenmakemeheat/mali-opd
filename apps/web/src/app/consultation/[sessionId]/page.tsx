"use client";

import type { Route } from "next";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ChatDrawer } from "@/components/chat-drawer";
import { EvidenceProvider } from "@/components/consultation/evidence-context";
import { DoctorNoteTab } from "@/components/doctor-note-tab";
import { DynamicSection } from "@/components/dynamic-section";
import { KnowledgeBaseTab } from "@/components/knowledge-base-tab";
import { MessageDrawer } from "@/components/message-drawer";
import { SettingsTab } from "@/components/settings-tab";
import { SoapTab } from "@/components/soap-tab";
import { StaticSection } from "@/components/static-section";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { MOCKUP_MODE } from "@/lib/config";
import { getMockConsultationState } from "@/services/mock";
import { useConsultationStore } from "@/store/consultation";
import { useSettingsStore } from "@/store/settings";

export default function ConsultationPage() {
	const params = useParams<{ sessionId: string }>();
	const router = useRouter();
	const [mounted, setMounted] = useState(false);
	const t = useSettingsStore((s) => s.t);
	const showSettingsTab = useSettingsStore((s) => s.showSettingsTab);
	const sessionId = useConsultationStore((s) => s.sessionId);
	const phase = useConsultationStore((s) => s.phase);
	const loadSession = useConsultationStore((s) => s.loadSession);
	const restoreSession = useConsultationStore((s) => s.restoreSession);
	const updateFromAI = useConsultationStore((s) => s.updateFromAI);
	const addTranscriptSegment = useConsultationStore(
		(s) => s.addTranscriptSegment
	);

	useEffect(() => {
		setMounted(true);
	}, []);

	useEffect(() => {
		if (!mounted) {
			return;
		}
		const urlSessionId = params.sessionId;

		if (MOCKUP_MODE && !sessionId) {
			const mock = getMockConsultationState();
			const mockPatient = mock.patient;
			if (!mockPatient) {
				return;
			}
			loadSession(urlSessionId, mockPatient).then(() => {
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
			return;
		}

		if (sessionId && sessionId === urlSessionId) {
			return;
		}

		// No session in store — try restoring from backend, else go home
		if (!sessionId) {
			restoreSession(urlSessionId).then((ok) => {
				if (!ok) {
					router.replace("/consultation" as Route);
				}
			});
		}
	}, [
		mounted,
		params.sessionId,
		sessionId,
		router,
		loadSession,
		restoreSession,
		updateFromAI,
		addTranscriptSegment,
	]);

	if (!mounted || !sessionId || phase === "start") {
		return null;
	}

	return (
		<EvidenceProvider>
			<div className="flex h-full bg-background">
				<MessageDrawer />
				<div className="flex max-h-full min-h-0 flex-1 flex-col px-4 py-1">
					{showSettingsTab ? (
						<SettingsTab />
					) : (
						<Tabs className="flex min-h-0 flex-1 flex-col" defaultValue="tab1">
							<TabsList>
								<TabsTrigger value="tab1">{t.tabMali}</TabsTrigger>
								<TabsTrigger value="tab2">{t.tabNote}</TabsTrigger>
								<TabsTrigger value="tab3">{t.tabSoap}</TabsTrigger>
								<TabsTrigger value="tab4">{t.tabKB}</TabsTrigger>
							</TabsList>
							<TabsContent
								className="flex min-h-0 flex-1 flex-col"
								value="tab1"
							>
								<div className="flex min-h-0 flex-1 flex-col gap-4 py-1">
									<StaticSection />
									<DynamicSection />
								</div>
							</TabsContent>
							<TabsContent
								className="flex min-h-0 flex-1 flex-col"
								value="tab2"
							>
								<DoctorNoteTab />
							</TabsContent>
							<TabsContent
								className="flex min-h-0 flex-1 flex-col"
								value="tab3"
							>
								<SoapTab />
							</TabsContent>
							<TabsContent
								className="flex min-h-0 flex-1 flex-col"
								value="tab4"
							>
								<KnowledgeBaseTab />
							</TabsContent>
						</Tabs>
					)}
				</div>
				<ChatDrawer />
			</div>
		</EvidenceProvider>
	);
}

"use client";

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
import { getSessionList } from "@/services";
import { useConsultationStore } from "@/store/consultation";
import { useSettingsStore } from "@/store/settings";

export default function ConsultationLandingPage() {
	const sessionId = useConsultationStore((s) => s.sessionId);
	const restoreSession = useConsultationStore((s) => s.restoreSession);
	const t = useSettingsStore((s) => s.t);
	const showSettingsTab = useSettingsStore((s) => s.showSettingsTab);
	const [tried, setTried] = useState(false);

	// Auto-load most recent session on first visit
	useEffect(() => {
		if (sessionId || tried || MOCKUP_MODE) {
			return;
		}
		setTried(true);
		getSessionList()
			.then((sessions) => {
				if (sessions.length === 0) {
					return;
				}
				const sorted = [...sessions].sort(
					(a, b) =>
						new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
				);
				return restoreSession(sorted[0].sessionId);
			})
			.then((ok) => {
				const id = useConsultationStore.getState().sessionId;
				if (ok && id) {
					window.history.replaceState(null, "", `/consultation/${id}`);
				}
			})
			.catch(() => {
				// ignore — show empty state
			});
	}, [sessionId, tried, restoreSession]);

	// Update URL when session changes (e.g. from session panel click)
	useEffect(() => {
		if (sessionId) {
			window.history.replaceState(null, "", `/consultation/${sessionId}`);
		}
	}, [sessionId]);

	const hasSession = !!sessionId;

	return (
		<EvidenceProvider>
			<div className="flex h-full bg-background">
				<MessageDrawer />
				<div className="flex max-h-full min-h-0 flex-1 flex-col px-4 py-1">
					{showSettingsTab ? (
						<SettingsTab />
					) : hasSession ? (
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
					) : (
						<div className="flex min-h-0 flex-1 flex-col items-center justify-center">
							<span
								className="font-extrabold text-4xl text-primary tracking-tight"
								style={{ fontFamily: "var(--font-syne)" }}
							>
								MALI
							</span>
							<p className="mt-2 text-muted-foreground text-sm">
								{t.appSubtitle}
							</p>
							<p className="mt-4 text-muted-foreground text-xs">
								{t.startRecording}
							</p>
						</div>
					)}
				</div>
				<ChatDrawer />
			</div>
		</EvidenceProvider>
	);
}

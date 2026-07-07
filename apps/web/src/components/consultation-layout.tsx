"use client";

import { ChatDrawer } from "@/components/chat-drawer";
import { EvidenceProvider } from "@/components/consultation/evidence-context";
import { ConsultationSkeleton } from "@/components/consultation-skeleton";
import { DoctorNoteTab } from "@/components/doctor-note-tab";
import { DynamicSection } from "@/components/dynamic-section";
import { KnowledgeBaseTab } from "@/components/knowledge-base-tab";
import { MessageDrawer } from "@/components/message-drawer";
import { SettingsTab } from "@/components/settings-tab";
import { StaticSection } from "@/components/static-section";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useConsultationStore } from "@/store/consultation";
import { useSettingsStore } from "@/store/settings";

function EmptyState() {
	const t = useSettingsStore((s) => s.t);

	return (
		<div className="flex min-h-0 flex-1 flex-col items-center justify-center">
			<span
				className="font-extrabold text-4xl text-primary tracking-tight"
				style={{ fontFamily: "var(--font-syne)" }}
			>
				MALI
			</span>
			<p className="mt-2 text-muted-foreground text-sm">{t.appSubtitle}</p>
			<p className="mt-4 text-muted-foreground text-xs">{t.startRecording}</p>
		</div>
	);
}

function ConsultationTabs() {
	const t = useSettingsStore((s) => s.t);

	return (
		<Tabs className="flex min-h-0 flex-1 flex-col" defaultValue="tab1">
			<TabsList>
				<TabsTrigger value="tab1">{t.tabMali}</TabsTrigger>
				<TabsTrigger value="tab2">{t.tabNote}</TabsTrigger>
				<TabsTrigger value="tab3">{t.tabKB}</TabsTrigger>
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
				<KnowledgeBaseTab />
			</TabsContent>
		</Tabs>
	);
}

export function ConsultationLayout() {
	const sessionId = useConsultationStore((s) => s.sessionId);
	const isProcessing = useConsultationStore((s) => s.isProcessing);
	const showSettingsTab = useSettingsStore((s) => s.showSettingsTab);
	const hasSession = !!sessionId;
	const isCreatingSession = isProcessing && !hasSession;

	return (
		<EvidenceProvider>
			<div className="flex h-full bg-background">
				<MessageDrawer />
				<div className="flex max-h-full min-h-0 flex-1 flex-col px-4 py-1">
					{showSettingsTab ? (
						<SettingsTab />
					) : isCreatingSession ? (
						<ConsultationSkeleton />
					) : hasSession ? (
						<ConsultationTabs />
					) : (
						<EmptyState />
					)}
				</div>
				<ChatDrawer />
			</div>
		</EvidenceProvider>
	);
}

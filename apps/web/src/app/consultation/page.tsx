"use client";

import { useEffect, useState } from "react";
import { ConsultationLayout } from "@/components/consultation-layout";
import { MOCKUP_MODE } from "@/lib/config";
import { getSessionList } from "@/services";
import { useConsultationStore } from "@/store/consultation";

export default function ConsultationLandingPage() {
	const sessionId = useConsultationStore((s) => s.sessionId);
	const restoreSession = useConsultationStore((s) => s.restoreSession);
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

	return <ConsultationLayout />;
}

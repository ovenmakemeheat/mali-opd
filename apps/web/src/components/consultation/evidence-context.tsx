"use client";

import type React from "react";
import {
	createContext,
	useCallback,
	useContext,
	useMemo,
	useRef,
	useState,
} from "react";

type ScrollToEvidenceFn = (evidenceId: string) => void;

interface EvidenceContextType {
	hoveredEvidenceId: string | null;
	/**
	 * Called by the transcript drawer to register how a scroll is performed.
	 * Returns an unregister function for cleanup.
	 */
	registerScrollToEvidence: (fn: ScrollToEvidenceFn) => () => void;
	/**
	 * Ask the transcript drawer to scroll the segment carrying `evidenceId`
	 * into view. No-op until a scroller is registered.
	 */
	scrollToEvidence: ScrollToEvidenceFn;
	setHoveredEvidenceId: (id: string | null) => void;
}

const EvidenceContext = createContext<EvidenceContextType | undefined>(
	undefined
);

export function EvidenceProvider({ children }: { children: React.ReactNode }) {
	const [hoveredEvidenceId, setHoveredEvidenceId] = useState<string | null>(
		null
	);
	const scrollerRef = useRef<ScrollToEvidenceFn | null>(null);

	const registerScrollToEvidence = useCallback((fn: ScrollToEvidenceFn) => {
		scrollerRef.current = fn;
		return () => {
			if (scrollerRef.current === fn) {
				scrollerRef.current = null;
			}
		};
	}, []);

	const scrollToEvidence = useCallback<ScrollToEvidenceFn>((evidenceId) => {
		scrollerRef.current?.(evidenceId);
	}, []);

	const value = useMemo(
		() => ({
			hoveredEvidenceId,
			setHoveredEvidenceId,
			scrollToEvidence,
			registerScrollToEvidence,
		}),
		[hoveredEvidenceId, scrollToEvidence, registerScrollToEvidence]
	);

	return (
		<EvidenceContext.Provider value={value}>
			{children}
		</EvidenceContext.Provider>
	);
}

export function useEvidence() {
	const context = useContext(EvidenceContext);
	if (context === undefined) {
		throw new Error("useEvidence must be used within an EvidenceProvider");
	}
	return context;
}

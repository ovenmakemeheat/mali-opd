"use client";

import { useEffect, useRef } from "react";
import { subscribeVadLevel, type VadState } from "@/lib/vad";
import { useConsultationStore } from "@/store/consultation";

const BAR_SCALES = [0.35, 0.6, 1.0, 0.85, 0.5];
const BAR_COUNT = BAR_SCALES.length;

function stateColor(state: VadState): string {
	if (state === "speech") {
		return "bg-primary";
	}
	if (state === "processing") {
		return "bg-yellow-500";
	}
	return "bg-muted-foreground/40";
}

export function vadStateLabelKey(state: VadState) {
	if (state === "speech") {
		return "vadSpeech" as const;
	}
	if (state === "processing") {
		return "vadProcessing" as const;
	}
	return "vadListening" as const;
}

export function VadVisualizer({ compact = false }: { compact?: boolean }) {
	const vadState = useConsultationStore((s) => s.vadState);
	const barsRef = useRef<(HTMLSpanElement | null)[]>([]);
	const targetRef = useRef(0);
	const currentRef = useRef(0);
	const stateRef = useRef<VadState>(vadState);

	useEffect(() => {
		stateRef.current = vadState;
	}, [vadState]);

	useEffect(() => {
		const unsubscribe = subscribeVadLevel((level) => {
			targetRef.current = level;
		});

		let raf = 0;
		const tick = () => {
			const target = targetRef.current;
			const state = stateRef.current;
			const boost =
				state === "speech" ? 2.2 : state === "listening" ? 1.1 : 0.5;
			const speed = state === "processing" ? 0.12 : 0.4;

			currentRef.current += (target - currentRef.current) * speed;

			const level = currentRef.current;
			for (let i = 0; i < BAR_COUNT; i++) {
				const node = barsRef.current[i];
				if (!node) {
					continue;
				}
				const base = state === "processing" ? 0.18 : 0.08;
				const h = Math.max(
					base,
					Math.min(1, level * BAR_SCALES[i] * boost + base)
				);
				node.style.transform = `scaleY(${h})`;
			}

			targetRef.current *= 0.92;
			raf = requestAnimationFrame(tick);
		};
		raf = requestAnimationFrame(tick);

		return () => {
			cancelAnimationFrame(raf);
			unsubscribe();
		};
	}, []);

	if (compact) {
		return (
			<div className="flex h-3.5 items-end gap-[2px]">
				{Array.from({ length: BAR_COUNT }, (_, i) => `b-${i}`).map((k, i) => (
					<span
						className={`w-[2px] origin-bottom rounded-full transition-colors ${stateColor(
							vadState
						)}`}
						key={k}
						ref={(node) => {
							barsRef.current[i] = node;
						}}
						style={{ height: "100%", transform: "scaleY(0.1)" }}
					/>
				))}
			</div>
		);
	}

	return (
		<div className="flex h-10 items-end justify-center gap-1 py-6">
			{Array.from({ length: BAR_COUNT }, (_, i) => `B-${i}`).map((k, i) => (
				<span
					className={`w-1.5 origin-bottom rounded-full transition-colors ${stateColor(
						vadState
					)}`}
					key={k}
					ref={(node) => {
						barsRef.current[i] = node;
					}}
					style={{ height: "100%", transform: "scaleY(0.1)" }}
				/>
			))}
		</div>
	);
}

#!/usr/bin/env bun

interface OutboxEvent {
	createdAt: string;
	eventId: string;
	eventType: "consultation.note_saved";
	payload: {
		noteCount: number;
		populatedNoteCount: number;
	};
}

interface DailyRollup {
	eventDay: string;
	totalNoteCount: number;
	uniqueEventCount: number;
}

const EVENT_COUNT = 5_000;

function generateSyntheticBatch(count: number): OutboxEvent[] {
	const events: OutboxEvent[] = [];
	const baseTime = Date.parse("2026-12-25T00:00:00.000Z");
	for (let i = 0; i < count; i += 1) {
		const dayOffset = i % 5;
		const createdAt = new Date(baseTime + dayOffset * 86_400_000).toISOString();
		const noteCount = (i % 3) + 1;
		events.push({
			createdAt,
			eventId: `evt-synthetic-${String(i).padStart(6, "0")}`,
			eventType: "consultation.note_saved",
			payload: { noteCount, populatedNoteCount: noteCount },
		});
	}
	return events;
}

function ingestWithDeduplication(
	store: Map<string, OutboxEvent>,
	batch: OutboxEvent[]
): number {
	let inserted = 0;
	for (const event of batch) {
		if (!store.has(event.eventId)) {
			store.set(event.eventId, event);
			inserted += 1;
		}
	}
	return inserted;
}

function computeDailyRollups(store: Map<string, OutboxEvent>): DailyRollup[] {
	const byDay = new Map<string, DailyRollup>();
	for (const event of store.values()) {
		const eventDay = event.createdAt.slice(0, 10);
		const existing = byDay.get(eventDay);
		if (existing) {
			existing.uniqueEventCount += 1;
			existing.totalNoteCount += event.payload.noteCount;
		} else {
			byDay.set(eventDay, {
				eventDay,
				uniqueEventCount: 1,
				totalNoteCount: event.payload.noteCount,
			});
		}
	}
	return [...byDay.values()].sort((a, b) =>
		a.eventDay.localeCompare(b.eventDay)
	);
}

const store = new Map<string, OutboxEvent>();
const batch = generateSyntheticBatch(EVENT_COUNT);

const t0 = performance.now();
const firstInserted = ingestWithDeduplication(store, batch);
const firstRollups = computeDailyRollups(store);
const backfillMs = performance.now() - t0;

const replayInserted = ingestWithDeduplication(store, batch);
const replayRollups = computeDailyRollups(store);

if (firstInserted !== EVENT_COUNT) {
	throw new Error(`Expected ${EVENT_COUNT} inserted, got ${firstInserted}`);
}
if (replayInserted !== 0) {
	throw new Error(`Expected 0 inserted on replay, got ${replayInserted}`);
}
if (JSON.stringify(firstRollups) !== JSON.stringify(replayRollups)) {
	throw new Error("Replay totals diverged from initial backfill totals");
}

process.stdout.write(
	`${JSON.stringify(
		{
			status: "ok",
			eventVolume: EVENT_COUNT,
			firstInserted,
			replayInserted,
			backfillMs: Number(backfillMs.toFixed(2)),
			dailyRollups: replayRollups,
		},
		null,
		2
	)}\n`
);

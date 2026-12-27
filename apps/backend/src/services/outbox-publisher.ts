import "dotenv/config";
import prisma from "@mali-opd/db";

const TOPIC = process.env.ANALYTICS_KAFKA_TOPIC ?? "mali.analytics.v1";
const REST_URL = process.env.KAFKA_REST_URL;

type OutboxRow = {
	attempts: number;
	createdAt: Date;
	eventType: string;
	id: string;
	payload: unknown;
	schemaVersion: number;
};

function isAllowedPayload(
	value: unknown
): value is { noteCount: number; populatedNoteCount: number } {
	if (!value || typeof value !== "object" || Array.isArray(value)) {
		return false;
	}
	const payload = value as Record<string, unknown>;
	return (
		Object.keys(payload).length === 2 &&
		typeof payload.noteCount === "number" &&
		typeof payload.populatedNoteCount === "number" &&
		Number.isInteger(payload.noteCount) &&
		Number.isInteger(payload.populatedNoteCount) &&
		payload.noteCount >= 0 &&
		payload.populatedNoteCount >= 0 &&
		payload.populatedNoteCount <= payload.noteCount
	);
}

export function publishOutboxBatch(batchSize = 10): Promise<number> {
	if (!REST_URL) {
		throw new Error("KAFKA_REST_URL is required to publish analytics events");
	}

	return prisma.$transaction(async (tx) => {
		const events = await tx.$queryRaw<OutboxRow[]>`
			SELECT "id", "eventType", "schemaVersion", "payload", "attempts", "createdAt"
			FROM "analytics_outbox_event"
			WHERE "publishedAt" IS NULL AND "attempts" < 20
			ORDER BY "createdAt" ASC
			LIMIT ${batchSize}
			FOR UPDATE SKIP LOCKED
		`;

		let published = 0;
		for (const event of events) {
			if (
				event.eventType !== "consultation.note_saved" ||
				event.schemaVersion !== 1 ||
				!isAllowedPayload(event.payload)
			) {
				await tx.analyticsOutboxEvent.update({
					where: { id: event.id },
					data: {
						attempts: { increment: 1 },
						lastErrorCode: "schema_validation_failed",
					},
				});
				continue;
			}
			try {
				const response = await fetch(
					`${REST_URL.replace(/\/$/, "")}/topics/${encodeURIComponent(TOPIC)}`,
					{
						method: "POST",
						headers: {
							"Content-Type": "application/vnd.kafka.json.v2+json",
							Accept: "application/vnd.kafka.v2+json",
						},
						body: JSON.stringify({
							records: [
								{
									key: event.id,
									value: {
										eventId: event.id,
										eventType: event.eventType,
										schemaVersion: event.schemaVersion,
										createdAt: event.createdAt.toISOString(),
										payload: event.payload,
									},
								},
							],
						}),
						signal: AbortSignal.timeout(3_000),
					}
				);
				const receipt = response.ok
					? ((await response.json()) as {
							records?: Array<{ error_code?: number | null }>;
							offsets?: Array<{ error_code?: number | null }>;
						})
					: undefined;
				const acknowledgements = receipt?.records ?? receipt?.offsets;
				const brokerRejected = acknowledgements?.some(
					(record) =>
						record.error_code !== undefined &&
						record.error_code !== null &&
						record.error_code !== 0
				);
				if (!response.ok || !acknowledgements?.length || brokerRejected) {
					await tx.analyticsOutboxEvent.update({
						where: { id: event.id },
						data: {
							attempts: { increment: 1 },
							lastErrorCode: response.ok
								? "broker_rejected"
								: `http_${response.status}`,
						},
					});
					continue;
				}
				await tx.analyticsOutboxEvent.update({
					where: { id: event.id },
					data: { publishedAt: new Date(), lastErrorCode: null },
				});
				published++;
			} catch {
				await tx.analyticsOutboxEvent.update({
					where: { id: event.id },
					data: {
						attempts: { increment: 1 },
						lastErrorCode: "transport_error",
					},
				});
			}
		}
		return published;
	});
}

const published = await publishOutboxBatch();
console.log(`Published ${published} allowlisted analytics outbox events.`);
await prisma.$disconnect();

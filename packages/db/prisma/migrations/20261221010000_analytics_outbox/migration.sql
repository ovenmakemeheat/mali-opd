CREATE TABLE "analytics_outbox_event" (
    "id" TEXT NOT NULL,
    "eventType" TEXT NOT NULL,
    "schemaVersion" INTEGER NOT NULL DEFAULT 1,
    "payload" JSONB NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "lastErrorCode" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "publishedAt" TIMESTAMP(3),

    CONSTRAINT "analytics_outbox_event_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "analytics_outbox_event_publishedAt_createdAt_idx"
ON "analytics_outbox_event"("publishedAt", "createdAt");

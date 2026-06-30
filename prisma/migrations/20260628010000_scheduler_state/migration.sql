CREATE TABLE "SchedulerState" (
    "id" TEXT NOT NULL PRIMARY KEY DEFAULT 'default',
    "intervalMinutes" INTEGER NOT NULL DEFAULT 180,
    "paused" BOOLEAN NOT NULL DEFAULT false,
    "lastCycleAt" DATETIME,
    "lastSuccessfulCycleAt" DATETIME,
    "nextCycleAt" DATETIME,
    "lastListingsFetched" INTEGER NOT NULL DEFAULT 0,
    "lastNotificationsSent" INTEGER NOT NULL DEFAULT 0,
    "lastProvidersChecked" INTEGER NOT NULL DEFAULT 0,
    "lastWarningsJson" TEXT NOT NULL DEFAULT '[]',
    "consecutiveFailures" INTEGER NOT NULL DEFAULT 0,
    "updatedAt" DATETIME NOT NULL
);

CREATE TABLE "MonitoringCycle" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "startedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" DATETIME,
    "status" TEXT NOT NULL,
    "providersChecked" INTEGER NOT NULL DEFAULT 0,
    "listingsFetched" INTEGER NOT NULL DEFAULT 0,
    "notificationsSent" INTEGER NOT NULL DEFAULT 0,
    "warningsJson" TEXT NOT NULL DEFAULT '[]',
    "errorMessage" TEXT
);

CREATE INDEX "MonitoringCycle_startedAt_idx" ON "MonitoringCycle"("startedAt");
CREATE INDEX "MonitoringCycle_status_idx" ON "MonitoringCycle"("status");

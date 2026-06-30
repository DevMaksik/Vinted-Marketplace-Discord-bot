-- CreateTable
CREATE TABLE "Brand" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "normalizedName" TEXT NOT NULL,
    "aliasesJson" TEXT NOT NULL DEFAULT '[]',
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

CREATE TABLE "ListingFilter" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "providerKey" TEXT NOT NULL,
    "brandId" TEXT,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "minPriceCents" INTEGER,
    "maxPriceCents" INTEGER,
    "currency" TEXT,
    "sizesJson" TEXT NOT NULL DEFAULT '[]',
    "requiredKeywordsJson" TEXT NOT NULL DEFAULT '[]',
    "excludedKeywordsJson" TEXT NOT NULL DEFAULT '[]',
    "notifyPriceDrops" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "ListingFilter_brandId_fkey" FOREIGN KEY ("brandId") REFERENCES "Brand" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE "StoredListing" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "providerKey" TEXT NOT NULL,
    "externalId" TEXT NOT NULL,
    "canonicalUrl" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "brandName" TEXT,
    "sizeLabel" TEXT,
    "imageUrl" TEXT,
    "priceCents" INTEGER,
    "currency" TEXT,
    "sellerDisplayName" TEXT,
    "sourceCreatedAt" DATETIME,
    "firstSeenAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastSeenAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE "PriceHistoryEntry" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "listingId" TEXT NOT NULL,
    "priceCents" INTEGER,
    "currency" TEXT,
    "recordedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "notified" BOOLEAN NOT NULL DEFAULT false,
    CONSTRAINT "PriceHistoryEntry_listingId_fkey" FOREIGN KEY ("listingId") REFERENCES "StoredListing" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "MatchRecord" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "listingId" TEXT NOT NULL,
    "filterId" TEXT NOT NULL,
    "matchedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "notifiedAt" DATETIME,
    CONSTRAINT "MatchRecord_listingId_fkey" FOREIGN KEY ("listingId") REFERENCES "StoredListing" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "MatchRecord_filterId_fkey" FOREIGN KEY ("filterId") REFERENCES "ListingFilter" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "GuildSettings" (
    "id" TEXT NOT NULL PRIMARY KEY DEFAULT 'default',
    "notificationChannelId" TEXT,
    "adminUserIdsJson" TEXT NOT NULL DEFAULT '[]',
    "adminRoleIdsJson" TEXT NOT NULL DEFAULT '[]',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

CREATE TABLE "AuditLog" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "actorId" TEXT,
    "action" TEXT NOT NULL,
    "details" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE UNIQUE INDEX "Brand_normalizedName_key" ON "Brand"("normalizedName");
CREATE INDEX "ListingFilter_enabled_providerKey_idx" ON "ListingFilter"("enabled", "providerKey");
CREATE INDEX "ListingFilter_brandId_idx" ON "ListingFilter"("brandId");
CREATE UNIQUE INDEX "StoredListing_providerKey_externalId_key" ON "StoredListing"("providerKey", "externalId");
CREATE UNIQUE INDEX "StoredListing_providerKey_canonicalUrl_key" ON "StoredListing"("providerKey", "canonicalUrl");
CREATE INDEX "StoredListing_firstSeenAt_idx" ON "StoredListing"("firstSeenAt");
CREATE INDEX "PriceHistoryEntry_listingId_recordedAt_idx" ON "PriceHistoryEntry"("listingId", "recordedAt");
CREATE UNIQUE INDEX "MatchRecord_listingId_filterId_key" ON "MatchRecord"("listingId", "filterId");
CREATE INDEX "MatchRecord_filterId_idx" ON "MatchRecord"("filterId");
CREATE INDEX "AuditLog_createdAt_idx" ON "AuditLog"("createdAt");

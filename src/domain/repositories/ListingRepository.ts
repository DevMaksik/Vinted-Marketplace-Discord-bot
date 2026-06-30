import type { PriceHistoryEntry, ProviderKey, StoredListing } from "@prisma/client";
import type { ProviderListing } from "../types/provider.js";

export type SaveListingResult = {
  listing: StoredListing;
  isNew: boolean;
  priceChanged: boolean;
  priceDropped: boolean;
};

export interface ListingRepository {
  findExisting(
    providerKey: ProviderKey,
    externalId: string,
    canonicalUrl: string
  ): Promise<StoredListing | null>;
  saveFirstSeen(input: ProviderListing): Promise<SaveListingResult>;
  recordMatch(listingId: string, filterId: string): Promise<boolean>;
  markMatchNotified(listingId: string, filterId: string): Promise<void>;
  recordPrice(
    listingId: string,
    priceCents?: number,
    currency?: string
  ): Promise<PriceHistoryEntry>;
  cleanupOldEntries(retentionDays: number): Promise<number>;
}

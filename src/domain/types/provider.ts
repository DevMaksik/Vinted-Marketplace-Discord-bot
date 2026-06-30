import type { Brand, ListingFilter, ProviderKey } from "@prisma/client";

export type ProviderCapabilities = {
  supportsPolling: boolean;
  supportsWebhooks: boolean;
  supportsPriceUpdates: boolean;
  supportsImages: boolean;
  supportsLocation: boolean;
  supportsHistoricalFetch: boolean;
  requiresAuthentication: boolean;
  officiallySupported: boolean;
};

export type ProviderHealthStatus =
  "healthy" | "degraded" | "disabled" | "unavailable" | "misconfigured";

export type ProviderHealth = {
  status: ProviderHealthStatus;
  checkedAt: Date;
  message: string;
  details?: Record<string, string | number | boolean | null>;
};

export type ListingFetchContext = {
  providerKey: ProviderKey;
  now: Date;
  limit: number;
  filters?: ListingFilter[];
  brands?: Brand[];
};

export type ProviderListing = {
  providerKey: ProviderKey;
  externalId: string;
  url: string;
  title: string;
  description?: string | undefined;
  brandName?: string | undefined;
  category?: string | undefined;
  sizeLabel?: string | undefined;
  condition?: string | undefined;
  color?: string | undefined;
  location?: string | undefined;
  imageUrl?: string | undefined;
  priceCents?: number | undefined;
  currency?: string | undefined;
  sellerDisplayName?: string | undefined;
  sourceCreatedAt?: Date | undefined;
};

export type ListingFetchResult = {
  listings: ProviderListing[];
  warnings: string[];
  cursor?: string;
};

export interface ListingProvider {
  readonly key: ProviderKey;
  readonly displayName: string;
  getCapabilities(): ProviderCapabilities;
  getHealth(): Promise<ProviderHealth>;
  fetchListings(context: ListingFetchContext): Promise<ListingFetchResult>;
}

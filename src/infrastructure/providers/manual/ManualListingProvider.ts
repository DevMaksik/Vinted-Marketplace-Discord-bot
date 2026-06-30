import type { ProviderKey } from "@prisma/client";
import type {
  ListingFetchContext,
  ListingFetchResult,
  ListingProvider,
  ProviderCapabilities,
  ProviderHealth,
  ProviderListing
} from "../../../domain/types/provider.js";

export class ManualListingProvider implements ListingProvider {
  public readonly key: ProviderKey = "manual";
  public readonly displayName = "Import reczny";
  private readonly queue: ProviderListing[] = [];

  public constructor(private readonly enabled: boolean) {}

  public addListing(listing: Omit<ProviderListing, "providerKey">): void {
    this.queue.push({ ...listing, providerKey: this.key });
  }

  public getCapabilities(): ProviderCapabilities {
    return {
      supportsPolling: true,
      supportsWebhooks: false,
      supportsPriceUpdates: true,
      supportsImages: true,
      supportsLocation: false,
      supportsHistoricalFetch: false,
      requiresAuthentication: false,
      officiallySupported: true
    };
  }

  public async getHealth(): Promise<ProviderHealth> {
    return {
      status: this.enabled ? "healthy" : "disabled",
      checkedAt: new Date(),
      message: this.enabled
        ? "Provider reczny jest aktywny i przyjmuje dane podane przez administratora."
        : "Provider reczny jest wylaczony."
    };
  }

  public async fetchListings(_context: ListingFetchContext): Promise<ListingFetchResult> {
    if (!this.enabled) {
      return { listings: [], warnings: ["ManualListingProvider jest wylaczony."] };
    }
    const listings = this.queue.splice(0, this.queue.length);
    return { listings, warnings: [] };
  }
}

import type { ProviderKey } from "@prisma/client";
import type {
  ListingFetchContext,
  ListingFetchResult,
  ProviderListing,
  ListingProvider,
  ProviderCapabilities,
  ProviderHealth
} from "../../../domain/types/provider.js";
import { canonicalizeUrl, isSafeHttpUrl } from "../../../shared/utils/url.js";

type FacebookMarketplaceProviderOptions = {
  enabled: boolean;
  apiBaseUrl?: string | undefined;
  defaultCity: string;
  defaultQuery: string;
  defaultMaxPrice: number;
  timeoutMs: number;
  maxRetries: number;
};

type FacebookMarketplaceApiItem = {
  id?: string | number;
  name?: string;
  title?: string;
  price?: string | number;
  currency?: string;
  location?: string;
  image?: string;
  imageUrl?: string;
  link?: string;
  post_url?: string;
  url?: string;
  description?: string;
};

export class FacebookMarketplaceProvider implements ListingProvider {
  public readonly key: ProviderKey = "facebook_marketplace";
  public readonly displayName = "Facebook Marketplace";

  public constructor(private readonly options: FacebookMarketplaceProviderOptions) {}

  public getCapabilities(): ProviderCapabilities {
    return {
      supportsPolling: true,
      supportsWebhooks: false,
      supportsPriceUpdates: true,
      supportsImages: true,
      supportsLocation: true,
      supportsHistoricalFetch: false,
      requiresAuthentication: true,
      officiallySupported: false
    };
  }

  public async getHealth(): Promise<ProviderHealth> {
    if (!this.options.enabled) {
      return {
        status: "disabled",
        checkedAt: new Date(),
        message: "FacebookMarketplaceProvider jest wylaczony w konfiguracji."
      };
    }

    if (!this.options.apiBaseUrl) {
      return {
        status: "misconfigured",
        checkedAt: new Date(),
        message:
          "Brakuje FACEBOOK_MARKETPLACE_API_BASE_URL. Uruchom dostarczony serwis FastAPI/Playwright i ustaw jego URL w .env."
      };
    }

    return {
      status: "healthy",
      checkedAt: new Date(),
      message:
        "FacebookMarketplaceProvider jest skonfigurowany jako adapter HTTP do serwisu FastAPI.",
      details: {
        apiBaseUrl: this.options.apiBaseUrl,
        defaultCity: this.options.defaultCity,
        defaultQuery: this.options.defaultQuery,
        timeoutMs: this.options.timeoutMs,
        maxRetries: this.options.maxRetries
      }
    };
  }

  public async fetchListings(context: ListingFetchContext): Promise<ListingFetchResult> {
    if (!this.options.enabled) {
      return { listings: [], warnings: ["FacebookMarketplaceProvider jest wylaczony."] };
    }
    if (!this.options.apiBaseUrl) {
      return {
        listings: [],
        warnings: ["Brakuje FACEBOOK_MARKETPLACE_API_BASE_URL dla FacebookMarketplaceProvider."]
      };
    }

    const url = new URL("/crawl_facebook_marketplace", this.options.apiBaseUrl);
    url.searchParams.set("city", this.options.defaultCity);
    url.searchParams.set("query", this.options.defaultQuery);
    url.searchParams.set("max_price", String(this.options.defaultMaxPrice));

    const items = await this.fetchJson(url);
    const listings = items
      .slice(0, context.limit)
      .flatMap((item) => this.mapItem(item, context.now));

    return {
      listings,
      warnings: []
    };
  }

  private async fetchJson(url: URL): Promise<FacebookMarketplaceApiItem[]> {
    let lastError: Error | undefined;
    for (let attempt = 0; attempt <= this.options.maxRetries; attempt += 1) {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), this.options.timeoutMs);
      try {
        const response = await fetch(url, {
          signal: controller.signal,
          headers: {
            accept: "application/json",
            "user-agent": "Fashion Monitor Bot by DevMaks (https://devmaks.pl)"
          }
        });
        if (!response.ok) {
          throw new Error(`Facebook Marketplace API HTTP ${response.status}`);
        }
        const payload: unknown = await response.json();
        return Array.isArray(payload) ? payload.filter((item) => this.isApiItem(item)) : [];
      } catch (error) {
        lastError =
          error instanceof Error ? error : new Error("Nieznany blad Facebook Marketplace API.");
        if (attempt === this.options.maxRetries) break;
      } finally {
        clearTimeout(timeout);
      }
    }
    throw lastError ?? new Error("Nie udalo sie pobrac ofert Facebook Marketplace.");
  }

  private mapItem(item: FacebookMarketplaceApiItem, now: Date): ProviderListing[] {
    const title = item.title ?? item.name;
    const url = this.resolveListingUrl(item.url ?? item.link ?? item.post_url);
    if (!title || !url) {
      return [];
    }

    return [
      {
        providerKey: this.key,
        externalId: item.id === undefined ? url : String(item.id),
        url,
        title,
        description: item.description,
        imageUrl: isSafeHttpUrl(item.imageUrl ?? item.image)
          ? (item.imageUrl ?? item.image)
          : undefined,
        priceCents: this.parsePriceCents(item.price),
        currency: item.currency?.toUpperCase() ?? "PLN",
        location: item.location,
        sourceCreatedAt: now
      }
    ];
  }

  private isApiItem(item: unknown): item is FacebookMarketplaceApiItem {
    return item !== null && typeof item === "object";
  }

  private resolveListingUrl(rawUrl: string | undefined): string | undefined {
    if (!rawUrl) return undefined;
    const url = rawUrl.startsWith("http")
      ? rawUrl
      : new URL(rawUrl, "https://www.facebook.com").toString();
    return isSafeHttpUrl(url) ? canonicalizeUrl(url) : undefined;
  }

  private parsePriceCents(value: string | number | undefined): number | undefined {
    if (value === undefined) return undefined;
    const normalized = String(value)
      .replace(",", ".")
      .replace(/[^\d.]/g, "");
    const amount = Number.parseFloat(normalized);
    if (!Number.isFinite(amount) || amount < 0) return undefined;
    return Math.round(amount * 100);
  }
}

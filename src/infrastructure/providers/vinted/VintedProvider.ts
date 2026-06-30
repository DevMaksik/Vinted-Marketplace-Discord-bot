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
import { parseStringArrayJson } from "../../../shared/utils/json.js";

type VintedProviderOptions = {
  enabled: boolean;
  baseUrl: string;
  catalogPath: string;
  locale: string;
  currency: string;
  sessionCookie?: string | undefined;
  resultsPerPage: number;
  maxPages: number;
  timeoutMs: number;
  maxRetries: number;
};

type VintedApiItem = {
  id?: number | string;
  title?: string;
  url?: string;
  path?: string;
  brand_title?: string;
  size_title?: string;
  status?: string;
  description?: string;
  price?: {
    amount?: string | number;
    currency_code?: string;
  };
  photo?: {
    url?: string;
  };
  photos?: Array<{
    url?: string;
    is_main?: boolean;
  }>;
  user?: {
    login?: string;
  };
  created_at_ts?: string;
  created_at?: string;
};

type VintedApiResponse = {
  items?: VintedApiItem[];
};

export class VintedProvider implements ListingProvider {
  public readonly key: ProviderKey = "vinted";
  public readonly displayName = "Vinted";

  public constructor(private readonly options: VintedProviderOptions) {}

  public getCapabilities(): ProviderCapabilities {
    return {
      supportsPolling: true,
      supportsWebhooks: false,
      supportsPriceUpdates: true,
      supportsImages: true,
      supportsLocation: false,
      supportsHistoricalFetch: false,
      requiresAuthentication: false,
      officiallySupported: false
    };
  }

  public async getHealth(): Promise<ProviderHealth> {
    if (!this.options.enabled) {
      return {
        status: "disabled",
        checkedAt: new Date(),
        message: "VintedProvider jest wylaczony w konfiguracji."
      };
    }

    return {
      status: "healthy",
      checkedAt: new Date(),
      message: "VintedProvider jest skonfigurowany jako adapter HTTP katalogu Vinted.",
      details: {
        baseUrl: this.options.baseUrl,
        timeoutMs: this.options.timeoutMs,
        maxRetries: this.options.maxRetries
      }
    };
  }

  public async fetchListings(context: ListingFetchContext): Promise<ListingFetchResult> {
    if (!this.options.enabled) {
      return { listings: [], warnings: ["VintedProvider jest wylaczony."] };
    }

    const queries = this.buildSearchQueries(context);
    const listingsByKey = new Map<string, ProviderListing>();
    const warnings: string[] = [];

    for (const query of queries) {
      for (let page = 1; page <= this.options.maxPages; page += 1) {
        if (listingsByKey.size >= context.limit) break;
        const url = this.buildCatalogUrl(query, page, context.limit);
        try {
          const response = await this.fetchJson(url);
          const items = Array.isArray(response.items) ? response.items : [];
          if (items.length === 0) break;
          for (const listing of items.flatMap((item) => this.mapItem(item, context.now))) {
            listingsByKey.set(`${listing.providerKey}:${listing.externalId}`, listing);
            if (listingsByKey.size >= context.limit) break;
          }
        } catch (error) {
          if (page === 1 && this.isUnauthorizedError(error)) {
            const htmlListings = await this.fetchHtmlListings(query, context.now, context.limit);
            for (const listing of htmlListings) {
              listingsByKey.set(`${listing.providerKey}:${listing.externalId}`, listing);
              if (listingsByKey.size >= context.limit) break;
            }
            warnings.push(
              "Vinted API zwrocilo 401, uzyto fallbacku HTML z publicznej strony katalogu."
            );
            break;
          }
          throw error;
        }
      }
    }

    const listings = Array.from(listingsByKey.values()).slice(0, context.limit);
    if (listings.length >= context.limit) {
      warnings.push(`Vinted: osiagnieto limit cyklu ${context.limit} ofert.`);
    }

    return {
      listings,
      warnings
    };
  }

  private buildCatalogUrl(query: string, page: number, limit: number): URL {
    const url = new URL(this.options.catalogPath, this.options.baseUrl);
    url.searchParams.set("page", String(page));
    url.searchParams.set("per_page", String(Math.min(limit, this.options.resultsPerPage, 96)));
    url.searchParams.set("order", "newest_first");
    url.searchParams.set("locale", this.options.locale);
    url.searchParams.set("currency", this.options.currency);
    if (query) {
      url.searchParams.set("search_text", query);
    }
    return url;
  }

  private buildSearchQueries(context: ListingFetchContext): string[] {
    const queries = new Set<string>();
    for (const filter of context.filters ?? []) {
      const keywords = parseStringArrayJson(filter.requiredKeywordsJson);
      const brand = filter.brandId
        ? context.brands?.find((item) => item.id === filter.brandId)
        : undefined;
      const query = [brand?.name, ...keywords].filter(Boolean).join(" ").trim();
      if (query) {
        queries.add(query);
      }
    }
    if (queries.size === 0) {
      queries.add("");
    }
    return Array.from(queries);
  }

  private async fetchHtmlListings(
    query: string,
    now: Date,
    limit: number
  ): Promise<ProviderListing[]> {
    const url = new URL("/catalog", this.options.baseUrl);
    if (query) {
      url.searchParams.set("search_text", query);
    }

    const html = await this.fetchText(url, "text/html,application/xhtml+xml");
    const embeddedListings = this.extractEmbeddedListings(html, now, limit, query);
    if (embeddedListings.length > 0) {
      return embeddedListings;
    }

    const listings = new Map<string, ProviderListing>();
    const linkPattern = /href="([^"]*\/items\/([^"?/]+)[^"]*)"/g;

    for (const match of html.matchAll(linkPattern)) {
      const rawUrl = decodeHtmlEntity(match[1] ?? "");
      const idAndSlug = match[2] ?? "";
      const itemUrl = rawUrl.startsWith("http")
        ? rawUrl
        : new URL(rawUrl, this.options.baseUrl).toString();
      if (!isSafeHttpUrl(itemUrl)) continue;

      const externalId = idAndSlug.split("-")[0];
      if (!externalId) continue;

      listings.set(`${this.key}:${externalId}`, {
        providerKey: this.key,
        externalId,
        url: canonicalizeUrl(itemUrl),
        title: this.titleFromItemSlug(idAndSlug),
        description: "Oferta pobrana z publicznej strony katalogu Vinted.",
        brandName: this.brandFromQuery(query),
        currency: this.options.currency,
        sourceCreatedAt: now
      });

      if (listings.size >= limit) break;
    }

    return Array.from(listings.values());
  }

  private extractEmbeddedListings(
    html: string,
    now: Date,
    limit: number,
    query: string
  ): ProviderListing[] {
    const decodedHtml = decodeHtmlEntity(html).replaceAll('\\"', '"').replaceAll("\\/", "/");
    const listings = new Map<string, ProviderListing>();
    const itemPattern =
      /"id":(\d+),"title":"((?:[^"\\]|\\.)*?)","price":\{"amount":"([^"]+)","currency_code":"([A-Z]{3})"\}[\s\S]*?"brand_title":"((?:[^"\\]|\\.)*?)"[\s\S]*?"path":"([^"]+)"[\s\S]*?"photos":\[\{[\s\S]*?"url":"(https:\/\/images[^"]+)"[\s\S]*?"size_title":"((?:[^"\\]|\\.)*?)"[\s\S]*?"status":"((?:[^"\\]|\\.)*?)"/g;

    for (const match of decodedHtml.matchAll(itemPattern)) {
      const externalId = match[1];
      const path = match[6];
      if (!externalId || !path) continue;
      const itemUrl = new URL(path, this.options.baseUrl).toString();
      if (!isSafeHttpUrl(itemUrl)) continue;

      listings.set(`${this.key}:${externalId}`, {
        providerKey: this.key,
        externalId,
        url: canonicalizeUrl(itemUrl),
        title: this.decodeText(match[2] ?? "Oferta Vinted"),
        description: this.decodeText(match[9] ?? "Oferta pobrana z Vinted."),
        brandName: this.decodeText(match[5] ?? this.brandFromQuery(query) ?? ""),
        sizeLabel: this.decodeText(match[8] ?? ""),
        imageUrl: isSafeHttpUrl(match[7]) ? match[7] : undefined,
        priceCents: this.parsePriceCents(match[3]),
        currency: match[4] ?? this.options.currency,
        sourceCreatedAt: now
      });

      if (listings.size >= limit) break;
    }

    return Array.from(listings.values());
  }

  private async fetchJson(url: URL): Promise<VintedApiResponse> {
    let lastError: Error | undefined;
    for (let attempt = 0; attempt <= this.options.maxRetries; attempt += 1) {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), this.options.timeoutMs);
      try {
        const response = await fetch(url, {
          signal: controller.signal,
          headers: this.buildHeaders("application/json")
        });
        if (!response.ok) {
          throw new Error(`Vinted HTTP ${response.status}`);
        }
        return (await response.json()) as VintedApiResponse;
      } catch (error) {
        lastError = error instanceof Error ? error : new Error("Nieznany blad Vinted.");
        if (attempt === this.options.maxRetries) break;
      } finally {
        clearTimeout(timeout);
      }
    }
    throw lastError ?? new Error("Nie udalo sie pobrac ofert Vinted.");
  }

  private async fetchText(url: URL, accept: string): Promise<string> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), this.options.timeoutMs);
    try {
      const response = await fetch(url, {
        signal: controller.signal,
        headers: this.buildHeaders(accept)
      });
      if (!response.ok) {
        throw new Error(`Vinted HTTP ${response.status}`);
      }
      return await response.text();
    } finally {
      clearTimeout(timeout);
    }
  }

  private buildHeaders(accept: string): Record<string, string> {
    const headers: Record<string, string> = {
      accept,
      "accept-language": "pl-PL,pl;q=0.9,en-US;q=0.8,en;q=0.7",
      referer: new URL("/catalog", this.options.baseUrl).toString(),
      "user-agent":
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36"
    };
    if (this.options.sessionCookie) {
      headers.cookie = this.options.sessionCookie;
    }
    return headers;
  }

  private isUnauthorizedError(error: unknown): boolean {
    return error instanceof Error && error.message.includes("Vinted HTTP 401");
  }

  private mapItem(item: VintedApiItem, now: Date): ProviderListing[] {
    const externalId = item.id === undefined ? undefined : String(item.id);
    const itemUrl = this.resolveListingUrl(item);
    if (!externalId || !item.title || !itemUrl) {
      return [];
    }

    return [
      {
        providerKey: this.key,
        externalId,
        url: itemUrl,
        title: item.title,
        description: item.description,
        brandName: item.brand_title,
        sizeLabel: item.size_title,
        imageUrl: this.resolveImageUrl(item),
        priceCents: this.parsePriceCents(item.price?.amount),
        currency: item.price?.currency_code?.toUpperCase() ?? this.options.currency,
        sellerDisplayName: item.user?.login,
        sourceCreatedAt: this.parseDate(item.created_at_ts ?? item.created_at) ?? now
      }
    ];
  }

  private resolveListingUrl(item: VintedApiItem): string | undefined {
    const rawUrl = item.url ?? item.path;
    if (!rawUrl) return undefined;
    const url = rawUrl.startsWith("http")
      ? rawUrl
      : new URL(rawUrl, this.options.baseUrl).toString();
    return isSafeHttpUrl(url) ? canonicalizeUrl(url) : undefined;
  }

  private resolveImageUrl(item: VintedApiItem): string | undefined {
    const mainPhoto = item.photos?.find((photo) => photo.is_main)?.url ?? item.photo?.url;
    return isSafeHttpUrl(mainPhoto) ? mainPhoto : undefined;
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

  private parseDate(value: string | undefined): Date | undefined {
    if (!value) return undefined;
    const timestamp = Number(value);
    const date = Number.isFinite(timestamp) ? new Date(timestamp * 1000) : new Date(value);
    return Number.isNaN(date.getTime()) ? undefined : date;
  }

  private titleFromItemSlug(idAndSlug: string): string {
    const [, ...slugParts] = idAndSlug.split("-");
    const title = slugParts.join(" ").trim();
    return title || "Oferta Vinted";
  }

  private brandFromQuery(query: string): string | undefined {
    const trimmed = query.trim();
    return trimmed.length > 0 ? trimmed : undefined;
  }

  private decodeText(value: string): string {
    return value.replaceAll('\\"', '"').replaceAll("\\n", " ").trim();
  }
}

function decodeHtmlEntity(value: string): string {
  return value
    .replaceAll("&amp;", "&")
    .replaceAll("&quot;", '"')
    .replaceAll("&#x27;", "'")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">");
}

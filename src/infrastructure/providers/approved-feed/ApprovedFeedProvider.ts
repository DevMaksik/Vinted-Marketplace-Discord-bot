import { XMLParser } from "fast-xml-parser";
import type { ProviderKey } from "@prisma/client";
import { z } from "zod";
import type {
  ListingFetchContext,
  ListingFetchResult,
  ListingProvider,
  ProviderCapabilities,
  ProviderHealth,
  ProviderListing
} from "../../../domain/types/provider.js";
import { canonicalizeUrl, isSafeHttpUrl } from "../../../shared/utils/url.js";

const MAX_BODY_BYTES = 1_000_000;

const feedItemSchema = z.object({
  id: z.string().optional(),
  externalId: z.string().optional(),
  url: z.string().url().optional(),
  link: z.string().url().optional(),
  title: z.string().min(1),
  description: z.string().optional(),
  content_text: z.string().optional(),
  content_html: z.string().optional(),
  brandName: z.string().optional(),
  brand: z.string().optional(),
  sizeLabel: z.string().optional(),
  size: z.string().optional(),
  imageUrl: z.string().url().optional(),
  image: z.string().url().optional(),
  priceCents: z.number().int().nonnegative().optional(),
  price: z.union([z.number(), z.string()]).optional(),
  currency: z.string().length(3).optional(),
  date_published: z.string().optional(),
  publishedAt: z.string().optional()
});

type FeedSource = {
  url: string;
};

export class ApprovedFeedProvider implements ListingProvider {
  public readonly key: ProviderKey = "approved_feed";
  public readonly displayName = "Zatwierdzony feed HTTP";
  private readonly parser = new XMLParser({
    ignoreAttributes: false,
    attributeNamePrefix: "@_",
    textNodeName: "#text"
  });

  public constructor(
    private readonly enabled: boolean,
    private readonly sources: FeedSource[],
    private readonly requireHttps: boolean
  ) {}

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
    if (!this.enabled) {
      return {
        status: "disabled",
        checkedAt: new Date(),
        message: "Provider zatwierdzonych feedow jest wylaczony."
      };
    }
    if (this.sources.length === 0) {
      return {
        status: "misconfigured",
        checkedAt: new Date(),
        message:
          "APPROVED_FEED_URLS jest puste. Dodaj URL-e legalnych feedow JSON/RSS/Atom po przecinku.",
        details: { sourceCount: 0 }
      };
    }
    const invalid = this.sources.filter((source) => !this.isAllowedSourceUrl(source.url));
    if (invalid.length > 0) {
      return {
        status: "misconfigured",
        checkedAt: new Date(),
        message: "Co najmniej jeden URL feedu jest nieprawidlowy lub nie spelnia wymogu HTTPS.",
        details: { sourceCount: this.sources.length, invalidCount: invalid.length }
      };
    }
    return {
      status: "healthy",
      checkedAt: new Date(),
      message: `Provider automatycznie odpytuje ${this.sources.length} zatwierdzonych feedow.`,
      details: { sourceCount: this.sources.length }
    };
  }

  public async fetchListings(context: ListingFetchContext): Promise<ListingFetchResult> {
    if (!this.enabled) {
      return { listings: [], warnings: ["ApprovedFeedProvider jest wylaczony."] };
    }
    const warnings: string[] = [];
    const listings: ProviderListing[] = [];
    for (const source of this.sources) {
      if (!this.isAllowedSourceUrl(source.url)) {
        warnings.push(`Pominieto nieprawidlowy feed: ${source.url}`);
        continue;
      }
      try {
        const response = await fetch(source.url, {
          method: "GET",
          headers: {
            Accept:
              "application/feed+json, application/json, application/rss+xml, application/atom+xml, text/html, text/xml"
          },
          signal: AbortSignal.timeout(20_000)
        });
        if (!response.ok) {
          warnings.push(`Feed ${source.url} zwrocil HTTP ${response.status}.`);
          continue;
        }
        const body = await readLimitedResponse(response);
        listings.push(...this.parseFeed(source.url, body, response.headers.get("content-type")));
      } catch (error) {
        const message = error instanceof Error ? error.message : "Nieznany blad pobierania feedu.";
        warnings.push(`Feed ${source.url}: ${message}`);
      }
    }
    return {
      listings: listings.slice(0, context.limit),
      warnings
    };
  }

  private parseFeed(
    sourceUrl: string,
    body: string,
    contentType: string | null
  ): ProviderListing[] {
    const looksJson =
      contentType?.includes("json") ||
      body.trimStart().startsWith("{") ||
      body.trimStart().startsWith("[");
    if (looksJson) {
      return this.parseJsonFeed(sourceUrl, body);
    }
    if (looksHtml(body, contentType)) {
      return this.parseHtmlPage(sourceUrl, body);
    }
    return this.parseXmlFeed(sourceUrl, body);
  }

  private parseJsonFeed(sourceUrl: string, body: string): ProviderListing[] {
    const parsed: unknown = JSON.parse(body);
    const items = Array.isArray(parsed)
      ? parsed
      : isRecord(parsed) && Array.isArray(parsed.items)
        ? parsed.items
        : isRecord(parsed) && Array.isArray(parsed.listings)
          ? parsed.listings
          : [];

    return items.flatMap((item, index) => this.mapJsonItem(sourceUrl, item, index));
  }

  private parseXmlFeed(sourceUrl: string, body: string): ProviderListing[] {
    const parsed = this.parser.parse(body) as unknown;
    const items = extractXmlItems(parsed);
    return items.flatMap((item, index) => this.mapXmlItem(sourceUrl, item, index));
  }

  private parseHtmlPage(sourceUrl: string, body: string): ProviderListing[] {
    const pageTitle = stripHtml(matchFirst(body, /<title[^>]*>([\s\S]*?)<\/title>/i));
    const listings: ProviderListing[] = [];
    const anchors = body.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi);
    let index = 0;

    for (const anchor of anchors) {
      const fullMatch = anchor[0];
      const attrs = anchor[1] ?? "";
      const href = extractAttribute(attrs, "href");
      const url = resolveSourceUrl(sourceUrl, href);
      if (!url || !isSafeHttpUrl(url)) {
        continue;
      }

      const anchorText = stripHtml(anchor[2]);
      const nearbyHtml = pickNearbyHtml(body, anchor.index ?? 0, fullMatch.length);
      const nearbyText = stripHtml(nearbyHtml);
      const title = normalizeListingTitle(anchorText ?? nearbyText ?? pageTitle);
      if (!title || isLowValueLink(title, url, sourceUrl)) {
        continue;
      }

      const priceText = nearbyText ?? title;
      const priceCents = parsePriceToCents(priceText);
      const imageUrl = resolveSourceUrl(sourceUrl, extractNearbyImageUrl(nearbyHtml));
      const listing: ProviderListing = {
        providerKey: this.key,
        externalId: canonicalizeUrl(url),
        url,
        title,
        currency: parseCurrency(priceText) ?? "PLN",
        sourceCreatedAt: new Date(Date.now() - index)
      };
      if (nearbyText) listing.description = nearbyText.slice(0, 600);
      if (imageUrl && isSafeHttpUrl(imageUrl)) listing.imageUrl = imageUrl;
      if (priceCents !== undefined) listing.priceCents = priceCents;
      const sizeLabel = detectSize(nearbyText ?? title);
      if (sizeLabel) listing.sizeLabel = sizeLabel;
      listings.push(listing);
      index += 1;
    }

    return deduplicateByCanonicalUrl(listings).slice(0, 100);
  }

  private mapJsonItem(sourceUrl: string, item: unknown, index: number): ProviderListing[] {
    const result = feedItemSchema.safeParse(item);
    if (!result.success) {
      return [];
    }
    const url = result.data.url ?? result.data.link;
    if (!url || !isSafeHttpUrl(url)) {
      return [];
    }
    const price = parsePriceToCents(result.data.priceCents ?? result.data.price);
    const listing: ProviderListing = {
      providerKey: this.key,
      externalId: result.data.externalId ?? result.data.id ?? canonicalizeUrl(url),
      url,
      title: result.data.title,
      currency: result.data.currency?.toUpperCase() ?? "PLN",
      sourceCreatedAt:
        parseDate(result.data.publishedAt ?? result.data.date_published) ??
        new Date(Date.now() - index)
    };
    const description = stripHtml(
      result.data.description ?? result.data.content_text ?? result.data.content_html
    );
    const brandName = result.data.brandName ?? result.data.brand;
    const sizeLabel = result.data.sizeLabel ?? result.data.size;
    const imageUrl = result.data.imageUrl ?? result.data.image;
    if (description) listing.description = description;
    if (brandName) listing.brandName = brandName;
    if (sizeLabel) listing.sizeLabel = sizeLabel;
    if (imageUrl) listing.imageUrl = imageUrl;
    if (price !== undefined) listing.priceCents = price;
    return [listing];
  }

  private mapXmlItem(
    sourceUrl: string,
    item: Record<string, unknown>,
    index: number
  ): ProviderListing[] {
    const title = textValue(item.title);
    const link = xmlLinkValue(item);
    if (!title || !link || !isSafeHttpUrl(link)) {
      return [];
    }
    const description =
      textValue(item.description) ?? textValue(item.summary) ?? textValue(item.content);
    const imageUrl = xmlImageValue(item);
    const priceCents = parsePriceToCents(textValue(item.price) ?? textValue(item["g:price"]));
    const listing: ProviderListing = {
      providerKey: this.key,
      externalId: textValue(item.guid) ?? textValue(item.id) ?? canonicalizeUrl(link),
      url: link,
      title,
      currency: parseCurrency(textValue(item.price) ?? textValue(item["g:price"])) ?? "PLN",
      sourceCreatedAt:
        parseDate(
          textValue(item.pubDate) ?? textValue(item.updated) ?? textValue(item.published)
        ) ?? new Date(Date.now() - index)
    };
    const cleanedDescription = stripHtml(description);
    const brandName = textValue(item.brand) ?? textValue(item["g:brand"]);
    const sizeLabel = textValue(item.size) ?? textValue(item["g:size"]);
    if (cleanedDescription) listing.description = cleanedDescription;
    if (brandName) listing.brandName = brandName;
    if (sizeLabel) listing.sizeLabel = sizeLabel;
    if (imageUrl) listing.imageUrl = imageUrl;
    if (priceCents !== undefined) listing.priceCents = priceCents;
    return [listing];
  }

  private isAllowedSourceUrl(rawUrl: string): boolean {
    if (!isSafeHttpUrl(rawUrl)) {
      return false;
    }
    const url = new URL(rawUrl);
    return !this.requireHttps || url.protocol === "https:";
  }
}

export function parseApprovedFeedSources(rawUrls: readonly string[]): FeedSource[] {
  return rawUrls.map((url) => ({ url })).filter((source) => source.url.length > 0);
}

async function readLimitedResponse(response: Response): Promise<string> {
  const buffer = await response.arrayBuffer();
  if (buffer.byteLength > MAX_BODY_BYTES) {
    throw new Error("Feed przekroczyl maksymalny rozmiar 1 MB.");
  }
  return new TextDecoder("utf-8", { fatal: false }).decode(buffer);
}

function extractXmlItems(parsed: unknown): Record<string, unknown>[] {
  if (!isRecord(parsed)) return [];
  const rssItems = getNested(parsed, ["rss", "channel", "item"]);
  const atomItems = getNested(parsed, ["feed", "entry"]);
  const items = rssItems ?? atomItems;
  if (Array.isArray(items)) return items.filter(isRecord);
  if (isRecord(items)) return [items];
  return [];
}

function getNested(value: unknown, path: readonly string[]): unknown {
  let current: unknown = value;
  for (const key of path) {
    if (!isRecord(current)) return undefined;
    current = current[key];
  }
  return current;
}

function xmlLinkValue(item: Record<string, unknown>): string | undefined {
  const link = item.link;
  if (typeof link === "string") return link;
  if (isRecord(link)) {
    const href = link["@_href"];
    if (typeof href === "string") return href;
    return textValue(link);
  }
  if (Array.isArray(link)) {
    for (const entry of link) {
      if (isRecord(entry) && typeof entry["@_href"] === "string") {
        return entry["@_href"];
      }
    }
  }
  return undefined;
}

function xmlImageValue(item: Record<string, unknown>): string | undefined {
  const candidates = [
    textValue(item.image),
    textValue(item.enclosure),
    textValue(item["media:thumbnail"]),
    textValue(item["media:content"]),
    textValue(item["g:image_link"])
  ];
  for (const candidate of candidates) {
    if (candidate && isSafeHttpUrl(candidate)) return candidate;
  }
  const enclosure = item.enclosure;
  if (
    isRecord(enclosure) &&
    typeof enclosure["@_url"] === "string" &&
    isSafeHttpUrl(enclosure["@_url"])
  ) {
    return enclosure["@_url"];
  }
  return undefined;
}

function textValue(value: unknown): string | undefined {
  if (typeof value === "string" || typeof value === "number") return String(value).trim();
  if (isRecord(value)) {
    const text = value["#text"];
    if (typeof text === "string" || typeof text === "number") return String(text).trim();
    const url = value["@_url"];
    if (typeof url === "string") return url;
  }
  return undefined;
}

function parsePriceToCents(value: unknown): number | undefined {
  if (typeof value === "number" && Number.isFinite(value)) {
    return Math.round(value > 10_000 ? value : value * 100);
  }
  if (typeof value !== "string") return undefined;
  const normalized = value.replace(/\s/g, "").replace(",", ".");
  const match = normalized.match(/(\d+(?:\.\d{1,2})?)/);
  if (!match?.[1]) return undefined;
  return Math.round(Number(match[1]) * 100);
}

function parseCurrency(value: string | undefined): string | undefined {
  if (!value) return undefined;
  const upper = value.toUpperCase();
  const match = upper.match(/\b(PLN|EUR|USD|GBP|CZK|SEK|DKK|NOK)\b/);
  return match?.[1];
}

function parseDate(value: string | undefined): Date | undefined {
  if (!value) return undefined;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date;
}

function stripHtml(value: string | undefined): string | undefined {
  return value
    ?.replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function looksHtml(body: string, contentType: string | null): boolean {
  const normalized = body.trimStart().toLowerCase();
  return (
    contentType?.includes("html") === true ||
    normalized.startsWith("<!doctype html") ||
    normalized.startsWith("<html") ||
    normalized.includes("<body")
  );
}

function matchFirst(body: string, pattern: RegExp): string | undefined {
  const match = body.match(pattern);
  return match?.[1];
}

function extractAttribute(attrs: string, name: string): string | undefined {
  const pattern = new RegExp(`${name}\\s*=\\s*("([^"]*)"|'([^']*)'|([^\\s>]+))`, "i");
  const match = attrs.match(pattern);
  return match?.[2] ?? match?.[3] ?? match?.[4];
}

function resolveSourceUrl(sourceUrl: string, rawUrl: string | undefined): string | undefined {
  if (!rawUrl || rawUrl.startsWith("#") || rawUrl.toLowerCase().startsWith("javascript:")) {
    return undefined;
  }
  try {
    return new URL(rawUrl, sourceUrl).toString();
  } catch {
    return undefined;
  }
}

function pickNearbyHtml(body: string, index: number, length: number): string {
  const start = Math.max(0, index - 500);
  const end = Math.min(body.length, index + length + 700);
  return body.slice(start, end);
}

function normalizeListingTitle(value: string | undefined): string | undefined {
  const title = value?.replace(/\s+/g, " ").trim();
  if (!title || title.length < 3) return undefined;
  return title.slice(0, 180);
}

function isLowValueLink(title: string, url: string, sourceUrl: string): boolean {
  const normalizedTitle = title.toLowerCase();
  const lowValueTitles = new Set([
    "logowanie",
    "login",
    "zaloguj",
    "register",
    "rejestracja",
    "privacy",
    "polityka prywatnosci",
    "regulamin",
    "next",
    "prev",
    "dalej",
    "wstecz"
  ]);
  if (lowValueTitles.has(normalizedTitle)) return true;
  const parsed = new URL(url);
  const source = new URL(sourceUrl);
  return parsed.origin === source.origin && parsed.pathname === source.pathname;
}

function extractNearbyImageUrl(html: string): string | undefined {
  const imgMatch = html.match(/<img\b([^>]*)>/i);
  if (!imgMatch?.[1]) return undefined;
  return extractAttribute(imgMatch[1], "src") ?? extractAttribute(imgMatch[1], "data-src");
}

function detectSize(content: string): string | undefined {
  const match = content.match(/\b(XXS|XS|S|M|L|XL|XXL|XXXL|[0-9]{2}(?:\.[0-9])?)\b/i);
  return match?.[1]?.toUpperCase();
}

function deduplicateByCanonicalUrl(listings: ProviderListing[]): ProviderListing[] {
  const seen = new Set<string>();
  const unique: ProviderListing[] = [];
  for (const listing of listings) {
    const key = canonicalizeUrl(listing.url);
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(listing);
  }
  return unique;
}

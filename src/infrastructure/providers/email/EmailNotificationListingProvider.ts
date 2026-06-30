import { createHash } from "node:crypto";
import { ImapFlow } from "imapflow";
import { simpleParser } from "mailparser";
import type { ProviderKey } from "@prisma/client";
import type {
  ListingFetchContext,
  ListingFetchResult,
  ListingProvider,
  ProviderCapabilities,
  ProviderHealth,
  ProviderListing
} from "../../../domain/types/provider.js";
import { canonicalizeUrl, isSafeHttpUrl } from "../../../shared/utils/url.js";

export type EmailProviderConfig = {
  enabled: boolean;
  host?: string | undefined;
  port: number;
  secure: boolean;
  user?: string | undefined;
  appPassword?: string | undefined;
  mailbox: string;
  approvedSenders: string[];
  markSeen: boolean;
  maxMessages: number;
};

type ParsedEmailListing = {
  externalId: string;
  url: string;
  title: string;
  description?: string;
  priceCents?: number;
  currency?: string;
  brandName?: string;
  sizeLabel?: string;
  sourceCreatedAt?: Date;
};

export class EmailNotificationListingProvider implements ListingProvider {
  public readonly key: ProviderKey = "email_notifications";
  public readonly displayName = "Powiadomienia e-mail";

  public constructor(private readonly config: EmailProviderConfig) {}

  public getCapabilities(): ProviderCapabilities {
    return {
      supportsPolling: true,
      supportsWebhooks: false,
      supportsPriceUpdates: true,
      supportsImages: false,
      supportsLocation: false,
      supportsHistoricalFetch: false,
      requiresAuthentication: true,
      officiallySupported: true
    };
  }

  public async getHealth(): Promise<ProviderHealth> {
    if (!this.config.enabled) {
      return {
        status: "disabled",
        checkedAt: new Date(),
        message:
          "Provider e-mail jest wylaczony. Wlacz go przez ENABLE_EMAIL_NOTIFICATION_PROVIDER=true i skonfiguruj IMAP."
      };
    }
    const missing = this.missingConfig();
    if (missing.length > 0) {
      return {
        status: "misconfigured",
        checkedAt: new Date(),
        message: `Provider e-mail wymaga konfiguracji: ${missing.join(", ")}.`,
        details: {
          missingCount: missing.length,
          approvedSendersCount: this.config.approvedSenders.length,
          storesPlainPassword: false
        }
      };
    }
    return {
      status: "healthy",
      checkedAt: new Date(),
      message: `Provider e-mail bedzie sprawdzal skrzynke ${this.config.mailbox} na ${this.config.host}.`,
      details: {
        approvedSendersCount: this.config.approvedSenders.length,
        maxMessages: this.config.maxMessages,
        markSeen: this.config.markSeen
      }
    };
  }

  public async fetchListings(context: ListingFetchContext): Promise<ListingFetchResult> {
    if (!this.config.enabled) {
      return { listings: [], warnings: ["EmailNotificationListingProvider jest wylaczony."] };
    }
    const missing = this.missingConfig();
    if (missing.length > 0) {
      return {
        listings: [],
        warnings: [`Provider e-mail nie ma konfiguracji: ${missing.join(", ")}.`]
      };
    }

    const client = new ImapFlow({
      host: this.config.host ?? "",
      port: this.config.port,
      secure: this.config.secure,
      auth: {
        user: this.config.user ?? "",
        pass: this.config.appPassword ?? ""
      },
      logger: false
    });

    const warnings: string[] = [];
    const listings: ProviderListing[] = [];

    try {
      await client.connect();
      const lock = await client.getMailboxLock(this.config.mailbox);
      try {
        const messages = await client.search({ seen: false });
        if (messages === false) {
          return { listings: [], warnings };
        }
        const newest = messages.slice(-this.config.maxMessages);
        for await (const message of client.fetch(newest, {
          uid: true,
          envelope: true,
          source: true,
          flags: true
        })) {
          const envelope = message.envelope;
          if (!envelope || !message.source) {
            continue;
          }
          const sender = envelope.from?.[0]?.address?.toLowerCase();
          if (!sender || !this.isApprovedSender(sender)) {
            continue;
          }
          const parsed = await simpleParser(message.source);
          const extracted = extractListingsFromEmail({
            uid: message.uid,
            subject: parsed.subject ?? envelope.subject ?? "Powiadomienie o ofercie",
            from: sender,
            text: parsed.text ?? "",
            html: typeof parsed.html === "string" ? parsed.html : "",
            date: parsed.date ?? envelope.date ?? context.now,
            ...(parsed.messageId ? { messageId: parsed.messageId } : {})
          });
          for (const item of extracted) {
            listings.push({
              providerKey: this.key,
              externalId: item.externalId,
              url: item.url,
              title: item.title,
              ...(item.description ? { description: item.description } : {}),
              ...(item.priceCents !== undefined ? { priceCents: item.priceCents } : {}),
              ...(item.currency ? { currency: item.currency } : {}),
              ...(item.brandName ? { brandName: item.brandName } : {}),
              ...(item.sizeLabel ? { sizeLabel: item.sizeLabel } : {}),
              ...(item.sourceCreatedAt ? { sourceCreatedAt: item.sourceCreatedAt } : {})
            });
          }
          if (this.config.markSeen) {
            await client.messageFlagsAdd(message.uid, ["\\Seen"], { uid: true });
          }
        }
      } finally {
        lock.release();
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : "Nieznany blad IMAP.";
      warnings.push(`Provider e-mail: ${message}`);
    } finally {
      await client.logout().catch(() => undefined);
    }

    return { listings: listings.slice(0, context.limit), warnings };
  }

  private missingConfig(): string[] {
    const missing: string[] = [];
    if (!this.config.host) missing.push("EMAIL_IMAP_HOST");
    if (!this.config.user) missing.push("EMAIL_IMAP_USER");
    if (!this.config.appPassword) missing.push("EMAIL_IMAP_APP_PASSWORD");
    if (this.config.approvedSenders.length === 0) missing.push("EMAIL_APPROVED_SENDERS");
    return missing;
  }

  private isApprovedSender(sender: string): boolean {
    return this.config.approvedSenders.some((approved) => {
      const normalized = approved.toLowerCase();
      return sender === normalized || sender.endsWith(`@${normalized}`);
    });
  }
}

export function extractListingsFromEmail(input: {
  uid: number;
  messageId?: string;
  subject: string;
  from: string;
  text: string;
  html: string;
  date: Date;
}): ParsedEmailListing[] {
  const content = stripHtml(`${input.subject}\n${input.text}\n${input.html}`);
  const urls = extractUrls(content).filter((url) => isSafeHttpUrl(url));
  const uniqueUrls = Array.from(new Set(urls.map((url) => canonicalizeUrl(url))));
  return uniqueUrls.map((url, index) => {
    const nearbyText = pickNearbyText(content, url);
    const price = parsePrice(nearbyText ?? content);
    const title = normalizeTitle(nearbyText ?? input.subject);
    const externalSeed = `${input.messageId ?? input.uid}:${url}`;
    const listing: ParsedEmailListing = {
      externalId: createHash("sha256").update(externalSeed).digest("hex").slice(0, 32),
      url,
      title: title || input.subject || `Oferta z e-maila ${index + 1}`,
      description: nearbyText ?? input.subject,
      sourceCreatedAt: input.date
    };
    if (price) {
      listing.priceCents = price.priceCents;
      listing.currency = price.currency;
    }
    const brandName = detectBrand(content);
    const sizeLabel = detectSize(content);
    if (brandName) listing.brandName = brandName;
    if (sizeLabel) listing.sizeLabel = sizeLabel;
    return listing;
  });
}

function extractUrls(content: string): string[] {
  const matches = content.match(/https?:\/\/[^\s<>"')\]]+/gi) ?? [];
  return matches.map((url) => url.replace(/[.,;!?]+$/g, ""));
}

function pickNearbyText(content: string, url: string): string | undefined {
  const index = content.indexOf(url);
  if (index < 0) return undefined;
  const start = Math.max(0, index - 180);
  const end = Math.min(content.length, index + url.length + 180);
  return content.slice(start, end).replace(/\s+/g, " ").trim();
}

function parsePrice(content: string): { priceCents: number; currency: string } | undefined {
  const match = content.match(
    /(\d{1,6}(?:[,.]\d{1,2})?)\s*(PLN|z\u0142|EUR|\u20ac|USD|\$|GBP|\u00a3)/i
  );
  if (!match?.[1] || !match[2]) return undefined;
  const amount = Number(match[1].replace(",", "."));
  if (!Number.isFinite(amount)) return undefined;
  return {
    priceCents: Math.round(amount * 100),
    currency: normalizeCurrency(match[2])
  };
}

function normalizeCurrency(input: string): string {
  const upper = input.toUpperCase();
  if (upper === "Z\u0141") return "PLN";
  if (input === "\u20ac") return "EUR";
  if (input === "$") return "USD";
  if (input === "\u00a3") return "GBP";
  return upper;
}

function normalizeTitle(input: string): string {
  return (
    input
      .split(/\n|https?:\/\//i)[0]
      ?.replace(/\s+/g, " ")
      .trim()
      .slice(0, 180) ?? ""
  );
}

function detectBrand(content: string): string | undefined {
  const brands = ["Ralph Lauren", "Armani", "Tommy Hilfiger", "Hugo Boss"];
  return brands.find((brand) => content.toLowerCase().includes(brand.toLowerCase()));
}

function detectSize(content: string): string | undefined {
  const match = content.match(/\b(XXS|XS|S|M|L|XL|XXL|XXXL|[0-9]{2}(?:\.[0-9])?)\b/i);
  return match?.[1]?.toUpperCase();
}

function stripHtml(input: string): string {
  return input
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();
}

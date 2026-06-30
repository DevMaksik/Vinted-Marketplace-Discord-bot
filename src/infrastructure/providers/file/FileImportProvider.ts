import { readFile } from "node:fs/promises";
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

const fileListingSchema = z.object({
  externalId: z.string().min(1),
  url: z.string().url(),
  title: z.string().min(1),
  description: z.string().optional(),
  brandName: z.string().optional(),
  sizeLabel: z.string().optional(),
  imageUrl: z.string().url().optional(),
  priceCents: z.number().int().nonnegative().optional(),
  currency: z.string().length(3).optional(),
  sourceCreatedAt: z.string().datetime().optional()
});

export class FileImportProvider implements ListingProvider {
  public readonly key: ProviderKey = "file_import";
  public readonly displayName = "Import z pliku JSON";

  public constructor(
    private readonly enabled: boolean,
    private readonly inputPath?: string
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
        message: "Import z pliku jest wylaczony."
      };
    }
    return {
      status: this.inputPath ? "healthy" : "degraded",
      checkedAt: new Date(),
      message: this.inputPath
        ? "Import z pliku JSON jest skonfigurowany."
        : "Import z pliku jest aktywny, ale nie podano FILE_IMPORT_PATH."
    };
  }

  public async fetchListings(_context: ListingFetchContext): Promise<ListingFetchResult> {
    if (!this.enabled || !this.inputPath) {
      return { listings: [], warnings: ["FileImportProvider nie ma aktywnej sciezki importu."] };
    }
    const content = await readFile(this.inputPath, "utf8");
    const parsed: unknown = JSON.parse(content);
    if (!Array.isArray(parsed)) {
      return { listings: [], warnings: ["Plik importu musi zawierac tablice JSON."] };
    }
    const listings: ProviderListing[] = [];
    const warnings: string[] = [];
    parsed.slice(0, 500).forEach((item, index) => {
      const result = fileListingSchema.safeParse(item);
      if (!result.success) {
        warnings.push(
          `Rekord ${index + 1}: ${result.error.issues.map((issue) => issue.message).join(", ")}`
        );
        return;
      }
      const listing: ProviderListing = {
        providerKey: this.key,
        externalId: result.data.externalId,
        url: result.data.url,
        title: result.data.title
      };
      if (result.data.description !== undefined) listing.description = result.data.description;
      if (result.data.brandName !== undefined) listing.brandName = result.data.brandName;
      if (result.data.sizeLabel !== undefined) listing.sizeLabel = result.data.sizeLabel;
      if (result.data.imageUrl !== undefined) listing.imageUrl = result.data.imageUrl;
      if (result.data.priceCents !== undefined) listing.priceCents = result.data.priceCents;
      if (result.data.currency !== undefined) listing.currency = result.data.currency;
      if (result.data.sourceCreatedAt !== undefined)
        listing.sourceCreatedAt = new Date(result.data.sourceCreatedAt);
      listings.push(listing);
    });
    return { listings, warnings };
  }
}

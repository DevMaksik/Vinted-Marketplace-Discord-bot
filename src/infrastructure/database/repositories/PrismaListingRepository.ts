import type { PriceHistoryEntry, PrismaClient, ProviderKey, StoredListing } from "@prisma/client";
import type {
  ListingRepository,
  SaveListingResult
} from "../../../domain/repositories/ListingRepository.js";
import type { ProviderListing } from "../../../domain/types/provider.js";
import { canonicalizeUrl } from "../../../shared/utils/url.js";

export class PrismaListingRepository implements ListingRepository {
  public constructor(private readonly prisma: PrismaClient) {}

  public async findExisting(
    providerKey: ProviderKey,
    externalId: string,
    canonicalUrl: string
  ): Promise<StoredListing | null> {
    return this.prisma.storedListing.findFirst({
      where: {
        providerKey,
        OR: [{ externalId }, { canonicalUrl }]
      }
    });
  }

  public async saveFirstSeen(input: ProviderListing): Promise<SaveListingResult> {
    const canonicalUrl = canonicalizeUrl(input.url);
    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.storedListing.findFirst({
        where: {
          providerKey: input.providerKey,
          OR: [{ externalId: input.externalId }, { canonicalUrl }]
        },
        include: { priceHistory: { orderBy: { recordedAt: "desc" }, take: 1 } }
      });

      if (existing) {
        const lastPrice = existing.priceHistory[0];
        const priceChanged =
          lastPrice?.priceCents !== input.priceCents || lastPrice?.currency !== input.currency;
        const priceDropped =
          typeof lastPrice?.priceCents === "number" &&
          typeof input.priceCents === "number" &&
          input.priceCents < lastPrice.priceCents;
        const updated = await tx.storedListing.update({
          where: { id: existing.id },
          data: {
            title: input.title,
            description: input.description ?? null,
            brandName: input.brandName ?? null,
            sizeLabel: input.sizeLabel ?? null,
            imageUrl: input.imageUrl ?? null,
            priceCents: input.priceCents ?? null,
            currency: input.currency ?? null,
            sellerDisplayName: input.sellerDisplayName ?? null,
            sourceCreatedAt: input.sourceCreatedAt ?? null,
            lastSeenAt: new Date()
          }
        });
        if (priceChanged) {
          await tx.priceHistoryEntry.create({
            data: {
              listingId: existing.id,
              priceCents: input.priceCents ?? null,
              currency: input.currency ?? null
            }
          });
        }
        return { listing: updated, isNew: false, priceChanged, priceDropped };
      }

      const listing = await tx.storedListing.create({
        data: {
          providerKey: input.providerKey,
          externalId: input.externalId,
          canonicalUrl,
          title: input.title,
          description: input.description ?? null,
          brandName: input.brandName ?? null,
          sizeLabel: input.sizeLabel ?? null,
          imageUrl: input.imageUrl ?? null,
          priceCents: input.priceCents ?? null,
          currency: input.currency ?? null,
          sellerDisplayName: input.sellerDisplayName ?? null,
          sourceCreatedAt: input.sourceCreatedAt ?? null
        }
      });
      await tx.priceHistoryEntry.create({
        data: {
          listingId: listing.id,
          priceCents: input.priceCents ?? null,
          currency: input.currency ?? null
        }
      });
      return { listing, isNew: true, priceChanged: false, priceDropped: false };
    });
  }

  public async recordMatch(listingId: string, filterId: string): Promise<boolean> {
    const existing = await this.prisma.matchRecord.findUnique({
      where: { listingId_filterId: { listingId, filterId } },
      select: { id: true, notifiedAt: true }
    });
    if (existing) {
      return existing.notifiedAt === null;
    }
    await this.prisma.matchRecord.create({ data: { listingId, filterId } });
    return true;
  }

  public async markMatchNotified(listingId: string, filterId: string): Promise<void> {
    await this.prisma.matchRecord.update({
      where: { listingId_filterId: { listingId, filterId } },
      data: { notifiedAt: new Date() }
    });
  }

  public async recordPrice(
    listingId: string,
    priceCents?: number,
    currency?: string
  ): Promise<PriceHistoryEntry> {
    return this.prisma.priceHistoryEntry.create({
      data: { listingId, priceCents: priceCents ?? null, currency: currency ?? null }
    });
  }

  public async cleanupOldEntries(retentionDays: number): Promise<number> {
    const cutoff = new Date(Date.now() - retentionDays * 24 * 60 * 60 * 1000);
    const result = await this.prisma.storedListing.deleteMany({
      where: { firstSeenAt: { lt: cutoff } }
    });
    return result.count;
  }
}

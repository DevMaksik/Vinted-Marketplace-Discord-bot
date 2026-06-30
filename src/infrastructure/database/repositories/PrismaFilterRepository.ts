import type { ListingFilter, Prisma, PrismaClient } from "@prisma/client";
import type {
  FilterInput,
  FilterRepository
} from "../../../domain/repositories/FilterRepository.js";
import { stringifyStringArray } from "../../../shared/utils/json.js";

export class PrismaFilterRepository implements FilterRepository {
  public constructor(private readonly prisma: PrismaClient) {}

  public async create(input: FilterInput): Promise<ListingFilter> {
    return this.prisma.listingFilter.create({ data: toCreateData(input) });
  }

  public async update(id: string, input: Partial<FilterInput>): Promise<ListingFilter> {
    return this.prisma.listingFilter.update({ where: { id }, data: toUpdateData(input) });
  }

  public async delete(id: string): Promise<void> {
    await this.prisma.listingFilter.delete({ where: { id } });
  }

  public async findById(id: string): Promise<ListingFilter | null> {
    return this.prisma.listingFilter.findUnique({ where: { id } });
  }

  public async list(): Promise<ListingFilter[]> {
    return this.prisma.listingFilter.findMany({ orderBy: { createdAt: "desc" } });
  }

  public async listEnabled(): Promise<ListingFilter[]> {
    return this.prisma.listingFilter.findMany({
      where: { enabled: true },
      orderBy: { createdAt: "asc" }
    });
  }

  public async setEnabled(id: string, enabled: boolean): Promise<ListingFilter> {
    return this.prisma.listingFilter.update({ where: { id }, data: { enabled } });
  }
}

function toCreateData(input: FilterInput): Prisma.ListingFilterUncheckedCreateInput {
  return {
    name: input.name.trim(),
    providerKey: input.providerKey,
    brandId: input.brandId ?? null,
    enabled: input.enabled ?? true,
    minPriceCents: input.minPriceCents ?? null,
    maxPriceCents: input.maxPriceCents ?? null,
    currency: input.currency ?? null,
    sizesJson: stringifyStringArray(input.sizes ?? []),
    requiredKeywordsJson: stringifyStringArray(input.requiredKeywords ?? []),
    excludedKeywordsJson: stringifyStringArray(input.excludedKeywords ?? []),
    notifyPriceDrops: input.notifyPriceDrops ?? true
  };
}

function toUpdateData(input: Partial<FilterInput>): Prisma.ListingFilterUncheckedUpdateInput {
  const data: Prisma.ListingFilterUncheckedUpdateInput = {};
  if (input.name !== undefined) data.name = input.name.trim();
  if (input.providerKey !== undefined) data.providerKey = input.providerKey;
  if (input.brandId !== undefined) data.brandId = input.brandId;
  if (input.enabled !== undefined) data.enabled = input.enabled;
  if (input.minPriceCents !== undefined) data.minPriceCents = input.minPriceCents;
  if (input.maxPriceCents !== undefined) data.maxPriceCents = input.maxPriceCents;
  if (input.currency !== undefined) data.currency = input.currency;
  if (input.sizes !== undefined) data.sizesJson = stringifyStringArray(input.sizes);
  if (input.requiredKeywords !== undefined)
    data.requiredKeywordsJson = stringifyStringArray(input.requiredKeywords);
  if (input.excludedKeywords !== undefined)
    data.excludedKeywordsJson = stringifyStringArray(input.excludedKeywords);
  if (input.notifyPriceDrops !== undefined) data.notifyPriceDrops = input.notifyPriceDrops;
  return data;
}

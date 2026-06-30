import type { ListingFilter, ProviderKey } from "@prisma/client";

export type FilterInput = {
  name: string;
  providerKey: ProviderKey;
  brandId?: string;
  enabled?: boolean;
  minPriceCents?: number;
  maxPriceCents?: number;
  currency?: string;
  sizes?: string[];
  requiredKeywords?: string[];
  excludedKeywords?: string[];
  notifyPriceDrops?: boolean;
};

export interface FilterRepository {
  create(input: FilterInput): Promise<ListingFilter>;
  update(id: string, input: Partial<FilterInput>): Promise<ListingFilter>;
  delete(id: string): Promise<void>;
  findById(id: string): Promise<ListingFilter | null>;
  list(): Promise<ListingFilter[]>;
  listEnabled(): Promise<ListingFilter[]>;
  setEnabled(id: string, enabled: boolean): Promise<ListingFilter>;
}

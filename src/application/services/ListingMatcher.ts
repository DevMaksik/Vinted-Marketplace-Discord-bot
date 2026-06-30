import type { Brand, ListingFilter } from "@prisma/client";
import type { ProviderListing } from "../../domain/types/provider.js";
import { parseStringArrayJson } from "../../shared/utils/json.js";
import { includesWholeWord, normalizeName } from "../../shared/utils/text.js";

export type MatchContext = {
  brands: Brand[];
};

export class ListingMatcher {
  public matches(filter: ListingFilter, listing: ProviderListing, context: MatchContext): boolean {
    if (!filter.enabled) return false;
    if (filter.providerKey !== listing.providerKey) return false;
    if (!this.matchesBrand(filter, listing, context.brands)) return false;
    if (!this.matchesPrice(filter, listing)) return false;
    if (!this.matchesCurrency(filter, listing)) return false;
    if (!this.matchesSize(filter, listing)) return false;
    if (!this.matchesRequiredKeywords(filter, listing)) return false;
    if (!this.matchesExcludedKeywords(filter, listing)) return false;
    return true;
  }

  private matchesBrand(filter: ListingFilter, listing: ProviderListing, brands: Brand[]): boolean {
    if (!filter.brandId) return true;
    const brand = brands.find((item) => item.id === filter.brandId);
    if (!brand || !brand.enabled) return false;
    const listingBrand = normalizeName(`${listing.brandName ?? ""} ${listing.title}`);
    const names = [brand.name, ...parseStringArrayJson(brand.aliasesJson)].map(normalizeName);
    return names.some((name) => listingBrand.includes(name));
  }

  private matchesPrice(filter: ListingFilter, listing: ProviderListing): boolean {
    if (listing.priceCents === undefined || listing.priceCents < 0) {
      return filter.minPriceCents === null && filter.maxPriceCents === null;
    }
    if (filter.minPriceCents !== null && listing.priceCents < filter.minPriceCents) return false;
    if (filter.maxPriceCents !== null && listing.priceCents > filter.maxPriceCents) return false;
    return true;
  }

  private matchesCurrency(filter: ListingFilter, listing: ProviderListing): boolean {
    if (!filter.currency) return true;
    return listing.currency?.toUpperCase() === filter.currency.toUpperCase();
  }

  private matchesSize(filter: ListingFilter, listing: ProviderListing): boolean {
    const sizes = parseStringArrayJson(filter.sizesJson).map(normalizeName);
    if (sizes.length === 0) return true;
    if (!listing.sizeLabel) return false;
    return sizes.includes(normalizeName(listing.sizeLabel));
  }

  private matchesRequiredKeywords(filter: ListingFilter, listing: ProviderListing): boolean {
    const keywords = parseStringArrayJson(filter.requiredKeywordsJson);
    if (keywords.length === 0) return true;
    const text = `${listing.title} ${listing.description ?? ""}`;
    return keywords.every((keyword) => includesWholeWord(text, keyword));
  }

  private matchesExcludedKeywords(filter: ListingFilter, listing: ProviderListing): boolean {
    const keywords = parseStringArrayJson(filter.excludedKeywordsJson);
    if (keywords.length === 0) return true;
    const text = `${listing.title} ${listing.description ?? ""}`;
    return keywords.every((keyword) => !includesWholeWord(text, keyword));
  }
}

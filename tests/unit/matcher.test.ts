import type { Brand, ListingFilter } from "@prisma/client";
import { describe, expect, it } from "vitest";
import { ListingMatcher } from "../../src/application/services/ListingMatcher.js";

const brand: Brand = {
  id: "brand-1",
  name: "Ralph Lauren",
  normalizedName: "ralph lauren",
  aliasesJson: JSON.stringify(["Polo Ralph Lauren"]),
  enabled: true,
  createdAt: new Date(),
  updatedAt: new Date()
};

function filter(overrides: Partial<ListingFilter> = {}): ListingFilter {
  return {
    id: "filter-1",
    name: "Test",
    providerKey: "mock",
    brandId: "brand-1",
    enabled: true,
    minPriceCents: 10_000,
    maxPriceCents: 20_000,
    currency: "PLN",
    sizesJson: JSON.stringify(["M", "M/L"]),
    requiredKeywordsJson: JSON.stringify(["koszula"]),
    excludedKeywordsJson: JSON.stringify(["uszkodzona"]),
    notifyPriceDrops: true,
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides
  };
}

describe("ListingMatcher", () => {
  const matcher = new ListingMatcher();

  it("dopasowuje aktywna marke, cene graniczna, slowa i rozmiar", () => {
    expect(
      matcher.matches(
        filter({ minPriceCents: 12_900, maxPriceCents: 12_900 }),
        {
          providerKey: "mock",
          externalId: "1",
          url: "https://devmaks.pl/mock/1",
          title: "Ralph Lauren koszula",
          description: "Rozmiar M, stan bardzo dobry",
          brandName: "Ralph Lauren",
          sizeLabel: "M",
          priceCents: 12_900,
          currency: "PLN"
        },
        { brands: [brand] }
      )
    ).toBe(true);
  });

  it("nie dopasowuje nieaktywnej marki", () => {
    expect(
      matcher.matches(
        filter(),
        {
          providerKey: "mock",
          externalId: "1",
          url: "https://devmaks.pl/mock/1",
          title: "Ralph Lauren koszula",
          brandName: "Ralph Lauren",
          sizeLabel: "M",
          priceCents: 12_900,
          currency: "PLN"
        },
        { brands: [{ ...brand, enabled: false }] }
      )
    ).toBe(false);
  });

  it("odrzuca slowa wykluczone i inna walute", () => {
    const listing = {
      providerKey: "mock" as const,
      externalId: "1",
      url: "https://devmaks.pl/mock/1",
      title: "Ralph Lauren koszula uszkodzona",
      brandName: "Ralph Lauren",
      sizeLabel: "M",
      priceCents: 12_900,
      currency: "EUR"
    };
    expect(matcher.matches(filter(), listing, { brands: [brand] })).toBe(false);
  });
});

import type { ProviderKey } from "@prisma/client";
import type {
  ListingFetchContext,
  ListingFetchResult,
  ListingProvider,
  ProviderListing,
  ProviderCapabilities,
  ProviderHealth
} from "../../../domain/types/provider.js";

export class MockListingProvider implements ListingProvider {
  public readonly key: ProviderKey = "mock";
  public readonly displayName = "Mock - dane demonstracyjne";

  public constructor(private readonly enabled: boolean) {}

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
    return {
      status: this.enabled ? "healthy" : "disabled",
      checkedAt: new Date(),
      message: this.enabled
        ? "Provider demonstracyjny jest aktywny. Dane nie sa prawdziwymi ofertami."
        : "Provider demonstracyjny jest wylaczony."
    };
  }

  public async fetchListings(context: ListingFetchContext): Promise<ListingFetchResult> {
    if (!this.enabled) {
      return { listings: [], warnings: ["MockListingProvider jest wylaczony."] };
    }
    const cycle = Math.floor(context.now.getTime() / 300_000);
    const priceShift = cycle % 2 === 0 ? 0 : -1_500;
    const listings: ProviderListing[] = [
      {
        providerKey: this.key,
        externalId: "mock-ralph-shirt-001",
        url: "https://devmaks.pl/mock/oferty/ralph-shirt-001?utm_source=test",
        title: "Ralph Lauren koszula oxford meska",
        description: "Demonstracyjna oferta do testowania filtrow, rozmiar M, stan bardzo dobry.",
        brandName: "Ralph Lauren",
        sizeLabel: "M",
        imageUrl: "https://devmaks.pl/mock/images/ralph-shirt.webp",
        priceCents: 12_900 + priceShift,
        currency: "PLN",
        sourceCreatedAt: new Date(context.now.getTime() - 60_000)
      },
      {
        providerKey: this.key,
        externalId: "mock-hugo-jacket-002",
        url: "https://devmaks.pl/mock/oferty/hugo-jacket-002",
        title: "Hugo Boss marynarka welniana",
        description: "Demonstracyjna oferta testowa, rozmiar L, bez automatycznej akcji zakupu.",
        brandName: "Hugo Boss",
        sizeLabel: "L",
        imageUrl: "https://devmaks.pl/mock/images/hugo-jacket.webp",
        priceCents: 29_900,
        currency: "PLN",
        sourceCreatedAt: new Date(context.now.getTime() - 120_000)
      },
      {
        providerKey: this.key,
        externalId: "mock-armani-shoes-003",
        url: "https://devmaks.pl/mock/oferty/armani-shoes-003",
        title: "Armani sneakersy skorzane",
        description: "Oferta demonstracyjna z rozmiarem 42 i cena poza czescia filtrow.",
        brandName: "Armani",
        sizeLabel: "42",
        priceCents: 45_000,
        currency: "PLN",
        sourceCreatedAt: new Date(context.now.getTime() - 180_000)
      }
    ];
    return { listings: listings.slice(0, context.limit), warnings: [] };
  }
}

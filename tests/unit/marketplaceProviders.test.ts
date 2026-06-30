import { afterEach, describe, expect, it, vi } from "vitest";
import { FacebookMarketplaceProvider } from "../../src/infrastructure/providers/facebook-marketplace/FacebookMarketplaceProvider.js";
import { VintedProvider } from "../../src/infrastructure/providers/vinted/VintedProvider.js";

describe("marketplace providers", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("maps Vinted catalog items to normalized listings", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: true,
        json: async () => ({
          items: [
            {
              id: 123,
              title: "Ralph Lauren bluza",
              url: "https://www.vinted.pl/items/123?utm_source=test",
              brand_title: "Ralph Lauren",
              size_title: "M",
              price: { amount: "249.99", currency_code: "PLN" },
              photo: { url: "https://images.example.test/123.webp" },
              user: { login: "seller" },
              created_at_ts: "1710000000"
            }
          ]
        })
      }))
    );

    const provider = new VintedProvider({
      enabled: true,
      baseUrl: "https://www.vinted.pl",
      catalogPath: "/api/v2/catalog/items",
      locale: "pl",
      currency: "PLN",
      resultsPerPage: 96,
      maxPages: 1,
      timeoutMs: 1000,
      maxRetries: 0
    });

    const result = await provider.fetchListings({
      providerKey: "vinted",
      now: new Date("2026-06-28T12:00:00.000Z"),
      limit: 10
    });

    expect(result.listings).toHaveLength(1);
    expect(result.listings[0]).toMatchObject({
      providerKey: "vinted",
      externalId: "123",
      title: "Ralph Lauren bluza",
      brandName: "Ralph Lauren",
      sizeLabel: "M",
      priceCents: 24999,
      currency: "PLN"
    });
    expect(result.listings[0]?.url).toBe("https://www.vinted.pl/items/123");
  });

  it("maps Facebook Marketplace API items to normalized listings", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: true,
        json: async () => [
          {
            title: "Tommy Hilfiger jacket",
            price: "199 PLN",
            location: "Warsaw",
            image: "https://images.example.test/fb.webp",
            link: "/marketplace/item/abc?fbclid=tracking"
          }
        ]
      }))
    );

    const provider = new FacebookMarketplaceProvider({
      enabled: true,
      apiBaseUrl: "http://127.0.0.1:8000",
      defaultCity: "Warsaw",
      defaultQuery: "ubrania",
      defaultMaxPrice: 1000,
      timeoutMs: 1000,
      maxRetries: 0
    });

    const result = await provider.fetchListings({
      providerKey: "facebook_marketplace",
      now: new Date("2026-06-28T12:00:00.000Z"),
      limit: 10
    });

    expect(result.listings).toHaveLength(1);
    expect(result.listings[0]).toMatchObject({
      providerKey: "facebook_marketplace",
      externalId: "https://www.facebook.com/marketplace/item/abc",
      title: "Tommy Hilfiger jacket",
      location: "Warsaw",
      priceCents: 19900,
      currency: "PLN"
    });
  });

  it("reports Facebook Marketplace as misconfigured without API base URL", async () => {
    const provider = new FacebookMarketplaceProvider({
      enabled: true,
      defaultCity: "Warsaw",
      defaultQuery: "ubrania",
      defaultMaxPrice: 1000,
      timeoutMs: 1000,
      maxRetries: 0
    });

    const health = await provider.getHealth();
    expect(health.status).toBe("misconfigured");
  });
});

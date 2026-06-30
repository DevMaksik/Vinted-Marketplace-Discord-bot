import { describe, expect, it } from "vitest";
import { MockListingProvider } from "../../src/infrastructure/providers/mock/MockListingProvider.js";

describe("MockListingProvider", () => {
  it("zwraca deterministyczne dane i symuluje zmiane ceny", async () => {
    const provider = new MockListingProvider(true);
    const first = await provider.fetchListings({
      providerKey: "mock",
      now: new Date(0),
      limit: 10
    });
    const second = await provider.fetchListings({
      providerKey: "mock",
      now: new Date(300_000),
      limit: 10
    });
    expect(first.listings[0]?.externalId).toBe("mock-ralph-shirt-001");
    expect(second.listings[0]?.priceCents).toBe((first.listings[0]?.priceCents ?? 0) - 1_500);
  });

  it("nie pobiera danych, gdy jest wylaczony", async () => {
    const provider = new MockListingProvider(false);
    const result = await provider.fetchListings({
      providerKey: "mock",
      now: new Date(),
      limit: 10
    });
    expect(result.listings).toHaveLength(0);
    expect(result.warnings[0]).toContain("wylaczony");
  });
});

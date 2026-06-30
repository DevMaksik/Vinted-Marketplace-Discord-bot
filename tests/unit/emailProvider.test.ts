import { describe, expect, it } from "vitest";
import { extractListingsFromEmail } from "../../src/infrastructure/providers/email/EmailNotificationListingProvider.js";

describe("EmailNotificationListingProvider parser", () => {
  it("extracts offer link, price, brand and size from notification email", () => {
    const listings = extractListingsFromEmail({
      uid: 123,
      messageId: "mail-1",
      subject: "Nowa oferta: Ralph Lauren koszula M",
      from: "notifications@example.test",
      text: "Ralph Lauren koszula rozmiar M za 129,99 PLN https://shop.test/oferty/1",
      html: "",
      date: new Date("2026-06-28T18:00:00.000Z")
    });

    expect(listings).toHaveLength(1);
    expect(listings[0]?.url).toBe("https://shop.test/oferty/1");
    expect(listings[0]?.priceCents).toBe(12_999);
    expect(listings[0]?.currency).toBe("PLN");
    expect(listings[0]?.brandName).toBe("Ralph Lauren");
    expect(listings[0]?.sizeLabel).toBe("M");
  });

  it("deduplicates repeated links from the same email", () => {
    const listings = extractListingsFromEmail({
      uid: 124,
      subject: "Hugo Boss marynarka",
      from: "notifications@example.test",
      text: "https://shop.test/oferty/2 https://shop.test/oferty/2",
      html: "",
      date: new Date("2026-06-28T18:00:00.000Z")
    });

    expect(listings).toHaveLength(1);
  });
});

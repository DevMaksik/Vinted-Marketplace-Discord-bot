import { afterEach, describe, expect, it, vi } from "vitest";
import { ApprovedFeedProvider } from "../../src/infrastructure/providers/approved-feed/ApprovedFeedProvider.js";

describe("ApprovedFeedProvider", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("fetches and normalizes JSON feed listings automatically", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        jsonResponse({
          items: [
            {
              id: "1",
              title: "Ralph Lauren koszula",
              url: "https://feed.test/1",
              price: "129.99 PLN",
              brand: "Ralph Lauren",
              size: "M"
            }
          ]
        })
      )
    );
    const provider = new ApprovedFeedProvider(
      true,
      [{ url: "https://feed.test/listings.json" }],
      true
    );
    const result = await provider.fetchListings({
      providerKey: "approved_feed",
      now: new Date(),
      limit: 10
    });

    expect(result.listings).toHaveLength(1);
    expect(result.listings[0]?.title).toBe("Ralph Lauren koszula");
    expect(result.listings[0]?.priceCents).toBe(12_999);
  });

  it("fetches and normalizes RSS listings automatically", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        textResponse(
          `<?xml version="1.0"?><rss><channel><item><title>Hugo Boss marynarka</title><link>https://feed.test/2</link><description>Rozmiar L</description><g:price>299.00 PLN</g:price><g:brand>Hugo Boss</g:brand></item></channel></rss>`
        )
      )
    );
    const provider = new ApprovedFeedProvider(true, [{ url: "https://feed.test/rss.xml" }], true);
    const result = await provider.fetchListings({
      providerKey: "approved_feed",
      now: new Date(),
      limit: 10
    });

    expect(result.listings).toHaveLength(1);
    expect(result.listings[0]?.brandName).toBe("Hugo Boss");
    expect(result.listings[0]?.currency).toBe("PLN");
  });

  it("scrapes public HTML listing links automatically", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        htmlResponse(`
          <!doctype html>
          <html>
            <head><title>Publiczne oferty</title></head>
            <body>
              <article class="item-card">
                <img src="/images/ralph-shirt.webp" />
                <a href="/oferty/ralph-shirt-1">Ralph Lauren koszula M</a>
                <span>129,99 PLN</span>
              </article>
            </body>
          </html>
        `)
      )
    );
    const provider = new ApprovedFeedProvider(true, [{ url: "https://shop.test/listings" }], true);
    const result = await provider.fetchListings({
      providerKey: "approved_feed",
      now: new Date(),
      limit: 10
    });

    expect(result.listings).toHaveLength(1);
    expect(result.listings[0]?.url).toBe("https://shop.test/oferty/ralph-shirt-1");
    expect(result.listings[0]?.title).toBe("Ralph Lauren koszula M");
    expect(result.listings[0]?.priceCents).toBe(12_999);
    expect(result.listings[0]?.sizeLabel).toBe("M");
    expect(result.listings[0]?.imageUrl).toBe("https://shop.test/images/ralph-shirt.webp");
  });

  it("rejects non-HTTPS source when HTTPS is required", async () => {
    const provider = new ApprovedFeedProvider(true, [{ url: "http://feed.test/rss.xml" }], true);
    const health = await provider.getHealth();
    const result = await provider.fetchListings({
      providerKey: "approved_feed",
      now: new Date(),
      limit: 10
    });

    expect(health.status).toBe("misconfigured");
    expect(result.listings).toHaveLength(0);
  });
});

function jsonResponse(body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { "content-type": "application/json" }
  });
}

function textResponse(body: string): Response {
  return new Response(body, {
    status: 200,
    headers: { "content-type": "application/rss+xml" }
  });
}

function htmlResponse(body: string): Response {
  return new Response(body, {
    status: 200,
    headers: { "content-type": "text/html" }
  });
}

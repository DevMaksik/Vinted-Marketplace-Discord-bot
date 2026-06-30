import { describe, expect, it } from "vitest";
import { canonicalizeUrl, isSafeHttpUrl } from "../../src/shared/utils/url.js";

describe("URL", () => {
  it("usuwa parametry sledzace i zachowuje kanoniczny URL", () => {
    expect(canonicalizeUrl("https://example.org/oferta?utm_source=x&id=1&fbclid=abc")).toBe(
      "https://example.org/oferta?id=1"
    );
  });

  it("odrzuca niebezpieczne protokoly dla obrazow i linkow", () => {
    expect(isSafeHttpUrl("javascript:alert(1)")).toBe(false);
    expect(isSafeHttpUrl("https://devmaks.pl/a.webp")).toBe(true);
  });
});

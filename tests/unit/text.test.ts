import { describe, expect, it } from "vitest";
import { includesWholeWord, normalizeName } from "../../src/shared/utils/text.js";

describe("normalizacja tekstu", () => {
  it("normalizuje nazwy marek i polskie znaki", () => {
    expect(normalizeName("  HÜGO   Bóss! ")).toBe("hugo boss");
  });

  it("dopasowuje cale slowa bez falszywego dopasowania czesciowego", () => {
    expect(includesWholeWord("Koszula Ralph Lauren rozmiar M", "ralph")).toBe(true);
    expect(includesWholeWord("Koszula marki armani", "mani")).toBe(false);
  });
});

export function normalizeName(input: string): string {
  return input
    .normalize("NFKD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function tokenize(input: string): string[] {
  return normalizeName(input)
    .split(" ")
    .map((token) => token.trim())
    .filter((token) => token.length > 0);
}

export function includesWholeWord(haystack: string, needle: string): boolean {
  const haystackTokens = new Set(tokenize(haystack));
  const needleTokens = tokenize(needle);
  return needleTokens.length > 0 && needleTokens.every((token) => haystackTokens.has(token));
}

export function truncate(input: string, maxLength: number): string {
  if (input.length <= maxLength) {
    return input;
  }
  return `${input.slice(0, Math.max(0, maxLength - 1))}…`;
}

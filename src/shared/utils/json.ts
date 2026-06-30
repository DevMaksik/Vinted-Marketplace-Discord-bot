export function parseStringArrayJson(value: string): string[] {
  const parsed: unknown = JSON.parse(value);
  if (!Array.isArray(parsed)) {
    return [];
  }
  return parsed.filter((item): item is string => typeof item === "string");
}

export function stringifyStringArray(values: readonly string[]): string {
  return JSON.stringify(Array.from(new Set(values.map((value) => value.trim()).filter(Boolean))));
}

export function normalizeEmail(value?: string | null): string | undefined {
  if (value === null || value === undefined) return undefined;
  const normalized = String(value).trim().toLowerCase();
  return normalized.length > 0 ? normalized : undefined;
}

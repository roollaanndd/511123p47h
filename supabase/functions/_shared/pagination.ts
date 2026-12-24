/**
 * Shared pagination & limit clamping helper for data-gateway list actions.
 * Prevents unbounded queries or malicious `limit=1000000` parameters from
 * exhausting Edge Function memory or database I/O.
 */

export function clampLimit(raw: unknown, defaultLimit = 50, maxLimit = 200): number {
  const n = Math.floor(Number(raw));
  if (!Number.isFinite(n) || n <= 0) return defaultLimit;
  return Math.min(n, maxLimit);
}

export function clampRange(
  params: Record<string, unknown>,
  defaultLimit = 50,
  maxLimit = 200,
): { limit: number; offset: number; from: number; to: number } {
  const limit = clampLimit(params.limit, defaultLimit, maxLimit);
  const rawOffset = Math.floor(Number(params.offset));
  const offset = Number.isFinite(rawOffset) && rawOffset > 0 ? rawOffset : 0;
  return { limit, offset, from: offset, to: offset + limit - 1 };
}

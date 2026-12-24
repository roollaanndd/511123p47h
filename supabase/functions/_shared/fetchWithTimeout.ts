/**
 * Shared external-API fetch helper with mandatory timeout and secret-URL redaction.
 * Prevents hung third-party APIs (payment, AI, OCR, WA, Telegram, Insurer REST)
 * from exhausting Edge Function worker slots or leaking query/path tokens in logs.
 */

export function fetchWithTimeout(
  input: RequestInfo | URL,
  init: RequestInit = {},
  timeoutMs = 15_000,
): Promise<Response> {
  if (init.signal) {
    return fetch(input, init);
  }
  if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function') {
    return fetch(input, { ...init, signal: AbortSignal.timeout(timeoutMs) });
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  return fetch(input, { ...init, signal: controller.signal }).finally(() => clearTimeout(timer));
}

export function redactSecretUrl(raw: unknown): string {
  return String(raw ?? '')
    .replace(/bot[0-9]{6,12}:[A-Za-z0-9_-]+/g, 'bot[REDACTED]')
    .replace(/([?&](?:key|api_key|apikey|token|secret)=)[^&\s]+/gi, '$1[REDACTED]')
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, 'Bearer [REDACTED]');
}

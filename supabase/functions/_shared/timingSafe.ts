// Constant-time string comparison to prevent timing attacks when verifying
// webhook tokens and admin secrets.

export async function timingSafeEqualStr(a: string, b: string): Promise<boolean> {
  const enc = new TextEncoder();
  const ha = crypto.subtle.digestSync?.('SHA-256', enc.encode(a)) ??
    await crypto.subtle.digest('SHA-256', enc.encode(a));
  const hb = crypto.subtle.digestSync?.('SHA-256', enc.encode(b)) ??
    await crypto.subtle.digest('SHA-256', enc.encode(b));
  return crypto.timingSafeEqual(ha, hb);
}

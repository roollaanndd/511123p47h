// ─────────────────────────────────────────────────────────────────────────────
// Identity & account-authority helpers (v2.18.6 production-readiness audit)
//
// Pure functions only — no Supabase client, no Deno globals — so the same code
// is unit-tested in vitest (services/__tests__/identityGuards.test.ts) and run
// by the data-gateway edge function.
//
// Three rules live here because they were each broken in more than one place:
//
//  1. A profile row is never returned with its PIN secrets. sp_users.pin_hash
//     and pin_salt are an offline brute-force target (a 6-digit PIN is 10^6
//     guesses); nothing on the client reads them.
//  2. A profile is only re-keyed to a new auth id, or matched by email at all,
//     when the auth account's email is CONFIRMED, and only by exact address.
//     `.ilike()` treats `_` and `%` as wildcards, so `john_doe@x.com` matched
//     `john.doe@x.com` and took over that account.
//  3. Only MASTER_ADMIN may edit an account that already holds MASTER_ADMIN or
//     ADMIN, so an ADMIN cannot demote the owner or another admin.
// ─────────────────────────────────────────────────────────────────────────────

/** Columns that must never leave the server in a profile payload. */
export const USER_SECRET_COLUMNS = ['pin_hash', 'pin_salt'] as const;

/** Returns a shallow copy of a profile row without its secret columns. */
export function stripUserSecrets<T extends Record<string, unknown> | null | undefined>(row: T): T {
  if (!row || typeof row !== 'object') return row;
  const copy: Record<string, unknown> = { ...(row as Record<string, unknown>) };
  for (const col of USER_SECRET_COLUMNS) delete copy[col];
  return copy as T;
}

/** Normalises an email for exact matching. Empty string when unusable. */
export function normaliseIdentityEmail(raw: unknown): string {
  const email = String(raw ?? '').trim().toLowerCase();
  if (!email || email.length > 254) return '';
  // One "@", something on both sides. Wildcards are fine to keep because the
  // caller must use .eq(), never .ilike(), with this value.
  const at = email.indexOf('@');
  if (at <= 0 || at !== email.lastIndexOf('@') || at === email.length - 1) return '';
  return email;
}

/**
 * Whether a session may be matched to a profile by email (legacy rows whose
 * id differs from the auth id, and adopting unclaimed orders). Requires the
 * auth provider to have confirmed the address.
 */
export function canUseEmailIdentity(emailConfirmedAt: string | null | undefined): boolean {
  if (!emailConfirmedAt) return false;
  const t = Date.parse(String(emailConfirmedAt));
  return Number.isFinite(t);
}

export const PROTECTED_ACCOUNT_ROLES = ['MASTER_ADMIN', 'ADMIN'] as const;

export interface UserUpdateAuthorityInput {
  callerRole: string | null | undefined;
  /** Every id that identifies the caller (auth id and sp_users id). */
  callerIds: string[];
  targetId: string;
  /** Role currently stored on the target row; null when the row is missing. */
  targetRole: string | null | undefined;
  /** Requested new role, or undefined when the role is not being changed. */
  newRole?: string;
}

export type AuthorityVerdict = { ok: true } | { ok: false; status: number; error: string };

/**
 * Who may edit which account through admin_update_user. The action itself
 * already requires a core admin (MASTER_ADMIN / ADMIN); this adds the rules
 * that depend on the TARGET row.
 */
export function checkUserUpdateAuthority(input: UserUpdateAuthorityInput): AuthorityVerdict {
  const callerRole = String(input.callerRole ?? '');
  const targetRole = String(input.targetRole ?? '');
  const isMaster = callerRole === 'MASTER_ADMIN';
  const protectedRoles: readonly string[] = PROTECTED_ACCOUNT_ROLES;

  if (input.newRole !== undefined) {
    if (input.callerIds.filter(Boolean).includes(input.targetId)) {
      return { ok: false, status: 403, error: 'Cannot change your own role' };
    }
    if (protectedRoles.includes(input.newRole) && !isMaster) {
      return { ok: false, status: 403, error: 'Only MASTER_ADMIN can assign ADMIN or MASTER_ADMIN roles' };
    }
    if (!['MASTER_ADMIN', 'ADMIN'].includes(callerRole)) {
      return { ok: false, status: 403, error: 'Your role is not permitted to change user roles' };
    }
  }

  const isSelf = input.callerIds.filter(Boolean).includes(input.targetId);
  if (protectedRoles.includes(targetRole) && !isMaster && !isSelf) {
    return { ok: false, status: 403, error: 'Only MASTER_ADMIN can edit an ADMIN or MASTER_ADMIN account' };
  }
  return { ok: true };
}

/**
 * Best client IP for rate limiting. Supabase Edge Functions sit behind
 * Cloudflare, which overwrites cf-connecting-ip; the FIRST x-forwarded-for hop
 * is whatever the client sent and can be rotated to dodge an IP limit.
 */
export function clientIpFromHeaders(get: (name: string) => string | null): string {
  // Both are set by the platform edge (seen in the project's function logs);
  // the client cannot forge them through Cloudflare.
  const cf = get('cf-connecting-ip')?.trim();
  if (cf) return cf;
  const real = get('x-real-ip')?.trim();
  if (real) return real;
  const xff = get('x-forwarded-for');
  if (xff) {
    const hops = xff.split(',').map((h) => h.trim()).filter(Boolean);
    // Last resort only: the leftmost hop is client-controlled, but the rightmost
    // can be a shared proxy address that would put every user in one bucket.
    if (hops.length) return hops[0];
  }
  return 'unknown';
}

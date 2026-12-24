// Shared JWT verification helper for SurePath edge functions.

import { createClient } from 'npm:@supabase/supabase-js@2';
import { insurerIdFromAppMetadata } from './b2bAccess.ts';

// INSURANCE_ADMIN bukan staf SurePath (SEC-02): peran itu hanya memakai /insurerapp.
const ADMIN_ROLES = ['MASTER_ADMIN', 'ADMIN', 'FINANCE', 'FINANCE_MANAGER', 'FINANCE_DIRECTOR'];

export interface AuthCaller {
  authId: string;
  email: string;
  role: string | null;
  isAdmin: boolean;
  /** v2.28.2: sp_users.id (bisa beda dari authId pada akun lama). */
  profileId?: string | null;
  /** v2.28.2: app_metadata.insurer_id untuk staf perusahaan asuransi. */
  insurerId?: string | null;
}

export interface AuthResult {
  caller?: AuthCaller;
  errorResponse?: Response;
}

/**
 * Verifies the Supabase Auth JWT in the Authorization header.
 * Optionally looks up the caller's sp_users role when serviceKey is provided.
 * Returns { caller } on success or { errorResponse } on failure.
 */
export async function verifyAuth(
  req: Request,
  supabaseUrl: string,
  anonKey: string,
  serviceKey?: string,
  corsHeaders: Record<string, string> = {},
): Promise<AuthResult> {
  const json = (body: unknown, status: number) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });

  const authHeader = req.headers.get('authorization') ?? '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : '';
  if (!token) {
    return { errorResponse: json({ error: 'Unauthorized: missing bearer token' }, 401) };
  }

  const authClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
  const { data: userData, error: userErr } = await authClient.auth.getUser();
  if (userErr || !userData?.user) {
    return { errorResponse: json({ error: 'Unauthorized: invalid token' }, 401) };
  }

  const authId = userData.user.id;
  const email = (userData.user.email ?? '').toLowerCase();

  let role: string | null = null;
  let profileId: string | null = null;
  if (serviceKey) {
    const db = createClient(supabaseUrl, serviceKey);

    // Use parameterized equality filters rather than interpolating identity data
    // into PostgREST's .or() filter grammar. Prefer the immutable Auth user ID;
    // fall back to email only for legacy profiles whose row ID differs.
    const { data: userById, error: idLookupError } = await db
      .from('sp_users')
      .select('id, role')
      .eq('id', authId)
      .maybeSingle();

    if (idLookupError) {
      console.error('Auth role lookup by ID failed:', idLookupError.code ?? 'unknown');
      return { errorResponse: json({ error: 'Unable to verify account permissions' }, 503) };
    }

    let spUser = userById;
    // v2.18.6: email fallback only for a confirmed address (see _shared/identity.ts).
    if (!spUser && email && userData.user.email_confirmed_at) {
      const { data: userByEmail, error: emailLookupError } = await db
        .from('sp_users')
        .select('id, role')
        .eq('email', email)
        .maybeSingle();

      if (emailLookupError) {
        console.error('Auth role lookup by email failed:', emailLookupError.code ?? 'unknown');
        return { errorResponse: json({ error: 'Unable to verify account permissions' }, 503) };
      }
      spUser = userByEmail;
    }

    role = spUser?.role ?? null;
    profileId = spUser?.id ?? null;
  }

  return {
    caller: {
      authId,
      email,
      role,
      isAdmin: ADMIN_ROLES.includes(role ?? ''),
      profileId,
      insurerId: insurerIdFromAppMetadata(userData.user.app_metadata),
    },
  };
}

export function adminOnly(
  caller: AuthCaller,
  corsHeaders: Record<string, string> = {},
): Response | null {
  if (!caller.isAdmin) {
    return new Response(JSON.stringify({ error: 'Forbidden: admin only' }), {
      status: 403,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
  return null;
}

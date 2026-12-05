// _shared/auth.ts — verifikasi JWT + identitas caller untuk edge functions.
//
// Dipakai oleh pathy-agent, pathy-agent-proxy, dan fungsi AI mandiri lain.
// Semua identitas (agent_id / client_id / user_id) diambil dari JWT yang
// sudah diverifikasi — TIDAK boleh berasal dari argumen model.

import { createClient } from 'npm:@supabase/supabase-js@2';

// deno-lint-ignore no-explicit-any
export interface Caller {
  authId: string;
  ownerId: string;
  ownerIds: string[];
  role: string;
  name: string;
  email: string;
  phone?: string;
  agentCode?: string;
  spUser: Record<string, any> | null;
}

export interface AuthResult {
  caller: Caller | null;
  errorResponse: Response | null;
}

export async function verifyAuth(
  req: Request,
  supabaseUrl: string,
  anonKey: string,
  serviceKey: string,
  cors: Record<string, string>,
): Promise<AuthResult> {
  const authHeader = req.headers.get('authorization') ?? '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : '';
  if (!token) {
    return { caller: null, errorResponse: json401(cors, 'Unauthorized: missing bearer token') };
  }

  const authClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
  const { data: userData, error: userErr } = await authClient.auth.getUser();
  if (userErr || !userData?.user) {
    return { caller: null, errorResponse: json401(cors, 'Unauthorized: invalid token') };
  }

  const authId = userData.user.id;
  const email = (userData.user.email ?? '').toLowerCase();

  const db = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // FIX v2.6.18 (audit 2026-10-23, C1): parameterized equality — never
  // interpolate the JWT email into PostgREST filter grammar.
  let { data: spUser } = await db
    .from('sp_users')
    .select('id, name, role, phone, agent_code')
    .eq('id', authId)
    .maybeSingle();
  if (!spUser && email) {
    ({ data: spUser } = await db
      .from('sp_users')
      .select('id, name, role, phone, agent_code')
      .eq('email', email)
      .maybeSingle());
  }

  const ownerId = spUser?.id ?? authId;
  const ownerIds = [...new Set([ownerId, authId].filter(Boolean))] as string[];

  const caller: Caller = {
    authId,
    ownerId,
    ownerIds,
    role: spUser?.role ?? 'CUSTOMER',
    name: spUser?.name ?? '',
    email,
    phone: spUser?.phone ?? undefined,
    agentCode: spUser?.agent_code ?? undefined,
    spUser: spUser ?? null,
  };

  return { caller, errorResponse: null };
}

function json401(cors: Record<string, string>, message: string): Response {
  return new Response(JSON.stringify({ error: message }), {
    status: 401,
    headers: { ...cors, 'Content-Type': 'application/json' },
  });
}

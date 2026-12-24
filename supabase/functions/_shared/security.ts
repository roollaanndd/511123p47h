// supabase/functions/_shared/security.ts — Security helpers untuk edge functions.
//
// Decoy/honeypot dan honeytoken untuk semua edge functions. Tidak bergantung
// pada client-side `supabase` — semua operasi DB menggunakan `db` yang
// diteruskan sebagai parameter.

export interface DecoyAccessAttempt {
  actor: string | null;
  action: string;
  target: string;
  ip: string | null;
  userAgent: string | null;
  timestamp: string;
}

/**
 * Catat upaya akses ke decoy endpoint dan kembalikan respons palsu.
 */
export async function decoyAccess(
  db: any,
  target: string,
  meta: { ip?: string | null; userAgent?: string | null } = {},
): Promise<{ ok: false; error: string; retry_after: number }> {
  const attempt: DecoyAccessAttempt = {
    actor: null,
    action: 'decoy_access_attempt',
    target,
    ip: meta.ip ?? null,
    userAgent: meta.userAgent ?? null,
    timestamp: new Date().toISOString(),
  };

  // Catat ke console (server log).
  void console.warn('[DECOY] Akses ilegal terdeteksi:', JSON.stringify(attempt));

  // Ditunggu: query supabase-js baru dikirim saat di-await, dan fungsi edge bisa
  // berhenti begitu respons terkirim. Kegagalan tidak mengubah respons palsunya.
  try {
    const { error } = await db.from('sp_audit_log').insert({
      table_name: 'security',
      action: 'DECOY_ACCESS',
      new_data: { target: attempt.target, ip: attempt.ip, user_agent: attempt.userAgent },
      reason: 'Akses ke rute jebakan',
    });
    if (error) console.error('[DECOY] audit log failed:', error.code ?? 'unknown');
  } catch {
    console.error('[DECOY] audit log failed: unexpected');
  }

  const retryAfter = Math.floor(Math.random() * 5) + 1;
  return {
    ok: false,
    error: 'authentication_required',
    retry_after: retryAfter,
  };
}

/**
 * Handler untuk route decoy di edge function.
 */
export async function handleDecoyRoute(
  db: any,
  path: string,
  req: Request,
): Promise<Response> {
  const result = await decoyAccess(db, path, {
    ip: req.headers.get('x-forwarded-for') ?? null,
    userAgent: req.headers.get('user-agent') ?? null,
  });
  // Respons harus TIDAK bisa dibedakan dari 401 asli: tidak ada header yang
  // menandai ini jebakan. Deteksi tetap jalan lewat tulisan ke sp_audit_log.
  return new Response(JSON.stringify(result), {
    status: 401,
    headers: {
      'Content-Type': 'application/json',
      'Retry-After': String(result.retry_after),
    },
  });
}

/**
 * Sertakan honeytoken dalam header Response edge function.
 */
export function withHoneytoken(response: Response): Response {
  const arr = new Uint8Array(16);
  crypto.getRandomValues(arr);
  // Token buram tanpa kata "canary": bait tidak boleh mengumumkan dirinya,
  // dan tidak ada header statis yang memfingerprint lapisan keamanan ini.
  const token = Array.from(arr)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  const headers = new Headers(response.headers);
  headers.set('x-sp-rid', token);
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

// Decoy routes — rute palsu yang tidak pernah digunakan aplikasi sah.
export const DECOY_ROUTES = new Set([
  '/admin/bypass',
  '/admin/override',
  '/internal/override',
  '/internal/admin',
  '/api/auth/bypass',
  '/api/admin/token',
  '/functions/v1/admin/bypass',
  '/functions/v1/internal/override',
]);

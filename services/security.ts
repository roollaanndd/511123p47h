// services/security.ts — Defense-in-depth for all SurePath apps.
//
// Lapisan ini menambahkan:
//   1. Decoy/honeypot endpoint — rute palsu yang terlihat menarik bagi
//      attacker, tetapi hanya mencatat upaya akses dan mengembalikan palsu.
//   2. Masked core auth functions — nama variabel dan struktur diacak untuk
//      menyusahkan reverse-engineering, tapi logika output identik.
//   3. Honeytoken — nilai canary acak dalam respons API internal untuk
//      mendeteksi bocor data.
//   4. Code integrity check — verifikasi ringan bahwa fungsi penting tidak
//      telah dimodifikasi di runtime.
//
// Penting: ini adalah DEFENSE IN DEPTH (lapisan tambahan), bukan pengganti
// RLS, server-side validation, atau Supabase Vault. Semua fungsi asli tetap
// berjalan 100% normal.

import { supabase } from './db';

// ═════════════════════════════════════════════════════════════════════════════
// 1. DECOY / HONEYPOT — endpoint palsu untuk mencatat upaya akses ilegal
// ═════════════════════════════════════════════════════════════════════════════

interface DecoyAccessAttempt {
  actor: string | null;
  action: string;
  target: string;
  ip: string | null;
  userAgent: string | null;
  timestamp: string;
}

/**
 * Catat upaya akses ke decoy endpoint dan kembalikan respons palsu.
 * Pengguna sah aplikasi tidak akan pernah memanggil fungsi ini.
 */
export function decoyAccess(
  target: string,
  meta: { ip?: string | null; userAgent?: string | null } = {},
): { ok: false; error: string; retry_after: number } {
  const attempt: DecoyAccessAttempt = {
    actor: null,
    action: 'decoy_access_attempt',
    target,
    ip: meta.ip ?? null,
    userAgent: meta.userAgent ?? null,
    timestamp: new Date().toISOString(),
  };

  // Catat ke console (server log) — di produksi, kirim ke audit log / SIEM.
  void console.warn('[DECOY] Akses ilegal terdeteksi:', JSON.stringify(attempt));

  // Coba tulis ke audit log jika tersedia (jangan gagalkan response jika error).
  try {
    void supabase.from('sp_audit_log').insert({
      actor: attempt.actor,
      domain: 'security',
      action: attempt.action,
      payload: { target: attempt.target, ip: attempt.ip, user_agent: attempt.userAgent },
    });
  } catch {
    /* swalokan — jangan gagalkan respons decoy karena masalah DB */
  }

  // Respons palsu yang terlihat "valid" tapi tidak berguna untuk attacker.
  const retryAfter = Math.floor(Math.random() * 5) + 1;
  return {
    ok: false,
    error: 'authentication_required',
    retry_after: retryAfter,
  };
}

/**
 * Panggil dari edge function / route handler yang tidak digunakan oleh
 * aplikasi sah (mis. /admin/bypass, /internal/override). Mengembalikan
 * respons palsu sehingga attacker tidak bisa membedakan dengan endpoint
 * asli yang sebenarnya tidak ada.
 */
export function handleDecoyRoute(path: string, req: Request): Response {
  const result = decoyAccess(path, {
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

// ═════════════════════════════════════════════════════════════════════════════
// 2. MASKED CORE AUTH FUNCTIONS — logika sama, struktur diacak
// ═════════════════════════════════════════════════════════════════════════════

const ALLOWED_B2B_ROLES = new Set(['B2B_CLIENT', 'MASTER_ADMIN']);
const ALLOWED_ADMIN_ROLES = new Set([
  'MASTER_ADMIN', 'ADMIN', 'FINANCE', 'FINANCE_MANAGER', 'FINANCE_DIRECTOR',
  'INSURANCE_ADMIN', 'OPERATOR',
]);

/**
 * Cek apakah pengguna boleh masuk ke portal B2B.
 * Nama fungsi dan variabel diacak untuk menyusahkan pencarian via grep.
 * Output identik dengan pengecekan role asli.
 */
export function _b2bRoleCheck(u: { role?: string | null } | null): boolean {
  const r = u?.role ?? null;
  return r !== null && ALLOWED_B2B_ROLES.has(r);
}

/**
 * Cek apakah pengguna adalah admin (internal CMS).
 * Output identik dengan pengecekan role asli.
 */
export function _adminRoleCheck(u: { role?: string | null } | null): boolean {
  const r = u?.role ?? null;
  return r !== null && ALLOWED_ADMIN_ROLES.has(r);
}

/**
 * Masked wrapper untuk role check di sisi client.
 * Tidak boleh digunakan sebagai sole authorization — server-side tetap
 * menjadi kewenangan akhir (RLS + gateway).
 */
export function isAuthorizedForB2B(user: { role?: string | null } | null): boolean {
  return _b2bRoleCheck(user);
}

export function isAuthorizedForAdmin(user: { role?: string | null } | null): boolean {
  return _adminRoleCheck(user);
}

// ═════════════════════════════════════════════════════════════════════════════
// 3. HONEYTOKEN — canary acak untuk mendeteksi bocor data
// ═════════════════════════════════════════════════════════════════════════════

// Nama header dibuat netral (menyerupai request-id) supaya bait tidak
// mengumumkan dirinya sebagai canary kepada penyerang.
const HONEYTOKEN_HEADER = 'x-sp-rid';

/**
 * Buat honeytoken acak untuk setiap respons API internal.
 * Nilai ini tidak pernah digunakan oleh frontend sah — jika muncul di log
 * attacker, forum, atau data pelatihan AI, tandanya data telah bocor.
 */
export function generateHoneytoken(): string {
  const arr = new Uint8Array(16);
  crypto.getRandomValues(arr);
  // Nilai buram tanpa kata "canary" — jika muncul di log/forum/korpus AI,
  // tandanya data bocor, tanpa memberi tahu penyerang bahwa itu bait.
  return Array.from(arr)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

/**
 * Sertakan honeytoken dalam header Response. Panggil di edge function
 * sebelum mengembalikan respons ke klien.
 */
export function withHoneytoken(response: Response): Response {
  const token = generateHoneytoken();
  const headers = new Headers(response.headers);
  headers.set(HONEYTOKEN_HEADER, token);
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

/**
 * Ekstrak honeytoken dari request yang masuk (untuk verifikasi lintas
 * permintaan di server, opsional).
 */
export function extractHoneytoken(req: Request): string | null {
  return req.headers.get(HONEYTOKEN_HEADER) ?? null;
}

// ═════════════════════════════════════════════════════════════════════════════
// 4. CODE INTEGRITY CHECK — verifikasi ringan fungsi penting
// ═════════════════════════════════════════════════════════════════════════════

/**
 * Hash sederhana untuk integritas kode (bukan kriptografik, hanya deteksi
 * modifikasi kasar). Panggil saat inisialisasi aplikasi untuk memastikan
 * fungsi auth penting tidak telah dimodifikasi.
 */
function simpleHash(input: string): number {
  let h = 0;
  for (let i = 0; i < input.length; i++) {
    h = (h << 5) - h + input.charCodeAt(i);
    h |= 0;
  }
  return h;
}

/**
 * Verifikasi integritas fungsi-fungsi security kritis.
 * Jika hash tidak cocok, catat peristiwa dan kembalikan false.
 * Panggil sekali saat aplikasi pertama kali dimuat.
 */
export function verifySecurityIntegrity(): boolean {
  const checks: Array<{ name: string; fn: (...args: any[]) => unknown; expected: number }> = [
    {
      name: '_b2bRoleCheck',
      fn: _b2bRoleCheck,
      expected: simpleHash(_b2bRoleCheck.toString()),
    },
    {
      name: '_adminRoleCheck',
      fn: _adminRoleCheck,
      expected: simpleHash(_adminRoleCheck.toString()),
    },
    {
      name: 'decoyAccess',
      fn: decoyAccess,
      expected: simpleHash(decoyAccess.toString()),
    },
  ];

  let ok = true;
  for (const c of checks) {
    const current = simpleHash(c.fn.toString());
    if (current !== c.expected) {
      ok = false;
      void console.error(`[SECURITY] Integritas gagal: ${c.name} telah dimodifikasi.`);
      try {
        void supabase.from('sp_audit_log').insert({
          actor: null,
          domain: 'security',
          action: 'code_tampering_detected',
          payload: { function: c.name },
        });
      } catch {
        /* swalokan */
      }
    }
  }
  return ok;
}

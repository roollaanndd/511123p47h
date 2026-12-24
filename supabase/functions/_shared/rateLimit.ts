// Shared, DB-backed rate limiter for SurePath edge functions.
//
// Bucketed per (identifier, action, UTC hour) in the sp_rate_limits table.
// First request in a bucket inserts (count=1, allowed); subsequent requests
// hit the unique-constraint insert error and fall back to the
// increment_rate_limit RPC, which atomically bumps the counter and returns
// the new count. Fails closed (denies) on any unexpected DB error.

// deno-lint-ignore no-explicit-any
type SupabaseLike = any;

export async function checkRateLimit(
  db: SupabaseLike,
  identifier: string,
  action: string,
  limit: number,
): Promise<boolean> {
  const now = new Date();
  const hourBucket = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}-${String(now.getUTCDate()).padStart(2, '0')}-${String(now.getUTCHours()).padStart(2, '0')}`;
  try {
    const { error: insErr } = await db.from('sp_rate_limits').insert({
      identifier, action, hour_bucket: hourBucket, request_count: 1, last_request: now.toISOString(),
    });
    if (insErr) {
      const { data, error: rpcErr } = await db.rpc('increment_rate_limit', {
        p_identifier: identifier, p_action: action, p_hour_bucket: hourBucket,
      });
      if (rpcErr) return false;
      return (data ?? 1) <= limit;
    }
    return true;
  } catch {
    return false;
  }
}

/** Permintaan per jam per action dari IP tanpa token asuransi yang sah. */
export const INSURER_IP_PER_HOUR = 60;
/**
 * Permintaan per jam per action untuk satu token asuransi yang sah (PLT-09).
 * Tab portal memuat ulang tiap 60 detik = 60 per jam, jadi 600 cukup untuk
 * 10 tab dengan token yang sama (tautan undangan sering dipakai bersama).
 */
export const INSURER_TOKEN_PER_HOUR = 600;

/**
 * Batas laju action portal asuransi. Token sah memakai kuotanya sendiri, jadi
 * staf di kantor yang sama tidak saling menghabiskan kuota IP. Token kosong,
 * asal, atau kedaluwarsa (termasuk saat tabel token gagal dibaca) tetap kena
 * batas IP, supaya menebak token tetap mahal.
 */
export async function allowInsurerRequest(o: {
  token: string;
  ip: string;
  findToken: (token: string) => Promise<{ data: { id: string; expires_at: string } | null; error: unknown }>;
  check: (identifier: string, limit: number) => Promise<boolean>;
}): Promise<boolean> {
  if (o.token) {
    const { data, error } = await o.findToken(o.token);
    if (!error && data && new Date(data.expires_at).getTime() > Date.now()) {
      return o.check(`insurer-token:${data.id}`, INSURER_TOKEN_PER_HOUR);
    }
  }
  return o.check(`ip:${o.ip}`, INSURER_IP_PER_HOUR);
}

/**
 * Daftar akun, atur ulang sandi dan tautan masuk: batas per IP per action
 * (PLT-10). Satu IP bisa berarti satu kantor, satu acara rekrutmen, atau satu
 * NAT operator seluler. 100 per jam cukup untuk 50 orang yang masing-masing
 * mencoba dua kali. Yang mencegah banjir email ke satu korban adalah batas per
 * EMAIL (3 sampai 5 per jam), dan itu tidak berubah.
 */
export const AUTH_EMAIL_PER_IP_PER_HOUR = 100;

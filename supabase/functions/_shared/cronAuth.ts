// cronAuth.ts — pintu fungsi yang dipanggil jadwal database.
//
// Rahasianya ada di Vault dan dibandingkan di database (sp_cron_secret_ok),
// jadi fungsi ini tidak pernah memegangnya. Selama Vault belum berisi, yang
// berlaku rahasia lama di pengaturan fungsi (CRON_SECRET).
import { timingSafeEqualStr } from './timingSafe.ts';

export function providedCronSecret(headers: Headers): string {
  const own = headers.get('x-cron-secret') ?? '';
  const auth = headers.get('authorization') ?? '';
  return own || (auth.startsWith('Bearer ') ? auth.slice(7) : '');
}

// deno-lint-ignore no-explicit-any
export async function cronAllowed(db: any, headers: Headers, fallback: string): Promise<boolean> {
  const provided = providedCronSecret(headers);
  if (!provided) return false;
  try {
    const { data, error } = await db.rpc('sp_cron_secret_ok', { p_secret: provided });
    if (!error && typeof data === 'boolean') return data;
  } catch { /* database tidak terjangkau: pakai rahasia lama, tetap tertutup bila kosong */ }
  return fallback !== '' && await timingSafeEqualStr(provided, fallback);
}

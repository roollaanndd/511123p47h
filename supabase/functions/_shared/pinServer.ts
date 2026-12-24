// pinServer.ts — sisi server dari kunci lada PIN agen. Logika hash murni ada di
// pin.ts; berkas ini hanya mengambil secret dan menaikkan hash lama.
import { isLegacyPinHash, pepperPinHash } from './pin.ts';

const env = (name: string): string =>
  (globalThis as { Deno?: { env: { get(k: string): string | undefined } } }).Deno?.env.get(name) ?? '';

/**
 * Secret kunci lada: yang berlaku di urutan pertama (secret yang sama dengan
 * tautan SPPA, labelnya berbeda), lalu yang lama selama masa rotasi. Lihat
 * docs/AGENT_PIN_FLOW.md bagian "Rotasi kunci".
 */
export function pinPepperSecrets(): string[] {
  return [env('SUPABASE_SERVICE_ROLE_KEY'), env('PIN_PEPPER_PREVIOUS')].filter(Boolean);
}

/**
 * Hash lama (v1) bisa ditebak di luar server oleh siapa pun yang membacanya
 * lewat REST. Naikkan ke v2 begitu profilnya dimuat, tanpa menunggu PIN
 * diketik. Kegagalan hanya dicatat: PIN lama tetap bisa dipakai.
 */
export async function protectLegacyPinHash(
  // deno-lint-ignore no-explicit-any
  db: any, spUser: Record<string, any> | null,
): Promise<void> {
  const old = spUser?.pin_hash;
  const [secret] = isLegacyPinHash(old) ? pinPepperSecrets() : [];
  if (!secret || !spUser?.id) return;
  const { error } = await db.from('sp_users')
    .update({ pin_hash: await pepperPinHash(String(old), secret) })
    .eq('id', spUser.id).eq('pin_hash', old);
  if (error) console.error('hash PIN lama belum dinaikkan:', error.code ?? 'unknown');
}

// emailUnsubscribe.ts — berhenti berlangganan email kampanye (v2.31.0).
//
//   email_unsubscribe { token }  (PUBLIK) → { data: { done: true, email: 'a***@x.com' } }
//
// Token berasal dari tautan di email kampanye (lihat `_shared/unsubscribe.ts`).
// Halaman /berhenti-langganan memanggil aksi ini hanya setelah pengunjung
// memilih tombol, supaya pemindai tautan di kotak masuk tidak ikut
// memberhentikan langganan. Token salah → jawaban umum tanpa membocorkan apa pun.

import type { GatewayContext, ActionResult } from './types.ts';
import { maskEmail, unsubscribeSecret, verifyUnsubscribeToken } from '../../_shared/unsubscribe.ts';

const json = (body: unknown, status = 200): ActionResult => ({ status, body });

export async function handleEmailUnsubscribeAction(
  action: string,
  ctx: GatewayContext,
  env: (k: string) => string | undefined = (k) => ((globalThis as { Deno?: { env: { get(name: string): string | undefined } } }).Deno?.env.get(k)),
): Promise<ActionResult | null> {
  if (action !== 'email_unsubscribe') return null;

  if (ctx.reqIp && !(await ctx.checkRateLimit(`unsub-ip:${ctx.reqIp}`, 20))) {
    return json({ error: 'Terlalu banyak percobaan. Coba lagi nanti.' }, 429);
  }
  const secret = await unsubscribeSecret(env);
  const email = secret ? await verifyUnsubscribeToken(ctx.params.token, secret) : null;
  if (!email) {
    return json({ error: 'Tautan ini tidak berlaku. Kirim email ke halo@myinsurepath.com untuk berhenti berlangganan.' }, 400);
  }

  const { error } = await ctx.db.from('sp_email_unsubscribes')
    .upsert({ email, source: 'LINK' }, { onConflict: 'email', ignoreDuplicates: true });
  if (error) {
    console.error('[unsubscribe] gagal simpan', String(error.code ?? '').slice(0, 20));
    return json({ error: 'Belum berhasil. Coba lagi sebentar lagi, atau kirim email ke halo@myinsurepath.com.' }, 503);
  }
  return json({ data: { done: true, email: maskEmail(email) } });
}

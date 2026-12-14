// welcome.ts — email selamat datang, sekali per akun.
//
// IDEMPOTENSI TANPA MIGRASI
// Dispatcher data-gateway sudah mencatat setiap aksi ke `sp_activity_log`
// (actor_id, action, status). Aksi ini hanya mengirim bila belum ada baris
// berstatus OK untuk (actor_id, 'send_welcome_email'). Kalau pengiriman gagal,
// respons 502 dicatat sebagai ERROR — jadi login berikutnya mencoba lagi.
//
// Konsekuensi yang harus diingat:
//   - dua permintaan yang benar-benar bersamaan bisa sama-sama lolos pemeriksaan;
//     `Idempotency-Key` Resend (`welcome:<ownerId>`) menutup duplikat dalam
//     jendela singkat itu;
//   - kalau `sp_activity_log` dipangkas, email bisa terkirim lagi setelahnya.
//     Itu kerugian kecil, dan lebih baik daripada menambah tabel penanda yang
//     harus dimigrasikan ke produksi hanya untuk satu email.
//
// Isi email kini berasal dari katalog Email CRM (`welcome-customer` /
// `welcome-agent`) sehingga admin dapat mengubah teks atau mematikannya.
//
// Email ini tidak boleh menggagalkan login: klien memanggilnya tanpa menunggu
// hasil, dan kegagalan hanya berarti percobaan berikutnya.

import type { GatewayContext, ActionResult } from './types.ts';
import { emailConfigFor } from '../../_shared/email.ts';
import { sendCatalogEmail, firstName } from '../../_shared/emailNotify.ts';

const json = (body: unknown, status = 200): ActionResult => ({ status, body });

const ACTION_KEY = 'send_welcome_email';
const APP_URL = 'https://myinsurepath.com';
const PORTAL_AGEN_URL = 'https://myinsurepath.com/agapps';

export async function handleWelcomeAction(
  action: string,
  ctx: GatewayContext,
): Promise<ActionResult | null> {
  if (action !== ACTION_KEY) return null;

  const { db, caller, checkRateLimit, RESEND_KEY } = ctx;

  if (!caller.spUser) return json({ error: 'No profile' }, 403);
  if (!caller.email) return json({ error: 'Akun tidak punya email' }, 400);

  const cfg = emailConfigFor(RESEND_KEY);
  // 503 (bukan 200 "skipped") supaya percobaan berikutnya tetap terjadi setelah
  // email dikonfigurasi — dan supaya dispatcher mencatatnya sebagai ERROR,
  // bukan OK yang akan memblokir pengiriman selamanya.
  if (!cfg) return json({ error: 'Email belum dikonfigurasi' }, 503);

  if (!(await checkRateLimit(`welcome:${caller.ownerId}`, 3))) {
    return json({ error: 'Terlalu banyak permintaan. Coba lagi nanti.' }, 429);
  }

  const { data: prior } = await db.from('sp_activity_log')
    .select('id')
    .eq('actor_id', caller.spUser.id)
    .eq('action', ACTION_KEY)
    .eq('status', 'OK')
    .limit(1);

  if (Array.isArray(prior) && prior.length > 0) {
    return json({ data: { sent: false, skipped: 'already_sent' } });
  }

  const role = String(caller.role ?? '').toUpperCase();
  // Hanya akun yang benar-benar memakai aplikasi. Operator/admin tidak perlu
  // email selamat datang, dan mengirimnya hanya menambah kebisingan.
  if (role !== 'CUSTOMER' && role !== 'AGENT') {
    return json({ data: { sent: false, skipped: 'role' } });
  }

  const isAgent = role === 'AGENT';
  const res = await sendCatalogEmail({
    db, resendKey: RESEND_KEY,
    key: isAgent ? 'welcome-agent' : 'welcome-customer',
    to: caller.email,
    vars: {
      nama: firstName(caller.spUser?.name),
      app_url: APP_URL,
      portal_url: PORTAL_AGEN_URL,
    },
    idempotencyKey: `welcome:${caller.ownerId}`,
  });

  if (!res.ok) {
    // Dimatikan admin / dijeda / kuota harian: bukan 200 supaya tidak dicatat OK
    // (OK memblokir pengiriman selamanya); login berikutnya mencoba lagi.
    if (res.skipped) return json({ data: { sent: false, skipped: res.skipped } }, 409);
    console.error('[welcome] gagal');
    return json({ error: 'Email belum terkirim. Coba lagi nanti.' }, 502);
  }

  return json({ data: { sent: true } });
}

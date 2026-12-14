// insurerLogin.ts — login Insurer dengan email terdaftar, tanpa token (v2.10.2).
//
//   insurer_request_login_code { email }        → selalu { sent: true }
//   insurer_verify_login_code  { email, code }  → { token, insurer_name, expires_at }
//
// Keamanan:
//  - Tidak membocorkan apakah email terdaftar: respons dan waktu respons sama
//    untuk email terdaftar dan tidak (lantai waktu MIN_RESPONSE_MS).
//  - Kode 6 digit, 10 menit, maksimal 5 percobaan, sekali pakai; disimpan
//    sebagai SHA-256(salt:kode). Permintaan kode baru membatalkan kode lama.
//  - Batas: 60 permintaan/jam per IP (gateway, prefix insurer_) + 5 kode/jam
//    per email + 20 verifikasi/jam per email.
//  - Pencocokan email dilakukan di kode terhadap daftar insurer aktif, BUKAN
//    lewat filter PostgREST (ilike memperlakukan % dan _ sebagai wildcard).
//  - Sesi yang diterbitkan identik dengan token undangan (7 hari, rolling),
//    tetapi hanya hash-nya yang disimpan — kolom `token` plaintext dikosongkan.
//  - Kode dikonsumsi lewat UPDATE bersyarat (consumed_at IS NULL) sehingga dua
//    verifikasi serentak tidak bisa sama-sama menerbitkan sesi.
import type { GatewayContext, ActionResult } from './types.ts';
import { emailConfigFor } from '../../_shared/email.ts';
import { sendCatalogEmail } from '../../_shared/emailNotify.ts';
import {
  normalizeEmail, normalizeCode, newLoginCode, newSalt, hashLoginCode, sha256Hex,
  checkLoginCode, LOGIN_CODE_TTL_MS, LOGIN_CODE_MAX_ATTEMPTS,
  LOGIN_CODE_REQUESTS_PER_EMAIL_PER_HOUR, INSURER_SESSION_TTL_MS,
  type LoginCodeRow,
} from '../../_shared/insurerLogin.ts';

const json = (body: unknown, status = 200): ActionResult => ({ status, body });
const MIN_RESPONSE_MS = 1200;
const UNAVAILABLE = 'Login dengan email belum aktif. Gunakan link undangan dari tim SurePath.';
const isMissingTable = (msg?: string) => /sp_insurer_login_codes|relation .* does not exist|schema cache/i.test(msg ?? '');

async function padTo(started: number) {
  const left = MIN_RESPONSE_MS - (Date.now() - started);
  if (left > 0) await new Promise(r => setTimeout(r, left));
}

/**
 * Insurer tertaut untuk akun INSURANCE_ADMIN aktif dengan email ini, atau
 * undefined. Tautan dibaca dari app_metadata auth (bukan user_metadata, yang
 * bisa diubah pemilik akun sendiri).
 */
export async function findLinkedInsurer(
  db: any,
  email: string,
  activeInsurers: Array<Record<string, unknown>>,
): Promise<Record<string, unknown> | undefined> {
  try {
    const { data: u } = await db.from('sp_users')
      .select('id, role, is_suspended').eq('email', email).maybeSingle();
    if (!u || u.role !== 'INSURANCE_ADMIN' || u.is_suspended) return undefined;
    const { data: au } = await db.auth.admin.getUserById(String(u.id));
    const insurerId = au?.user?.app_metadata?.insurer_id;
    if (!insurerId) return undefined;
    return activeInsurers.find((i) => String(i.id) === String(insurerId));
  } catch {
    return undefined;
  }
}

export async function handleInsurerLoginAction(action: string, ctx: GatewayContext): Promise<ActionResult | null> {
  const { db, params, checkRateLimit, logActivity, RESEND_KEY, reqIp } = ctx;

  switch (action) {
    case 'insurer_request_login_code': {
      const started = Date.now();
      const email = normalizeEmail(params.email);
      if (!email) return json({ error: 'Masukkan alamat email kantor yang valid.' }, 400);
      const emailKey = await sha256Hex(email);
      if (!(await checkRateLimit(`insurer-login-email:${emailKey}`, LOGIN_CODE_REQUESTS_PER_EMAIL_PER_HOUR))) {
        return json({ error: 'Terlalu banyak permintaan kode. Coba lagi dalam 1 jam.' }, 429);
      }

      const generic = json({ data: { sent: true } });
      try {
        const { data: insurers, error } = await db.from('sp_insurers')
          .select('id, name, is_active, pic_email, admin_email')
          .eq('is_active', true);
        if (error) throw error;
        let match = (insurers ?? []).find((i: Record<string, unknown>) =>
          [i.pic_email, i.admin_email].some(e => typeof e === 'string' && e.trim().toLowerCase() === email));

        // v2.18.6 — akun Admin Perusahaan Asuransi yang dibuat lewat wizard
        // admin juga boleh masuk, asal tertaut ke insurer aktif lewat
        // app_metadata.insurer_id (hanya bisa ditulis service role). Dulu
        // akun seperti itu tidak bisa masuk sama sekali: email mereka tidak
        // pernah ada di kolom pic_email/admin_email insurer.
        if (!match) match = await findLinkedInsurer(db, email, insurers ?? []);

        if (match) {
          const cfg = emailConfigFor(RESEND_KEY);
          if (!cfg) {
            console.error('[insurer-login] email belum dikonfigurasi');
          } else {
            // Batalkan kode lama yang belum terpakai untuk email ini.
            const nowIso = new Date().toISOString();
            const cancel = await db.from('sp_insurer_login_codes')
              .update({ consumed_at: nowIso })
              .eq('email', email)
              .is('consumed_at', null);
            if (cancel.error && isMissingTable(cancel.error.message)) {
              await padTo(started);
              return json({ error: UNAVAILABLE }, 503);
            }
            const code = newLoginCode();
            const salt = newSalt();
            const { data: row, error: insErr } = await db.from('sp_insurer_login_codes').insert({
              insurer_id: match.id,
              email,
              code_hash: await hashLoginCode(code, salt),
              salt,
              expires_at: new Date(Date.now() + LOGIN_CODE_TTL_MS).toISOString(),
              ip: reqIp ?? null,
            }).select('id').single();
            if (insErr) {
              if (isMissingTable(insErr.message)) { await padTo(started); return json({ error: UNAVAILABLE }, 503); }
              throw insErr;
            }
            try {
              // v2.11.0: isi dari katalog Email CRM (`insurer-login-code`, terkunci).
              const sent = await sendCatalogEmail({
                db, resendKey: RESEND_KEY, key: 'insurer-login-code', to: email,
                vars: {
                  nama_insurer: String(match.name ?? 'mitra asuransi'),
                  kode: code,
                  menit: String(Math.round(LOGIN_CODE_TTL_MS / 60000)),
                },
                idempotencyKey: `insurer-login:${row.id}`,
              });
              if (!sent.ok) throw new Error('send_failed');
              logActivity(String(match.id), null, 'LOGIN_CODE_SENT', {});
            } catch (err) {
              console.error('[insurer-login] kirim gagal', (err as { status?: number })?.status ?? 0);
            }
          }
        }
      } catch (err) {
        console.error('[insurer-login] request gagal', (err as { message?: string })?.message?.slice(0, 120));
      }
      await padTo(started);
      return generic;
    }

    case 'insurer_verify_login_code': {
      const started = Date.now();
      const email = normalizeEmail(params.email);
      const code = normalizeCode(params.code);
      const wrong = 'Kode salah atau sudah kedaluwarsa.';
      if (!email || !code) return json({ error: wrong }, 400);
      const emailKey = await sha256Hex(email);
      if (!(await checkRateLimit(`insurer-login-verify:${emailKey}`, 20))) {
        return json({ error: 'Terlalu banyak percobaan. Coba lagi dalam 1 jam.' }, 429);
      }

      const { data: row, error } = await db.from('sp_insurer_login_codes')
        .select('id, insurer_id, code_hash, salt, expires_at, attempts, consumed_at')
        .eq('email', email)
        .is('consumed_at', null)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) {
        await padTo(started);
        return isMissingTable(error.message) ? json({ error: UNAVAILABLE }, 503) : json({ error: wrong }, 400);
      }

      const verdict = await checkLoginCode(row as LoginCodeRow | null, code);
      if (verdict !== 'ok') {
        if (row) {
          if (verdict === 'invalid') {
            await db.from('sp_insurer_login_codes')
              .update({ attempts: (row.attempts ?? 0) + 1 })
              .eq('id', row.id);
          } else {
            await db.from('sp_insurer_login_codes')
              .update({ consumed_at: new Date().toISOString() })
              .eq('id', row.id);
          }
        }
        await padTo(started);
        if (verdict === 'expired') return json({ error: 'Kode sudah kedaluwarsa. Minta kode baru.' }, 401);
        if (verdict === 'locked') return json({ error: 'Terlalu banyak percobaan. Minta kode baru.' }, 401);
        const left = row ? Math.max(0, LOGIN_CODE_MAX_ATTEMPTS - (row.attempts ?? 0) - 1) : 0;
        return json({ error: left > 0 ? `Kode salah. Sisa ${left} percobaan.` : wrong }, 401);
      }

      // Konsumsi atomik: hanya satu verifikasi yang boleh menang.
      const { data: claimed } = await db.from('sp_insurer_login_codes')
        .update({ consumed_at: new Date().toISOString() })
        .eq('id', row!.id)
        .is('consumed_at', null)
        .select('id');
      if (!claimed || claimed.length !== 1) { await padTo(started); return json({ error: wrong }, 401); }

      // Insurer masih aktif dan email masih terdaftar untuknya?
      const { data: ins } = await db.from('sp_insurers')
        .select('id, name, is_active, pic_email, admin_email')
        .eq('id', row!.insurer_id)
        .maybeSingle();
      let stillRegistered = !!ins?.is_active && [ins.pic_email, ins.admin_email]
        .some((e: unknown) => typeof e === 'string' && e.trim().toLowerCase() === email);
      if (!stillRegistered && ins?.is_active) {
        // Akun Admin Perusahaan Asuransi yang tertaut (v2.18.6) tetap harus
        // aktif dan masih tertaut ke insurer yang sama saat kode dipakai.
        stillRegistered = !!(await findLinkedInsurer(db, email, [ins]));
      }
      if (!stillRegistered) { await padTo(started); return json({ error: wrong }, 401); }

      const token = crypto.randomUUID();
      const expiresAt = new Date(Date.now() + INSURER_SESSION_TTL_MS).toISOString();
      const { error: tkErr } = await db.from('sp_insurer_auth_tokens').insert({
        insurer_id: ins.id,
        token: null,                       // hanya hash yang disimpan
        token_hash: await sha256Hex(token),
        email,
        expires_at: expiresAt,
      });
      if (tkErr) {
        console.error('[insurer-login] sesi gagal dibuat', tkErr.message?.slice(0, 120));
        await padTo(started);
        return json({ error: UNAVAILABLE }, 503);
      }
      logActivity(String(ins.id), null, 'LOGIN_EMAIL_CODE', {});
      return json({ data: { token, insurer_name: ins.name, expires_at: expiresAt } });
    }

    default:
      return null;
  }
}

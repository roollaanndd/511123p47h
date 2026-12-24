// agentPin.ts — PIN 6 digit agen + kunci idle + reset OTP email.
//
// Semua nilai PIN diterima lewat params, diverifikasi di sini dengan PBKDF2
// yang sama seperti authService.ts, lalu dibuang. Yang tersimpan di DB hanya
// hash berkunci server + salt (format v2, lihat _shared/pin.ts); jejak aktivitas memakai status, bukan PIN. Reset OTP memakai
// tabel sp_pin_resets (hash OTP, TTL 10 menit, 5 attempt) dan Resend.

import type { GatewayContext, ActionResult } from './types.ts';
import { sendCatalogEmail, firstName } from '../../_shared/emailNotify.ts';
import {
  isValidPin, makePinRecord, newOtp, verifyPin, verifyPinRecord, hashPin, newPinSalt,
} from '../../_shared/pin.ts';
import { pinPepperSecrets } from '../../_shared/pinServer.ts';
import { safeError } from '../../_shared/errorMap.ts';

const json = (body: unknown, status = 200): ActionResult => ({ status, body });

const MAX_PIN_ATTEMPTS = 5;
const LOCKOUT_MS = 15 * 60 * 1000;
const OTP_TTL_MS = 10 * 60 * 1000;
const OTP_MAX_ATTEMPTS = 5;
const OTP_RE = /^\d{6}$/;
/** PIN pertama yang dibuat hanya dengan sesi menahan aksi uang selama ini. */
const FIRST_PIN_HOLD_MS = 24 * 60 * 60 * 1000;
const PIN_ACTIONS = new Set([
  'set_pin', 'verify_pin', 'request_pin_reset', 'reset_pin', 'mark_app_downloaded',
]);

const pepperMissing = () => {
  console.error('agentPin: kunci lada PIN tidak tersedia');
  return json({ error: 'PIN belum bisa diperiksa saat ini. Coba lagi nanti.', code: 'PIN_UNAVAILABLE' }, 503);
};

function agentOnly(ctx: GatewayContext): ActionResult | null {
  if (!ctx.caller.spUser) return json({ error: 'No SurePath profile' }, 403);
  if (ctx.caller.role !== 'AGENT') return json({ error: 'Forbidden: agent only' }, 403);
  return null;
}

/**
 * Periksa PIN agen di server. Null berarti PIN benar; selain itu respons siap
 * kirim. Dipakai layar kunci (verify_pin) dan setiap aksi uang (SEC-05), jadi
 * hitungan salah dan kunci 15 menitnya satu untuk semua jalur.
 */
export async function checkAgentPin(ctx: GatewayContext, pin: unknown): Promise<ActionResult | null> {
  const { db, caller, checkRateLimit } = ctx;
  const ownerId = caller.ownerId;
  if (!isValidPin(pin)) return json({ error: 'PIN harus tepat 6 digit angka', code: 'PIN_FORMAT' }, 400);
  if (!(await checkRateLimit(`pin-verify:${ownerId}`, 20))) {
    return json({ error: 'Terlalu banyak percobaan PIN. Coba lagi nanti.' }, 429);
  }
  const now = Date.now();
  const lockedUntil = caller.spUser?.pin_locked_until
    ? Date.parse(String(caller.spUser.pin_locked_until))
    : 0;
  if (Number.isFinite(lockedUntil) && lockedUntil > now) {
    return json({
      error: 'PIN terkunci setelah beberapa kali salah. Coba lagi nanti atau reset lewat email.',
      code: 'PIN_LOCKED',
      locked_until: caller.spUser?.pin_locked_until ?? null,
    }, 423);
  }
  if (!caller.spUser?.pin_hash || !caller.spUser?.pin_salt) {
    return json({ error: 'PIN belum dibuat pada akun ini', code: 'PIN_NOT_SET' }, 409);
  }
  const secrets = pinPepperSecrets();
  if (!secrets.length) return pepperMissing();
  const { ok: matched, upgrade } = await verifyPinRecord(pin, String(caller.spUser.pin_hash), String(caller.spUser.pin_salt), secrets);
  if (!matched) {
    const attempts = Number(caller.spUser?.pin_failed_attempts ?? 0) + 1;
    const locked = attempts >= MAX_PIN_ATTEMPTS;
    const until = locked ? new Date(now + LOCKOUT_MS).toISOString() : null;
    const { error } = await db.from('sp_users').update({
      pin_failed_attempts: locked ? MAX_PIN_ATTEMPTS : attempts,
      pin_locked_until: until,
    }).eq('id', ownerId);
    if (error) { const _err = safeError(error); return json(_err.body, _err.status); }
    return json({
      error: locked
        ? 'PIN terkunci 15 menit. Gunakan reset lewat email.'
        : `PIN salah. Sisa ${MAX_PIN_ATTEMPTS - attempts} percobaan.`,
      code: locked ? 'PIN_LOCKED' : 'PIN_INVALID',
      remaining: Math.max(0, MAX_PIN_ATTEMPTS - attempts),
      locked_until: until,
    }, locked ? 423 : 401);
  }
  const { error } = await db.from('sp_users').update({
    pin_failed_attempts: 0,
    pin_locked_until: null,
  }).eq('id', ownerId);
  if (error) { const _err = safeError(error); return json(_err.body, _err.status); }
  if (upgrade) {
    // Hanya bila hash-nya masih yang tadi diperiksa: reset PIN yang bersamaan tidak ditimpa.
    const { error: upErr } = await db.from('sp_users').update({ pin_hash: upgrade })
      .eq('id', ownerId).eq('pin_hash', caller.spUser.pin_hash);
    if (upErr) console.error('agentPin: hash PIN belum dinaikkan', upErr.code ?? 'unknown');
  }
  return null;
}

/**
 * Sesi yang dicuri cukup untuk membuat PIN pertama, jadi PIN itu belum boleh
 * memindahkan uang selama 24 jam sejak pin_set_at. PIN yang dibuat lewat kode
 * email tidak ditahan: reset_pin menulis used_at kode itu sama persis dengan
 * pin_set_at, dan pasangan itulah buktinya (tidak perlu kolom baru).
 */
async function firstPinHold({ db, caller }: GatewayContext): Promise<ActionResult | null> {
  const setAt = Date.parse(String(caller.spUser?.pin_set_at ?? ''));
  const opensAt = setAt + FIRST_PIN_HOLD_MS;
  if (!Number.isFinite(setAt) || opensAt <= Date.now()) return null;
  const { data: byEmail, error } = await db.from('sp_pin_resets').select('id')
    .eq('user_id', caller.ownerId).eq('used_at', new Date(setAt).toISOString()).limit(1).maybeSingle();
  if (error) { const _err = safeError(error, 503); return json(_err.body, _err.status); }
  if (byEmail) return null;
  const when = new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Jakarta', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit',
  }).format(opensAt);
  return json({
    error: `PIN ini baru dibuat. Demi keamanan, tarik dana dan tukar koin baru bisa mulai ${when} WIB. Perlu lebih cepat? Pilih Lupa PIN, lalu buat ulang PIN dengan kode dari email.`,
    code: 'PIN_HOLD',
    opens_at: new Date(opensAt).toISOString(),
  }, 403);
}

/**
 * Gerbang PIN untuk aksi uang. Aplikasi versi lama belum mengirim PIN sama
 * sekali, jadi pesannya harus menjelaskan apa yang perlu dilakukan.
 */
export async function requirePinForMoney(ctx: GatewayContext): Promise<ActionResult | null> {
  const pin = ctx.params.pin;
  if (pin === undefined || pin === null || pin === '') {
    return json({
      error: 'Masukkan PIN 6 digit untuk melanjutkan. Kalau kolom PIN tidak muncul, perbarui aplikasi SurePath lalu coba lagi.',
      code: 'PIN_REQUIRED',
    }, 403);
  }
  return (await checkAgentPin(ctx, pin)) ?? firstPinHold(ctx);
}

export async function handleAgentPinAction(
  action: string,
  ctx: GatewayContext,
): Promise<ActionResult | null> {
  // Jangan menyentuh aksi di luar domain ini — dispatcher memanggil semua
  // module sampai ada yang menjawab, dan guard peran di sini hanya berlaku
  // untuk aksi PIN.
  if (!PIN_ACTIONS.has(action)) return null;
  // Audit dilakukan dispatcher index.ts (sp_activity_log): nama aksi + status
  // + http_status, tanpa nilai PIN. Tidak perlu logActivity() — itu untuk
  // sp_insurer_activity_log dan akan mencemari jejak keputusan insurer.
  const { db, params, caller, RESEND_KEY, checkRateLimit, reqIp } = ctx;
  const guard = agentOnly(ctx);
  if (guard) return guard;

  const ownerId = caller.ownerId;
  const nowIso = () => new Date().toISOString();

  switch (action) {
    case 'set_pin': {
      if (!isValidPin(params.pin)) return json({ error: 'PIN harus tepat 6 digit angka' }, 400);
      if (!(await checkRateLimit(`pin-set:${ownerId}`, 10))) {
        return json({ error: 'Terlalu banyak percobaan pembuatan PIN. Coba lagi nanti.' }, 429);
      }
      if (caller.spUser?.pin_hash) {
        return json({ error: 'PIN sudah dibuat. Gunakan reset lewat email.' }, 409);
      }
      const [secret] = pinPepperSecrets();
      if (!secret) return pepperMissing();
      const record = await makePinRecord(params.pin, secret);
      const { error } = await db.from('sp_users').update({
        pin_hash: record.hash,
        pin_salt: record.salt,
        pin_set_at: nowIso(),
        pin_failed_attempts: 0,
        pin_locked_until: null,
      }).eq('id', ownerId);
      if (error) { const _err = safeError(error); return json(_err.body, _err.status); }
      return json({ data: { pin_configured: true } });
    }

    case 'verify_pin': {
      const denied = await checkAgentPin(ctx, params.pin);
      return denied ?? json({ data: { verified: true, pin_configured: true } });
    }

    case 'request_pin_reset': {
      if (!caller.email) return json({ error: 'Akun tidak punya email' }, 400);
      if (!RESEND_KEY) return json({ error: 'Pengiriman email reset belum tersedia' }, 503);
      if (!(await checkRateLimit(`pin-reset:${ownerId}`, 3))) {
        return json({ error: 'Terlalu banyak permintaan kode reset. Coba lagi nanti.' }, 429);
      }

      const code = newOtp();
      const salt = newPinSalt();
      const codeHash = await hashPin(code, salt);
      const expiresAt = new Date(Date.now() + OTP_TTL_MS).toISOString();
      const { data: reset, error: insertError } = await db.from('sp_pin_resets').insert({
        user_id: ownerId,
        code_hash: codeHash,
        salt,
        expires_at: expiresAt,
        attempts: 0,
        created_by_ip: reqIp ?? null,
      }).select('id').single();
      if (insertError) { const _err = safeError(insertError); return json(_err.body, _err.status); }

      // v2.11.0: isi dari katalog Email CRM (`pin-reset`, terkunci: selalu terkirim).
      // Idempotency-Key memakai id baris reset: retry tidak mengirim dua kode.
      const mail = await sendCatalogEmail({
        db, resendKey: RESEND_KEY, key: 'pin-reset', to: caller.email,
        vars: { nama: firstName(caller.spUser?.name, 'Mitra'), kode: code, menit: String(Math.round(OTP_TTL_MS / 60000)) },
        idempotencyKey: `pin-reset:${reset.id}`,
      });
      if (!mail.ok) {
        // Jangan biarkan kode yang tidak pernah sampai jadi sampel serangan.
        await db.from('sp_pin_resets').update({ used_at: nowIso() }).eq('id', reset.id);
        return json({ error: 'Gagal mengirim email reset. Coba lagi.' }, 502);
      }
      return json({ data: { sent: true, email: caller.email, expires_at: expiresAt } });
    }

    case 'reset_pin': {
      if (!isValidPin(params.pin)) return json({ error: 'PIN baru harus 6 digit angka' }, 400);
      const code = String(params.code ?? '').trim();
      if (!OTP_RE.test(code)) return json({ error: 'Kode OTP harus 6 digit angka' }, 400);
      if (!(await checkRateLimit(`pin-reset-verify:${ownerId}`, 10))) {
        return json({ error: 'Terlalu banyak percobaan kode. Coba lagi nanti.' }, 429);
      }

      const { data: reset } = await db.from('sp_pin_resets')
        .select('id, code_hash, salt, attempts, expires_at, used_at')
        .eq('user_id', ownerId)
        .is('used_at', null)
        .gt('expires_at', nowIso())
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (!reset) {
        return json({ error: 'Kode reset tidak valid atau sudah kedaluwarsa' }, 400);
      }
      if (Number(reset.attempts ?? 0) >= OTP_MAX_ATTEMPTS) {
        return json({ error: 'Kode reset terkunci. Minta kode baru.' }, 429);
      }
      const matched = await verifyPin(code, String(reset.code_hash), String(reset.salt));
      if (!matched) {
        await db.from('sp_pin_resets').update({
          attempts: Number(reset.attempts ?? 0) + 1,
        }).eq('id', reset.id);
        return json({ error: 'Kode reset salah.' }, 401);
      }

      const [secret] = pinPepperSecrets();
      if (!secret) return pepperMissing();
      const record = await makePinRecord(params.pin, secret);
      // Kode diklaim dulu, sekali pakai, dengan waktu yang sama persis dengan
      // pin_set_at: itu tanda bahwa PIN ini dibuat lewat email (firstPinHold).
      const at = nowIso();
      const { data: claimed, error: claimError } = await db.from('sp_pin_resets').update({ used_at: at })
        .eq('id', reset.id).is('used_at', null).select('id').maybeSingle();
      if (claimError) { const _err = safeError(claimError); return json(_err.body, _err.status); }
      if (!claimed) return json({ error: 'Kode reset sudah dipakai. Minta kode baru.' }, 400);
      const { error: pinError } = await db.from('sp_users').update({
        pin_hash: record.hash,
        pin_salt: record.salt,
        pin_set_at: at,
        pin_failed_attempts: 0,
        pin_locked_until: null,
      }).eq('id', ownerId);
      if (pinError) { const _err = safeError(pinError); return json(_err.body, _err.status); }
      return json({ data: { pin_configured: true, verified: true } });
    }

    case 'mark_app_downloaded': {
      if (caller.spUser?.app_downloaded_at) {
        return json({ data: { app_downloaded_at: caller.spUser.app_downloaded_at } });
      }
      const at = nowIso();
      await db.from('sp_users')
        .update({ app_downloaded_at: at })
        .eq('id', ownerId)
        .is('app_downloaded_at', null);
      const { data: fresh } = await db.from('sp_users')
        .select('app_downloaded_at')
        .eq('id', ownerId)
        .maybeSingle();
      return json({ data: { app_downloaded_at: fresh?.app_downloaded_at ?? at } });
    }
  }

  return null;
}

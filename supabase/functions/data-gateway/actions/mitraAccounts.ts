// mitraAccounts.ts — pengelolaan akun mitra (agen) dari CMS admin.
//
// Tiga aksi, semuanya istimewa dan semuanya dijalankan service_role di sini —
// bukan di browser:
//
//   admin_create_mitra            buat akun auth + profil sp_users sekaligus
//   admin_send_mitra_reset        dorong email setel ulang kata sandi
//   admin_set_mitra_temp_password setel kata sandi sementara (MASTER_ADMIN)
//
// KENAPA TIDAK ADA "LIHAT KATA SANDI".
// Supabase Auth menyimpan bcrypt hash, bukan kata sandinya. Tidak ada jalan
// matematis dari hash ke teks aslinya, jadi "lihat kata sandi" hanya mungkin
// kalau aplikasi ini ikut menyimpan salinan teks terangnya — tepat kebiasaan
// yang audit keamanan 2026-10-23 habis dibersihkan, dan satu kebocoran basis
// data akan menyerahkan kredensial setiap mitra. Penggantinya ada di bawah:
// MASTER_ADMIN bisa MENETAPKAN kata sandi sementara yang ditampilkan sekali,
// dengan paksaan ganti saat login berikutnya. Secara operasional setara
// ("saya bisa membantu mitra yang terkunci"), tanpa menyimpan satu pun kata
// sandi yang bisa dibaca.
import type { GatewayContext, ActionResult } from './types.ts';
import { isUntrustedEmail } from '../../_shared/trust.ts';
import { sanitizeReferralCode, pickUplineMatch, generateUniqueUserCode } from '../../_shared/referral.ts';
import { logB2BActivity } from '../../_shared/b2bActivityLog.ts';
import { matchesFileSignature, normalizeRasterImage } from '../../_shared/fileUploadSecurity.ts';

import { safeError } from '../../_shared/errorMap.ts';
import { generateRecoveryLink, sendRecoveryEmail, type MailOutcome } from './passwordReset.ts';
import { createInvitedAuthUser, sendAccountInvite } from './signupEmail.ts';
const json = (body: unknown, status = 200): ActionResult => ({ status, body });

// Per-kapabilitas, bukan `caller.isAdmin`. ADMIN_ROLES di index.ts memuat
// OPERATOR, FINANCE, dan INSURANCE_ADMIN; membuat akun mitra dan menyentuh
// kredensialnya bukan pekerjaan mereka. Pelajaran yang sama dengan
// FINANCE_ROLES: begitu satu aksi digerbang `isAdmin`, gerbangnya hilang.
const CAN_MANAGE_MITRA_ACCOUNT = ['MASTER_ADMIN', 'ADMIN'];
const CAN_SET_MITRA_PASSWORD = ['MASTER_ADMIN'];
// v2.18.3 — akun internal non-admin yang kata sandinya boleh disetel ulang
// dari panel. ADMIN/MASTER_ADMIN sengaja tidak termasuk: menyetel ulang sandi
// sesama admin adalah jalan pengambilalihan akun.
const RESETTABLE_INTERNAL_ROLES = ['INSURANCE_ADMIN', 'OPERATOR', 'FINANCE', 'FINANCE_MANAGER', 'FINANCE_DIRECTOR'];
// v2.9.17 — kelola pengguna B2B. Hard delete sengaja lebih sempit: menghapus
// akun korporat bisa menghanguskan batch polis lewat FK ON DELETE CASCADE.
const CAN_MANAGE_B2B_USER = ['MASTER_ADMIN', 'ADMIN'];
const CAN_HARD_DELETE_B2B_USER = ['MASTER_ADMIN'];

const APP_ORIGIN = 'https://myinsurepath.com';

function firstName(full: unknown, fallback = 'Kak'): string {
  const n = String(full ?? '').trim().split(/\s+/)[0] ?? '';
  return n.slice(0, 40) || fallback;
}
// AuthGate memakai `?reset=1` untuk tetap di formulir setel ulang alih-alih
// menyelesaikan sesi pemulihan sebagai login biasa (components/AuthGate.tsx).
const RESET_REDIRECT = `${APP_ORIGIN}?reset=1`;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

// `Deno` ada di runtime edge function tapi tidak di program tsc — modul ini
// ikut ditarik ke dalamnya oleh services/__tests__/mitraAccounts.test.ts, yang
// menjalankannya di Node. Dibaca lewat globalThis supaya keduanya aman.
function envGet(key: string): string {
  const deno = (globalThis as { Deno?: { env: { get(k: string): string | undefined } } }).Deno;
  return deno?.env.get(key) ?? '';
}

// Huruf/angka yang ambigu saat didiktekan lewat telepon (0/O, 1/l/I) dibuang —
// kata sandi sementara ini memang diucapkan ke mitra, bukan ditempel.
const PW_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
function generateTempPassword(length = 14): string {
  const bytes = new Uint32Array(length);
  crypto.getRandomValues(bytes);
  let out = '';
  for (let i = 0; i < length; i++) out += PW_ALPHABET[bytes[i] % PW_ALPHABET.length];
  // Satu simbol di posisi tetap supaya tetap lolos kebijakan "harus ada
  // karakter khusus" tanpa membuat panjangnya acak.
  return out.slice(0, 4) + '-' + out.slice(4, 9) + '-' + out.slice(9);
}

// ── v2.9.17 — kelola profil & status pengguna B2B ──────────────────────────
//
// Semua field yang boleh disentuh admin lewat panel korporat. Daftar ini
// sengaja eksplisit: `role`, `verified`, `email`, `b2b_deactivated_*`, dan
// `b2b_profile_version` TIDAK termasuk — mengubahnya dari payload adalah
// privilege escalation / pengabaian audit.
const B2B_EDITABLE_FIELDS = [
  'name', 'phone', 'company_name', 'company_reg_no', 'company_industry',
  'company_npwp', 'company_address', 'pic_ktp',
] as const;
type B2BEditableField = (typeof B2B_EDITABLE_FIELDS)[number];

const B2B_PROFILE_SELECT = [
  'id', 'email', 'role', 'name', 'phone', 'company_name', 'company_reg_no', 'company_industry',
  'company_npwp', 'company_address', 'pic_ktp', 'verified', 'b2b_deactivated_at',
  'b2b_deactivated_by', 'b2b_profile_version', 'created_at',
].join(', ');

// Versi ringan untuk daftar: KTP/NPWP/alamat tidak dikirim ke CMS sama sekali.
function projectB2BProfile(u: Record<string, any>): Record<string, unknown> {
  return {
    id: u.id,
    email: u.email,
    name: u.name ?? null,
    phone: u.phone ?? null,
    company_name: u.company_name ?? null,
    company_reg_no: u.company_reg_no ?? null,
    company_industry: u.company_industry ?? null,
    verified: u.verified ?? null,
    b2b_deactivated_at: u.b2b_deactivated_at ?? null,
    b2b_deactivated_by: u.b2b_deactivated_by ?? null,
    b2b_profile_version: u.b2b_profile_version ?? 1,
    created_at: u.created_at ?? null,
  };
}

// Versi lengkap HANYA untuk admin_get_b2b_user / admin_update_b2b_user.
function projectB2BProfileDetail(u: Record<string, any>): Record<string, unknown> {
  return {
    ...projectB2BProfile(u),
    company_npwp: u.company_npwp ?? null,
    company_address: u.company_address ?? null,
    pic_ktp: u.pic_ktp ?? null,
  };
}

function normalizeB2BEdit(field: B2BEditableField, raw: unknown): { value?: string; code?: string } {
  const text = String(raw ?? '').trim();
  switch (field) {
    case 'name':
      if (!text || text.length > 120) return { code: 'INVALID_NAME' };
      return { value: text };
    case 'company_name':
      if (!text || text.length > 200) return { code: 'INVALID_COMPANY_NAME' };
      return { value: text };
    case 'phone':
      if (text.length > 24 || (text && !/^[+()\d\s-]+$/.test(text))) return { code: 'INVALID_PHONE' };
      return { value: text };
    case 'company_reg_no':
      if (text.length > 64) return { code: 'INVALID_COMPANY_REG_NO' };
      return { value: text };
    case 'company_industry':
      if (text.length > 64) return { code: 'INVALID_COMPANY_INDUSTRY' };
      return { value: text };
    case 'company_address':
      if (text.length > 500) return { code: 'INVALID_COMPANY_ADDRESS' };
      return { value: text };
    case 'company_npwp': {
      // Terima format 00.000.000.000.000-0.000000 maupun digit mentah; simpan digitnya
      // saja supaya pencarian dan validasi konsisten dengan wizard KYC.
      const digits = text.replace(/[.\-\s]/g, '');
      if (digits && !/^\d{15,16}$/.test(digits)) return { code: 'INVALID_COMPANY_NPWP' };
      return { value: digits };
    }
    case 'pic_ktp': {
      const digits = text.replace(/[\s-]/g, '');
      if (digits && !/^\d{16}$/.test(digits)) return { code: 'INVALID_PIC_KTP' };
      return { value: digits };
    }
  }
}

function parseB2BVersion(raw: unknown): number | null {
  const version = Number(raw);
  return Number.isInteger(version) && version >= 1 ? version : null;
}

export async function handleMitraAccountsAction(
  action: string,
  ctx: GatewayContext,
): Promise<ActionResult | null> {
  const { db, params, caller, sendTelegram, checkRateLimit, reqIp, reqUserAgent } = ctx;

  switch (action) {
    // ── Tambah mitra manual ───────────────────────────────────────────────
    //
    // `admin_register_agent` yang lama HANYA menulis baris sp_users, tanpa
    // pengguna auth. Mitranya muncul di daftar CMS tapi tidak pernah bisa
    // masuk — tidak ada kredensial untuk dipakai. Aksi ini membuat keduanya,
    // dengan urutan yang sama seperti pendaftaran sendiri (ensure_profile):
    // pengguna auth dulu, lalu profil dengan id yang sama.
    case 'admin_create_mitra': {
      if (!CAN_MANAGE_MITRA_ACCOUNT.includes(caller.role ?? '')) {
        return json({ error: 'Forbidden: hanya ADMIN atau MASTER_ADMIN' }, 403);
      }

      // Hardening v2.8.16 (typed v2.8.17): pembuatan akun menerbitkan
      // kredensial — tidak ada alasan admin membutuhkan lebih dari segelintir
      // per jam. Gagal tertutup. spUser di-narrow eksplisit (deno: TS18047).
      const adminBucketId = caller.spUser?.id;
      if (!adminBucketId) return json({ error: 'Sesi admin tidak memiliki profil pengguna.' }, 403);
      if (!(await checkRateLimit(`admin:${adminBucketId}`, 10))) {
        return json({ error: 'Terlalu banyak pembuatan akun dalam jam ini. Coba lagi nanti.' }, 429);
      }

      const name = String(params.name ?? '').trim();
      const email = String(params.email ?? '').trim().toLowerCase();
      const phone = String(params.phone ?? '').trim();
      if (!name || !email || !phone) {
        return json({ error: 'name, email, phone wajib diisi' }, 400);
      }
      if (!EMAIL_RE.test(email)) return json({ error: 'Format email tidak valid' }, 400);

      // Gerbang domain yang sama dengan pendaftaran sendiri. MASTER_ADMIN bisa
      // melewatinya: kalau mitra sungguhan memakai domain yang kebetulan masuk
      // daftar, keputusan itu memang keputusan bisnis, bukan keputusan kode.
      if (isUntrustedEmail(email) && caller.role !== 'MASTER_ADMIN') {
        return json({
          error: 'Domain email tersebut tidak bisa menerima email. Minta MASTER_ADMIN bila memang disengaja.',
          code: 'UNTRUSTED_EMAIL_DOMAIN',
        }, 403);
      }

      // Bentrokan diperiksa lebih dulu supaya pesannya jelas, bukan pesan
      // "duplicate key" dari Postgres.
      const { data: existing } = await db.from('sp_users')
        .select('id, email, role').eq('email', email).maybeSingle();
      if (existing) {
        return json({
          error: `Email ${email} sudah terdaftar sebagai ${existing.role ?? 'pengguna'}.`,
          code: 'EMAIL_TAKEN',
        }, 409);
      }

      // 'invite'  → mitra menerima email undangan dan menyetel sandinya sendiri.
      // 'temp'    → kata sandi sementara ditampilkan sekali ke admin.
      const mode = params.mode === 'temp' ? 'temp' : 'invite';
      if (mode === 'temp' && !CAN_SET_MITRA_PASSWORD.includes(caller.role ?? '')) {
        return json({ error: 'Forbidden: kata sandi sementara hanya MASTER_ADMIN' }, 403);
      }

      const tempPassword = mode === 'temp' ? generateTempPassword() : null;
      const authMeta = { name, phone, role: 'AGENT', created_by_admin: caller.email };

      let authUserId: string | null = null;
      if (mode === 'temp') {
        const { data: created, error: createErr } = await db.auth.admin.createUser({
          email,
          password: tempPassword!,
          email_confirm: true,
          user_metadata: { ...authMeta, must_change_password: true },
        });
        if (createErr) { const _err = safeError(createErr); return json(_err.body, _err.status); }
        authUserId = created.user?.id ?? null;
      } else {
        // v2.18.6 — bukan inviteUserByEmail (SMTP bawaan Supabase, surat
        // tidak sampai). Akun dibuat tanpa surat; undangan dikirim lewat
        // Resend (`account-invite`) setelah profil tersimpan.
        const invited = await createInvitedAuthUser(db, email, authMeta);
        if (invited.error) { const _err = safeError(invited.error); return json(_err.body, _err.status); }
        authUserId = invited.id;
      }
      if (!authUserId) return json({ error: 'Gagal membuat akun auth' }, 500);

      // Cerminan cabang AGENT di ensure_profile — nilai default yang sama,
      // supaya mitra buatan admin tidak berbeda dari mitra yang mendaftar
      // sendiri.
      const insertRow: Record<string, unknown> = {
        id: authUserId,
        email,
        name,
        phone,
        ktp: params.ktp ?? null,
        address: params.address ?? null,
        role: 'AGENT',
        // v2.8.9 — kode mitra dicek unik sebelum dipakai (benturan kode membuat
        // lookup upline berbasis kode gagal senyap; lihat _shared/referral.ts).
        agent_code: await generateUniqueUserCode(db, 'AGENT'),
        commission_rate: 0.1,
        monthly_target: 50000000,
        trust_score: 80,
        // Mitra buatan admin tetap melewati verifikasi seperti yang lain.
        // Admin yang sama bisa langsung menekan Approve setelahnya; itu
        // tercatat terpisah lewat admin_verify_agent.
        verified: false,
      };

      // Upline opsional — dicocokkan ke referral_code atau agent_code, dengan
      // nilai yang dibersihkan lebih dulu. Interpolasi mentah ke .or() adalah
      // kelas bug injeksi filter yang ditutup di v2.6.18.
      // v2.8.9 — kandidat diambil semua lalu dipilih deterministik
      // (pickUplineMatch): kode duplikat dulu membuat maybeSingle() gagal
      // senyap dan admin melihat "kode tidak ditemukan" untuk kode yang
      // sebenarnya ada; pencocokan juga kini case-insensitive.
      const uplineCode = sanitizeReferralCode(params.upline_code);
      if (uplineCode) {
        const { data: uplineCandidates } = await db.from('sp_users')
          .select('id, agent_code, referral_code')
          .or(`agent_code.ilike.${uplineCode},referral_code.ilike.${uplineCode}`)
          .order('created_at', { ascending: true })
          .limit(5);
        const upline = pickUplineMatch(uplineCandidates, uplineCode);
        if (!upline) {
          await db.auth.admin.deleteUser(authUserId).catch(() => {});
          return json({ error: `Kode upline ${uplineCode} tidak ditemukan`, code: 'UPLINE_NOT_FOUND' }, 400);
        }
        insertRow.upline_id = upline.id;
      }

      const { data: profile, error: profileErr } = await db.from('sp_users')
        .insert(insertRow).select().single();
      if (profileErr) {
        // Tanpa langkah ini kegagalan di sini meninggalkan pengguna auth tanpa
        // profil: mitranya bisa masuk, tidak punya baris sp_users, dan
        // ensure_profile akan membuatkannya sebagai CUSTOMER.
        await db.auth.admin.deleteUser(authUserId).catch(() => {});
        { const _err = safeError(profileErr); return json(_err.body, _err.status); }
      }

      db.from('sp_admin_notifications').insert({
        type: 'NEW_AGENT',
        title: 'Mitra Ditambahkan Manual',
        body: `${name} (${email}) ditambahkan oleh ${caller.email}.`,
        read: false,
        metadata: { user_id: profile.id, role: 'AGENT', email, created_by: caller.email, mode },
      }).then(() => {}, () => {});

      sendTelegram(
        `Mitra Baru (manual) - SurePath\n\n` +
        `Nama: ${name}\nEmail: ${email}\nHP: ${phone || '-'}\n` +
        `Ditambahkan oleh: ${caller.email}\n` +
        `Mode: ${mode === 'temp' ? 'kata sandi sementara' : 'email undangan'}`,
      );

      const inviteEmail: MailOutcome | 'not_applicable' = mode === 'temp' ? 'not_applicable'
        : await sendAccountInvite(ctx, { email, name, role: 'AGENT', idempotencyKey: `account-invite:${profile.id}` });

      return json({
        data: profile,
        mode,
        // Ditampilkan sekali di CMS lalu hilang. Tidak pernah ditulis ke
        // tabel mana pun — sp_activity_log pun hanya menyimpan NAMA kunci
        // parameter, bukan nilainya (lihat recordActivity di index.ts).
        temp_password: tempPassword,
        invite_email: inviteEmail,
      });
    }

    // ── B2B korporat: pendaftaran pengguna oleh admin (v2.7.56) ────────────
    //
    // User B2B_CLIENT butuh akun auth (email + kata sandi) dan profil
    // sp_users dengan pengikatan perusahaan — dipakai b2b_bulk_* untuk
    // mengikat batch ke client_id. Dua mode, mengikuti konvensi
    // admin_create_mitra:
    //   'password' → admin menyetel kata sandi secara manual (hanya
    //                MASTER_ADMIN). v2.8.8: sandi BERLAKU PERMANEN — tanpa
    //                wajib ganti — kecuali require_change: true eksplisit.
    //   'invite'   → email undangan; user menyetel sandinya sendiri.
    case 'admin_create_b2b_user': {
      if (!CAN_MANAGE_MITRA_ACCOUNT.includes(caller.role ?? '')) {
        return json({ error: 'Forbidden: hanya ADMIN atau MASTER_ADMIN' }, 403);
      }

      // Hardening v2.8.16 (typed v2.8.17): sama seperti admin_create_mitra —
      // akun B2B menerbitkan sandi manual, dibatasi per admin per jam.
      const b2bAdminBucketId = caller.spUser?.id;
      if (!b2bAdminBucketId) return json({ error: 'Sesi admin tidak memiliki profil pengguna.' }, 403);
      if (!(await checkRateLimit(`admin:${b2bAdminBucketId}`, 10))) {
        return json({ error: 'Terlalu banyak pembuatan akun dalam jam ini. Coba lagi nanti.' }, 429);
      }

      const name = String(params.name ?? '').trim();
      const email = String(params.email ?? '').trim().toLowerCase();
      const phone = String(params.phone ?? '').trim();
      const companyName = String(params.company_name ?? '').trim();
      const companyRegNo = String(params.company_reg_no ?? '').trim();
      const companyIndustry = String(params.company_industry ?? '').trim();
      // v2.9.17 — wizard sudah mengumpulkan NPWP/alamat/KTP PIC, tetapi field
      // text itu dulu dibuang sebelum insert. Simpan (dinormalisasi) agar panel
      // edit tidak diberi data kosong pada akun yang baru dibuat.
      const kycFields: Record<string, string> = {};
      for (const field of ['company_npwp', 'company_address', 'pic_ktp'] as const) {
        if (params[field] === undefined || params[field] === null || String(params[field]).trim() === '') continue;
        const normalized = normalizeB2BEdit(field, params[field]);
        if (normalized.code) {
          return json({ error: `Nilai ${field} tidak valid`, code: normalized.code }, 400);
        }
        kycFields[field] = normalized.value!;
      }
      if (!name || !email || !phone || !companyName) {
        return json({ error: 'name, email, phone, company_name wajib diisi' }, 400);
      }
      if (!EMAIL_RE.test(email)) return json({ error: 'Format email tidak valid' }, 400);
      if (isUntrustedEmail(email) && caller.role !== 'MASTER_ADMIN') {
        return json({
          error: 'Domain email tersebut tidak bisa menerima email. Minta MASTER_ADMIN bila memang disengaja.',
          code: 'UNTRUSTED_EMAIL_DOMAIN',
        }, 403);
      }

      const mode = params.mode === 'invite' ? 'invite' : 'password';
      let manualPassword: string | null = null;
      let requireChange = false;
      if (mode === 'password') {
        // Kata sandi manual hanya oleh MASTER_ADMIN — ADMIN memakai invite.
        if (!CAN_SET_MITRA_PASSWORD.includes(caller.role ?? '')) {
          return json({ error: 'Forbidden: kata sandi manual hanya MASTER_ADMIN (ADMIN memakai mode undangan)' }, 403);
        }
        manualPassword = String(params.password ?? '');
        // Kebijakan kata sandi: panjang + keragaman kelas karakter.
        if (manualPassword.length < 10) {
          return json({ error: 'Kata sandi minimal 10 karakter' }, 400);
        }
        const classes = [/[a-z]/, /[A-Z]/, /[0-9]/, /[^A-Za-z0-9]/].filter((re) => re.test(manualPassword!)).length;
        if (classes < 3) {
          return json({ error: 'Kata sandi harus memuat minimal 3 dari 4 kelas karakter (huruf kecil, huruf besar, angka, simbol)' }, 400);
        }
        // v2.8.8 — kata sandi manual B2B berlaku PERMANEN: tanpa
        // must_change_password, pengguna langsung login dengan sandi yang
        // di-set admin. require_change: true mengembalikan perilaku lama
        // bila suatu saat dibutuhkan.
        requireChange = params.require_change === true;
      }

      const { data: existing } = await db.from('sp_users')
        .select('id, email, role').eq('email', email).maybeSingle();
      if (existing) {
        return json({
          error: `Email ${email} sudah terdaftar sebagai ${existing.role ?? 'pengguna'}.`,
          code: 'EMAIL_TAKEN',
        }, 409);
      }

      const authMeta = { name, phone, role: 'B2B_CLIENT', company_name: companyName, created_by_admin: caller.email };

      let authUserId: string | null = null;
      if (mode === 'password') {
        const { data: created, error: createErr } = await db.auth.admin.createUser({
          email,
          password: manualPassword!,
          email_confirm: true,
          // v2.8.8 — tanpa must_change_password: sandi manual B2B berlaku
          // permanen (kecuali require_change eksplisit, lihat di atas).
          user_metadata: { ...authMeta, ...(requireChange ? { must_change_password: true } : {}) },
        });
        if (createErr) { const _err = safeError(createErr); return json(_err.body, _err.status); }
        authUserId = created.user?.id ?? null;
      } else {
        // v2.18.6 — bukan inviteUserByEmail (SMTP bawaan Supabase, surat
        // tidak sampai). Akun dibuat tanpa surat; undangan dikirim lewat
        // Resend (`account-invite`) setelah profil tersimpan.
        const invited = await createInvitedAuthUser(db, email, authMeta);
        if (invited.error) { const _err = safeError(invited.error); return json(_err.body, _err.status); }
        authUserId = invited.id;
      }
      if (!authUserId) return json({ error: 'Gagal membuat akun auth' }, 500);

      const insertRow: Record<string, unknown> = {
        id: authUserId,
        email,
        name,
        phone,
        role: 'B2B_CLIENT',
        // B2B bukan mitra agen — tidak melalui verifikasi agen.
        verified: true,
      };
      let profileErr: { message: string } | null = null;
      // Kolom company_* hidup di database produksi (drift yang didokumentasikan
      // DATABASE_STATE.md) — bila belum ada, simpan profil tanpanya agar
      // pendaftaran tetap berhasil dan bisa dilengkapi dari portal B2B.
      const withCompany = await db.from('sp_users').insert({
        ...insertRow,
        company_name: companyName,
        ...(companyRegNo ? { company_reg_no: companyRegNo } : {}),
        ...(companyIndustry ? { company_industry: companyIndustry } : {}),
        ...kycFields,
      }).select().single();
      let profile = withCompany.data;
      profileErr = withCompany.error;
      if (profileErr && /company_/i.test(profileErr.message)) {
        const retry = await db.from('sp_users').insert(insertRow).select().single();
        profile = retry.data;
        profileErr = retry.error;
      }
      if (profileErr || !profile) {
        // Pengguna auth tanpa profil akan di-addBack ensure_profile sebagai
        // CUSTOMER — hapus agar tidak ada akun setengah jadi.
        await db.auth.admin.deleteUser(authUserId).catch(() => {});
        if (profileErr) console.error('[data-gateway] mitra profile insert failed:', profileErr.message);
        return json({ error: 'Gagal membuat profil' }, 400);
      }

      db.from('sp_admin_notifications').insert({
        type: 'B2B_USER_CREATED',
        title: 'Pengguna B2B Baru',
        body: `${companyName} — ${name} (${email}) didaftarkan oleh ${caller.email}.`,
        read: false,
        metadata: { user_id: profile.id, role: 'B2B_CLIENT', email, company_name: companyName, created_by: caller.email, mode },
      }).then(() => {}, () => {});

      sendTelegram(
        `Pengguna B2B Baru - SurePath\n\n` +
        `Perusahaan: ${companyName}\nNama: ${name}\nEmail: ${email}\nHP: ${phone || '-'}\n` +
        `Ditambahkan oleh: ${caller.email}\n` +
        `Mode: ${mode === 'password' ? 'kata sandi manual' : 'email undangan'}`,
      );

      return json({
        data: profile,
        mode,
        // Kata sandi manual ditampilkan SEKALI di CMS dan tidak pernah
        // disimpan di tabel mana pun. v2.8.8: sandi ini berlaku permanen —
        // pengguna langsung login dengannya tanpa wajib ganti.
        temp_password: mode === 'password' ? manualPassword : null,
        invite_email: mode === 'password' ? 'not_applicable'
          : await sendAccountInvite(ctx, { email, name, role: 'B2B_CLIENT', idempotencyKey: `account-invite:${profile.id}` }),
      });
    }

    case 'admin_list_b2b_users': {
      if (!CAN_MANAGE_MITRA_ACCOUNT.includes(caller.role ?? '')) {
        return json({ error: 'Forbidden: hanya ADMIN atau MASTER_ADMIN' }, 403);
      }
      const { data, error } = await db.from('sp_users')
        .select('*')
        .eq('role', 'B2B_CLIENT')
        .order('created_at', { ascending: false })
        .limit(500);
      if (error) { const _err = safeError(error); return json(_err.body, _err.status); }
      // Proyeksi eksplisit — KTP/NPWP tidak ikut ke daftar. Panel edit memanggil
      // admin_get_b2b_user terpisah hanya saat admin membuka modal edit.
      const users = (data ?? []).map((u: Record<string, any>) => projectB2BProfile(u));
      return json({ data: users });
    }

    // ── v2.9.17: detail profil B2B untuk modal edit ─────────────────────────
    case 'admin_get_b2b_user': {
      if (!CAN_MANAGE_B2B_USER.includes(caller.role ?? '')) {
        return json({ error: 'Forbidden: hanya ADMIN atau MASTER_ADMIN' }, 403);
      }
      const userId = String(params.user_id ?? '').trim();
      if (!userId) return json({ error: 'user_id wajib diisi' }, 400);

      const { data: target, error: targetErr } = await db.from('sp_users')
        .select(B2B_PROFILE_SELECT).eq('id', userId).maybeSingle();
      if (targetErr) { const _err = safeError(targetErr); return json(_err.body, _err.status); }
      if (!target || target.role !== 'B2B_CLIENT') {
        return json({ error: 'Pengguna B2B tidak ditemukan' }, 404);
      }
      return json({ data: projectB2BProfileDetail(target) });
    }

    // ── v2.9.17: edit profil/KYC B2B (whitelist + optimistic lock) ──────────
    case 'admin_update_b2b_user': {
      if (!CAN_MANAGE_B2B_USER.includes(caller.role ?? '')) {
        return json({ error: 'Forbidden: hanya ADMIN atau MASTER_ADMIN' }, 403);
      }
      const userId = String(params.user_id ?? '').trim();
      if (!userId) return json({ error: 'user_id wajib diisi' }, 400);

      const expectedVersion = parseB2BVersion(params.expected_version);
      if (!expectedVersion) {
        return json({ error: 'expected_version tidak valid', code: 'INVALID_VERSION' }, 400);
      }

      const { data: target, error: targetErr } = await db.from('sp_users')
        .select(B2B_PROFILE_SELECT).eq('id', userId).maybeSingle();
      if (targetErr) { const _err = safeError(targetErr); return json(_err.body, _err.status); }
      if (!target || target.role !== 'B2B_CLIENT') {
        return json({ error: 'Pengguna B2B tidak ditemukan' }, 404);
      }

      const patch: Record<string, string> = {};
      const changedFields: string[] = [];
      for (const field of B2B_EDITABLE_FIELDS) {
        if (!(field in params)) continue;
        const normalized = normalizeB2BEdit(field, params[field]);
        if (normalized.code) {
          return json({ error: `Nilai ${field} tidak valid`, code: normalized.code }, 400);
        }
        patch[field] = normalized.value!;
        changedFields.push(field);
      }
      if (changedFields.length === 0) {
        return json({ error: 'Tidak ada field yang boleh diedit', code: 'NO_EDITABLE_FIELDS' }, 400);
      }

      const nextVersion = expectedVersion + 1;
      const { data: updated, error: updateErr } = await db.from('sp_users')
        .update({ ...patch, b2b_profile_version: nextVersion })
        .eq('id', userId)
        .eq('role', 'B2B_CLIENT')
        .eq('b2b_profile_version', expectedVersion)
        .select(B2B_PROFILE_SELECT)
        .maybeSingle();
      if (updateErr) { const _err = safeError(updateErr); return json(_err.body, _err.status); }
      if (!updated) {
        return json({
          error: 'Data pengguna sudah berubah. Muat ulang lalu coba lagi.',
          code: 'VERSION_CONFLICT',
        }, 409);
      }

      // Audit menyimpan NAMA field saja. Nilai KTP/NPWP/alamat tidak pernah
      // disalin ke log — lihat _shared/b2bActivityLog.ts.
      logB2BActivity(db, {
        clientId: target.id,
        actorRole: caller.role ?? 'ADMIN',
        actorEmail: caller.email,
        action: 'b2b_user_profile_updated',
        summary: `Admin memperbarui profil korporat ${target.company_name ?? target.email}.`,
        detail: { changed_fields: changedFields, from_version: expectedVersion, to_version: nextVersion },
        ip: reqIp,
        userAgent: reqUserAgent,
      });

      return json({ data: projectB2BProfileDetail(updated) });
    }

    // ── v2.9.17: nonaktifkan / aktifkan akun B2B ────────────────────────────
    case 'admin_set_b2b_user_active': {
      if (!CAN_MANAGE_B2B_USER.includes(caller.role ?? '')) {
        return json({ error: 'Forbidden: hanya ADMIN atau MASTER_ADMIN' }, 403);
      }
      const userId = String(params.user_id ?? '').trim();
      if (!userId) return json({ error: 'user_id wajib diisi' }, 400);
      const active = params.active === true;

      const { data: target, error: targetErr } = await db.from('sp_users')
        .select(B2B_PROFILE_SELECT).eq('id', userId).maybeSingle();
      if (targetErr) { const _err = safeError(targetErr); return json(_err.body, _err.status); }
      if (!target || target.role !== 'B2B_CLIENT') {
        return json({ error: 'Pengguna B2B tidak ditemukan' }, 404);
      }
      const isDeactivated = !!target.b2b_deactivated_at;
      if (active && !isDeactivated) {
        return json({ error: 'Akun sudah aktif', code: 'ALREADY_ACTIVE' }, 409);
      }
      if (!active && isDeactivated) {
        return json({ error: 'Akun sudah dinonaktifkan', code: 'ALREADY_DEACTIVATED' }, 409);
      }

      const version = parseB2BVersion(target.b2b_profile_version ?? 1) ?? 1;
      const nextVersion = version + 1;
      const { data: updated, error: updateErr } = await db.from('sp_users')
        .update(active
          ? {
              b2b_deactivated_at: null,
              b2b_deactivated_by: null,
              b2b_profile_version: nextVersion,
            }
          : {
              b2b_deactivated_at: new Date().toISOString(),
              b2b_deactivated_by: caller.spUser?.id ?? null,
              b2b_profile_version: nextVersion,
            })
        .eq('id', userId)
        .eq('role', 'B2B_CLIENT')
        .eq('b2b_profile_version', version)
        .select(B2B_PROFILE_SELECT)
        .maybeSingle();
      if (updateErr) { const _err = safeError(updateErr); return json(_err.body, _err.status); }
      if (!updated) {
        return json({
          error: 'Data pengguna sudah berubah. Muat ulang lalu coba lagi.',
          code: 'VERSION_CONFLICT',
        }, 409);
      }

      logB2BActivity(db, {
        clientId: target.id,
        actorRole: caller.role ?? 'ADMIN',
        actorEmail: caller.email,
        action: active ? 'b2b_user_reactivated' : 'b2b_user_deactivated',
        summary: active
          ? `Admin mengaktifkan kembali akun korporat ${target.company_name ?? target.email}.`
          : `Admin menonaktifkan akun korporat ${target.company_name ?? target.email}.`,
        detail: { active, from_version: version, to_version: nextVersion },
        ip: reqIp,
        userAgent: reqUserAgent,
      });

      return json({ data: projectB2BProfile(updated) });
    }

    // ── v2.9.17: hapus permanen (MASTER_ADMIN, bersyarat) ───────────────────
    case 'admin_delete_b2b_user': {
      if (!CAN_HARD_DELETE_B2B_USER.includes(caller.role ?? '')) {
        return json({ error: 'Forbidden: hanya MASTER_ADMIN' }, 403);
      }
      const userId = String(params.user_id ?? '').trim();
      const confirmEmail = String(params.confirm_email ?? '').trim().toLowerCase();
      if (!userId || !confirmEmail) {
        return json({ error: 'user_id dan confirm_email wajib diisi' }, 400);
      }
      if (userId === caller.authId || userId === caller.spUser?.id) {
        return json({ error: 'Tidak bisa menghapus akun sendiri' }, 403);
      }

      const { data: target, error: targetErr } = await db.from('sp_users')
        .select(B2B_PROFILE_SELECT).eq('id', userId).maybeSingle();
      if (targetErr) { const _err = safeError(targetErr); return json(_err.body, _err.status); }
      if (!target || target.role !== 'B2B_CLIENT') {
        return json({ error: 'Pengguna B2B tidak ditemukan' }, 404);
      }
      if (confirmEmail !== String(target.email ?? '').toLowerCase()) {
        return json({ error: 'Email konfirmasi tidak cocok', code: 'CONFIRMATION_MISMATCH' }, 400);
      }

      // FK sp_b2b_batches.client_id → sp_users ON DELETE CASCADE. Satu batch
      // saja berarti menghapus seluruh item polis + pembayaran terkait.
      const { data: batches, error: batchErr } = await db.from('sp_b2b_batches')
        .select('id, status').eq('client_id', userId);
      if (batchErr) { const _err = safeError(batchErr); return json(_err.body, _err.status); }
      if ((batches ?? []).length > 0) {
        return json({
          error: `Pengguna masih memiliki ${(batches ?? []).length} batch polis. Selesaikan atau batalkan batch terlebih dahulu.`,
          code: 'ACTIVE_BATCHES',
          batch_count: (batches ?? []).length,
        }, 409);
      }

      // Audit DITULIS DAHULU: fire-and-forget helper tidak cukup untuk aksi
      // penghapusan. client_id pada tabel log bersifat ON DELETE SET NULL,
      // jadi identitas klien disimpan redup di summary (bukan relapse FK).
      const { error: auditErr } = await db.from('sp_b2b_activity_log').insert({
        client_id: target.id,
        actor_role: caller.role ?? 'MASTER_ADMIN',
        actor_email: caller.email,
        batch_id: null,
        batch_number: null,
        action: 'b2b_user_deleted',
        summary: `MASTER_ADMIN menghapus akun korporat ${target.company_name ?? '(tanpa nama)'} (${target.email}).`,
        detail: { user_id: target.id, company_name: target.company_name ?? null },
        ip: reqIp,
        user_agent: reqUserAgent,
      });
      if (auditErr) return json({ error: 'Gagal menulis audit penghapusan', code: 'AUDIT_WRITE_FAILED' }, 500);

      const { error: delErr } = await db.from('sp_users').delete().eq('id', userId);
      if (delErr) { const _err = safeError(delErr); return json(_err.body, _err.status); }
      await db.auth.admin.deleteUser(String(target.id)).catch(() => {});

      return json({ data: { id: target.id, email: target.email } });
    }

    // ── Buat pengguna internal (ADMIN/FINANCE/OPERATOR/INSURANCE_ADMIN) ────
    //
    // Pengganti `admin_invite_user` lama yang hanya memberi mode undangan.
    // Pola sama persis dengan admin_create_mitra & admin_create_b2b_user:
    //   'invite'   → ADMIN atau MASTER_ADMIN; penerima menyetel sandi sendiri.
    //   'password' → MASTER_ADMIN only; sandi manual, tampil sekali, wajib
    //                diganti saat login pertama (must_change_password).
    //
    // Matriks role mencerminkan admin_update_user:
    //   - MASTER_ADMIN dan ADMIN hanya boleh dibuat MASTER_ADMIN
    //     (anti-privilege-escalation — ADMIN tidak bisa membuat ADMIN baru).
    //   - Role lain (OPERATOR/FINANCE*/INSURANCE_ADMIN) boleh dibuat ADMIN
    //     atau MASTER_ADMIN.
    case 'admin_create_internal_user': {
      if (!CAN_MANAGE_MITRA_ACCOUNT.includes(caller.role ?? '')) {
        return json({ error: 'Forbidden: hanya ADMIN atau MASTER_ADMIN' }, 403);
      }

      const name = String(params.name ?? '').trim();
      const email = String(params.email ?? '').trim().toLowerCase();
      const role = String(params.role ?? '').trim().toUpperCase();
      const phone = params.phone ? String(params.phone).trim() : null;

      if (!name || !email || !role) {
        return json({ error: 'name, email, role wajib diisi' }, 400);
      }
      if (!EMAIL_RE.test(email)) return json({ error: 'Format email tidak valid' }, 400);

      // Role yang boleh dibuat lewat jalur ini — hanya pengguna internal.
      // AGENT pakai admin_create_mitra, B2B_CLIENT pakai admin_create_b2b_user,
      // CUSTOMER tidak dibuat admin.
      const INTERNAL_ROLES = new Set([
        'ADMIN', 'MASTER_ADMIN',
        'FINANCE', 'FINANCE_MANAGER', 'FINANCE_DIRECTOR',
        'INSURANCE_ADMIN', 'OPERATOR',
      ]);
      if (!INTERNAL_ROLES.has(role)) {
        return json({ error: `Role ${role} bukan role internal. Gunakan admin_create_mitra untuk AGENT atau admin_create_b2b_user untuk B2B_CLIENT.` }, 400);
      }
      // Anti-eskalasi: hanya MASTER_ADMIN yang bisa membuat ADMIN/MASTER_ADMIN.
      if ((role === 'ADMIN' || role === 'MASTER_ADMIN') && caller.role !== 'MASTER_ADMIN') {
        return json({ error: `Hanya MASTER_ADMIN yang boleh membuat role ${role}.` }, 403);
      }

      // Domain gate — mitra saja yang lewat; staf internal selalu pakai
      // domain yang kami percaya.
      if (isUntrustedEmail(email) && caller.role !== 'MASTER_ADMIN') {
        return json({
          error: 'Domain email tersebut tidak bisa menerima email. Minta MASTER_ADMIN bila memang disengaja.',
          code: 'UNTRUSTED_EMAIL_DOMAIN',
        }, 403);
      }

      // Bentrokan dulu, pesan lebih jelas dibanding "duplicate key".
      const { data: existing } = await db.from('sp_users')
        .select('id, email, role').eq('email', email).maybeSingle();
      if (existing) {
        return json({
          error: `Email ${email} sudah terdaftar sebagai ${existing.role ?? 'pengguna'}.`,
          code: 'EMAIL_TAKEN',
        }, 409);
      }

      // v2.18.6 — Admin Perusahaan Asuransi wajib ditautkan ke satu insurer.
      // Dulu wizard meminta "Penanggung Penugasan" sebagai teks bebas lalu
      // membuangnya, sehingga akun itu tidak bisa masuk ke Insurer App.
      // Tautan disimpan di app_metadata (hanya bisa ditulis service role,
      // tidak bisa diubah pemilik akun lewat updateUser).
      let linkedInsurer: { id: string; name: string } | null = null;
      if (role === 'INSURANCE_ADMIN' && params.insurer_id) {
        const { data: ins } = await db.from('sp_insurers')
          .select('id, name').eq('id', String(params.insurer_id)).maybeSingle();
        if (!ins) return json({ error: 'Perusahaan asuransi tidak ditemukan.', code: 'INSURER_NOT_FOUND' }, 400);
        linkedInsurer = { id: String(ins.id), name: String(ins.name ?? '') };
      }

      const mode = params.mode === 'password' ? 'password' : 'invite';
      let manualPassword: string | null = null;
      if (mode === 'password') {
        if (!CAN_SET_MITRA_PASSWORD.includes(caller.role ?? '')) {
          return json({ error: 'Forbidden: kata sandi manual hanya MASTER_ADMIN (ADMIN memakai mode undangan)' }, 403);
        }
        manualPassword = String(params.password ?? '');
        if (manualPassword.length < 10) {
          return json({ error: 'Kata sandi minimal 10 karakter' }, 400);
        }
        const classes = [/[a-z]/, /[A-Z]/, /[0-9]/, /[^A-Za-z0-9]/].filter((re) => re.test(manualPassword!)).length;
        if (classes < 3) {
          return json({ error: 'Kata sandi harus memuat minimal 3 dari 4 kelas karakter (huruf kecil, huruf besar, angka, simbol)' }, 400);
        }
      }

      const authMeta = {
        name,
        ...(phone ? { phone } : {}),
        role,
        created_by_admin: caller.email,
      };

      let authUserId: string | null = null;
      if (mode === 'password') {
        const { data: created, error: createErr } = await db.auth.admin.createUser({
          email,
          password: manualPassword!,
          email_confirm: true,
          user_metadata: { ...authMeta, must_change_password: true },
        });
        if (createErr) { const _err = safeError(createErr); return json(_err.body, _err.status); }
        authUserId = created.user?.id ?? null;
      } else {
        // v2.18.6 — bukan inviteUserByEmail (SMTP bawaan Supabase, surat
        // tidak sampai). Akun dibuat tanpa surat; undangan dikirim lewat
        // Resend (`account-invite`) setelah profil tersimpan.
        const invited = await createInvitedAuthUser(db, email, authMeta);
        if (invited.error) { const _err = safeError(invited.error); return json(_err.body, _err.status); }
        authUserId = invited.id;
      }
      if (!authUserId) return json({ error: 'Gagal membuat akun auth' }, 500);

      if (linkedInsurer) {
        const { error: linkErr } = await db.auth.admin.updateUserById(authUserId, {
          app_metadata: { insurer_id: linkedInsurer.id },
        });
        if (linkErr) {
          await db.auth.admin.deleteUser(authUserId).catch(() => {});
          const _err = safeError(linkErr); return json(_err.body, _err.status);
        }
      }

      const insertRow: Record<string, unknown> = {
        id: authUserId,
        email,
        name,
        role,
        ...(phone ? { phone } : {}),
        ...(linkedInsurer ? { company_name: linkedInsurer.name } : {}),
        verified: true, // staf internal tidak melalui verifikasi dokumen
      };

      const { data: profile, error: profileErr } = await db.from('sp_users')
        .insert(insertRow).select().single();
      if (profileErr) {
        // Hindari akun auth yatim — ensure_profile akan membuatnya sebagai
        // CUSTOMER kalau ditinggal, dan itu lebih buruk daripada gagal total.
        await db.auth.admin.deleteUser(authUserId).catch(() => {});
        { const _err = safeError(profileErr); return json(_err.body, _err.status); }
      }

      db.from('sp_admin_notifications').insert({
        type: 'NEW_INTERNAL_USER',
        title: 'Pengguna Internal Baru',
        body: `${name} (${email}) ditambahkan sebagai ${role} oleh ${caller.email}.`,
        read: false,
        metadata: { user_id: profile.id, role, email, created_by: caller.email, mode },
      }).then(() => {}, () => {});

      sendTelegram(
        `Pengguna Internal Baru - SurePath\n\n` +
        `Nama: ${name}\nEmail: ${email}\nRole: ${role}\n` +
        `Ditambahkan oleh: ${caller.email}\n` +
        `Mode: ${mode === 'password' ? 'kata sandi manual' : 'email undangan'}`,
      );

      // v2.18.3 — admin perusahaan asuransi selalu menerima email sambutan
      // lewat Resend, termasuk pada mode kata sandi manual (yang sebelumnya
      // tidak mengirim apa pun). Isinya tautan atur kata sandi milik sendiri;
      // kata sandi manual tidak pernah ditulis ke email.
      let welcomeEmail: MailOutcome | 'not_applicable' = 'not_applicable';
      if (role === 'INSURANCE_ADMIN') {
        welcomeEmail = await sendRecoveryEmail(ctx, {
          email,
          key: 'welcome-insurance-admin',
          linkVar: 'setup_url',
          // Tertaut ke insurer → Insurer App (masuk dengan kode email, tanpa
          // kata sandi). Tanpa tautan → panel admin seperti sebelumnya.
          vars: { nama: firstName(name), email, login_url: linkedInsurer ? `${APP_ORIGIN}/insurerapp` : `${APP_ORIGIN}/admin` },
          idempotencyKey: `welcome-insurance-admin:${profile.id}`,
        });
      } else if (mode === 'invite') {
        welcomeEmail = await sendAccountInvite(ctx, {
          email, name, role, idempotencyKey: `account-invite:${profile.id}`,
        });
      }

      return json({
        data: profile,
        mode,
        temp_password: mode === 'password' ? manualPassword : null,
        welcome_email: welcomeEmail,
        insurer: linkedInsurer,
      });
    }

    // ── Dorong setel ulang kata sandi ─────────────────────────────────────
    // ── v2.18.6: tautkan Admin Perusahaan Asuransi ke satu insurer ─────────
    // Untuk akun yang dibuat sebelum wizard menautkan insurer (mis. admin
    // OONA, 11 Des 2026). Tautan di app_metadata membuat email akun ini bisa
    // meminta kode masuk Insurer App. insurer_id null = lepas tautan.
    case 'admin_link_insurance_admin': {
      if (!CAN_MANAGE_MITRA_ACCOUNT.includes(caller.role ?? '')) {
        return json({ error: 'Forbidden: hanya ADMIN atau MASTER_ADMIN' }, 403);
      }
      const userId = String(params.user_id ?? '').trim();
      if (!userId) return json({ error: 'user_id wajib diisi' }, 400);
      const { data: target } = await db.from('sp_users')
        .select('id, email, name, role').eq('id', userId).maybeSingle();
      if (!target) return json({ error: 'Pengguna tidak ditemukan' }, 404);
      if (target.role !== 'INSURANCE_ADMIN') {
        return json({ error: 'Hanya akun Admin Perusahaan Asuransi yang bisa ditautkan.', code: 'NOT_INSURANCE_ADMIN' }, 400);
      }
      const insurerId = params.insurer_id ? String(params.insurer_id) : null;
      let insurer: { id: string; name: string } | null = null;
      if (insurerId) {
        const { data: ins } = await db.from('sp_insurers')
          .select('id, name').eq('id', insurerId).maybeSingle();
        if (!ins) return json({ error: 'Perusahaan asuransi tidak ditemukan.', code: 'INSURER_NOT_FOUND' }, 400);
        insurer = { id: String(ins.id), name: String(ins.name ?? '') };
      }
      const { error: linkErr } = await db.auth.admin.updateUserById(userId, {
        app_metadata: { insurer_id: insurer?.id ?? null },
      });
      if (linkErr) { const _err = safeError(linkErr); return json(_err.body, _err.status); }
      await db.from('sp_users').update({ company_name: insurer?.name ?? null }).eq('id', userId);
      ctx.logActivity(insurer?.id ?? null, null, 'INSURANCE_ADMIN_LINKED', { user_id: userId, by: caller.email });
      return json({ data: { user_id: userId, insurer } });
    }

    case 'admin_send_mitra_reset': {
      if (!CAN_MANAGE_MITRA_ACCOUNT.includes(caller.role ?? '')) {
        return json({ error: 'Forbidden: hanya ADMIN atau MASTER_ADMIN' }, 403);
      }
      if (!params.user_id) return json({ error: 'user_id wajib diisi' }, 400);

      const { data: target, error: targetErr } = await db.from('sp_users')
        .select('id, email, name, role').eq('id', String(params.user_id)).maybeSingle();
      if (targetErr) { const _err = safeError(targetErr); return json(_err.body, _err.status); }
      if (!target) return json({ error: 'Mitra tidak ditemukan' }, 404);
      // Membiarkan aksi ini menyentuh MASTER_ADMIN atau ADMIN lain
      // menjadikannya alat pengambilalihan akun. v2.18.3: akun internal
      // non-admin (mis. INSURANCE_ADMIN) kini ikut, karena sebelumnya tidak
      // ada jalan sama sekali untuk memulihkan sandi mereka.
      if (target.role !== 'AGENT' && !RESETTABLE_INTERNAL_ROLES.includes(String(target.role))) {
        return json({ error: 'Aksi ini hanya untuk akun mitra (AGENT) dan akun internal non-admin', code: 'NOT_AN_AGENT' }, 400);
      }

      // v2.18.3 — kirim lewat Resend. `/auth/v1/recover` memakai SMTP Supabase
      // Auth yang tidak andal (audit email 11 Des 2026: surat tidak sampai).
      // SATU tautan dibuat: membuat tautan kedua untuk MASTER_ADMIN akan
      // membatalkan tautan yang baru dikirim lewat email.
      if (ctx.sendCatalogEmail) {
        const link = await generateRecoveryLink(db, String(target.email));
        if (!link) {
          return json({
            error: 'Pengguna ini belum punya akun login (hanya baris profil).',
            code: 'NO_AUTH_USER',
          }, 409);
        }
        const sent = await ctx.sendCatalogEmail({
          key: 'password-reset',
          to: String(target.email),
          vars: { nama: firstName(target.name), reset_url: link },
        });
        if (!sent.ok && caller.role !== 'MASTER_ADMIN') {
          return json({ error: 'Email setel ulang belum terkirim. Coba lagi sebentar lagi.' }, 502);
        }
        return json({
          data: { email: target.email, name: target.name, email_sent: sent.ok },
          recovery_link: caller.role === 'MASTER_ADMIN' ? link : null,
        });
      }

      // GoTrue /auth/v1/recover adalah satu-satunya panggilan yang benar-benar
      // MENGIRIM surat pemulihan; admin.generateLink di bawah hanya membuat
      // tautannya tanpa mengirim apa pun. Dipanggil lewat fetch dengan kunci
      // anon, bukan lewat createClient, supaya modul ini tetap bebas impor
      // 'npm:' dan bisa diuji di vitest seperti modul actions yang lain.
      const SUPABASE_URL = envGet('SUPABASE_URL');
      const ANON_KEY = envGet('SUPABASE_ANON_KEY');
      if (!SUPABASE_URL || !ANON_KEY) return json({ error: 'Server misconfiguration' }, 500);
      const recoverRes = await fetch(
        `${SUPABASE_URL}/auth/v1/recover?redirect_to=${encodeURIComponent(RESET_REDIRECT)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', apikey: ANON_KEY, Authorization: `Bearer ${ANON_KEY}` },
          body: JSON.stringify({ email: String(target.email) }),
        },
      );
      if (!recoverRes.ok) {
        const detail = await recoverRes.text().catch(() => '');
        return json({ error: `Gagal mengirim email setel ulang: ${detail.slice(0, 200)}` }, 400);
      }

      // Pengiriman email ke Indonesia sering tersangkut. MASTER_ADMIN juga
      // menerima tautannya supaya bisa menyerahkannya lewat kanal lain; ini
      // tidak diberikan ke ADMIN karena tautan pemulihan setara dengan akses
      // penuh ke akun itu.
      let recoveryLink: string | null = null;
      if (caller.role === 'MASTER_ADMIN') {
        const { data: link } = await db.auth.admin.generateLink({
          type: 'recovery',
          email: String(target.email),
          options: { redirectTo: RESET_REDIRECT },
        });
        recoveryLink = (link as { properties?: { action_link?: string } })?.properties?.action_link ?? null;
      }

      return json({
        data: { email: target.email, name: target.name },
        recovery_link: recoveryLink,
      });
    }

    // ── Kata sandi sementara ──────────────────────────────────────────────
    //
    // Pengganti "lihat kata sandi". Ditampilkan sekali, tidak pernah disimpan,
    // dan secara bawaan memaksa mitra menggantinya saat login berikutnya —
    // bendera `must_change_password` di user_metadata dibaca AuthGate.
    case 'admin_set_mitra_temp_password': {
      if (!CAN_SET_MITRA_PASSWORD.includes(caller.role ?? '')) {
        return json({ error: 'Forbidden: hanya MASTER_ADMIN' }, 403);
      }
      if (!params.user_id) return json({ error: 'user_id wajib diisi' }, 400);

      const { data: target, error: targetErr } = await db.from('sp_users')
        .select('id, email, name, role').eq('id', String(params.user_id)).maybeSingle();
      if (targetErr) { const _err = safeError(targetErr); return json(_err.body, _err.status); }
      if (!target) return json({ error: 'Mitra tidak ditemukan' }, 404);
      // v2.8.8 — klien korporat ikut didukung: MASTER_ADMIN bisa menyetel
      // ulang kata sandi B2B_CLIENT secara manual, dan sandi itu berlaku
      // permanen (tanpa wajib ganti) kecuali diminta eksplisit.
      if (target.role !== 'AGENT' && target.role !== 'B2B_CLIENT'
          && !RESETTABLE_INTERNAL_ROLES.includes(String(target.role))) {
        return json({ error: 'Aksi ini hanya untuk akun mitra, klien korporat, atau akun internal non-admin', code: 'NOT_AN_AGENT' }, 400);
      }

      // Kata sandi kustom opsional — tanpa parameter, generator sementara
      // dipakai (perilaku lama). Kebijakan sandi sama dengan pembuatan akun.
      let password = generateTempPassword();
      if (params.password != null && String(params.password).length > 0) {
        password = String(params.password);
        if (password.length < 10) {
          return json({ error: 'Kata sandi minimal 10 karakter' }, 400);
        }
        const classes = [/[a-z]/, /[A-Z]/, /[0-9]/, /[^A-Za-z0-9]/].filter((re) => re.test(password)).length;
        if (classes < 3) {
          return json({ error: 'Kata sandi harus memuat minimal 3 dari 4 kelas karakter (huruf kecil, huruf besar, angka, simbol)' }, 400);
        }
      }

      // AGENT mempertahankan perilaku lama (default wajib ganti); B2B_CLIENT
      // default-nya permanen, selaras dengan admin_create_b2b_user.
      const requireChange = params.require_change != null
        ? params.require_change !== false
        : target.role !== 'B2B_CLIENT';

      // sp_users.id BISA berbeda dari auth.users.id untuk akun lama (lihat
      // ownerIds di index.ts), jadi akun auth dicari lewat email, bukan id
      // profil — menyetel sandi ke id yang salah akan mengubah akun lain.
      //
      // generateLink dipakai sebagai pencarian email → akun auth: ia
      // mengembalikan user-nya tanpa mengirim surat apa pun, dan tidak punya
      // batas halaman seperti listUsers() yang hanya memuat 50 akun pertama.
      const { data: lookup, error: lookupErr } = await db.auth.admin.generateLink({
        type: 'recovery',
        email: String(target.email),
        options: { redirectTo: RESET_REDIRECT },
      });
      const authUser = (lookup as { user?: { id: string; user_metadata?: Record<string, unknown> } })?.user ?? null;
      if (lookupErr || !authUser?.id) {
        return json({
          error: 'Mitra ini belum punya akun login (hanya baris profil). Pakai Tambah Mitra atau undang ulang.',
          code: 'NO_AUTH_USER',
        }, 409);
      }

      const { error: updErr } = await db.auth.admin.updateUserById(authUser.id, {
        password,
        user_metadata: {
          ...(authUser.user_metadata ?? {}),
          must_change_password: requireChange,
          temp_password_set_at: new Date().toISOString(),
          temp_password_set_by: caller.email,
        },
      });
      if (updErr) { const _err = safeError(updErr); return json(_err.body, _err.status); }

      // Penyetelan kredensial oleh orang lain harus terlihat tanpa harus
      // menggali log. sp_activity_log sudah mencatatnya otomatis di dispatcher;
      // ini membuatnya muncul di lonceng notifikasi admin.
      db.from('sp_admin_notifications').insert({
        type: 'SECURITY',
        title: 'Kata Sandi Sementara Mitra',
        body: `${caller.email} menyetel kata sandi untuk ${target.name} (${target.email}).`,
        read: false,
        metadata: {
          user_id: target.id, email: target.email,
          set_by: caller.email, require_change: requireChange,
        },
      }).then(() => {}, () => {});

      sendTelegram(
        `Kata Sandi Sementara Disetel - SurePath\n\n` +
        `Mitra: ${target.name} (${target.email})\n` +
        `Oleh: ${caller.email}\n` +
        `Wajib ganti saat login: ${requireChange ? 'ya' : 'tidak'}`,
      );

      return json({
        data: { email: target.email, name: target.name, require_change: requireChange },
        temp_password: password,
      });
    }

    // ── KYC document upload (v2.8.5) ────────────────────────────────────
    //
    // Simpan dokumen KYC yang dikirim AddUserWizard ke bucket privat
    // kyc-documents dan daftarkan referensinya di sp_users.kyc_docs jsonb.
    //
    // Payload base64 dibatasi 3 MB raw (per migration file_size_limit = 10
    // MB, kita lebih ketat di sini supaya payload Edge Function tidak jebol).
    // Format path: {user_id}/{doc_type}/{uuid}.{ext}
    case 'admin_upload_kyc_file': {
      if (!CAN_MANAGE_MITRA_ACCOUNT.includes(caller.role ?? '')) {
        return json({ error: 'Forbidden: hanya ADMIN atau MASTER_ADMIN' }, 403);
      }

      const user_id = String(params.user_id ?? '').trim();
      const doc_type = String(params.doc_type ?? '').trim();
      const mime = String(params.mime ?? '').trim();
      const size = Number(params.size ?? 0);
      const file_b64 = String(params.file_b64 ?? '');
      const original_name = String(params.original_name ?? '').trim();

      if (!user_id || !doc_type || !file_b64) {
        return json({ error: 'user_id, doc_type, file_b64 wajib diisi' }, 400);
      }
      if (file_b64.length > 4_300_000 || !(await ctx.checkRateLimit(`kyc-admin-up:${caller.ownerId}`, 30))) {
        return json({ error: 'Unggahan terlalu besar atau terlalu sering. Maksimum 3 MB.' }, 429);
      }
      if (size > 3 * 1024 * 1024) {
        return json({ error: 'File terlalu besar (maks 3 MB)' }, 400);
      }
      const ACCEPTED = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
      if (!ACCEPTED.includes(mime)) {
        return json({ error: `Tipe ${mime} tidak didukung` }, 400);
      }

      // Validasi doc_type whitelist — tetap senada dengan kycMatrix.ts di
      // frontend. Daftar ini sengaja dijaga di dua sisi (defense in depth).
      const ALLOWED_DOC_TYPES = new Set([
        'ktp', 'npwp', 'selfie_ktp', 'sim', 'foto_profil',
        'surat_penunjukan', 'surat_penunjukan_insurer', 'akta_kerjasama',
        'company_npwp', 'company_nib', 'company_siup', 'company_akta', 'company_profile_pdf',
        'pic_ktp', 'pic_npwp',
      ]);
      if (!ALLOWED_DOC_TYPES.has(doc_type)) {
        return json({ error: `doc_type ${doc_type} tidak dikenal` }, 400);
      }

      // Pastikan user ada.
      const { data: target, error: userErr } = await db
        .from('sp_users').select('id, kyc_docs').eq('id', user_id).maybeSingle();
      if (userErr || !target) return json({ error: 'user_id tidak ditemukan' }, 404);

      // Decode base64 ke Uint8Array
      let bytes: Uint8Array;
      try {
        const binary = atob(file_b64);
        bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
      } catch {
        return json({ error: 'file_b64 bukan base64 valid' }, 400);
      }
      if (bytes.length !== size) {
        return json({ error: 'Size tidak cocok dengan payload' }, 400);
      }

      let storedBytes = bytes;
      let storedMime = mime;
      if (mime.startsWith('image/')) {
        const normalized = await normalizeRasterImage(bytes, mime, { maxBytes: 3 * 1024 * 1024, maxPixels: 12_000_000, maxEdge: 2400 });
        if (!normalized) return json({ error: 'Berkas bukan gambar valid atau ukurannya tidak didukung.' }, 400);
        storedBytes = normalized.bytes;
        storedMime = normalized.mime;
      } else if (!matchesFileSignature(bytes, mime)) {
        return json({ error: 'Berkas PDF tidak valid.' }, 400);
      }

      // Path: {user_id}/{doc_type}/{uuid}.{ext}
      const ext = storedMime === 'application/pdf' ? 'pdf' : storedMime === 'image/png' ? 'png' : 'jpg';
      const uuid = crypto.randomUUID();
      const path = `${user_id}/${doc_type}/${uuid}.${ext}`;

      const { error: uploadErr } = await db.storage
        .from('kyc-documents')
        .upload(path, storedBytes, { contentType: storedMime, upsert: false });
      if (uploadErr) { console.error('[data-gateway] kyc upload failed:', uploadErr.message); return json({ error: 'Upload gagal. Coba lagi.' }, 500); }

      // Merge entry baru ke kyc_docs jsonb. Dokumen lama dengan doc_type
      // yang sama di-overwrite — path lama tetap di bucket (bisa dibersihkan
      // nanti dengan cron).
      const existingDocs = (target.kyc_docs ?? {}) as Record<string, unknown>;
      const nextDocs = {
        ...existingDocs,
        [doc_type]: {
          path,
          size_bytes: storedBytes.length,
          mime: storedMime,
          original_name: original_name || null,
          uploaded_at: new Date().toISOString(),
          uploaded_by: caller.email,
        },
      };
      const { error: updErr } = await db.from('sp_users')
        .update({ kyc_docs: nextDocs }).eq('id', user_id);
      if (updErr) {
        // Rollback upload: hapus file yang baru saja tersimpan.
        await db.storage.from('kyc-documents').remove([path]).catch(() => {});
        console.error('[data-gateway] kyc reference update failed:', updErr.message);
        return json({ error: 'Gagal menyimpan referensi dokumen.' }, 500);
      }

      return json({
        data: { path, size_bytes: storedBytes.length, mime: storedMime, doc_type },
      });
    }

    // Admin membaca dokumen KYC yang tersimpan — mengeluarkan signed URL
    // berumur pendek (5 menit) agar browser bisa menampilkan preview.
    case 'admin_get_kyc_doc_url': {
      if (!CAN_MANAGE_MITRA_ACCOUNT.includes(caller.role ?? '')) {
        return json({ error: 'Forbidden: hanya ADMIN atau MASTER_ADMIN' }, 403);
      }
      const user_id = String(params.user_id ?? '').trim();
      const doc_type = String(params.doc_type ?? '').trim();
      if (!user_id || !doc_type) {
        return json({ error: 'user_id dan doc_type wajib diisi' }, 400);
      }
      const { data: target } = await db
        .from('sp_users').select('kyc_docs').eq('id', user_id).maybeSingle();
      const docs = (target?.kyc_docs ?? {}) as Record<string, { path?: string }>;
      const entry = docs[doc_type];
      if (!entry?.path) return json({ error: 'Dokumen tidak ditemukan' }, 404);

      const { data: signed, error } = await db.storage
        .from('kyc-documents')
        .createSignedUrl(entry.path, 300); // 5 menit
      if (error) { const _err = safeError(error); return json(_err.body, _err.status); }
      return json({ data: { signed_url: signed?.signedUrl, path: entry.path } });
    }

    default:
      return null;
  }
}

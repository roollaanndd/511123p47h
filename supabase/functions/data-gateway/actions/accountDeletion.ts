// accountDeletion.ts — hapus akun mandiri untuk Nasabah dan Mitra (v2.28.0).
//
// Kebijakan toko: Apple 5.1.1(v) dan Google Play mewajibkan app yang punya
// pendaftaran akun menyediakan jalan untuk menghapus akun dari dalam app, dan
// Play juga meminta tautan web. Untuk layanan keuangan yang diatur, permintaan
// boleh diproses manual dalam waktu yang disebutkan, dan catatan transaksi
// boleh disimpan sesuai kewajiban hukum asalkan diungkapkan.
//
// Alur:
//   request_account_deletion        (pengguna sendiri, CUSTOMER / AGENT)
//     → akun langsung nonaktif: sp_users.deletion_requested_at terisi (gerbang
//       di index.ts menolak semua aksi) dan akun auth diblokir supaya tidak
//       bisa masuk lagi; satu baris PENDING di sp_account_deletion_requests.
//   admin_list_deletion_requests    (MASTER_ADMIN / ADMIN)
//   admin_process_deletion_request  (MASTER_ADMIN / ADMIN)
//     → APPROVE: foto profil, KTP dan dokumen KYC di penyimpanan dihapus
//       (accountFilePurge.ts, v2.30.2), data pribadi di sp_users dianonimkan,
//       akun auth dihapus.
//       Baris sp_users tetap ada karena polis, klaim, komisi dan dompet
//       mengacu ke id-nya. Mitra dengan saldo komisi atau pencairan yang
//       masih berjalan tidak bisa disetujui sampai uangnya selesai.
//     → REJECT: akun diaktifkan kembali, catatan admin wajib.

import type { GatewayContext, ActionResult } from './types.ts';
import { safeError } from '../../_shared/errorMap.ts';
import { r2ConfigFromEnv } from '../../_shared/r2.ts';
import { purgeUserFiles, type FilePurgeResult } from './accountFilePurge.ts';

const json = (body: unknown, status = 200): ActionResult => ({ status, body });

export const ACCOUNT_DELETION_ACTIONS = new Set([
  'request_account_deletion',
  'admin_list_deletion_requests',
  'admin_process_deletion_request',
]);

/** Peran yang boleh menghapus akunnya sendiri. Akun internal dan korporat
 *  dikelola admin, bukan dari app toko. */
export const SELF_DELETE_ROLES = ['CUSTOMER', 'AGENT'];

/** Kata yang harus diketik pengguna untuk mengonfirmasi. */
export const DELETION_CONFIRM_WORD = 'HAPUS';

/** Status pencairan yang uangnya belum final. */
export const OPEN_WITHDRAWAL_STATUSES = ['PENDING_L1', 'PENDING_L2', 'PENDING_L3', 'APPROVED'];

/** Durasi blokir akun auth selama permintaan menunggu (praktis permanen;
 *  dicabut lagi bila admin menolak permintaan). */
const BAN_DURATION = '876000h';

const MAX_TEXT = 500;

function cleanText(v: unknown): string | null {
  if (typeof v !== 'string') return null;
  const s = v.trim().slice(0, MAX_TEXT);
  return s.length ? s : null;
}

/**
 * Isi sp_users setelah penghapusan disetujui. Semua kolom yang bisa
 * mengenali orang dikosongkan; id, peran, kode agen dan cap waktu tetap
 * supaya catatan polis dan komisi masih bisa diaudit.
 */
export function anonymisedProfilePatch(userId: string, now: string): Record<string, unknown> {
  return {
    name: 'Akun dihapus',
    email: `deleted-${userId}@deleted.invalid`,
    phone: null,
    ktp: null,
    address: null,
    profile_photo_url: null,
    ktp_document_url: null,
    kyc_docs: {},
    fcm_token: null,
    pin_hash: null,
    pin_salt: null,
    company_name: null,
    company_reg_no: null,
    company_npwp: null,
    company_address: null,
    pic_ktp: null,
    allowed_apps: [],
    is_suspended: true,
    deletion_requested_at: now,
    updated_at: now,
  };
}

export async function handleAccountDeletionAction(
  action: string,
  ctx: GatewayContext,
): Promise<ActionResult | null> {
  if (!ACCOUNT_DELETION_ACTIONS.has(action)) return null;
  const { db, params, caller, logActivity, checkRateLimit } = ctx;

  switch (action) {
    // ── Pengguna meminta akunnya dihapus ────────────────────────────────────
    case 'request_account_deletion': {
      const me = caller.spUser;
      if (!me?.id) return json({ error: 'Profil SurePath tidak ditemukan' }, 403);
      if (!SELF_DELETE_ROLES.includes(String(me.role ?? ''))) {
        return json({
          error: 'Akun ini dikelola administrator. Hubungi admin SurePath untuk menghapusnya.',
          code: 'ACCOUNT_DELETION_NOT_SELF_SERVICE',
        }, 403);
      }
      if (String(params.confirm ?? '').trim().toUpperCase() !== DELETION_CONFIRM_WORD) {
        return json({ error: `Ketik ${DELETION_CONFIRM_WORD} untuk mengonfirmasi.` }, 400);
      }
      if (!(await checkRateLimit(`acct-del:${caller.authId}`, 5))) {
        return json({ error: 'Terlalu banyak percobaan. Coba lagi nanti.' }, 429);
      }
      const source = params.source === 'WEB' ? 'WEB' : 'APP';
      const reason = cleanText(params.reason);
      const now = new Date().toISOString();

      // Idempoten: permintaan yang sudah terbuka dikembalikan apa adanya.
      const { data: existing, error: exErr } = await db
        .from('sp_account_deletion_requests')
        .select('id, status, requested_at')
        .eq('user_id', me.id)
        .eq('status', 'PENDING')
        .maybeSingle();
      if (exErr) { const e = safeError(exErr); return json(e.body, e.status); }

      let request = existing;
      if (!request) {
        const { data: inserted, error: insErr } = await db
          .from('sp_account_deletion_requests')
          .insert({ user_id: me.id, auth_id: caller.authId || null, role: me.role, source, reason, status: 'PENDING', requested_at: now })
          .select('id, status, requested_at')
          .single();
        if (insErr) { const e = safeError(insErr); return json(e.body, e.status); }
        request = inserted;
      }

      const { error: updErr } = await db
        .from('sp_users')
        .update({ deletion_requested_at: request?.requested_at ?? now, updated_at: now })
        .eq('id', me.id);
      if (updErr) { const e = safeError(updErr); return json(e.body, e.status); }

      // Blokir login. Kegagalan di sini tidak membatalkan permintaan: gerbang
      // gateway sudah menolak semua aksi akun ini.
      if (caller.authId) {
        try {
          const { error: banErr } = await db.auth.admin.updateUserById(caller.authId, { ban_duration: BAN_DURATION });
          if (banErr) console.error('request_account_deletion: ban failed', banErr.message);
        } catch (e) {
          console.error('request_account_deletion: ban failed', e);
        }
      }

      logActivity(null, null, 'request_account_deletion', { user_id: me.id, role: me.role, source });
      return json({ data: { id: request?.id, status: 'PENDING', requested_at: request?.requested_at ?? now } });
    }

    // ── Admin: daftar permintaan ────────────────────────────────────────────
    case 'admin_list_deletion_requests': {
      if (!caller.isCoreAdmin) return json({ error: 'Forbidden: admin only' }, 403);
      const status = ['PENDING', 'COMPLETED', 'REJECTED'].includes(String(params.status))
        ? String(params.status) : 'PENDING';
      const { data: rows, error } = await db
        .from('sp_account_deletion_requests')
        .select('id, user_id, role, source, reason, status, requested_at, processed_at, admin_note')
        .eq('status', status)
        .order('requested_at', { ascending: status === 'PENDING' })
        .limit(200);
      if (error) { const e = safeError(error); return json(e.body, e.status); }
      const list = (rows ?? []) as Array<Record<string, any>>;
      const ids = [...new Set(list.map(r => r.user_id).filter(Boolean))];

      const users: Record<string, any> = {};
      const balances: Record<string, number> = {};
      const openWithdrawals: Record<string, number> = {};
      if (ids.length) {
        const [uRes, wRes, wdRes] = await Promise.all([
          db.from('sp_users').select('id, name, email, phone').in('id', ids),
          db.from('sp_agent_wallets').select('agent_id, balance').in('agent_id', ids),
          db.from('sp_withdrawals').select('agent_id, status').in('agent_id', ids).in('status', OPEN_WITHDRAWAL_STATUSES),
        ]);
        for (const u of (uRes.data ?? []) as any[]) users[u.id] = { name: u.name, email: u.email, phone: u.phone };
        for (const w of (wRes.data ?? []) as any[]) balances[w.agent_id] = Number(w.balance ?? 0);
        for (const w of (wdRes.data ?? []) as any[]) openWithdrawals[w.agent_id] = (openWithdrawals[w.agent_id] ?? 0) + 1;
      }

      return json({
        data: list.map(r => ({
          id: r.id,
          role: r.role,
          source: r.source,
          reason: r.reason,
          status: r.status,
          requested_at: r.requested_at,
          processed_at: r.processed_at,
          admin_note: r.admin_note,
          user: r.user_id ? (users[r.user_id] ?? null) : null,
          wallet_balance: r.user_id ? (balances[r.user_id] ?? 0) : 0,
          open_withdrawals: r.user_id ? (openWithdrawals[r.user_id] ?? 0) : 0,
        })),
      });
    }

    // ── Admin: setujui atau tolak ───────────────────────────────────────────
    case 'admin_process_deletion_request': {
      if (!caller.isCoreAdmin) return json({ error: 'Forbidden: admin only' }, 403);
      if (!(await checkRateLimit(`acct-del-admin:${caller.authId}`, 30))) {
        return json({ error: 'Terlalu banyak pemrosesan dalam satu jam. Coba lagi nanti.' }, 429);
      }
      const requestId = String(params.request_id ?? '');
      const decision = String(params.decision ?? '');
      const note = cleanText(params.note);
      if (!requestId) return json({ error: 'Missing request_id' }, 400);
      if (decision !== 'APPROVE' && decision !== 'REJECT') return json({ error: 'decision harus APPROVE atau REJECT' }, 400);
      if (decision === 'REJECT' && !note) return json({ error: 'Tulis alasan penolakan.' }, 400);

      const { data: req, error: rErr } = await db
        .from('sp_account_deletion_requests')
        .select('id, user_id, auth_id, role, status')
        .eq('id', requestId)
        .maybeSingle();
      if (rErr) { const e = safeError(rErr); return json(e.body, e.status); }
      if (!req) return json({ error: 'Permintaan tidak ditemukan' }, 404);
      if (req.status !== 'PENDING') return json({ error: 'Permintaan ini sudah diproses.' }, 409);
      if (!req.user_id) return json({ error: 'Profil pengguna sudah tidak ada.' }, 409);

      const now = new Date().toISOString();
      const authId = String(req.auth_id || req.user_id);

      if (decision === 'REJECT') {
        const { error: uErr } = await db
          .from('sp_users')
          .update({ deletion_requested_at: null, updated_at: now })
          .eq('id', req.user_id);
        if (uErr) { const e = safeError(uErr); return json(e.body, e.status); }
        try {
          const { error: unbanErr } = await db.auth.admin.updateUserById(authId, { ban_duration: 'none' });
          if (unbanErr) console.error('admin_process_deletion_request: unban failed', unbanErr.message);
        } catch (e) {
          console.error('admin_process_deletion_request: unban failed', e);
        }
        const { error: sErr } = await db
          .from('sp_account_deletion_requests')
          .update({ status: 'REJECTED', processed_at: now, processed_by: caller.spUser?.id ?? null, admin_note: note })
          .eq('id', req.id)
          .eq('status', 'PENDING');
        if (sErr) { const e = safeError(sErr); return json(e.body, e.status); }
        logActivity(null, null, 'admin_reject_account_deletion', { request_id: req.id, user_id: req.user_id });
        return json({ data: { id: req.id, status: 'REJECTED' } });
      }

      // APPROVE — uang Mitra harus selesai lebih dulu.
      if (req.role === 'AGENT') {
        const [{ data: wallet }, { data: openWd }] = await Promise.all([
          db.from('sp_agent_wallets').select('balance').eq('agent_id', req.user_id).maybeSingle(),
          db.from('sp_withdrawals').select('id').eq('agent_id', req.user_id).in('status', OPEN_WITHDRAWAL_STATUSES),
        ]);
        if (Number(wallet?.balance ?? 0) > 0) {
          return json({
            error: 'Saldo komisi Mitra ini belum nol. Selesaikan pencairan sebelum menghapus akun.',
            code: 'ACCOUNT_DELETION_WALLET_BALANCE',
          }, 409);
        }
        if ((openWd ?? []).length > 0) {
          return json({
            error: 'Masih ada pencairan komisi yang sedang diproses untuk Mitra ini.',
            code: 'ACCOUNT_DELETION_OPEN_WITHDRAWAL',
          }, 409);
        }
      }

      // Berkas pribadi (foto profil, KTP, dokumen KYC) dihapus lebih dulu.
      // Bila gagal, berhenti di sini: permintaan tetap PENDING dan aman diulang.
      let files: FilePurgeResult;
      try {
        files = await purgeUserFiles(db, String(req.user_id), r2ConfigFromEnv());
      } catch (e) {
        console.error('admin_process_deletion_request: file purge failed', e instanceof Error ? e.message : e);
        return json({
          error: 'Foto dan dokumen pengguna belum bisa dihapus. Akun belum diproses; coba lagi sebentar lagi.',
          code: 'ACCOUNT_DELETION_FILES_FAILED',
        }, 502);
      }

      const { error: anonErr } = await db
        .from('sp_users')
        .update(anonymisedProfilePatch(String(req.user_id), now))
        .eq('id', req.user_id);
      if (anonErr) { const e = safeError(anonErr); return json(e.body, e.status); }

      // Hapus identitas login. Bila akun auth sudah tidak ada, lanjutkan.
      try {
        const { error: delErr } = await db.auth.admin.deleteUser(authId);
        if (delErr) console.error('admin_process_deletion_request: deleteUser failed', delErr.message);
      } catch (e) {
        console.error('admin_process_deletion_request: deleteUser failed', e);
      }

      const { error: cErr } = await db
        .from('sp_account_deletion_requests')
        .update({ status: 'COMPLETED', processed_at: now, processed_by: caller.spUser?.id ?? null, admin_note: note })
        .eq('id', req.id)
        .eq('status', 'PENDING');
      if (cErr) { const e = safeError(cErr); return json(e.body, e.status); }

      logActivity(null, null, 'admin_complete_account_deletion', {
        request_id: req.id, user_id: req.user_id, role: req.role,
        files_removed: files.storage, r2_removed: files.r2, registry_rows_removed: files.registryRows,
      });
      return json({ data: { id: req.id, status: 'COMPLETED' } });
    }
  }
  return null;
}

// wallet.ts — 7 actions
// Auto-generated from data-gateway/index.ts split
import type { GatewayContext, ActionResult } from './types.ts';

// json() helper — returns ActionResult (main index.ts converts to Response)
import { safeError } from '../../_shared/errorMap.ts';
import { sendCatalogEmail, firstName } from '../../_shared/emailNotify.ts';
import { dispatchAutomatedWhatsApp } from '../../_shared/waNotify.ts';
import { requirePinForMoney } from './agentPin.ts';
import { checkWithdrawalLedger } from '../../_shared/withdrawalIntegrity.ts';
import { agentKycState, kycWithdrawalMessage } from '../../_shared/agentKyc.ts';
const json = (body: unknown, status = 200): ActionResult => ({ status, body });

/** Baris audit yang ditulis admin_create_commission (actions/admin.ts). */
export const COMMISSION_CREATED_ACTION = 'COMMISSION_CREATED';

/**
 * Apakah pemanggil pernah mencatat komisi manual untuk agen ini. Saldo dompet
 * bercampur, jadi pemeriksaannya per agen, bukan per rupiah. Komisi yang dibuat
 * otomatis oleh basis data tidak punya pembuat dan tidak menghalangi siapa pun.
 * Null berarti catatannya tidak bisa dibaca (pemanggil harus menolak).
 */
async function createdCommissionFor(db: any, actorIds: string[], agentId: string): Promise<boolean | null> {
  const { data, error } = await db.from('sp_insurer_activity_log').select('id')
    .eq('action', COMMISSION_CREATED_ACTION)
    .in('details->>actor_id', actorIds)
    .eq('details->>agent_id', agentId)
    .limit(1).maybeSingle();
  if (error) return null;
  if (data) return true;
  // Sebelum catatan di atas ada, satu-satunya jejak pembuat adalah log dispatcher.
  const { data: old } = await db.from('sp_activity_log').select('id')
    .eq('action', 'admin_create_commission').eq('status', 'OK')
    .in('actor_id', actorIds)
    .like('detail', `%agent_id=${agentId}%`)
    .limit(1).maybeSingle();
  return !!old;
}

export async function handleWalletAction(action: string, ctx: GatewayContext): Promise<ActionResult | null> {
  const { db, params, caller, sendTelegram, logActivity, checkRateLimit, RESEND_KEY } = ctx;

  switch (action) {
    case 'get_agent_stats': {
        if (!caller.spUser) return json({ error: 'No profile' }, 403);
        const agentId = caller.isAdmin && params.agent_id ? params.agent_id : caller.spUser.id;
        const [commRes, clientRes, policyRes] = await Promise.all([
          db.from('sp_commissions').select('commission_amount, status, created_at').eq('agent_id', agentId),
          db.from('sp_clients').select('id', { count: 'exact', head: true }).eq('agent_id', agentId),
          db.from('sp_policies').select('id', { count: 'exact', head: true }).eq('agent_id', agentId).eq('status', 'ACTIVE'),
        ]);
        return json({ data: { commissions: commRes.data ?? [], clientCount: clientRes.count ?? 0, activePolicies: policyRes.count ?? 0 } });
      }

    case 'admin_list_withdrawals': {
        if (!caller.isAdmin) return json({ error: 'Forbidden: admin only' }, 403);
        let q = db.from('sp_withdrawals')
          .select('*, sp_users!agent_id(name, email, phone)')
          .order('created_at', { ascending: false })
          .limit(Number(params.limit ?? 200));
        if (params.status) q = q.eq('status', params.status);
        const { data, error } = await q;
        if (error) { const _err = safeError(error); return json(_err.body, _err.status); }
        return json({ data });
      }

    case 'admin_approve_withdrawal': {
        // FIX v2.6.18 (audit 2026-10-23, C2): the approval level is derived from
        // the withdrawal row, never from the request.
        //
        // This used to read `level` out of params and fall through an `else`
        // branch that set status: 'APPROVED' unconditionally — so level 3, 0 or
        // "x" (NaN) all approved any amount in one call, with no check that the
        // row was even awaiting approval and no check that L1/L2 had happened.
        // The <10jt/>=10jt/>=25jt ladder was effectively not enforced at all.
        //
        // On roles (owner's call, 2026-10-23): *every* tier is finance-only.
        // OPERATOR sits in ADMIN_ROLES but not FINANCE_ROLES, so an operator can
        // no longer sign any tier, not even L1 on a <10jt request. The operator
        // portal's L1 button was removed in the same change
        // (components/operator/OperatorWithdrawals.tsx); operators keep read
        // access to the queue and keep rejecting, which only reverses a
        // deduction the agent already made.
        if (!caller.isFinanceAdmin) {
          return json({ error: 'Forbidden: withdrawal approval requires a finance admin' }, 403);
        }
        if (!params.withdrawal_id) return json({ error: 'withdrawal_id required' }, 400);

        const { data: wd, error: fetchErr } = await db.from('sp_withdrawals')
          .select('agent_id, amount, status, l1_approved_by, l2_approved_by')
          .eq('id', params.withdrawal_id)
          .single();
        if (fetchErr || !wd) return json({ error: 'Withdrawal not found' }, 404);

        const STAGE_OF: Record<string, number> = { PENDING_L1: 1, PENDING_L2: 2, PENDING_L3: 3 };
        const stage = STAGE_OF[String(wd.status)];
        if (!stage) return json({ error: 'Withdrawal is not awaiting approval' }, 409);

        // FIX v2.7.56 (audit): senioritas tingkat disetujui server-side, bukan
        // hanya di UI (AdminViews.approvalLevelForUser). Matriks README:
        // L1 = FINANCE/ADMIN, L2 = FINANCE_MANAGER, L3 = FINANCE_DIRECTOR.
        // MASTER_ADMIN menandatangani tier mana pun.
        const LEVEL_OF: Record<string, number> = {
          FINANCE: 1, ADMIN: 1, FINANCE_MANAGER: 2, FINANCE_DIRECTOR: 3, MASTER_ADMIN: 3,
        };
        if ((LEVEL_OF[caller.role ?? ''] ?? 0) < stage) {
          return json({ error: 'Peran Anda tidak berwenang menandatangani tingkat persetujuan ini' }, 403);
        }

        // Tiers required by amount, mirroring agent_request_withdrawal below.
        const required = (wd.amount ?? 0) >= 25_000_000 ? 3 : (wd.amount ?? 0) >= 10_000_000 ? 2 : 1;

        // Four-eyes: nobody may sign the same withdrawal twice.
        if ([wd.l1_approved_by, wd.l2_approved_by].includes(caller.authId)) {
          return json({ error: 'Approval requires a different approver' }, 403);
        }

        // SEC-04: pembuat komisi agen ini tidak boleh ikut mencairkannya.
        {
          const made = await createdCommissionFor(db, caller.ownerIds, String(wd.agent_id));
          if (made === null) return json({ error: 'Pemeriksaan empat mata gagal dibaca. Coba lagi.' }, 503);
          if (made) {
            return json({
              error: 'Anda pernah mencatat komisi untuk agen ini, jadi penarikannya harus disetujui orang lain.',
              code: 'FOUR_EYES',
            }, 403);
          }
        }

        const ts = new Date().toISOString();
        const updates: Record<string, unknown> = {
          updated_at: ts,
          [`l${stage}_approved_by`]: caller.authId,
          [`l${stage}_approved_at`]: ts,
          status: stage >= required ? 'APPROVED' : `PENDING_L${stage + 1}`,
        };

        // .eq('status', wd.status) makes this an atomic claim of the stage we
        // read, so two approvers racing cannot both advance the same step.
        const { data, error } = await db.from('sp_withdrawals')
          .update(updates)
          .eq('id', params.withdrawal_id)
          .eq('status', wd.status)
          .select()
          .maybeSingle();
        if (error) { const _err = safeError(error); return json(_err.body, _err.status); }
        if (!data) return json({ error: 'Withdrawal state changed, please retry' }, 409);

        if (updates.status === 'APPROVED' && (wd as any).agent_id) {
          db.from('sp_users')
            .select('name, phone, email')
            .eq('id', String((wd as any).agent_id))
            .maybeSingle()
            .then(({ data: ag }: { data: { name?: string; phone?: string; email?: string } | null }) => {
              // v2.11.0 Email CRM: kabar pencairan lewat email (dapat diatur admin).
              if (ag?.email) {
                void sendCatalogEmail({
                  db, resendKey: ctx.RESEND_KEY, key: 'withdrawal-approved', to: ag.email,
                  vars: {
                    nama: firstName(ag.name, 'Mitra'),
                    jumlah: `Rp ${Number(wd.amount ?? 0).toLocaleString('id-ID')}`,
                    portal_url: 'https://myinsurepath.com/agapps',
                  },
                  idempotencyKey: `withdrawal-approved:${params.withdrawal_id}`,
                });
              }
              if (!ag?.phone) return;
              const amtFmt = `Rp ${Number(wd.amount ?? 0).toLocaleString('id-ID')}`;
              dispatchAutomatedWhatsApp({
                phone: ag.phone,
                contact_name: ag.name ?? 'Mitra SurePath',
                event_type: 'WITHDRAWAL_APPROVED',
                template_params: [ag.name ?? 'Mitra', amtFmt],
                message: `💸 *Pencairan Komisi Disetujui*\n\nHalo ${ag.name ?? 'Mitra'}, penarikan dana sebesar *${amtFmt}* telah disetujui penuh oleh tim Finance SurePath dan sedang diproses ke rekening terdaftar Anda.\n\nPT Ruang Proteksi Indonesia`,
              });
            }, () => {});
        }
        return json({ data });
      }

    case 'admin_reject_withdrawal': {
        // Left on isAdmin deliberately: rejecting only reverses a deduction the
        // agent already made, it cannot release funds, and the operator portal
        // owns this queue (services/operatorService.ts `rejectWithdrawal`).
        if (!caller.isAdmin) return json({ error: 'Forbidden: admin only' }, 403);
        // FIX v1.44.0 (pentest M5): use caller.authId instead of client-supplied rejector_id.
        if (!params.withdrawal_id || !params.reason) {
          return json({ error: 'withdrawal_id, reason required' }, 400);
        }
        // FIX 2026-10-25 (audit H1): status guard. This previously updated the
        // row to REJECTED unconditionally — an APPROVED / PROCESSING / DISBURSED
        // withdrawal could be "rejected" afterwards, and reverse_withdrawal
        // would credit funds back to the wallet even though Xendit had already
        // (or was about to) pay them out. Double payout. Only a withdrawal
        // still awaiting approval may be rejected, and the update atomically
        // claims one of those states so it cannot race admin_approve_withdrawal.
        const PENDING_STATES = ['PENDING_L1', 'PENDING_L2', 'PENDING_L3'];
        const { data: wd, error: fetchErr } = await db.from('sp_withdrawals')
          .select('agent_id, amount, status').eq('id', params.withdrawal_id).single();
        if (fetchErr || !wd) return json({ error: 'Withdrawal not found' }, 404);
        if (!PENDING_STATES.includes(String(wd.status))) {
          return json({ error: `Cannot reject a withdrawal in status ${wd.status}; use the reconciliation flow` }, 409);
        }
        const { data: claimed, error: updErr } = await db.from('sp_withdrawals').update({
          status: 'REJECTED', rejected_by: caller.authId,
          rejected_at: new Date().toISOString(), rejection_reason: params.reason,
          updated_at: new Date().toISOString(),
        }).eq('id', params.withdrawal_id)
          .in('status', PENDING_STATES)
          .select('id')
          .maybeSingle();
        if (updErr) { const _err = safeError(updErr); return json(_err.body, _err.status); }
        if (!claimed) return json({ error: 'Withdrawal state changed, please retry' }, 409);
        // v2.18.6 (audit): credit back only what was actually debited. A row
        // with no matching WITHDRAWAL_DEBIT (inserted outside the gateway)
        // stays REJECTED with no wallet credit.
        const ledger = await checkWithdrawalLedger(db, String(params.withdrawal_id), wd.amount);
        if (!ledger.ok) {
          console.error('admin_reject_withdrawal: ledger check failed, no reversal', { id: params.withdrawal_id, reason: ledger.reason });
          return json({ data: { success: true, reversed: false, ledger_issue: ledger.reason } });
        }
        const { error: revErr } = await db.rpc('reverse_withdrawal', {
          p_withdrawal_id: params.withdrawal_id, p_agent_id: wd.agent_id,
          p_amount: wd.amount, p_reason: 'Penarikan ditolak: ' + String(params.reason),
        });
        if (revErr) {
          // The row is already REJECTED; surface the failure so finance can
          // reconcile instead of reporting success with the money still held.
          console.error('admin_reject_withdrawal: reverse_withdrawal failed', revErr.code ?? 'unknown');
          return json({ error: 'Penarikan ditolak, tetapi pengembalian dana ke dompet gagal. Perlu rekonsiliasi.', code: 'REVERSAL_FAILED' }, 500);
        }
        return json({ data: { success: true, reversed: true } });
      }

    case 'award_coins': {
        // v2.9.17: koin dikonversi ke rupiah (rp_value = coins * 1000), jadi
        // ini aksi finansial. OPERATOR tidak boleh mencetak koin.
        if (!caller.isFinanceAdmin) return json({ error: 'Forbidden: finance only' }, 403);
        if (!params.agent_id || !params.coins || !params.order_id) return json({ error: 'agent_id, coins, order_id required' }, 400);
        const coins = Number(params.coins);
        if (!Number.isFinite(coins) || coins <= 0 || !Number.isInteger(coins)) return json({ error: 'Jumlah koin tidak valid' }, 400);
        // v2.22.1 — koin SurePath hanya untuk agen.
        const { data: recipient } = await db.from('sp_users').select('role').eq('id', String(params.agent_id)).maybeSingle();
        if (recipient?.role !== 'AGENT') return json({ error: 'Koin hanya untuk akun agen' }, 400);
        // v2.22.1 — koin untuk satu order hanya sekali (penerbitan ulang atau
        // klik ganda tidak mencetak koin lagi).
        const { data: already } = await db.from('sp_coin_ledger')
          .select('id').eq('agent_id', String(params.agent_id)).eq('order_id', String(params.order_id)).eq('type', 'EARNED')
          .limit(1).maybeSingle();
        if (already) return json({ data: { success: true, already_awarded: true } });
        const { error } = await db.from('sp_coin_ledger').insert({
          agent_id: params.agent_id,
          type: 'EARNED',
          coins,
          rp_value: coins * 1000,
          order_id: params.order_id,
          description: params.description ?? 'Komisi polis',
        });
        if (error) { const _err = safeError(error); return json(_err.body, _err.status); }
        await db.rpc('increment_coins_balance', { p_agent_id: params.agent_id, p_delta: coins });
        return json({ data: { success: true } });
      }

    case 'redeem_coins': {
        if (!caller.spUser) return json({ error: 'No profile' }, 403);
        if (caller.spUser.role !== 'AGENT') return json({ error: 'Hanya agen yang dapat menukar koin' }, 403);
        // FIX v1.42.0: add verified check (consistent with create_policy_order + agent_request_withdrawal)
        if (caller.spUser.verified === false) {
          return json({ error: 'Akun agen Anda belum diverifikasi.' }, 403);
        }
        if (!(await checkRateLimit(`coins-redeem:${caller.spUser.id}`, 10))) {
          return json({ error: 'Terlalu banyak permintaan penukaran koin. Coba lagi nanti.' }, 429);
        }
        const coins = Number(params.coins);
        if (!Number.isInteger(coins) || coins <= 0 || coins > 10_000_000) {
          return json({ error: 'Jumlah koin harus berupa bilangan bulat positif.' }, 400);
        }
        // SEC-05: koin bernilai rupiah, jadi PIN diperiksa di aksi yang sama.
        const coinPin = await requirePinForMoney(ctx);
        if (coinPin) return coinPin;
        // Audit 2026-12-13: saldo dicek dan dipotong dalam satu transaksi
        // terkunci (redeem_agent_coins). Versi lama membaca ledger lalu
        // menyisipkan baris terpisah, sehingga dua permintaan bersamaan bisa
        // menukar koin yang sama dua kali.
        const { data: redeemRes, error: redeemErr } = await db.rpc('redeem_agent_coins', {
          p_agent_id: caller.spUser.id,
          p_coins: coins,
          p_description: String(params.description ?? 'Pencairan koin').slice(0, 200),
        });
        if (redeemErr) { const _err = safeError(redeemErr); return json(_err.body, _err.status); }
        if (!(redeemRes as any)?.ok) return json({ error: 'Saldo koin tidak cukup' }, 400);
        return json({ data: { success: true } });
      }

    case 'get_leaderboard': {
        if (!caller.spUser) return json({ error: 'No profile' }, 403);
        // Audit 2026-12-13: papan peringkat memuat total komisi agen, jadi
        // hanya agen dan admin yang boleh membacanya (bukan nasabah/B2B).
        if (caller.spUser.role !== 'AGENT' && !caller.isAdmin) {
          return json({ error: 'Forbidden' }, 403);
        }
        const now = new Date();
        const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();
        const { data: commData, error: commErr } = await db.from('sp_commissions')
          .select('agent_id, commission_amount')
          .eq('status', 'PAID')
          .gte('created_at', startOfMonth);
        if (commErr) { const _err = safeError(commErr); return json(_err.body, _err.status); }
        const map: Record<string, number> = {};
        (commData ?? []).forEach((r: any) => { map[r.agent_id] = (map[r.agent_id] ?? 0) + (r.commission_amount ?? 0); });
        const agentIds = Object.keys(map);
        if (agentIds.length === 0) return json({ data: [] });
        const { data: users } = await db.from('sp_users').select('id, name, agent_code, tier').in('id', agentIds);
        const userMap: Record<string, { name: string; agent_code: string; tier: string | null }> = {};
        (users ?? []).forEach((u: any) => { userMap[u.id] = { name: u.name, agent_code: u.agent_code ?? '', tier: u.tier ?? null }; });
        const result = agentIds
          .map(id => ({ agent_id: id, agent_name: userMap[id]?.name ?? 'Agent', agent_code: userMap[id]?.agent_code ?? '', tier: userMap[id]?.tier ?? null, total_commission: map[id] }))
          .sort((a, b) => b.total_commission - a.total_commission)
          .slice(0, 10);
        return json({ data: result });
      }

    // ─── New: agent_request_withdrawal (fixes withdrawal bypass + verified check) ──
    // Previously services/wallet.ts requestWithdrawal() called supabase directly with user JWT,
    // bypassing the gateway entirely. RLS on sp_withdrawals only checks auth.uid() = agent_id,
    // NOT verified status — so unverified agents could submit withdrawal requests.
    // This action enforces: (1) caller is AGENT, (2) caller is verified, (3) per-agent rate limit,
    // (4) strict amount/bank/account validation, (5) atomic wallet deduction via request_withdrawal_deduct RPC.
    case 'agent_request_withdrawal': {
        if (!caller.spUser) return json({ error: 'No profile' }, 403);
        if (caller.spUser.role !== 'AGENT') return json({ error: 'Hanya agen yang dapat melakukan penarikan' }, 403);
        if (caller.spUser.verified === false) {
          return json({ error: 'Akun agen Anda belum diverifikasi. Penarikan tidak diizinkan.' }, 403);
        }
        // FIX v2.9.18 (security audit): enforce T&C withdrawal gate server-side
        // so direct API callers cannot bypass the client-side gate.
        let tcAccepted = caller.spUser.tc_accepted === true;
        if (!tcAccepted) {
          const { data: tncRec } = await db
            .from('sp_tnc_records')
            .select('id')
            .in('user_id', caller.ownerIds)
            .limit(1)
            .maybeSingle();
          tcAccepted = !!tncRec;
        }
        if (!tcAccepted) {
          return json({ error: 'Anda harus menyetujui Syarat & Ketentuan sebelum melakukan penarikan.' }, 403);
        }
        // v2.44.0: foto KTP, selfie dengan KTP dan buku tabungan wajib sebelum
        // komisi pertama dicairkan. Pendaftaran awal cukup data (nama, NIK,
        // email); foto diminta di sini karena di sinilah uang keluar. Foto KTP
        // lama yang diunggah lewat Profil tetap dihitung.
        {
          const kyc = agentKycState(caller.spUser.kyc_docs, caller.spUser.ktp_document_url);
          if (!kyc.complete) {
            return json({
              error: kycWithdrawalMessage(kyc.missing),
              code: 'KYC_PHOTOS_REQUIRED',
              missing: kyc.missing,
            }, 409);
          }
        }
        if (!(await checkRateLimit(`wd:${caller.authId}`, 10))) {
          return json({ error: 'Terlalu banyak permintaan penarikan dalam satu jam. Coba lagi nanti.' }, 429);
        }

        const ALLOWED_BANKS = new Set(['BCA', 'MANDIRI', 'BNI', 'BRI', 'CIMB', 'PERMATA', 'DANAMON', 'BSI']);
        const amount = Number(params.amount ?? 0);
        const bankCode = String(params.bank_code ?? '').trim().toUpperCase().slice(0, 20);
        const accountNumber = String(params.account_number ?? '').trim().slice(0, 50);
        const accountHolderName = String(params.account_holder_name ?? '').trim().slice(0, 200);

        if (!Number.isFinite(amount) || !Number.isInteger(amount) || amount < 10_000) {
          return json({ error: 'Minimum penarikan Rp 10.000 (bilangan bulat)' }, 400);
        }
        if (amount > 500_000_000) {
          return json({ error: 'Jumlah penarikan melebihi batas maksimum per transaksi' }, 400);
        }
        if (!ALLOWED_BANKS.has(bankCode)) {
          return json({ error: 'Kode bank tidak didukung' }, 400);
        }
        if (!/^\d{6,25}$/.test(accountNumber)) {
          return json({ error: 'Nomor rekening harus 6–25 digit angka' }, 400);
        }
        if (accountHolderName.length < 2) {
          return json({ error: 'Nama pemegang rekening wajib diisi' }, 400);
        }

        const DOKU_FEE = 5000;
        const net_amount = amount - DOKU_FEE;
        if (net_amount <= 0) return json({ error: 'Jumlah terlalu kecil setelah biaya transfer' }, 400);

        // SEC-05: sesi yang terbuka saja tidak cukup untuk memindahkan uang.
        // PIN diperiksa di sini, sebelum baris penarikan atau saldo disentuh.
        const wdPin = await requirePinForMoney(ctx);
        if (wdPin) return wdPin;

        // FIX v2.7.56 (audit): tangga persetujuan selalu mulai dari L1.
        // Sebelumnya initial_status = tier final nominal (>=10jt → PENDING_L2,
        // >=25jt → PENDING_L3), sehingga stage == required sejak insert:
        // SATU approval langsung set APPROVED dan kontrol empat-mata
        // (l1/l2_approved_by) tidak pernah terisi. admin_approve_withdrawal
        // kini selalu menaiki tangga L1→L2→L3 sesuai README; tier required
        // tetap diturunkan dari amount di sisi approval.
        const initial_status = 'PENDING_L1';

        const scheduled_disburse_at = amount >= 25_000_000
          ? new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString()
          : null;

        const { data: wd, error: wdErr } = await db
          .from('sp_withdrawals')
          .insert({
            agent_id: caller.authId,
            amount,
            bank_code: bankCode,
            account_number: accountNumber,
            account_holder_name: accountHolderName,
            xendit_fee: DOKU_FEE,
            net_amount,
            status: initial_status,
            scheduled_disburse_at,
          })
          .select('id')
          .single();

        if (wdErr || !wd) {
          if (wdErr) { const _err = safeError(wdErr); return json(_err.body, _err.status); }
          return json({ error: 'Gagal membuat permintaan penarikan' }, 400);
        }

        // Atomically deduct wallet via RPC (SECURITY DEFINER)
        const { error: deductErr } = await db.rpc('request_withdrawal_deduct', {
          p_withdrawal_id: wd.id,
          p_agent_id:      caller.authId,
          p_amount:        amount,
        });

        if (deductErr) {
          // Rollback withdrawal insert
          await db.from('sp_withdrawals').update({ status: 'CANCELLED' }).eq('id', wd.id);
          { const _err = safeError(deductErr); return json(_err.body, _err.status); }
        }

        return json({ data: { success: true, withdrawal_id: wd.id } });
      }

    default:
      return null; // Not handled by this module
  }
}

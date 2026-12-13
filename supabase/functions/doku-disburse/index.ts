import { createClient } from 'npm:@supabase/supabase-js@2';
import { corsHeaders } from '../_shared/cors.ts';
import { verifyAuth } from '../_shared/auth.ts';
import { fetchWithTimeout } from '../_shared/fetchWithTimeout.ts';
import { checkWithdrawalLedger } from '../_shared/withdrawalIntegrity.ts';
import {
  KD_INQUIRY_PATH,
  KD_TRANSFER_PATH,
  KIRIMDOKU_BANK_CODES,
  KIRIMDOKU_BANK_NAMES,
  accountNameMatches,
  classifySnap,
  dokuPhone,
  getSnapToken,
  loadKirimDokuConfig,
  secretReader,
  snapPost,
} from '../_shared/doku.ts';

// ─── Pay an approved agent withdrawal through Kirim DOKU ─────────────────────
//
// v2.29.0 replaces xendit-disburse. Kirim DOKU (SNAP) flow, per DOKU's docs:
//   1. B2B access token (RSA-signed with KIRIMDOKU_PRIVATE_KEY)
//   2. Account inquiry: checks the account exists and returns the name the
//      bank holds, plus a sessionId the transfer must carry
//   3. Transfer to bank
//
// Money safety, same rules as before:
// - Only an APPROVED withdrawal the wallet was debited for is paid.
// - The row is claimed APPROVED → PROCESSING before any money call.
// - Anything that fails before the transfer is sent puts it back to APPROVED
//   (nothing left SurePath), so finance can simply try again.
// - A firm rejection by DOKU, or an account whose bank name does not match,
//   reverses the wallet debit and marks it FAILED.
// - An unclear transfer outcome (5xx, timeout, unreadable reply) stays in
//   PROCESSING for reconciliation and is never retried automatically.
//
// The sender is PT Ruang Proteksi Indonesia (KIRIMDOKU_SENDER_* secrets),
// not the agent.
// ─────────────────────────────────────────────────────────────────────────────

Deno.serve(async (req) => {
  const CORS = { ...corsHeaders(req.headers.get('origin')), 'Content-Type': 'application/json' };
  const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: CORS });
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return reply({ error: 'Method not allowed' }, 405);

  const SUPABASE_URL         = Deno.env.get('SUPABASE_URL')             ?? '';
  const SUPABASE_SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  const ANON_KEY             = Deno.env.get('SUPABASE_ANON_KEY')         ?? '';

  let claimedId: string | null = null;
  let transferSent = false;
  const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY);

  /** Undo the claim when no money call reached the bank. */
  const release = async (reason: string) => {
    if (!claimedId) return;
    await supabase.from('sp_withdrawals').update({
      status: 'APPROVED',
      failure_reason: reason,
      updated_at: new Date().toISOString(),
    }).eq('id', claimedId).eq('status', 'PROCESSING');
  };

  try {
    const DISBURSE_ROLES = ['MASTER_ADMIN', 'ADMIN', 'FINANCE', 'FINANCE_MANAGER', 'FINANCE_DIRECTOR'];
    const { caller, errorResponse } = await verifyAuth(req, SUPABASE_URL, ANON_KEY, SUPABASE_SERVICE_KEY, CORS);
    if (errorResponse) return errorResponse;
    if (!caller || !DISBURSE_ROLES.includes(caller.role ?? '')) {
      return reply({ error: 'Forbidden: pencairan memerlukan peran finance' }, 403);
    }

    const { withdrawal_id } = (await req.json().catch(() => ({}))) as { withdrawal_id?: string };
    if (!withdrawal_id || typeof withdrawal_id !== 'string') {
      return reply({ error: 'withdrawal_id required' }, 400);
    }

    const { cfg, missing } = await loadKirimDokuConfig(secretReader(supabase));
    if (!cfg) {
      console.error('doku-disburse: Kirim DOKU not configured', { missing });
      return reply({
        error: 'Pencairan DOKU belum disiapkan. Lengkapi kunci Kirim DOKU di Vault.',
        code: 'NOT_CONFIGURED',
        missing,
      }, 503);
    }

    const { data: wd, error: wdErr } = await supabase
      .from('sp_withdrawals')
      .select('id, agent_id, amount, net_amount, bank_code, account_number, account_holder_name, status, scheduled_disburse_at, sp_users!agent_id(phone)')
      .eq('id', withdrawal_id)
      .maybeSingle();
    if (wdErr || !wd) return reply({ error: 'Withdrawal not found' }, 404);
    if (wd.status !== 'APPROVED') return reply({ error: 'Withdrawal not in APPROVED state' }, 400);

    const ledger = await checkWithdrawalLedger(supabase, withdrawal_id, wd.amount);
    if (!ledger.ok) {
      console.error('doku-disburse: ledger check failed', { withdrawal_id, reason: ledger.reason });
      return reply({ error: 'Penarikan tidak cocok dengan catatan dompet; perlu rekonsiliasi', code: 'LEDGER_MISMATCH', reason: ledger.reason }, 409);
    }
    if (wd.scheduled_disburse_at && new Date(wd.scheduled_disburse_at).getTime() > Date.now()) {
      return reply({ error: 'Pencairan dijadwalkan lebih lambat (delay 24 jam untuk >= Rp 25 juta)' }, 409);
    }

    const bankKey = String(wd.bank_code ?? '').toUpperCase();
    const biCode = KIRIMDOKU_BANK_CODES[bankKey];
    const accountNumber = String(wd.account_number ?? '').replace(/\D/g, '');
    const net = Math.round(Number(wd.net_amount));
    if (!biCode) return reply({ error: `Bank ${bankKey || '(kosong)'} belum didukung Kirim DOKU` }, 400);
    if (!accountNumber) return reply({ error: 'Nomor rekening kosong' }, 400);
    if (!Number.isFinite(net) || net <= 0) return reply({ error: 'Jumlah bersih penarikan tidak valid' }, 400);

    const { data: claimed, error: claimError } = await supabase
      .from('sp_withdrawals')
      .update({ status: 'PROCESSING', failure_reason: null, updated_at: new Date().toISOString() })
      .eq('id', withdrawal_id)
      .eq('status', 'APPROVED')
      .select('id')
      .maybeSingle();
    if (claimError) {
      console.error('doku-disburse: claim failed', claimError.code ?? 'unknown');
      return reply({ error: 'Could not claim withdrawal for processing' }, 409);
    }
    if (!claimed) return reply({ error: 'Withdrawal is already being processed or is no longer approved' }, 409);
    claimedId = withdrawal_id;

    const holder = String(wd.account_holder_name ?? '').trim();
    const holderParts = holder.split(/\s+/);
    const userRow = Array.isArray(wd.sp_users) ? wd.sp_users[0] : wd.sp_users;
    const beneficiaryPhone = dokuPhone((userRow as { phone?: string } | null)?.phone);
    const refBase = withdrawal_id.replace(/-/g, '').slice(0, 16).toUpperCase();
    const amount = { value: `${net}.00`, currency: 'IDR' };

    // 1. Token
    let token: string;
    try {
      token = await getSnapToken(cfg, fetchWithTimeout);
    } catch (err) {
      console.error('doku-disburse: token error', err instanceof Error ? err.message : err);
      await release('Autentikasi Kirim DOKU gagal; belum ada dana terkirim');
      return reply({ error: 'Autentikasi Kirim DOKU gagal. Belum ada dana terkirim, coba lagi.' }, 502);
    }

    // 2. Account inquiry
    let inquiry;
    try {
      inquiry = await snapPost(cfg, token, KD_INQUIRY_PATH, {
        partnerReferenceNo: `WI${refBase}${Date.now()}`,
        customerNumber: cfg.customerNumber,
        amount,
        beneficiaryAccountNumber: accountNumber,
        additionalInfo: {
          channelCode: '11',
          beneficiaryBankCode: biCode,
          beneficiaryAccountName: holder,
          senderCountryCode: 'ID',
        },
      }, fetchWithTimeout);
    } catch (err) {
      console.error('doku-disburse: inquiry network error', err instanceof Error ? err.message : err);
      await release('Cek rekening Kirim DOKU tidak terjawab; belum ada dana terkirim');
      return reply({ error: 'Cek rekening tidak terjawab. Belum ada dana terkirim, coba lagi.' }, 502);
    }

    const inquiryVerdict = classifySnap(inquiry);
    const bankName = String(inquiry.data?.beneficiaryAccountName ?? '');
    const sessionId = inquiry.data?.sessionId;
    const rejectAndRefund = async (reason: string, agentMessage: string) => {
      const { error: reverseErr } = await supabase.rpc('reverse_withdrawal', {
        p_withdrawal_id: withdrawal_id,
        p_agent_id:      wd.agent_id,
        p_amount:        wd.amount,
        p_reason:        reason,
      });
      if (reverseErr) {
        console.error('doku-disburse: reverse_withdrawal failed', reverseErr.code ?? 'unknown');
        await supabase.from('sp_withdrawals').update({
          failure_reason: `${reason}; pengembalian ke dompet gagal, perlu rekonsiliasi`,
          updated_at: new Date().toISOString(),
        }).eq('id', withdrawal_id).eq('status', 'PROCESSING');
        return reply({ error: 'Pencairan ditolak dan pengembalian ke dompet gagal; perlu rekonsiliasi' }, 502);
      }
      await supabase.from('sp_withdrawals').update({
        status: 'FAILED',
        failure_reason: reason,
        updated_at: new Date().toISOString(),
      }).eq('id', withdrawal_id).eq('status', 'PROCESSING');
      await supabase.from('sp_notifications').insert({
        agent_id: wd.agent_id,
        type:     'SYSTEM',
        title:    'Penarikan Dana Gagal',
        body:     agentMessage,
        metadata: { withdrawal_id },
        read:     false,
      });
      return reply({ error: reason, code: 'REJECTED' }, 422);
    };

    if (inquiryVerdict === 'REJECTED') {
      return await rejectAndRefund(
        `Rekening ditolak saat dicek Kirim DOKU (${inquiry.responseCode || `HTTP ${inquiry.httpStatus}`})`,
        `Penarikan IDR ${net.toLocaleString('id-ID')} gagal karena rekening tujuan tidak valid. Dana dikembalikan ke dompet Anda; periksa data rekening lalu ajukan lagi.`,
      );
    }
    if (inquiryVerdict !== 'SUCCESS' || typeof sessionId !== 'string' || !sessionId) {
      await release(`Cek rekening Kirim DOKU belum berhasil (${inquiry.responseCode || `HTTP ${inquiry.httpStatus}`}); belum ada dana terkirim`);
      return reply({ error: 'Cek rekening belum berhasil. Belum ada dana terkirim, coba lagi nanti.' }, 502);
    }
    if (!accountNameMatches(holder, bankName)) {
      return await rejectAndRefund(
        'Nama pemilik rekening di bank tidak cocok dengan nama yang diisi',
        `Penarikan IDR ${net.toLocaleString('id-ID')} dibatalkan karena nama pemilik rekening di bank berbeda dengan yang Anda isi. Dana dikembalikan ke dompet Anda.`,
      );
    }

    // 3. Transfer. From here on, an unclear outcome is never undone.
    const partnerReferenceNo = `WD${refBase}${Date.now()}`;
    let transfer;
    try {
      transferSent = true;
      transfer = await snapPost(cfg, token, KD_TRANSFER_PATH, {
        partnerReferenceNo,
        customerNumber: cfg.customerNumber,
        beneficiaryAccountNumber: accountNumber,
        beneficiaryBankCode: biCode,
        amount,
        sessionId,
        additionalInfo: {
          channelCode: '11',
          beneficiaryFirstName: holderParts[0]?.slice(0, 64) ?? '',
          beneficiaryLastName: (holderParts.slice(1).join(' ') || holderParts[0] || '').slice(0, 64),
          ...(beneficiaryPhone ? { beneficiaryPhoneNumber: beneficiaryPhone } : {}),
          beneficiaryAccountName: bankName || holder,
          beneficiaryBankName: KIRIMDOKU_BANK_NAMES[bankKey] ?? bankKey,
          senderCountryCode: 'ID',
          senderFirstName: cfg.senderFirstName,
          senderLastName: cfg.senderLastName,
          senderPersonalId: cfg.senderIdNumber,
          senderPersonalIdType: cfg.senderIdType,
          remark: 'Komisi SurePath',
        },
      }, fetchWithTimeout);
    } catch (err) {
      console.error('doku-disburse: transfer network error', err instanceof Error ? err.message : err);
      await supabase.from('sp_withdrawals').update({
        xendit_reference: partnerReferenceNo,
        failure_reason: 'Hasil transfer Kirim DOKU tidak terjawab; perlu rekonsiliasi',
        updated_at: new Date().toISOString(),
      }).eq('id', withdrawal_id).eq('status', 'PROCESSING');
      return reply({ error: 'Hasil transfer belum pasti; perlu rekonsiliasi. Jangan ulangi pencairan.' }, 502);
    }

    const verdict = classifySnap(transfer);
    const providerRef = transfer.data?.referenceNo ?? null;

    if (verdict === 'SUCCESS') {
      await supabase.from('sp_withdrawals').update({
        status:                 'DISBURSED',
        xendit_disbursement_id: providerRef ?? partnerReferenceNo,
        xendit_reference:       partnerReferenceNo,
        failure_reason:         null,
        disbursed_at:           new Date().toISOString(),
        updated_at:             new Date().toISOString(),
      }).eq('id', withdrawal_id).eq('status', 'PROCESSING');
      await supabase.from('sp_notifications').insert({
        agent_id: wd.agent_id,
        type:     'SYSTEM',
        title:    'Penarikan Dana Berhasil',
        body:     `IDR ${net.toLocaleString('id-ID')} telah ditransfer ke rekening ${bankKey} ${accountNumber}.`,
        metadata: { withdrawal_id, provider: 'DOKU', provider_reference: providerRef },
        read:     false,
      });
      return reply({ success: true, provider: 'DOKU', provider_reference: providerRef }, 200);
    }

    if (verdict === 'REJECTED') {
      return await rejectAndRefund(
        `Transfer ditolak Kirim DOKU (${transfer.responseCode || `HTTP ${transfer.httpStatus}`})`,
        `Penarikan IDR ${net.toLocaleString('id-ID')} gagal diproses. Dana dikembalikan ke dompet Anda.`,
      );
    }

    // PENDING or UNKNOWN: money may be on its way. Keep PROCESSING.
    await supabase.from('sp_withdrawals').update({
      xendit_disbursement_id: providerRef,
      xendit_reference:       partnerReferenceNo,
      failure_reason: verdict === 'PENDING'
        ? 'Transfer diterima Kirim DOKU dan masih diproses bank'
        : `Hasil transfer belum pasti (${transfer.responseCode || `HTTP ${transfer.httpStatus}`}); perlu rekonsiliasi`,
      updated_at: new Date().toISOString(),
    }).eq('id', withdrawal_id).eq('status', 'PROCESSING');
    return reply({
      success: false,
      pending: true,
      message: verdict === 'PENDING'
        ? 'Transfer sedang diproses bank. Cek status di dashboard DOKU.'
        : 'Hasil transfer belum pasti; perlu rekonsiliasi. Jangan ulangi pencairan.',
    }, 202);
  } catch (err) {
    console.error('doku-disburse unexpected failure:', err instanceof Error ? err.message : 'unknown');
    if (claimedId && !transferSent) {
      await release('Galat sistem sebelum transfer; belum ada dana terkirim').catch(() => {});
    }
    return reply({ error: 'Internal error; withdrawal requires reconciliation' }, 500);
  }
});


import { createClient } from 'npm:@supabase/supabase-js@2';
import { corsHeaders } from '../_shared/cors.ts';
import { verifyAuth } from '../_shared/auth.ts';
import { fetchWithTimeout } from '../_shared/fetchWithTimeout.ts';
import { checkWithdrawalLedger } from '../_shared/withdrawalIntegrity.ts';
import { payoutAvailable, PAYOUT_NOT_AVAILABLE, settingReader } from '../_shared/payments/settings.ts';

// ─── Doku Disburse ────────────────────────────────────────────────────────────
//
// Replaces xendit-disburse. Uses Doku Kirim Doku (Transfer Bank) via SNAP API.
//
// Endpoint: POST https://api-sandbox.doku.com/snap/v1.1/emoney/transfer-bank
//           POST https://api.doku.com/snap/v1.1/emoney/transfer-bank
//
// Auth headers:
//   X-PARTNER-ID: merchant partner ID
//   X-SIGNATURE: HMAC-SHA512 signature
//   X-TIMESTAMP: client timestamp (YYYY-MM-DDTHH:mm:ssZD)
//   CHANNEL-ID: channel identifier
//   X-EXTERNAL-ID: unique reference number
//
// Signature: HMAC_SHA512(clientSecret, stringToSign)
//   stringToSign = HTTPMethod + ":" + EndpointUrl + ":" + AccessToken + ":" +
//                  Lowercase(HexEncode(SHA-256(minify(RequestBody)))) + ":" + TimeStamp
// ─────────────────────────────────────────────────────────────────────────────

async function sha256Hex(data: string): Promise<string> {
  const buf = new TextEncoder().encode(data);
  const hash = await crypto.subtle.digest('SHA-256', buf);
  return Array.from(new Uint8Array(hash))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function hmacSha512Hex(key: string, data: string): Promise<string> {
  const keyBuf = new TextEncoder().encode(key);
  const dataBuf = new TextEncoder().encode(data);
  const cryptoKey = await crypto.subtle.importKey(
    'raw',
    keyBuf,
    { name: 'HMAC', hash: 'SHA-512' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', cryptoKey, dataBuf);
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function getDokuToken(
  partnerId: string,
  secretKey: string,
  baseUrl: string
): Promise<string> {
  const timestamp = new Date().toISOString();
  const endpointUrl = '/snap/v1.0/access-token';
  const method = 'POST';
  const body = JSON.stringify({ partnerId, secretKey, timestamp });

  const bodyHash = await sha256Hex(body);
  const stringToSign = `${method}:${endpointUrl}:${partnerId}:${secretKey}:${timestamp}:${bodyHash}`;
  const signature = await hmacSha512Hex(secretKey, stringToSign);

  const res = await fetchWithTimeout(`${baseUrl}${endpointUrl}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      'X-PARTNER-ID': partnerId,
      'X-TIMESTAMP': timestamp,
      'X-SIGNATURE': signature,
    },
    body,
  }, 15_000);

  if (!res.ok) {
    throw new Error(`Doku token request failed (HTTP ${res.status})`);
  }

  const data = await res.json();
  return data.accessToken ?? data.access_token ?? '';
}

async function makeDokuSignature(
  partnerId: string,
  accessToken: string,
  secretKey: string,
  timestamp: string,
  endpointUrl: string,
  body: string
): Promise<string> {
  const method = 'POST';
  const bodyHash = await sha256Hex(body);
  const stringToSign = `${method}:${endpointUrl}:${partnerId}:${accessToken}:${timestamp}:${bodyHash}`;
  return await hmacSha512Hex(secretKey, stringToSign);
}

Deno.serve(async (req) => {
  const CORS = corsHeaders(req.headers.get('origin'));
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return new Response(JSON.stringify({ error: 'Method not allowed' }), { status: 405, headers: CORS });

  try {
    const SUPABASE_URL         = Deno.env.get('SUPABASE_URL')             ?? '';
    const SUPABASE_SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
    const ANON_KEY             = Deno.env.get('SUPABASE_ANON_KEY')         ?? '';

    const DISBURSE_ROLES = ['MASTER_ADMIN', 'ADMIN', 'FINANCE', 'FINANCE_MANAGER', 'FINANCE_DIRECTOR'];
    const { caller, errorResponse } = await verifyAuth(req, SUPABASE_URL, ANON_KEY, SUPABASE_SERVICE_KEY, CORS);
    if (errorResponse) return errorResponse;
    if (!DISBURSE_ROLES.includes(caller!.role ?? '')) {
      return new Response(JSON.stringify({ error: 'Forbidden: pencairan memerlukan peran finance' }), {
        status: 403, headers: { ...CORS, 'Content-Type': 'application/json' }
      });
    }

    const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY);

    // Sakelar pencairan, bawaannya mati: penarikan tidak diklaim dan gateway
    // tidak dihubungi. Butuh PAYOUT_PROVIDER='doku' DAN 'doku' di
    // LIVE_PAYOUT_PROVIDERS. Kode DOKU di bawah belum sesuai dokumentasi resmi
    // (audit SEC-08); tulis ulang sebelum didaftarkan.
    if (!(await payoutAvailable(settingReader(supabase), 'doku'))) {
      return new Response(JSON.stringify(PAYOUT_NOT_AVAILABLE), {
        status: 503, headers: { ...CORS, 'Content-Type': 'application/json' }
      });
    }

    let DOKU_SECRET_KEY = Deno.env.get('DOKU_SECRET_KEY') ?? '';
    if (!DOKU_SECRET_KEY) {
      const { data } = await supabase.rpc('get_app_secret', { secret_name: 'DOKU_SECRET_KEY' });
      DOKU_SECRET_KEY = data ?? '';
    }
    if (!DOKU_SECRET_KEY) {
      return new Response(JSON.stringify({ error: 'DOKU_SECRET_KEY not configured' }), {
        status: 500, headers: { ...CORS, 'Content-Type': 'application/json' }
      });
    }

    let DOKU_PARTNER_ID = Deno.env.get('DOKU_PARTNER_ID') ?? '';
    if (!DOKU_PARTNER_ID) {
      const { data } = await supabase.rpc('get_app_secret', { secret_name: 'DOKU_PARTNER_ID' });
      DOKU_PARTNER_ID = data ?? '';
    }
    if (!DOKU_PARTNER_ID) {
      return new Response(JSON.stringify({ error: 'DOKU_PARTNER_ID not configured' }), {
        status: 500, headers: { ...CORS, 'Content-Type': 'application/json' }
      });
    }

    const { withdrawal_id } = await req.json();
    if (!withdrawal_id) {
      return new Response(JSON.stringify({ error: 'withdrawal_id required' }), {
        status: 400, headers: { ...CORS, 'Content-Type': 'application/json' }
      });
    }

    const { data: wd, error: wdErr } = await supabase
      .from('sp_withdrawals')
      .select('*, sp_users!agent_id(name, email, phone)')
      .eq('id', withdrawal_id)
      .single();

    if (wdErr || !wd) {
      return new Response(JSON.stringify({ error: 'Withdrawal not found' }), {
        status: 404, headers: { ...CORS, 'Content-Type': 'application/json' }
      });
    }

    if (wd.status !== 'APPROVED') {
      return new Response(JSON.stringify({ error: 'Withdrawal not in APPROVED state' }), {
        status: 400, headers: { ...CORS, 'Content-Type': 'application/json' }
      });
    }

    // v2.18.6 (audit): pay only a withdrawal the wallet was actually debited
    // for. A row inserted straight through the REST API has no debit, and its
    // later "reversal" would credit money that was never taken.
    {
      const ledger = await checkWithdrawalLedger(supabase, withdrawal_id, wd.amount);
      if (!ledger.ok) {
        console.error('doku-disburse: ledger check failed', { withdrawal_id, reason: ledger.reason });
        return new Response(JSON.stringify({ error: 'Penarikan tidak cocok dengan catatan dompet; perlu rekonsiliasi', code: 'LEDGER_MISMATCH', reason: ledger.reason }), {
          status: 409, headers: { ...CORS, 'Content-Type': 'application/json' }
        });
      }
    }

    if (wd.scheduled_disburse_at && new Date(wd.scheduled_disburse_at).getTime() > Date.now()) {
      return new Response(JSON.stringify({ error: 'Pencairan dijadwalkan lebih lambat (delay 24 jam untuk >= Rp 25 juta)' }), {
        status: 409, headers: { ...CORS, 'Content-Type': 'application/json' }
      });
    }

    const { data: claimedWithdrawal, error: claimError } = await supabase
      .from('sp_withdrawals')
      .update({ status: 'PROCESSING', updated_at: new Date().toISOString() })
      .eq('id', withdrawal_id)
      .eq('status', 'APPROVED')
      .select('id')
      .maybeSingle();

    if (claimError) {
      console.error('Withdrawal claim failed:', claimError.code ?? 'unknown');
      return new Response(JSON.stringify({ error: 'Could not claim withdrawal for processing' }), {
        status: 409, headers: { ...CORS, 'Content-Type': 'application/json' }
      });
    }
    if (!claimedWithdrawal) {
      return new Response(JSON.stringify({ error: 'Withdrawal is already being processed or is no longer approved' }), {
        status: 409, headers: { ...CORS, 'Content-Type': 'application/json' }
      });
    }

    const external_id = `WD-${withdrawal_id.replace(/-/g, '').slice(0, 16)}-${Date.now()}`;

    const isSandbox = DOKU_SECRET_KEY.includes('sandbox') || DOKU_PARTNER_ID.includes('sandbox');
    const DOkuBaseUrl = isSandbox ? 'https://api-sandbox.doku.com' : 'https://api.doku.com';

    let accessToken: string;
    try {
      accessToken = await getDokuToken(DOKU_PARTNER_ID, DOKU_SECRET_KEY, DOkuBaseUrl);
    } catch (err) {
      console.error('doku-disburse: Doku token error:', err);
      await supabase.from('sp_withdrawals').update({
        failure_reason: 'Doku authentication failed',
        updated_at: new Date().toISOString(),
      }).eq('id', withdrawal_id).eq('status', 'PROCESSING');
      return new Response(JSON.stringify({ error: 'Payment provider authentication failed' }), {
        status: 502, headers: { ...CORS, 'Content-Type': 'application/json' }
      });
    }

    const timestamp = new Date().toISOString();
    const endpointUrl = '/snap/v1.1/emoney/transfer-bank';
    const channelId = DOKU_PARTNER_ID;

    const dokuBody = {
      partnerReferenceNo: external_id,
      customerNumber: wd.account_holder_phone || '',
      beneficiaryAccountNumber: wd.account_number,
      beneficiaryBankCode: wd.bank_code,
      amount: {
        value: String(Math.round(wd.net_amount)),
        currency: 'IDR',
      },
      sessionId: external_id,
      additionalInfo: {
        channelCode: '11',
        beneficiaryFirstName: wd.account_holder_name?.split(' ')[0] || '',
        beneficiaryLastName: wd.account_holder_name?.split(' ').slice(1).join(' ') || '',
        beneficiaryPhoneNumber: wd.account_holder_phone || '',
        beneficiaryBankName: wd.bank_name || '',
        beneficiaryAccountName: wd.account_holder_name,
        senderCountryCode: 'ID',
        senderFirstName: wd.account_holder_name?.split(' ')[0] || '',
        senderLastName: wd.account_holder_name?.split(' ').slice(1).join(' ') || '',
        senderPersonalId: wd.ktp_number || '',
        senderPersonalIdType: 'KTP',
        remark: `SurePath Agent Commission Withdrawal – ${withdrawal_id}`,
      },
    };

    const bodyStr = JSON.stringify(dokuBody);
    const signature = await makeDokuSignature(DOKU_PARTNER_ID, accessToken, DOKU_SECRET_KEY, timestamp, endpointUrl, bodyStr);

    const dokuRes = await fetchWithTimeout(`${DOkuBaseUrl}${endpointUrl}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-PARTNER-ID': DOKU_PARTNER_ID,
        'X-SIGNATURE': signature,
        'X-TIMESTAMP': timestamp,
        'CHANNEL-ID': channelId,
        'X-EXTERNAL-ID': external_id,
        'Authorization': `Bearer ${accessToken}`,
      },
      body: bodyStr,
    }, 15_000);

    if (!dokuRes.ok) {
      const providerStatus = dokuRes.status;
      console.error('Doku disbursement response was not successful:', { status: providerStatus });

      if (providerStatus >= 500) {
        await supabase.from('sp_withdrawals').update({
          failure_reason: `Provider outcome uncertain (HTTP ${providerStatus}); reconciliation required`,
          updated_at: new Date().toISOString(),
        }).eq('id', withdrawal_id).eq('status', 'PROCESSING');

        return new Response(JSON.stringify({ error: 'Provider outcome uncertain; withdrawal requires reconciliation' }), {
          status: 502, headers: { ...CORS, 'Content-Type': 'application/json' }
        });
      }

      const { error: reverseErr } = await supabase.rpc('reverse_withdrawal', {
        p_withdrawal_id: withdrawal_id,
        p_agent_id:      wd.agent_id,
        p_amount:        wd.amount,
        p_reason:        `Disbursement rejected by provider (HTTP ${providerStatus})`,
      });
      if (reverseErr) {
        // v2.18.6 (audit): never tell the agent the money is back when the
        // credit failed — leave the row in PROCESSING for reconciliation.
        console.error('doku-disburse: reverse_withdrawal failed', reverseErr.code ?? 'unknown');
        await supabase.from('sp_withdrawals').update({
          failure_reason: `Provider rejected (HTTP ${providerStatus}); wallet reversal failed, reconciliation required`,
          updated_at: new Date().toISOString(),
        }).eq('id', withdrawal_id).eq('status', 'PROCESSING');
        return new Response(JSON.stringify({ error: 'Disbursement rejected and wallet reversal failed; reconciliation required' }), {
          status: 502, headers: { ...CORS, 'Content-Type': 'application/json' }
        });
      }

      await supabase.from('sp_withdrawals').update({
        status:         'FAILED',
        failure_reason: `Provider rejected disbursement (HTTP ${providerStatus})`,
        updated_at:     new Date().toISOString(),
      }).eq('id', withdrawal_id).eq('status', 'PROCESSING');

      await supabase.from('sp_notifications').insert({
        agent_id: wd.agent_id,
        type:     'SYSTEM',
        title:    'Penarikan Dana Gagal',
        body:     `Penarikan IDR ${wd.net_amount.toLocaleString('id-ID')} gagal diproses. Dana dikembalikan ke dompet Anda.`,
        metadata: { withdrawal_id },
        read:     false,
      });

      return new Response(JSON.stringify({ error: 'Doku disbursement failed; contact an administrator if the issue persists' }), {
        status: 502, headers: { ...CORS, 'Content-Type': 'application/json' }
      });
    }

    const dokuData = await dokuRes.json();

    await supabase.from('sp_withdrawals').update({
      status:                 'DISBURSED',
      xendit_disbursement_id: dokuData?.referenceNo ?? dokuData?.partnerReferenceNo ?? external_id,
      xendit_reference:       external_id,
      disbursed_at:           new Date().toISOString(),
      updated_at:             new Date().toISOString(),
    }).eq('id', withdrawal_id);

    await supabase.from('sp_notifications').insert({
      agent_id: wd.agent_id,
      type:     'SYSTEM',
      title:    'Penarikan Dana Berhasil',
      body:     `IDR ${wd.net_amount.toLocaleString('id-ID')} telah ditransfer ke rekening ${wd.bank_code} ${wd.account_number}.`,
      metadata: { withdrawal_id, doku_disbursement_id: dokuData?.referenceNo ?? dokuData?.partnerReferenceNo },
      read:     false,
    });

    return new Response(
      JSON.stringify({ success: true, xendit_disbursement_id: dokuData?.referenceNo ?? dokuData?.partnerReferenceNo }),
      { status: 200, headers: { ...CORS, 'Content-Type': 'application/json' } }
    );

  } catch (err) {
    console.error('doku-disburse unexpected failure:', err instanceof Error ? err.name : 'unknown');
    return new Response(JSON.stringify({ error: 'Internal error; withdrawal requires reconciliation' }), {
      status: 500, headers: { ...CORS, 'Content-Type': 'application/json' }
    });
  }
});

function json(CORS: Record<string, string>, body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, 'Content-Type': 'application/json' },
  });
}

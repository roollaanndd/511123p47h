
import { createClient, SupabaseClient } from 'npm:@supabase/supabase-js@2';
import { corsHeaders } from '../_shared/cors.ts';
import { verifyAuth, adminOnly } from '../_shared/auth.ts';
import { fetchWithTimeout } from '../_shared/fetchWithTimeout.ts';
import { lookupAgentCodes, sanitizeVehicleDetailsForInsurer } from '../_shared/insurerView.ts';

// ── SSRF guard: endpoint_url must be HTTPS and not a private/loopback address ──
function isAllowedEndpoint(url: string): boolean {
  try {
    const parsed = new URL(url);
    const { protocol, hostname } = parsed;
    if (protocol !== 'https:') return false;
    if (parsed.username || parsed.password) return false;
    if (hostname.startsWith('[')) return false; // block all IPv6 literals incl. [::1]
    if (/^localhost$/i.test(hostname) || hostname.endsWith('.local') || hostname.endsWith('.internal')) return false;
    if (/^127\./.test(hostname))                               return false;
    if (/^10\./.test(hostname))                                return false;
    if (/^172\.(1[6-9]|2[0-9]|3[01])\./.test(hostname))       return false;
    if (/^192\.168\./.test(hostname))                          return false;
    if (/^169\.254\./.test(hostname))                          return false;
    if (/^(::1|fc[0-9a-f]{2}:|fd[0-9a-f]{2}:)/.test(hostname)) return false;
    return true;
  } catch {
    return false;
  }
}

// ── Adapters ──────────────────────────────────────────────────────────────────

async function manualAdapter(
  order: any,
  insurerName: string,
  // deno check fix (audit H3): ReturnType<typeof createClient> resolves to the
  // strict default generic (schema = never), so every .from() call typed as
  // never[]. The real caller passes createClient(...) with default schema.
  supabase: SupabaseClient<any, any, any, any, any>,
): Promise<{ policy_number: string | null; method: 'MANUAL' }> {
  const msg = `Pengajuan polis manual diperlukan untuk order ${order.order_number ?? order.id} ke ${insurerName}`;

  // Insert admin notification
  // Satu-satunya jejak jalur manual: bila gagal, admin harus tahu.
  const { error: notifyErr } = await supabase.from('sp_admin_notifications').insert({
    type: 'MANUAL_SUBMISSION',
    title: `Pengajuan Manual: ${order.order_number ?? order.id}`,
    body: msg,
    order_id: order.id,
    read: false,
  });
  if (notifyErr) throw new Error(`manual submission notification failed: ${notifyErr.code ?? 'unknown'}`);

  console.log('manual adapter:', order.order_number ?? order.id);
  return { policy_number: null, method: 'MANUAL' };
}

async function restAdapter(
  order: any,
  config: { endpoint_url: string; api_key: string },
  supabase: SupabaseClient<any, any, any, any, any>,
): Promise<{ policy_number: string | null; method: 'API' }> {
  // Asuransi hanya menerima kode agen, bukan data agen, dan data kendaraan
  // tanpa analisis AI internal SurePath (lihat _shared/insurerView.ts).
  const codes = await lookupAgentCodes(supabase, [order.agent_id]);
  const source = codes.get(String(order.agent_id ?? '')) ?? { agent_code: null, order_source: 'LANGSUNG' };
  const payload = {
    order_id:     order.id,
    order_number: order.order_number,
    agent_code:   source.agent_code,
    order_source: source.order_source,
    client_name:  order.client_name,
    client_ktp:   order.client_ktp,
    vehicle:      sanitizeVehicleDetailsForInsurer(order.vehicle_details),
    coverage:     order.coverage_type,
    sum_insured:  order.sum_insured,
    total_premium: order.total_premium,
    start_date:   order.start_date,
    end_date:     order.end_date,
  };

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'Authorization': `Bearer ${config.api_key}`,
  };

  const res = await fetchWithTimeout(
    config.endpoint_url,
    {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
    },
    15_000,
  );

  if (!res.ok) {
    console.error('restAdapter error status:', res.status);
    throw new Error(`Insurer API responded ${res.status}`);
  }

  const data = await res.json();
  // Expect insurer API to return { policy_number: string } or similar
  const policy_number: string | null = data?.policy_number ?? data?.policyNumber ?? data?.policy_no ?? null;

  return { policy_number, method: 'API' };
}

// ── Main Handler ──────────────────────────────────────────────────────────────

Deno.serve(async (req) => {
  const CORS = corsHeaders(req.headers.get('origin'));
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });

  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { ...CORS, 'Content-Type': 'application/json' },
    });

  const SUPABASE_URL         = Deno.env.get('SUPABASE_URL') ?? '';
  const SUPABASE_SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  const ANON_KEY             = Deno.env.get('SUPABASE_ANON_KEY') ?? '';

  // ── Auth: admin only ──────────────────────────────────────────────────────
  const { caller, errorResponse } = await verifyAuth(req, SUPABASE_URL, ANON_KEY, SUPABASE_SERVICE_KEY, CORS);
  if (errorResponse) return errorResponse;
  const denied = adminOnly(caller!, CORS);
  if (denied) return denied;

  try {
    if (!SUPABASE_URL || !SUPABASE_SERVICE_KEY) {
      return json({ success: false, error: 'Server misconfiguration' }, 500);
    }

    const { order_id } = await req.json() as { order_id: string };
    if (!order_id) return json({ success: false, error: 'order_id required' }, 400);

    const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY);

    // 1. Fetch order
    const { data: order, error: orderErr } = await supabase
      .from('sp_policy_orders')
      .select('*')
      .eq('id', order_id)
      .single();

    if (orderErr || !order) {
      return json({ success: false, error: 'Order not found' }, 404);
    }

    // 2. Look up insurer from sp_insurer_products (joined on insurer_id)
    let insurerName = order.insurer_name ?? 'Penanggung';

    if (order.insurer_id) {
      const { data: insurerRow } = await supabase
        .from('sp_insurers')
        .select('name')
        .eq('id', order.insurer_id)
        .maybeSingle();
      if (insurerRow?.name) insurerName = insurerRow.name;
    }

    // 3. Check for API config (Admin › Asuransi › Integrasi API)
    let apiConfig: { endpoint_url: string; api_key: string } | null = null;

    if (order.insurer_id) {
      const { data: configRow, error: configErr } = await supabase
        .from('sp_insurer_api_configs')
        .select('endpoint_url, api_key')
        .eq('insurer_id', order.insurer_id)
        .eq('is_active', true)
        .maybeSingle();
      // Gagal membaca konfigurasi bukan alasan menahan polis: lanjut ke jalur manual.
      if (configErr) console.error('submit-policy-insurer: API config unreadable, using manual flow:', configErr.code ?? 'unknown');

      if (configRow?.endpoint_url && configRow?.api_key) {
        if (!isAllowedEndpoint(configRow.endpoint_url)) {
          console.error('Blocked disallowed endpoint_url for insurer', order.insurer_id);
          return json({ success: false, error: 'Invalid insurer API endpoint' }, 400);
        }
        apiConfig = { endpoint_url: configRow.endpoint_url, api_key: configRow.api_key };
      }
    }

    // 4. Route to adapter
    let policyNumber: string | null = null;
    let method: 'API' | 'MANUAL';

    if (apiConfig) {
      const adapterResult = await restAdapter(order, apiConfig, supabase);
      policyNumber = adapterResult.policy_number;
      method = adapterResult.method;
    } else {
      const adapterResult = await manualAdapter(order, insurerName, supabase);
      policyNumber = adapterResult.policy_number;
      method = adapterResult.method;
    }

    // 5. Update order if we received a policy number
    if (policyNumber) {
      const { error: saveErr } = await supabase
        .from('sp_policy_orders')
        .update({ policy_number: policyNumber, updated_at: new Date().toISOString() })
        .eq('id', order_id);
      if (saveErr) {
        console.error('submit-policy-insurer: policy number not saved for order', order_id, saveErr.code ?? 'unknown');
        // 200: functions.invoke membuang isi respons non-2xx, padahal nomornya harus sampai ke admin.
        return json({
          success: false, policy_number: policyNumber,
          error: `Asuransi sudah memberi nomor polis ${policyNumber}, tetapi belum tersimpan. Catat nomornya dan jangan kirim ulang.`,
        });
      }
    }

    return json({
      success: true,
      order_id,
      order_number: order.order_number,
      policy_number: policyNumber,
      method,
      insurer_name: insurerName,
    });

  } catch (err) {
    console.error('submit-policy-insurer error:', err instanceof Error ? err.message : 'unexpected error');
    return json({ success: false, error: 'Gagal memproses pengiriman polis ke asuransi' }, 500);
  }
});


import { corsHeaders } from '../_shared/cors.ts';
import { verifyAuth, adminOnly } from '../_shared/auth.ts';
import { sendEmail, emailConfigFor, EmailError } from '../_shared/email.ts';
import { buttonBlock, dataTableBlock, linkHtml, paragraphBlock, renderEmail } from '../_shared/emailLayout.ts';
import { orderTag } from '../_shared/trail.ts';

Deno.serve(async (req) => {
  const CORS = corsHeaders(req.headers.get('origin'));
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });

  const SUPABASE_URL  = Deno.env.get('SUPABASE_URL')             ?? '';
  const SERVICE_KEY   = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  const ANON_KEY      = Deno.env.get('SUPABASE_ANON_KEY')         ?? '';

  // ── Auth: admin only ──────────────────────────────────────────────────────
  const { caller, errorResponse } = await verifyAuth(req, SUPABASE_URL, ANON_KEY, SERVICE_KEY, CORS);
  if (errorResponse) return errorResponse;
  const denied = adminOnly(caller!, CORS);
  if (denied) return denied;

  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { ...CORS, 'Content-Type': 'application/json' },
    });

  try {
    // audit 2026-11-19: konfigurasi lewat _shared/email.ts.
    const cfg = emailConfigFor(Deno.env.get('RESEND_API_KEY') ?? '');
    if (!cfg) {
      // Log but don't fail — email is best-effort
      console.warn('RESEND_API_KEY not set, skipping email');
      return json({ success: false, skipped: true, reason: 'RESEND_API_KEY not configured' });
    }

    const {
      to,
      subject,
      order_number,
      client_name,
      product_name,
      total_premium,
      review_url,
      dashboard_url,
      insurer_name,
    } = await req.json() as {
      to: string;
      subject?: string;
      order_number: string;
      client_name: string;
      product_name: string;
      total_premium: number;
      review_url: string;
      dashboard_url: string;
      insurer_name: string;
    };

    if (!to || !order_number || !review_url) {
      return json({ success: false, error: 'Missing required fields: to, order_number, review_url' }, 400);
    }

    // Escape HTML special characters in user-supplied strings before injecting into email HTML
    const esc = (s: string) => s.replace(/[&<>"']/g, (c) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] ?? c)
    );

    const emailSubject = String(subject ?? `Pengajuan Polis Baru: ${order_number} – ${client_name}`).replace(/[\r\n]+/g, ' ').slice(0, 200);
    // Audit 2026-12-13: button links used to be inserted unescaped and
    // unchecked, so any admin session could send SurePath-branded mail that
    // points anywhere. Only https links on SurePath's own domain are kept.
    const safeLink = (u: unknown): string => {
      try {
        const url = new URL(String(u ?? ''));
        const host = url.hostname.toLowerCase();
        const ownHost = host === 'myinsurepath.com' || host.endsWith('.myinsurepath.com');
        return url.protocol === 'https:' && ownHost ? esc(url.toString()) : 'https://myinsurepath.com/insurerapp';
      } catch {
        return 'https://myinsurepath.com/insurerapp';
      }
    };

    const premiumFormatted = new Intl.NumberFormat('id-ID', {
      style: 'currency', currency: 'IDR', minimumFractionDigits: 0,
    }).format(total_premium ?? 0);

    // Tampilan bersama (desain "pengajuan"), isi dan tautannya tetap sama.
    const reviewLink = safeLink(review_url);
    const dashboardLink = safeLink(dashboard_url);
    const insurer = String(insurer_name || 'Penanggung');
    const rows = [
      { label: 'No. order', value: String(order_number) },
      { label: 'Nasabah', value: String(client_name ?? '') },
      { label: 'Produk', value: String(product_name ?? '') },
      { label: 'Total premi', value: premiumFormatted, emphasis: true },
    ].filter((r) => r.value);
    const heading = 'Terdapat pengajuan polis baru yang perlu ditinjau';
    const note = 'Link review berlaku 7 hari. Link dashboard berlaku 24 jam dan akan login otomatis ke portal Anda. Jangan teruskan email ini ke pihak lain.';
    const html = renderEmail({
      design: 'pengajuan',
      title: esc(emailSubject),
      preheader: `${esc(String(order_number))} menunggu ditinjau.`,
      eyebrow: 'Pengajuan baru',
      heading,
      intro: `Kepada Tim ${esc(insurer)}`,
      blocks: [
        dataTableBlock(rows.map((r) => ({ ...r, value: esc(r.value) })), 'pengajuan'),
        buttonBlock(reviewLink, 'Review order ini'),
        paragraphBlock(`Atau ${linkHtml(dashboardLink, 'buka dashboard saya')}.`),
      ],
      note,
    });
    const unesc = (s: string) => s.replace(/&amp;/g, '&');
    const text = [
      heading, '', `Kepada Tim ${insurer}`, '',
      ...rows.map((r) => `${r.label}: ${r.value}`), '',
      `Review order ini: ${unesc(reviewLink)}`, `Dashboard saya: ${unesc(dashboardLink)}`, '',
      note, '', 'PT Ruang Proteksi Indonesia · myinsurepath.com',
    ].join('\n');

    try {
      const sent = await sendEmail(cfg, {
        to,
        subject: emailSubject,
        html,
        text,
        idempotencyKey: `insurer-email:${order_number}`,
        tags: [
          { name: 'flow', value: 'insurer-email' }, { name: 'design', value: 'pengajuan' },
          ...(orderTag(order_number) ? [{ name: 'order', value: orderTag(order_number) }] : []),
        ],
      });
      return json({ success: true, email_id: sent.id });
    } catch (e) {
      const err = e as EmailError;
      // Detail penyedia hanya untuk log server — tidak dikembalikan ke klien.
      // Status saja: body Resend bisa memuat alamat penerima.
      console.error('Resend error:', err?.status ?? 0);
      return json({ success: false, error: 'Gagal mengirim email ke penyedia' }, 502);
    }

  } catch (err) {
    console.error('send-insurer-email error:', err);
    return json({ success: false, error: 'Permintaan tidak dapat diproses' }, 500);
  }
});

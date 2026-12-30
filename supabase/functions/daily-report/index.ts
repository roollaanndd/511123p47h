
import { createClient } from 'npm:@supabase/supabase-js@2';
import { cronAllowed } from '../_shared/cronAuth.ts';
import { trailHeaders } from '../_shared/trail.ts';
import { sendEmail, emailConfigFor } from '../_shared/email.ts';
import { renderEmail, dataTableBlock, buttonBlock } from '../_shared/emailLayout.ts';
import { dispatchAutomatedWhatsApp } from '../_shared/waNotify.ts';
import { whatsappReady } from '../_shared/waReady.ts';
import { fetchWithTimeout, redactSecretUrl } from '../_shared/fetchWithTimeout.ts';

// Admin daily digest — new users, orders, claims, payments, plus Operations SLA
// & Finance Reconciliation telemetry for the day.
// Delivered via Telegram, Email (Resend), AND WhatsApp Executive Brief (wacrm /
// Fonnte via send-whatsapp) so admins get it on their preferred channel.
// Called by Supabase cron (see cron.job daily-report), never from a browser.
//
// Auth: the secret in Vault, checked by _shared/cronAuth.ts. A custom request header
// such as x-supabase-cron is not proof of origin because any caller can spoof it.
// Configure CRON_SECRET in Supabase and in the scheduled invocation.

const CRON_SECRET = Deno.env.get('CRON_SECRET') ?? '';

function fmtIDR(n: number) {
  if (n >= 1_000_000_000) return `Rp ${(n / 1_000_000_000).toFixed(1)}M`;
  if (n >= 1_000_000)     return `Rp ${(n / 1_000_000).toFixed(1)} jt`;
  if (n >= 1_000)         return `Rp ${(n / 1_000).toFixed(0)} rb`;
  return `Rp ${n}`;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok');

  // Fail closed when the secret is missing or the caller cannot prove possession.
  const db = createClient(Deno.env.get('SUPABASE_URL') ?? '', Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '', { global: { headers: trailHeaders({ source: 'cron:daily-report' }) } });
  if (!(await cronAllowed(db, req.headers, CRON_SECRET))) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), {
      status: 401, headers: { 'Content-Type': 'application/json' },
    });
  }

  try {
    const BOT_TOKEN      = Deno.env.get('TELEGRAM_BOT_TOKEN') ?? '';
    const CHAT_ID        = Deno.env.get('TELEGRAM_ADMIN_CHAT_ID') ?? '';
    const RESEND_KEY     = Deno.env.get('RESEND_API_KEY') ?? Deno.env.get('RESEND_KEY') ?? '';
    const ADMIN_EMAIL    = Deno.env.get('ADMIN_DIGEST_EMAIL') ?? '';
    const ADMIN_WHATSAPP = Deno.env.get('ADMIN_DIGEST_WHATSAPP') ?? '';

    const now = new Date();
    const nowISO = now.toISOString();
    const todayStart = new Date(now);
    todayStart.setHours(0, 0, 0, 0);
    const todayISO = todayStart.toISOString();
    const twentyFourHoursAgoISO = new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString();

    const [
      usersRes,
      paymentsRes,
      ordersRes,
      agentsRes,
      customersRes,
      claimsRes,
      adminUsersRes,
      slaBreachOrdersRes,
      mismatchPaymentsRes,
      overdueReviewsRes,
    ] = await Promise.all([
      db.from('sp_users').select('id, name, role, created_at').gte('created_at', todayISO),
      db.from('sp_payments').select('amount, paid_amount, paid_at').eq('status', 'PAID').gte('paid_at', todayISO),
      db.from('sp_policy_orders').select('status, total_premium, product_name, created_at').gte('created_at', todayISO),
      db.from('sp_users').select('id', { count: 'exact', head: true }).eq('role', 'AGENT').eq('verified', true),
      db.from('sp_users').select('id', { count: 'exact', head: true }).eq('role', 'CUSTOMER'),
      db.from('sp_claims').select('id, status').gte('created_at', todayISO),
      // Admin recipients for Email + WhatsApp Executive Brief
      db.from('sp_users').select('name, email, phone').in('role', ['MASTER_ADMIN', 'ADMIN']),
      // Operations & Finance Reconciliation telemetry
      db.from('sp_policy_orders')
        .select('id', { count: 'exact', head: true })
        .in('status', ['UNDER_REVIEW', 'APPROVED'])
        .is('policy_number', null)
        .lt('updated_at', twentyFourHoursAgoISO),
      db.from('sp_payments')
        .select('id', { count: 'exact', head: true })
        .eq('status', 'AMOUNT_MISMATCH'),
      db.from('sp_review_tokens')
        .select('id', { count: 'exact', head: true })
        .is('insurer_action', null)
        .is('actioned_at', null)
        .gt('expires_at', nowISO)
        .lt('created_at', twentyFourHoursAgoISO),
    ]);

    const newUsers    = usersRes.data ?? [];
    const payments    = paymentsRes.data ?? [];
    const orders      = ordersRes.data ?? [];
    const claimsToday = claimsRes.data ?? [];

    const newAgents    = newUsers.filter(u => u.role === 'AGENT');
    const newCustomers = newUsers.filter(u => u.role === 'CUSTOMER');
    const newB2B       = newUsers.filter(u => u.role === 'B2B_CLIENT');

    const gwpToday = payments.reduce((s, p) => s + (p.paid_amount ?? p.amount ?? 0), 0);
    const ordersSubmitted = orders.filter(o => o.status === 'SUBMITTED').length;
    const ordersIssued    = orders.filter(o => o.status === 'ISSUED').length;

    const totalAgents           = agentsRes.count ?? 0;
    const totalCustomers        = customersRes.count ?? 0;
    const slaBreachCount        = slaBreachOrdersRes.count ?? 0;
    const mismatchPaymentsCount = mismatchPaymentsRes.count ?? 0;
    const overdueReviewsCount   = overdueReviewsRes.count ?? 0;
    const hasOpsAttention       = slaBreachCount > 0 || mismatchPaymentsCount > 0 || overdueReviewsCount > 0;

    const dateStr = now.toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Jakarta' });
    const timeStr = now.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta' });

    let msg = `📊 <b>Laporan Harian SurePath</b>\n`;
    msg += `📅 ${dateStr} · ${timeStr} WIB\n\n`;
    msg += `💰 <b>Transaksi Hari Ini</b>\n`;
    msg += `  GWP Terbayar: <b>${fmtIDR(gwpToday)}</b>\n`;
    msg += `  Pembayaran sukses: <b>${payments.length}</b>\n`;
    msg += `  Order masuk: <b>${ordersSubmitted}</b>\n`;
    msg += `  Polis terbit: <b>${ordersIssued}</b>\n\n`;
    msg += `${hasOpsAttention ? '🚨' : '🛡️'} <b>Rekonsiliasi &amp; SLA Operasi</b>\n`;
    msg += `  Order lunas &gt;24 jam belum terbit: <b>${slaBreachCount}</b>\n`;
    msg += `  Mismatch nominal pembayaran: <b>${mismatchPaymentsCount}</b>\n`;
    msg += `  Review asuransi tertunda (&gt;24 jam): <b>${overdueReviewsCount}</b>\n\n`;
    msg += `👥 <b>Pendaftaran Baru</b>\n`;
    msg += `  🏢 Agen baru: <b>${newAgents.length}</b>\n`;
    msg += `  👤 Nasabah baru: <b>${newCustomers.length}</b>\n`;
    msg += `  🏭 Klien korporat: <b>${newB2B.length}</b>\n`;
    if (newAgents.length > 0) {
      msg += `  ↳ ${newAgents.slice(0, 3).map(a => a.name).join(', ')}${newAgents.length > 3 ? ` +${newAgents.length - 3}` : ''}\n`;
    }
    msg += `\n📈 <b>Klaim Hari Ini:</b> ${claimsToday.length}\n\n`;
    msg += `🏦 <b>Platform</b>\n`;
    msg += `  Agen aktif: <b>${totalAgents.toLocaleString('id-ID')}</b>\n`;
    msg += `  Total nasabah: <b>${totalCustomers.toLocaleString('id-ID')}</b>\n\n`;
    msg += `<a href="https://myinsurepath.com/admin">Buka Dashboard →</a>`;

    const channels: Record<string, unknown> = {};

    // ── Telegram ──────────────────────────────────────────────────────────────
    if (BOT_TOKEN && CHAT_ID) {
      try {
        const tgRes = await fetchWithTimeout(`https://api.telegram.org/bot${BOT_TOKEN}/sendMessage`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ chat_id: CHAT_ID, text: msg, parse_mode: 'HTML', disable_web_page_preview: true }),
        }, 10_000);
        channels.telegram = { ok: tgRes.ok, status: tgRes.status };
      } catch (e) {
        channels.telegram = { ok: false, error: redactSecretUrl(e instanceof Error ? e.message : 'Telegram send failed') };
      }
    } else {
      channels.telegram = { ok: false, skipped: 'TELEGRAM_BOT_TOKEN/CHAT_ID not set' };
    }

    // ── Email (Resend) — to configured ADMIN_DIGEST_EMAIL + all admin accounts ──
    const adminRows = (adminUsersRes.data ?? []) as Array<{ name?: string | null; email?: string | null; phone?: string | null }>;
    const recipients = [
      ...(ADMIN_EMAIL ? [ADMIN_EMAIL] : []),
      ...adminRows.map((r) => r.email).filter((v): v is string => Boolean(v)),
    ];
    const uniqueRecipients = [...new Set(recipients)];
    // Segel jejak ikut terkirim ke kotak masuk admin. Bila suatu hari isi jejak
    // diubah berikut segelnya, angka di email ini tidak lagi cocok.
    const { data: trail } = await db.rpc('sp_trail_state');
    const seal = String(trail?.hash ?? '');
    const mailCfg = emailConfigFor(RESEND_KEY);
    if (mailCfg && uniqueRecipients.length > 0) {
      const rows = [
        { label: 'Premi terbayar', value: fmtIDR(gwpToday), emphasis: true },
        { label: 'Pembayaran sukses', value: String(payments.length) },
        { label: 'Order masuk', value: String(ordersSubmitted) },
        { label: 'Polis terbit', value: String(ordersIssued) },
        { label: 'Order lunas &gt;24 jam belum terbit', value: String(slaBreachCount), emphasis: slaBreachCount > 0 },
        { label: 'Nominal pembayaran tidak cocok', value: String(mismatchPaymentsCount), emphasis: mismatchPaymentsCount > 0 },
        { label: 'Tinjauan asuransi tertunda &gt;24 jam', value: String(overdueReviewsCount), emphasis: overdueReviewsCount > 0 },
        { label: 'Agen baru', value: String(newAgents.length) },
        { label: 'Nasabah baru', value: String(newCustomers.length) },
        { label: 'Klien korporat', value: String(newB2B.length) },
        { label: 'Klaim hari ini', value: String(claimsToday.length) },
        { label: 'Agen aktif (total)', value: totalAgents.toLocaleString('id-ID') },
        { label: 'Total nasabah', value: totalCustomers.toLocaleString('id-ID') },
        ...(seal ? [{ label: 'Jejak aktivitas', value: `${trail.intact ? 'Utuh' : 'Perlu diperiksa'} · segel ${seal.slice(0, 16)}`, emphasis: !trail.intact }] : []),
      ];
      const text = [
        'Laporan harian SurePath', `${dateStr} · ${timeStr} WIB`, '',
        ...rows.map((r) => `${r.label.replace('&gt;', '>')}: ${r.value}`), '',
        ...(seal ? [`Segel jejak lengkap: ${seal}`, ''] : []),
        'Buka dashboard: https://myinsurepath.com/admin',
      ].join('\n');
      const html = renderEmail({
        design: 'laporan',
        title: `Laporan harian SurePath — ${dateStr}`,
        preheader: `${dateStr} ${timeStr} WIB · ${payments.length} pembayaran, ${ordersSubmitted} order masuk, ${slaBreachCount} polis menunggu terbit &gt;24 jam.`,
        eyebrow: 'Ringkasan harian &amp; rekonsiliasi',
        heading: 'Laporan harian SurePath',
        intro: `${dateStr} · ${timeStr} WIB`,
        blocks: [
          dataTableBlock(rows, 'laporan'),
          buttonBlock('https://myinsurepath.com/admin', 'Buka dashboard'),
        ],
      });
      try {
        const mail = await sendEmail(mailCfg, {
          to: uniqueRecipients,
          subject: `📊 Laporan Harian SurePath — ${dateStr}`,
          html,
          text,
          idempotencyKey: `daily-report:${dateStr}`,
          tags: [{ name: 'flow', value: 'daily-report' }, { name: 'design', value: 'laporan' }],
        });
        channels.email = { ok: true, status: mail.status, recipients: uniqueRecipients.length };
      } catch (e) {
        console.error('daily-report email error:', redactSecretUrl(e instanceof Error ? e.message : 'email failed'));
        channels.email = { ok: false, error: 'Email delivery failed' };
      }
    } else {
      channels.email = { ok: false, skipped: RESEND_KEY ? 'no admin recipients' : 'RESEND_API_KEY not set' };
    }

    // ── WhatsApp Executive Morning Brief (wacrm / Fonnte via send-whatsapp) ───
    const envWaPhones = ADMIN_WHATSAPP
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const adminWaPhones = adminRows
      .map((r) => (r.phone ?? '').trim())
      .filter(Boolean);
    const uniqueWaPhones = [...new Set([...envWaPhones, ...adminWaPhones])];

    // Selama belum ada pengirim, ringkasannya cukup lewat email dan Telegram.
    if (uniqueWaPhones.length > 0 && await whatsappReady(db, (k) => Deno.env.get(k))) {
      const waBrief = [
        `📊 *Briefing Harian SurePath*`,
        `📅 ${dateStr} · ${timeStr} WIB`,
        ``,
        `💰 *Transaksi Hari Ini*`,
        `• GWP Terbayar: *${fmtIDR(gwpToday)}* (${payments.length} transaksi)`,
        `• Order Masuk: *${ordersSubmitted}* · Polis Terbit: *${ordersIssued}*`,
        ``,
        `${hasOpsAttention ? '🚨' : '🛡️'} *Rekonsiliasi & SLA Operasi*`,
        `• Order lunas >24j belum terbit: *${slaBreachCount}*`,
        `• Mismatch pembayaran: *${mismatchPaymentsCount}*`,
        `• Review asuransi tertunda >24j: *${overdueReviewsCount}*`,
        ``,
        `👥 *Pertumbuhan & Klaim*`,
        `• Agen baru: ${newAgents.length} · Nasabah baru: ${newCustomers.length} · B2B: ${newB2B.length}`,
        `• Klaim masuk: ${claimsToday.length} · Total agen aktif: ${totalAgents.toLocaleString('id-ID')}`,
        ``,
        `🔗 https://myinsurepath.com/admin`,
      ].join('\n');

      for (const phone of uniqueWaPhones) {
        dispatchAutomatedWhatsApp({
          phone,
          contact_name: 'Admin SurePath',
          event_type: 'DAILY_DIGEST',
          message: waBrief,
        });
      }
      channels.whatsapp = { ok: true, recipients: uniqueWaPhones.length };
    } else {
      channels.whatsapp = { ok: false, skipped: uniqueWaPhones.length ? 'no whatsapp sender connected' : 'no admin whatsapp recipients' };
    }

    return new Response(JSON.stringify({
      ok: true,
      channels,
      metrics: {
        gwpToday,
        paymentsCount: payments.length,
        ordersSubmitted,
        ordersIssued,
        slaBreachCount,
        mismatchPaymentsCount,
        overdueReviewsCount,
      },
    }), {
      status: 200, headers: { 'Content-Type': 'application/json' },
    });
  } catch (err) {
    console.error('daily-report error:', redactSecretUrl(err instanceof Error ? err.message : 'unexpected error'));
    return new Response(JSON.stringify({ ok: false, error: 'Internal server error' }), {
      status: 500, headers: { 'Content-Type': 'application/json' },
    });
  }
});

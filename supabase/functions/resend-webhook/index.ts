// resend-webhook — kabar pengiriman email dari Resend masuk ke jejak (v2.107.0).
//
// Dua pintu, tidak ada yang lain:
//   • Resend, dengan tanda tangan Svix. Diperiksa database (sp_trail_resend),
//     tempat rahasianya disimpan. Kiriman ulang tidak tercatat dua kali.
//   • Jadwal server dengan {"action":"setup"}: mendaftarkan alamat ini ke Resend
//     sekali, lalu menyimpan tanda tangannya di Vault tanpa menampilkannya.
//
// Isi email, alamat, dan tanda tangan tidak pernah masuk log fungsi.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { cronAllowed } from '../_shared/cronAuth.ts';
import { trailHeaders } from '../_shared/trail.ts';

const MAX_BODY = 256 * 1024;
const EVENTS = ['email.sent', 'email.delivered', 'email.delivery_delayed', 'email.bounced', 'email.complained', 'email.failed', 'email.suppressed', 'email.scheduled'];
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
  const url = Deno.env.get('SUPABASE_URL') ?? '';
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  if (!url || !key) return json({ error: 'Server misconfiguration' }, 500);
  if (Number(req.headers.get('content-length') ?? 0) > MAX_BODY) return json({ error: 'Too large' }, 413);
  const raw = await req.text();
  if (raw.length > MAX_BODY) return json({ error: 'Too large' }, 413);
  const db = createClient(url, key, { global: { headers: trailHeaders({ source: 'resend' }) } });

  const id = req.headers.get('svix-id') ?? '';
  if (!id) {
    if (!(await cronAllowed(db, req.headers, ''))) return json({ error: 'Unauthorized' }, 401);
    return await setup(db, `${url}/functions/v1/resend-webhook`);
  }
  const { data, error } = await db.rpc('sp_trail_resend', {
    p_id: id, p_at: req.headers.get('svix-timestamp') ?? '', p_signature: req.headers.get('svix-signature') ?? '', p_body: raw,
  });
  if (error) { console.error('[resend-webhook]', error.code ?? 'rpc'); return json({ error: 'Try again' }, 500); }
  if (data === 'ditolak') return json({ error: 'Invalid signature' }, 401);
  // Belum siap: Resend mengulang sampai tanda tangannya tersimpan.
  if (data === 'belum_siap') return json({ error: 'Not ready' }, 503);
  return json({ received: true });
});

// deno-lint-ignore no-explicit-any
async function setup(db: any, endpoint: string): Promise<Response> {
  const { data: ready } = await db.rpc('sp_trail_resend_ready', {});
  if (ready === true) return json({ setup: 'sudah siap' });
  const apiKey = Deno.env.get('RESEND_API_KEY') ?? Deno.env.get('RESEND_KEY') ?? '';
  if (!apiKey) return json({ setup: 'kunci Resend belum ada' }, 503);
  const res = await fetch('https://api.resend.com/webhooks', {
    method: 'POST', headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ endpoint, events: EVENTS }),
  });
  if (!res.ok) return json({ setup: 'ditolak Resend', status: res.status }, 502);
  const made = await res.json().catch(() => ({})) as { id?: string; signing_secret?: string };
  const { data: saved } = await db.rpc('sp_trail_resend_ready', { p_secret: made.signing_secret ?? '' });
  return json({ setup: saved === true ? 'siap' : 'tanda tangan belum tersimpan', webhook: made.id ?? null }, saved === true ? 200 : 502);
}

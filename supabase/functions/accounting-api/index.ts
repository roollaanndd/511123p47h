// accounting-api — pembukuan SurePath (Admin > Keuangan > Pembukuan).
//
// Fungsi tersendiri, bukan bagian dari data-gateway: lebih sedikit kode yang
// memegang pembukuan, dan bisa dipasang atau dimatikan tanpa menyentuh aplikasi
// mitra, B2B, atau asuransi. Aturannya di _shared/accounting/aksi.ts.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { verifyAuth } from '../_shared/auth.ts';
import { corsHeaders } from '../_shared/cors.ts';
import { checkRateLimit } from '../_shared/rateLimit.ts';
import { BATAS_BERKAS, jalankan, kodeGalat, PERAN_BUKU, Tolak, type Konteks } from '../_shared/accounting/aksi.ts';

const EMBER = 'accounting-documents';
/** Batas per orang per jam. Membaca longgar; yang mengubah atau mengunggah ketat. */
const BATAS: Record<string, number> = { import_statement: 40, statement_url: 100, confirm_statement: 60, set_person: 30, match: 1500, audit: 200, upload_ticket: 80, request_create: 120, request_decide: 200, run_checks: 30, rematch: 60, add_bank_account: 10, close_period: 20, document_url: 200 };

const TIPE: Record<string, string> = { pdf: 'application/pdf', csv: 'text/csv', jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };
const hex = (b: ArrayBuffer) => Array.from(new Uint8Array(b)).map((x) => x.toString(16).padStart(2, '0')).join('');
/** Hanya cara masuk yang membuktikan orangnya. Mendaftarkan kode autentikator atau menyegarkan token bukan masuk ulang. */
const CARA_MASUK = new Set(['password', 'oauth', 'otp', 'magiclink', 'sso/saml', 'webauthn', 'passkey']);
/** Kapan orangnya terakhir membuktikan diri. Token sudah diperiksa Supabase Auth sebelum ini dibaca. */
function umurMasuk(token: string): number {
  try {
    const isi = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))) as { amr?: Array<{ method?: string; timestamp?: number }> };
    const waktu = Math.max(...(isi.amr ?? []).filter((a) => CARA_MASUK.has(String(a.method))).map((a) => Number(a.timestamp) || 0), 0);
    return waktu ? Math.floor(Date.now() / 1000) - waktu : Infinity;
  } catch { return Infinity; }
}

Deno.serve(async (req) => {
  const cors = { ...corsHeaders(req.headers.get('origin')), 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };
  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'METHOD_NOT_ALLOWED' }, 405);
  const url = Deno.env.get('SUPABASE_URL') ?? '', anon = Deno.env.get('SUPABASE_ANON_KEY') ?? '', kunci = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  if (!url || !anon || !kunci) return json({ error: 'NOT_READY' }, 503);

  const { caller, errorResponse } = await verifyAuth(req, url, anon, kunci, cors);
  if (errorResponse || !caller) return errorResponse ?? json({ error: 'UNAUTHENTICATED' }, 401);
  if (!caller.profileId || !caller.role || !PERAN_BUKU.has(caller.role)) return json({ error: 'ACC_FORBIDDEN' }, 403);

  let action = '', params: unknown = {};
  try {
    if (Number(req.headers.get('content-length') ?? 0) > 4 * 1024 * 1024) return json({ error: 'ACC_FILE_TOO_LARGE' }, 413);
    const isi = await req.json() as { action?: unknown; params?: unknown };
    action = typeof isi.action === 'string' ? isi.action.slice(0, 60) : ''; params = isi.params;
  } catch { return json({ error: 'ACC_INPUT_INVALID' }, 400); }

  const db = createClient(url, kunci, { auth: { persistSession: false, autoRefreshToken: false } });
  if (!(await checkRateLimit(db, caller.profileId, `acc:${action in BATAS ? action : 'baca'}`, BATAS[action] ?? 2000))) return json({ error: 'RATE_LIMITED' }, 429);

  const k: Konteks = {
    actor: caller.profileId,
    umurMasuk: umurMasuk((req.headers.get('authorization') ?? '').slice(7)),
    rpc: async <T>(nama: string, arg: Record<string, unknown>) => { const { data, error } = await db.rpc(nama, arg); if (error) throw error; return data as T; },
    berkas: {
      tiketUnggah: async (path) => { const { data, error } = await db.storage.from(EMBER).createSignedUploadUrl(path); if (error || !data) throw new Tolak('ACC_FILE_INVALID'); return data.token; },
      unduh: async (path) => {
        const { data, error } = await db.storage.from(EMBER).download(path);
        if (error || !data) throw new Tolak('ACC_FILE_INVALID');
        if (data.size > BATAS_BERKAS) throw new Tolak('ACC_FILE_TOO_LARGE');
        return new Uint8Array(await data.arrayBuffer());
      },
      // Selalu diunduh, tidak pernah dibuka di asal yang sama: isi berkas tidak bisa menjalankan apa pun di SurePath.
      tautan: async (path, detik) => { const { data, error } = await db.storage.from(EMBER).createSignedUrl(path, detik, { download: true }); if (error || !data) throw new Tolak('ACC_NOT_FOUND', 404); return data.signedUrl; },
      // Namanya berasal dari sidik isinya, jadi menimpa berkas bernama sama berarti menulis isi yang sama.
      simpan: async (path, isi, jenis) => { const { error } = await db.storage.from(EMBER).upload(path, isi, { contentType: TIPE[jenis], upsert: true }); if (error) throw new Tolak('ACC_FILE_INVALID'); },
      hapus: async (path) => { const { error } = await db.storage.from(EMBER).remove([path]); if (error) console.error('accounting-api', 'unggahan sementara tidak terhapus'); },
    },
    sidik: async (x) => hex(await crypto.subtle.digest('SHA-256', x as Uint8Array<ArrayBuffer>)),
    sidikRahasia: async (teks) => {
      const kc = await crypto.subtle.importKey('raw', new TextEncoder().encode(kunci), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
      return hex(await crypto.subtle.sign('HMAC', kc, new TextEncoder().encode(teks)));
    },
    uuid: () => crypto.randomUUID(),
  };
  try {
    return json({ data: (await jalankan(k, action, params)) ?? null });
  } catch (e) {
    const g = kodeGalat(e);
    if (!g.dikenal) console.error('accounting-api', action, (e as { code?: string })?.code ?? 'tanpa kode');
    return json({ error: g.kode }, g.status);
  }
});

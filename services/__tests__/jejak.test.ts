// Jejak aktivitas (v2.107.0): kalimat, penggabungan email, pelaku di setiap
// permintaan, dan isi migrasinya. Perilaku database diuji terpisah dengan
// Postgres sungguhan; di sini bentuknya dikunci.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import {
  bindTrailWho, noteTrail, orderTag, readNote, refusalNote, rowsIn, setTrailWho, sourceForRole, trailCaller, trailFetch, trailHeaders, TRAIL_READS, type TrailWho,
} from '../../supabase/functions/_shared/trail';
import { cronAllowed, providedCronSecret } from '../../supabase/functions/_shared/cronAuth';
import { gabungEmail, kalimatJejak, KEJADIAN_DIKENAL, keteranganBaris, lewatMana, nadaJejak, perHari, perubahan, sasaranDari, type KejadianJejak } from '../jejak';

const root = process.cwd();
const baca = (p: string) => readFileSync(join(root, p), 'utf8');
const berkasSql = readdirSync(join(root, 'supabase/migrations')).filter((f) => /^20261231010\d{3}_/.test(f)).sort();
const sql = berkasSql.map((f) => baca(`supabase/migrations/${f}`)).join('\n');
const ID = '0a0a0a0a-0000-4000-8000-000000000001';

const k = (x: Partial<KejadianJejak>): KejadianJejak => ({
  id: 1, at: '2026-12-30T03:00:00Z', kind: 'PENGAJUAN', event: 'order_created', actor: { id: null, role: null, name: null }, order_id: null, order_number: null, batch_id: null,
  agent_id: null, insurer_id: null, email: null, before: null, after: null, detail: null, source: 'gateway', sealed: true, ...x,
});

describe('kalimat', () => {
  it('setiap kejadian yang ditulis database punya kalimat', () => {
    const nama = new Set([...sql.matchAll(/'(?:event', *'|WHEN 'email\.[a-z_]+' THEN ')([a-z0-9_]+)'/g)].map((m) => m[1]));
    for (const j of [...sql.matchAll(/sp_trail_file\('([a-z0-9_]+)'/g)].map((m) => m[1])) for (const x of ['created', 'status', 'changed', 'amount_changed', 'deleted']) nama.add(`${j}_${x}`);
    for (const x of ['added', 'changed', 'removed']) nama.add(`b2b_units_${x}`);
    for (const x of ['created', 'changed', 'deleted']) nama.add(`setting_${x}`);
    for (const x of ['order_restored', 'email_requested', 'email_failed', 'email_skipped', 'trail_checked', 'trail_check_failed', 'trail_gap']) nama.add(x);
    for (const x of ['b2b_units_', 'setting_']) nama.delete(x);
    expect(nama.size).toBeGreaterThan(80);
    expect([...nama].filter((n) => !KEJADIAN_DIKENAL.includes(n))).toEqual([]);
  });
  it('kejadian dari server juga', () => {
    const dari = [...new Set([...Object.values(TRAIL_READS).map((r) => r.event), 'request_denied', 'server_error'])];
    expect(dari.filter((n) => !KEJADIAN_DIKENAL.includes(n))).toEqual([]);
  });
  it('status dan uang dibaca orang', () => {
    expect(kalimatJejak(k({ event: 'order_status', after: { status: 'REJECTED' } }))).toBe('Menolak order');
    expect(kalimatJejak(k({ event: 'order_status', before: { status: 'REJECTED' }, after: { status: 'SUBMITTED' } }))).toBe('Mengajukan lagi setelah diperbaiki');
    expect(kalimatJejak(k({ event: 'premium_received', after: { amount: 4250000 } }))).toMatch(/^Premi diterima Rp\s?4\.250\.000$/);
    expect(kalimatJejak(k({ event: 'coin_tx', after: { coins: -40 } }))).toBe('Koin mitra berkurang 40');
    expect(kalimatJejak(k({ event: 'commission_changed', after: { status: 'PAID' } }))).toBe('Komisi dibayar');
    expect(kalimatJejak(k({ event: 'claim_status', after: { status: 'APPROVED' } }))).toBe('Klaim disetujui');
    expect(kalimatJejak(k({ event: 'money_row_deleted', before: { object: 'sp_commissions' } }))).toBe('Menghapus catatan komisi');
    expect(kalimatJejak(k({ event: 'kejadian_baru' }))).toBe('Kejadian baru');
  });
  it('perubahan menyebut nama kolom yang dimengerti', () => {
    const p = perubahan(k({ before: { commission_rate: 0.1, status: 'DRAFT' }, after: { commission_rate: 0.125, status: 'SUBMITTED', fields: ['client_phone', 'vehicle.plate'], insurer_id: ID } }));
    expect(p.map((x) => [x.nama, x.dari, x.ke])).toEqual([['Komisi (%)', '10%', '12,5%'], ['Status', 'Draf', 'Diajukan'], ['Yang diubah', null, 'nomor HP nasabah, pelat']]);
  });
  it('lewat mana, dan warna untuk yang perlu dilihat', () => {
    expect(lewatMana('db:postgres')).toBe('Langsung di database');
    expect(lewatMana('fn:doku-webhook')).toBe('Laporan penyedia pembayaran');
    expect(lewatMana('cron:daily-report')).toBe('Tugas terjadwal');
    expect(lewatMana('api:insurer')).toBe('Server asuransi');
    expect(lewatMana('salinan')).toBe('Catatan lama yang disalin');
    expect(nadaJejak(k({ event: 'email_bounced', kind: 'EMAIL' }))).toBe('merah');
    expect(nadaJejak(k({ event: 'order_changed', source: 'db:postgres' }))).toBe('emas');
    expect(sasaranDari(k({ batch_id: ID, order_number: 'B2B-1' }))?.title).toBe('B2B-1');
  });
});

describe('satu email, satu baris', () => {
  const e = (id: number, event: string, email: string, at: string, after: Record<string, unknown> = {}) => k({ id, kind: 'EMAIL', event, email, at, after: { resend_id: 're_1', ...after } });
  it('keadaan terakhir menang, langkahnya tetap ada', () => {
    const r = gabungEmail([e(3, 'email_delivered', 'a@b.id', '2026-12-30T03:00:05Z'), e(2, 'email_sent', 'a@b.id', '2026-12-30T03:00:01Z'), e(1, 'email_requested', 'a@b.id', '2026-12-30T03:00:00Z', { subject: 'Polis terbit' })]);
    expect(r).toHaveLength(1);
    expect(r[0].k.event).toBe('email_delivered');
    expect(r[0].k.after?.subject).toBe('Polis terbit');
    expect(r[0].langkah.map((x) => x.event)).toEqual(['email_requested', 'email_sent', 'email_delivered']);
  });
  it('dua penerima tetap dua baris', () => {
    const r = gabungEmail([e(2, 'email_bounced', 'B@b.id', '2026-12-30T03:00:02Z'), e(1, 'email_delivered', 'a@b.id', '2026-12-30T03:00:01Z')]);
    expect(r.map((x) => [x.k.email, x.k.event])).toEqual([['B@b.id', 'email_bounced'], ['a@b.id', 'email_delivered']]);
    expect(keteranganBaris(r[0].k)).toBe('Ke B@b.id');
  });
  it('hari memakai waktu Jakarta', () => {
    const r = perHari(gabungEmail([k({ id: 9, at: '2026-12-30T17:30:00Z' }), k({ id: 8, at: '2026-12-30T16:30:00Z' })]), Date.parse('2026-12-30T18:00:00Z'));
    expect(r.map((x) => x.hari)).toEqual(['Hari ini', 'Kemarin']);
  });
});

describe('pelaku di setiap permintaan database', () => {
  it('hanya karakter aman yang masuk header, dan yang kosong tidak dikirim', () => {
    expect(trailHeaders({ source: 'app:admin', actor: ID, role: 'ADMIN', label: 'a@b.id\r\nx-sp-role: MASTER_ADMIN' })).toEqual({ 'x-sp-source': 'app:admin', 'x-sp-actor': ID, 'x-sp-role': 'ADMIN', 'x-sp-label': 'a@b.idx-sp-role: MASTER_ADMIN' });
    expect(trailHeaders({ source: '' })).toEqual({ 'x-sp-source': 'server' });
  });
  it('dibaca saat permintaan dikirim, jadi pelaku yang baru dikenal ikut', async () => {
    const base = vi.fn(async () => new Response('{}'));
    const db = {}; const who: TrailWho = { source: 'gateway' };
    bindTrailWho(db, who);
    const f = trailFetch(() => who, base as unknown as typeof fetch);
    setTrailWho(db, { insurer: ID, source: 'app:insurer' });
    await f('https://x.test/rest', { headers: { apikey: 'x' } });
    const h = (base.mock.calls[0] as unknown as [string, { headers: Headers }])[1].headers;
    expect(h.get('x-sp-insurer')).toBe(ID); expect(h.get('x-sp-source')).toBe('app:insurer'); expect(h.get('apikey')).toBe('x');
  });
  it('header titipan pemanggil selalu ditimpa', async () => {
    const base = vi.fn(async () => new Response('{}'));
    await trailFetch(() => ({ source: 'gateway', role: 'AGENT' }), base as unknown as typeof fetch)('https://x.test', { headers: { 'x-sp-role': 'MASTER_ADMIN' } });
    expect((base.mock.calls[0] as unknown as [string, { headers: Headers }])[1].headers.get('x-sp-role')).toBe('AGENT');
  });
  it('fungsi pembayaran menyebut pemanggilnya', () => {
    expect(trailCaller('fn:doku-disburse', { authId: 'x', profileId: ID, role: 'FINANCE' }).global.headers).toMatchObject({ 'x-sp-actor': ID, 'x-sp-role': 'FINANCE', 'x-sp-source': 'fn:doku-disburse' });
    for (const f of ['doku-disburse', 'xendit-disburse', 'create-doku-invoice', 'create-xendit-invoice', 'create-b2b-bulk-invoice']) expect(baca(`supabase/functions/${f}/index.ts`)).toContain(`trailCaller('fn:${f}', caller)`);
    expect(sourceForRole('OPERATOR')).toBe('app:operator'); expect(sourceForRole('ADMIN')).toBe('app:admin'); expect(sourceForRole(null)).toBe('gateway');
  });
  it('catatan yang gagal tidak menggagalkan pekerjaannya', () => {
    expect(() => noteTrail({ rpc: () => { throw new Error('x'); } }, { kind: 'BACA', event: 'data_viewed' })).not.toThrow();
    expect(() => noteTrail({ rpc: () => Promise.reject(new Error('x')) }, { kind: 'BACA', event: 'data_viewed' })).not.toThrow();
  });
  it('nomor order aman dipakai sebagai tag', () => { expect(orderTag(' ORD-7C41A9E2 ')).toBe('ORD-7C41A9E2'); expect(orderTag('a b<c>')).toBe('abc'); expect(orderTag(null)).toBe(''); });
});

describe('data dibuka, diunduh, dan ditolak', () => {
  const who: TrailWho = { source: 'app:admin', actor: ID };
  it('membuka hal yang sama dalam satu jam memakai kunci yang sama', () => {
    const a = readNote('admin_get_user', { user_id: ID }, { data: {} }, who, 3_600_000 * 10);
    const b = readNote('admin_get_user', { user_id: ID }, { data: {} }, who, 3_600_000 * 10 + 5000);
    const c = readNote('admin_get_user', { user_id: ID }, { data: {} }, who, 3_600_000 * 11);
    expect(a?.once).toBe(true); expect(a?.key).toBe(b?.key); expect(c?.key).not.toBe(a?.key);
  });
  it('mengunduh selalu dicatat, dengan jumlah barisnya', () => {
    const n = readNote('admin_backup_export', {}, { data: { a: [1, 2, 3], b: [1] } }, who);
    expect(n).toMatchObject({ kind: 'EKSPOR', event: 'data_exported', after: { rows: 3 } }); expect(n?.once).toBeUndefined();
    expect(rowsIn({ data: [1, 2] })).toBe(2); expect(rowsIn(null)).toBeNull();
  });
  it('isi dan pencarian tidak ikut dicatat', () => {
    const n = readNote('admin_trail', { q: 'Budi Contoh', order_id: 'bukan-uuid' }, { rows: [] }, who);
    expect(JSON.stringify(n)).not.toContain('Budi'); expect(n?.order_id).toBeNull();
  });
  it('aksi lain tidak dicatat; penolakan butuh pelaku', () => {
    expect(readNote('get_my_profile', {}, {}, who)).toBeNull();
    expect(refusalNote('admin_x', 403, who)).toMatchObject({ event: 'request_denied', once: true });
    expect(refusalNote('admin_x', 403, { source: 'gateway' })).toBeNull();
    expect(refusalNote('admin_x', 400, who)).toBeNull();
    expect(refusalNote('admin_x', 500, { source: 'gateway' })).toMatchObject({ kind: 'SISTEM', event: 'server_error' });
  });
  it('setiap aksi yang dipantau memang ada di gateway', () => {
    const dir = join(root, 'supabase/functions/data-gateway/actions');
    const semua = readdirSync(dir).map((f) => baca(`supabase/functions/data-gateway/actions/${f}`)).join('\n');
    expect(Object.keys(TRAIL_READS).filter((a) => !semua.includes(`'${a}'`))).toEqual([]);
  });
});

describe('pintu jadwal', () => {
  const h = (x: Record<string, string>) => new Headers(x);
  const db = (data: unknown, error: unknown = null) => ({ rpc: vi.fn(async () => ({ data, error })) });
  it('rahasia dari header khusus atau Bearer', () => { expect(providedCronSecret(h({ 'x-cron-secret': 'a' }))).toBe('a'); expect(providedCronSecret(h({ authorization: 'Bearer b' }))).toBe('b'); expect(providedCronSecret(h({}))).toBe(''); });
  it('begitu Vault berisi, rahasia lama tidak berlaku lagi', async () => {
    expect(await cronAllowed(db(false), h({ 'x-cron-secret': 'lama' }), 'lama')).toBe(false);
    expect(await cronAllowed(db(true), h({ 'x-cron-secret': 'baru' }), 'lama')).toBe(true);
  });
  it('sebelum Vault berisi, rahasia lama yang dipakai; kosong selalu ditolak', async () => {
    expect(await cronAllowed(db(null), h({ 'x-cron-secret': 'lama' }), 'lama')).toBe(true);
    expect(await cronAllowed(db(null, { code: 'PGRST202' }), h({ 'x-cron-secret': 'salah' }), 'lama')).toBe(false);
    expect(await cronAllowed(db(null), h({ 'x-cron-secret': 'x' }), '')).toBe(false);
    const d = db(true); expect(await cronAllowed(d, h({}), '')).toBe(false); expect(d.rpc).not.toHaveBeenCalled();
  });
});

describe('bentuk yang tidak boleh longgar', () => {
  it('layar jejak hanya untuk admin inti', () => {
    const s = baca('supabase/functions/data-gateway/actions/trail.ts');
    expect(s).toContain('isCoreAdmin'); expect(s).not.toMatch(/if \(!caller\.isAdmin\)/);
  });
  it('tabelnya tertutup dan hanya bisa ditambah', () => {
    expect(sql).toMatch(/ALTER TABLE public\.sp_trail ENABLE ROW LEVEL SECURITY/);
    expect(sql).toMatch(/BEFORE UPDATE OR DELETE/); expect(sql).toMatch(/BEFORE TRUNCATE/);
    expect(sql).not.toMatch(/GRANT[^;]*(UPDATE|DELETE|INSERT|ALL)[^;]*sp_trail\b[^;]*TO/i);
  });
  it('tidak ada fungsi jejak yang terbuka untuk browser', () => {
    expect(sql).not.toMatch(/GRANT EXECUTE[^;]*(anon|authenticated)/i);
    for (const m of sql.matchAll(/CREATE OR REPLACE FUNCTION public\.(sp_[a-z_]+)\(/g)) expect(sql, m[1]).toMatch(new RegExp(`REVOKE ALL ON FUNCTION[^;]*public\\.${m[1]}\\(`));
  });
  it('webhook Resend: tanpa tanda tangan tidak ada yang tercatat, rahasia tidak ikut log', () => {
    const s = baca('supabase/functions/resend-webhook/index.ts');
    expect(s).toContain("cronAllowed(db, req.headers, '')"); expect(s).toContain('Invalid signature');
    expect(s).not.toMatch(/console\.\w+\([^)]*(raw|secret|made)/);
  });
});

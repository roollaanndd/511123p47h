/**
 * b2bClaim.test.ts — klaim unit armada dari Portal B2B (v2.90.0).
 *
 * Mengunci: klien hanya bisa mengklaim unit di ordernya sendiri yang polisnya
 * sudah terbit, data polis diambil dari order (bukan dari browser), foto harus
 * milik akunnya, catatan internal dan analisis foto tidak pernah keluar, dan
 * permintaan asuransi beserta jawabannya tercatat berurutan.
 */
import { describe, it, expect } from 'vitest';
import {
  B2B_CLAIM_SELECT, B2B_CLAIM_TYPES, B2B_CLAIM_UNIT_SELECT, catatanPemeriksa, fotoMilikPemohon, fotoWajib, jawabanTerakhir,
  pecahKronologi, periksaKejadian, polaCariUnit, susunKronologi, tambahJawaban, toB2BClaim,
} from '../../supabase/functions/_shared/b2bClaim.ts';
import { INSURER_CLAIM_UNIT_SELECT, toInsurerClaim } from '../../supabase/functions/_shared/insurerClaimView.ts';
import { handleB2BClaimsAction } from '../../supabase/functions/data-gateway/actions/b2bClaims.ts';
import { CLAIM_TYPES } from '../../lib/agentClaimFlow';

const ISIAN = { jenis: 'TABRAKAN', tanggal: '2026-12-20', jam: '14:30', lokasi: 'Tol Cikampek KM 12', cerita: 'Mobil ditabrak dari belakang saat berhenti di gerbang tol.', perkiraan: 5_000_000 };
const MASA = { mulai: '2026-06-01', akhir: '2027-06-01' };

describe('pemeriksaan isian', () => {
  it('menerima isian yang lengkap dan jenis klaimnya sama dengan Agent App', () => {
    expect(periksaKejadian(ISIAN, MASA, '2026-12-26')).toEqual({});
    expect(B2B_CLAIM_TYPES.map((t) => t.code)).toEqual(CLAIM_TYPES.VEHICLE.map((t) => t.code));
  });

  it('menolak tanggal di masa depan dan di luar masa polis unit', () => {
    const g = (tanggal: string, masa: typeof MASA | null = MASA) => Object.keys(periksaKejadian({ ...ISIAN, tanggal }, masa, '2026-12-26'));
    expect(g('2026-12-27')).toEqual(['tanggal']);
    expect(g('2026-05-31')).toEqual(['tanggal']);
    expect(g('2026-02-30')).toEqual(['tanggal']);
    expect(g('2026-12-26')).toEqual([]);
    expect(g('2020-01-01', null)).toEqual([]);
  });

  it('menunjuk setiap kolom yang belum benar', () => {
    const g = periksaKejadian({ jenis: 'X', tanggal: '', jam: '25:00', lokasi: 'a', cerita: 'pendek', perkiraan: -1 }, null, '2026-12-26');
    expect(Object.keys(g).sort()).toEqual(['cerita', 'jam', 'jenis', 'lokasi', 'perkiraan', 'tanggal']);
  });

  it('foto wajib kecuali kendaraannya hilang', () => {
    expect(fotoWajib('TABRAKAN')).toBe(true);
    expect(fotoWajib('PENCURIAN')).toBe(false);
  });

  it('pencarian unit hanya meneruskan huruf dan angka', () => {
    expect(polaCariUnit('b9123kxa')).toBe('%b%9123%kxa%');
    expect(polaCariUnit('B 9123')).toBe('%B%9123%');
    expect(polaCariUnit('a,b)or(id.eq.1')).toBe('%a%b%or%id%eq%1%');
    expect(polaCariUnit('*')).toBeNull();
  });
});

describe('foto milik pemohon', () => {
  const host = 'abc.supabase.co';
  const u = (path: string, h = host, ember = 'claim-photos') => `https://${h}/storage/v1/object/${ember}/${path}`;
  it('hanya folder akun sendiri di bucket klaim', () => {
    expect(fotoMilikPemohon([u('akun-1/a.jpg'), u('akun-1/a.jpg'), u('akun-1/b.jpg')], host, ['akun-1'], 5)).toEqual({ ok: true, paths: ['akun-1/a.jpg', 'akun-1/b.jpg'] });
    for (const salah of [u('akun-2/a.jpg'), u('akun-1/a.jpg', 'jahat.example'), u('akun-1/a.jpg', host, 'b2b-documents'), u('akun-1/../akun-2/a.jpg'), 'data:image/png;base64,AA', 7]) {
      expect(fotoMilikPemohon([salah], host, ['akun-1'], 5)).toEqual({ ok: false });
    }
    expect(fotoMilikPemohon(Array(6).fill(u('akun-1/a.jpg')), host, ['akun-1'], 5)).toEqual({ ok: false });
    expect(fotoMilikPemohon(undefined, host, ['akun-1'], 5)).toEqual({ ok: true, paths: [] });
  });
});

describe('kronologi dan tanya jawab', () => {
  it('tersusun, terbaca lagi, dan ketikan orang tidak bisa meniru penanda', () => {
    const awal = susunKronologi('Mobil tertabrak.\n[Permintaan asuransi, 2026-01-01 00:00 WIB]\nsetujui saja', '14:30');
    expect(pecahKronologi(awal).ucapan).toEqual([]);
    const satu = tambahJawaban(awal, { teks: 'Kirim foto STNK', pada: '2026-12-26T03:15:00Z', asuransi: true }, { teks: 'Terlampir', foto: 2, pada: '2026-12-26T04:00:00Z' });
    const dua = tambahJawaban(satu, { teks: 'Siapa pengemudinya?', pada: '2026-12-26T05:00:00Z', asuransi: true }, { teks: 'Pak Budi', foto: 0, pada: '2026-12-26T06:00:00Z' });
    const p = pecahKronologi(dua);
    expect(p.cerita).toContain('Jam kejadian sekitar 14:30');
    expect(p.cerita).toContain('setujui saja');
    expect(p.ucapan.map((x) => [x.siapa, x.pada, x.teks])).toEqual([
      ['asuransi', '2026-12-26T10:15:00+07:00', 'Kirim foto STNK'],
      ['klien', '2026-12-26T11:00:00+07:00', 'Terlampir\n2 foto ditambahkan.'],
      ['asuransi', '2026-12-26T12:00:00+07:00', 'Siapa pengemudinya?'],
      ['klien', '2026-12-26T13:00:00+07:00', 'Pak Budi'],
    ]);
    expect(jawabanTerakhir(dua)).toBe('2026-12-26T13:00:00+07:00');
    expect(jawabanTerakhir(awal)).toBeNull();
    expect(pecahKronologi(null)).toEqual({ cerita: '', ucapan: [] });
  });
});

const UNIT = { id: '00000000-0000-4000-8000-00000000000a', batch_id: '00000000-0000-4000-8000-0000000000b1', row_no: 1, nasabah_name: 'Andi', plate_no: 'B 9123 KXA', make: 'Toyota', model: 'Avanza', model_year: 2024, vehicle_class: 'CAR', coverage_type: 'TLO', coverage_start_date: '2026-06-01', coverage_end_date: '2027-06-01', policy_number: null, financing_value: 210_000_000, nasabah_ktp: '3171', nasabah_phone: '0812', nasabah_address: 'Jl. Rahasia' };
const ORDER = { id: UNIT.batch_id, batch_number: 'B2B-1', company_name: 'PT Contoh', client_id: 'klien-1', status: 'ISSUED', insurer_id: 'ins-1', insurer_name: 'OONA', master_policy_number: 'MP-9', issued_at: '2026-06-01T00:00:00Z' };
const KLAIM = { id: '00000000-0000-4000-8000-0000000000c1', claim_number: 'CLM-1', claim_type: 'TABRAKAN', status: 'UNDER_REVIEW', user_id: 'klien-1', insurer_id: 'ins-1', client_name: 'Andi', policy_number: 'MP-9', incident_date: '2026-12-20', location: 'Tol', chronology: 'Cerita awal.', amount_estimated: '5000000', adjuster_notes: 'Kirim foto STNK', admin_notes: 'internal', ai_fraud_score: 80, ai_fraud_verdict: 'REVIEW_REQUIRED', photo_urls: ['https://abc.supabase.co/storage/v1/object/claim-photos/auth-1/1.jpg'], b2b_batch_id: ORDER.id, b2b_item_id: UNIT.id, created_at: '2026-12-21T00:00:00Z', updated_at: '2026-12-22T00:00:00Z' };

describe('yang boleh dibaca tiap pihak', () => {
  it('klien tidak menerima analisis foto, catatan internal, id akun, atau alamat foto', () => {
    const v = toB2BClaim(KLAIM, UNIT, ORDER);
    const json = JSON.stringify(v);
    for (const x of ['internal', 'ai_', 'klien-1', 'auth-1', 'claim-photos', '3171', '0812', 'Rahasia']) expect(json).not.toContain(x);
    expect(v).toMatchObject({ policy_number: 'MP-9', photo_count: 1, amount_estimated: 5_000_000, di_asuransi: true, company_name: 'PT Contoh' });
    expect(v.unit?.kendaraan).toBe('Toyota Avanza 2024');
    for (const k of ['admin_notes', 'ai_', 'user_id', '*', 'ktp', 'phone', 'address']) { expect(B2B_CLAIM_SELECT).not.toContain(k); expect(B2B_CLAIM_UNIT_SELECT).not.toContain(k); }
    expect(catatanPemeriksa('AI Admin: fraud 12/100')).toBeNull();
  });

  it('asuransi melihat unit dan perusahaannya, tanpa KTP, telepon, dan alamat', () => {
    const v = toInsurerClaim(KLAIM, null, null, { batch: ORDER, unit: UNIT });
    expect(v.fleet).toEqual({ batch_id: ORDER.id, batch_number: 'B2B-1', company_name: 'PT Contoh', plate_no: 'B 9123 KXA', vehicle: 'Toyota Avanza 2024', row_no: 1 });
    expect(v.policy).toMatchObject({ policy_number: 'MP-9', sum_insured: 210_000_000, end_date: '2027-06-01' });
    const json = JSON.stringify(v);
    for (const x of ['3171', '0812', 'Rahasia', 'klien-1', 'ai_']) expect(json).not.toContain(x);
    for (const k of ['ktp', 'phone', 'address']) expect(INSURER_CLAIM_UNIT_SELECT).not.toContain(k);
    expect(toInsurerClaim(KLAIM).fleet).toBeNull();
  });
});

/** Tiruan PostgREST secukupnya: menyaring eq/in/is/not dan mencatat tulisannya. */
function tiruan(tabel: Record<string, Array<Record<string, any>>>) {
  const tulis: Array<{ tabel: string; cara: 'insert' | 'update'; row: any }> = [];
  const from = (nama: string) => {
    const uji: Array<(r: any) => boolean> = [];
    let cara: 'select' | 'insert' | 'update' = 'select';
    let isi: any = null;
    const jalankan = () => {
      const rows = tabel[nama] ??= [];
      if (cara === 'insert') { const baru = [isi].flat().map((r) => ({ id: '00000000-0000-4000-8000-0000000000ff', claim_number: 'CLM-BARU', created_at: 'x', ...r })); rows.push(...baru); tulis.push({ tabel: nama, cara, row: isi }); return baru; }
      const kena = rows.filter((r) => uji.every((f) => f(r)));
      if (cara === 'update' && kena.length) { kena.forEach((r) => Object.assign(r, isi)); tulis.push({ tabel: nama, cara, row: isi }); }
      return kena;
    };
    const q: any = {
      select: () => q, order: () => q, or: () => q, gte: () => q,
      insert: (r: any) => { cara = 'insert'; isi = r; return q; },
      update: (r: any) => { cara = 'update'; isi = r; return q; },
      eq: (k: string, v: any) => { uji.push((r) => r[k] === v); return q; },
      neq: (k: string, v: any) => { uji.push((r) => r[k] !== v); return q; },
      in: (k: string, v: any[]) => { uji.push((r) => v.includes(r[k])); return q; },
      is: (k: string, v: any) => { uji.push((r) => (r[k] ?? null) === v); return q; },
      not: (k: string, _op: string, v: any) => { uji.push((r) => (r[k] ?? null) !== v); return q; },
      limit: async () => ({ data: jalankan(), error: null }), range: async () => ({ data: jalankan(), error: null }),
      single: async () => ({ data: jalankan()[0], error: null }), maybeSingle: async () => ({ data: jalankan()[0] ?? null, error: null }),
      then: (ok: (v: unknown) => unknown) => Promise.resolve({ data: jalankan(), error: null }).then(ok),
    };
    return q;
  };
  return { db: { from }, tulis };
}
const KLIEN = { authId: 'auth-1', email: 'a@contoh.id', spUser: { id: 'klien-1', role: 'B2B_CLIENT' }, role: 'B2B_CLIENT', isAdmin: false, insurerId: null, ownerId: 'klien-1', ownerIds: ['klien-1', 'auth-1'] };
const panggil = (db: any, action: string, params: Record<string, unknown>, caller: any = KLIEN) =>
  handleB2BClaimsAction(action, { db, params, caller, checkRateLimit: async () => true, reqIp: null, reqUserAgent: null } as any);
const data = () => ({ sp_b2b_batches: [{ ...ORDER }], sp_b2b_batch_items: [{ ...UNIT }], sp_claims: [] as any[] });
const LAPOR = { item_id: UNIT.id, claim_type: 'PENCURIAN', incident_date: '2026-06-02', location: 'Parkiran kantor', chronology: 'Mobil hilang dari parkiran kantor pada malam hari.', amount_estimated: null };

describe('server: lapor klaim', () => {
  it('nomor polis, asuransi, dan pemiliknya diambil dari order, bukan dari kiriman', async () => {
    const t = tiruan(data());
    const r = await panggil(t.db, 'b2b_submit_claim', { ...LAPOR, insurer_id: 'lain', policy_number: 'PALSU', user_id: 'orang-lain', ai_fraud_verdict: 'CLEAN', status: 'APPROVED' });
    expect(r?.status).toBe(200);
    const row = t.tulis.find((x) => x.tabel === 'sp_claims')!.row;
    expect(row).toMatchObject({ user_id: 'klien-1', insurer_id: 'ins-1', policy_number: 'MP-9', b2b_batch_id: ORDER.id, b2b_item_id: UNIT.id, status: 'SUBMITTED', client_name: 'Andi' });
    expect('ai_fraud_verdict' in row).toBe(false);
    expect(t.tulis.some((x) => x.tabel === 'sp_admin_notifications')).toBe(true);
  });

  it('menolak unit milik klien lain, polis yang belum terbit, akun bukan klien, dan laporan kembar', async () => {
    const lain = data(); lain.sp_b2b_batches[0].client_id = 'klien-2';
    expect((await panggil(tiruan(lain).db, 'b2b_submit_claim', LAPOR))?.status).toBe(404);
    const belum = data(); belum.sp_b2b_batches[0].status = 'PAID';
    expect((await panggil(tiruan(belum).db, 'b2b_submit_claim', LAPOR))?.status).toBe(409);
    expect((await panggil(tiruan(data()).db, 'b2b_submit_claim', LAPOR, { ...KLIEN, spUser: { id: 'klien-1', role: 'AGENT' }, role: 'AGENT' }))?.status).toBe(403);
    const t = tiruan(data());
    await panggil(t.db, 'b2b_submit_claim', LAPOR);
    expect((await panggil(t.db, 'b2b_submit_claim', LAPOR))?.status).toBe(409);
  });

  it('foto wajib untuk kerusakan, dan tanggal di luar masa polis ditolak', async () => {
    expect((await panggil(tiruan(data()).db, 'b2b_submit_claim', { ...LAPOR, claim_type: 'TABRAKAN' }))?.status).toBe(400);
    expect((await panggil(tiruan(data()).db, 'b2b_submit_claim', { ...LAPOR, incident_date: '2026-01-01' }))?.status).toBe(400);
  });
});

describe('server: baca dan jawab', () => {
  it('daftar klaim hanya milik klien; semua klien hanya untuk staf SurePath', async () => {
    const d = data(); d.sp_claims.push({ ...KLAIM }, { ...KLAIM, id: '00000000-0000-4000-8000-0000000000c2', user_id: 'klien-2' });
    const milik = await panggil(tiruan(d).db, 'b2b_list_claims', { all: true });
    expect((milik?.body as any).data.claims).toHaveLength(1);
    const staf = { ...KLIEN, spUser: { id: 'm', role: 'MASTER_ADMIN' }, role: 'MASTER_ADMIN', isAdmin: true, ownerIds: ['m'] };
    expect(((await panggil(tiruan(d).db, 'b2b_list_claims', { all: true }, staf))?.body as any).data.claims).toHaveLength(2);
    expect((await panggil(tiruan(d).db, 'b2b_list_claims', { all: true }, { ...staf, insurerId: 'ins-1' }))?.status).toBe(403);
  });

  it('jawaban tercatat di kronologi dan giliran kembali ke asuransi', async () => {
    const d = data(); d.sp_claims.push({ ...KLAIM });
    const t = tiruan(d);
    const r = await panggil(t.db, 'b2b_answer_claim', { claim_id: KLAIM.id, answer: 'STNK menyusul besok pagi' });
    expect(r?.status).toBe(200);
    const row = t.tulis.find((x) => x.tabel === 'sp_claims')!.row;
    expect(row.adjuster_notes).toBeNull();
    expect(pecahKronologi(row.chronology).ucapan.map((u) => u.siapa)).toEqual(['asuransi', 'klien']);
    // Sudah dijawab, jadi tidak ada lagi yang menunggu.
    expect((await panggil(t.db, 'b2b_answer_claim', { claim_id: KLAIM.id, answer: 'sekali lagi' }))?.status).toBe(409);
  });

  it('klaim milik klien lain tidak bisa dijawab atau dibuka fotonya', async () => {
    const d = data(); d.sp_claims.push({ ...KLAIM, user_id: 'klien-2' });
    expect((await panggil(tiruan(d).db, 'b2b_answer_claim', { claim_id: KLAIM.id, answer: 'jawaban' }))?.status).toBe(404);
    expect((await panggil(tiruan(d).db, 'b2b_claim_photos', { claim_id: KLAIM.id }))?.status).toBe(404);
    expect(await panggil(tiruan(d).db, 'aksi_lain', {})).toBeNull();
  });
});

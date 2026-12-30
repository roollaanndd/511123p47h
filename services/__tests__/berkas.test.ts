// Aturan giliran dan batas terlambat Meja kerja (services/berkas.ts, v2.86.0).
import { describe, it, expect } from 'vitest';
import {
  BATAS_JAM, bacaIdBerkas, batasDokumenBaru, berkasBatch, berkasBatchAsuransi, berkasDariNotifikasi, berkasKlaim, berkasKlaimB2B, berkasOrder,
  berkasPengajuan, berkasTugas, bolehPutusLebihAwal, cariBerkas, dokumenBaru, idBerkas, jamBerkas, kelompokBerkas, kelompokkan,
  lamaBerkas, namaPihak, penawaranBisaDiterima, permintaanTerbuka, susunBerkasAsuransi, susunBerkasB2B, telatBerkas,
} from '../berkas';

const NOW = Date.parse('2026-12-25T08:00:00Z');
const lalu = (jam: number) => new Date(NOW - jam * 3_600_000).toISOString();

const batch = (o: Record<string, unknown> = {}) => ({
  id: 'A1', batch_number: 'B2B-0001', company_name: 'PT Contoh', item_count: 24, total_amount: 96_000_000,
  status: 'SUBMITTED', insurer_id: null, insurer_name: null, master_policy_number: null,
  created_at: lalu(30), updated_at: lalu(5), issued_at: null, ...o,
}) as any;
const ajuan = (o: Record<string, unknown> = {}) => ({
  id: 's1', client_id: 'c1', product_type: 'FLEET_MV', company_name: 'PT Contoh', status: 'REVIEWING',
  submission_data: { num_vehicles: 6 }, created_at: lalu(80), updated_at: lalu(50), ...o,
}) as any;
const tawar = (o: Record<string, unknown> = {}) => ({
  id: 'q1', submission_id: 's1', client_id: 'c1', insurer_name: 'OONA', premium_amount: 18_600_000, coverage_details: {},
  valid_until: '2027-01-08', status: 'PENDING', created_at: lalu(4), updated_at: lalu(4), ...o,
}) as any;
const kabar = (decision: string, jam: number, o: Record<string, unknown> = {}) => ({
  id: `n${jam}`, agent_id: 'c1', type: 'B2B_UPDATE', title: '', body: 'OONA: Foto STNK 2 unit belum ada', read: false,
  metadata: { submission_id: 's1', assignment_id: 'as1', decision }, created_at: lalu(jam), ...o,
}) as any;
const dok = (jam: number) => ({ id: `d${jam}`, submission_id: 's1', doc_type: 'JAWABAN', file_name: 'stnk.jpg', uploaded_at: lalu(jam) });
const kosong = { quotes: [], dokumen: [], notifikasi: [] };

describe('giliran di Portal B2B', () => {
  it('batch: tagihan, bayar, asuransi, terbit', () => {
    expect(berkasBatch(batch(), 'b2b')).toMatchObject({ giliran: 'b2b', perlu: 'tagihan', tahap: 0 });
    expect(berkasBatch(batch({ status: 'INVOICED' }), 'b2b')).toMatchObject({ giliran: 'b2b', perlu: 'bayar', tahap: 1 });
    expect(berkasBatch(batch({ status: 'PAID' }), 'b2b')).toMatchObject({ giliran: 'sp', perlu: null, tahap: 2 });
    expect(berkasBatch(batch({ status: 'PAID', insurer_id: 'i', insurer_name: 'OONA' }), 'b2b')).toMatchObject({ giliran: 'ins', status: 'OONA menerbitkan polis' });
    const terbit = berkasBatch(batch({ status: 'ISSUED', issued_at: lalu(1) }), 'b2b');
    expect(terbit).toMatchObject({ giliran: null, tahap: 4 });
    expect(terbit.tahap).toBe(terbit.tahapan.length);
  });

  it('batch yang dibatalkan tidak pernah dihitung menunggu', () => {
    expect(kelompokBerkas(berkasBatch(batch({ status: 'CANCELLED' }), 'b2b'), 'b2b')).toBe('selesai');
  });

  it('pengajuan: penawaran yang masih berlaku menjadi giliran klien', () => {
    const b = berkasPengajuan(ajuan(), { ...kosong, quotes: [tawar()] }, 'b2b', 'ID', NOW);
    expect(b).toMatchObject({ giliran: 'b2b', perlu: 'tawaran', nilai: 18_600_000, unit: 6 });
  });

  it('penawaran kedaluwarsa tidak menawarkan tombol terima', () => {
    const lewat = tawar({ valid_until: '2026-12-20' });
    expect(penawaranBisaDiterima(lewat, NOW)).toBe(false);
    expect(berkasPengajuan(ajuan(), { ...kosong, quotes: [lewat] }, 'b2b', 'ID', NOW).perlu).toBe('ajukan-ulang');
    expect(penawaranBisaDiterima(tawar({ valid_until: '2026-12-25' }), NOW)).toBe(true);
  });

  it('permintaan dokumen terbuka sampai klien mengunggah sesuatu sesudahnya', () => {
    const buka = berkasPengajuan(ajuan(), { ...kosong, notifikasi: [kabar('REQUEST_INFO', 10)], dokumen: [dok(20)] }, 'b2b', 'ID', NOW);
    expect(buka).toMatchObject({ giliran: 'b2b', perlu: 'jawab' });
    expect(buka.sumber.permintaan[0]).toMatchObject({ asuransi: 'OONA', catatan: 'Foto STNK 2 unit belum ada' });
    const jawab = berkasPengajuan(ajuan(), { ...kosong, notifikasi: [kabar('REQUEST_INFO', 10)], dokumen: [dok(2), dok(20)] }, 'b2b', 'ID', NOW);
    expect(jawab).toMatchObject({ giliran: 'ins', perlu: null });
    expect(jawab.sejak).toBe(lalu(2));
  });

  it('keputusan terakhir per asuransi yang berlaku', () => {
    const r = permintaanTerbuka('s1', [kabar('REQUEST_INFO', 10), kabar('DECLINE', 3)], []);
    expect(r.terbuka).toHaveLength(0);
    expect(r.semuaMenolak).toBe(true);
    expect(permintaanTerbuka('lain', [kabar('REQUEST_INFO', 10)], []).terbuka).toHaveLength(0);
  });

  it('diterima belum disebut polis terbit; SurePath yang melanjutkan', () => {
    const b = berkasPengajuan(ajuan({ status: 'ACCEPTED' }), { ...kosong, quotes: [tawar({ status: 'ACCEPTED' })] }, 'b2b', 'ID', NOW);
    expect(b.giliran).toBe('sp');
    expect(b.tahapan[b.tahap]).toBe('Diterima');
    expect(b.tahap < b.tahapan.length).toBe(true);
  });

  it('mode pantau Master Admin: giliran SurePath yang naik ke atas', () => {
    expect(kelompokBerkas(berkasPengajuan(ajuan({ status: 'SUBMITTED' }), kosong, 'pantau', 'ID', NOW), 'pantau')).toBe('anda');
    expect(kelompokBerkas(berkasBatch(batch(), 'pantau'), 'pantau')).toBe('menunggu');
  });

  it('draf tidak ikut, dan bahasa Inggris tersedia', () => {
    const semua = susunBerkasB2B({ batches: [batch(), batch({ id: 'A2', status: 'DRAFT' })], submissions: [ajuan()], quotes: [], dokumen: [], notifikasi: [] }, 'b2b', 'EN', NOW);
    expect(semua.map((b) => b.id)).toEqual(['batch-a1', 'pengajuan-s1']);
    expect(semua[0].status).toBe('Create invoice');
  });
});

const order = (o: Record<string, unknown> = {}) => ({
  id: 'o1', order_number: 'SP-1', client_name: 'Budi', product_name: 'Mobil', coverage_type: 'COMPREHENSIVE', total_premium: 4_500_000,
  status: 'SUBMITTED', insurer_decision: null, policy_document_url: null, policy_number: null, agent_code: 'SP-20810', order_source: 'MITRA',
  vehicle_details: { make: 'Toyota', model: 'Avanza', year: 2024, plate: 'B 1234 XYZ' }, created_at: lalu(30), ...o,
}) as any;
const tugas = (o: Record<string, unknown> = {}, sub: Record<string, unknown> = {}) => ({
  id: 'as1', submission_id: 's1', insurer_id: 'i', status: 'ASSIGNED', decision_notes: null, created_at: lalu(6), updated_at: lalu(6), quoted_at: null,
  submission: { ...ajuan(), pic_name: 'Dina', documents: [], ...sub }, ...o,
}) as any;
const klaim = (o: Record<string, unknown> = {}) => ({
  id: 'k1', claim_number: 'K-1', client_name: 'Sari', claim_type: 'Kaca depan', product_type: null, amount_estimated: 2_500_000, amount_approved: null,
  status: 'SUBMITTED', adjuster_notes: null, photo_count: 2, created_at: lalu(3), updated_at: lalu(3), policy: null, agent_code: null, order_source: 'LANGSUNG', ...o,
}) as any;

describe('giliran di Portal Asuransi', () => {
  it('order: putuskan, menunggu mitra, unggah e-polis, terbit', () => {
    expect(berkasOrder(order())).toMatchObject({ giliran: 'ins', perlu: 'putus', judul: 'Toyota Avanza 2024', ket: 'Budi · B 1234 XYZ' });
    const info = berkasOrder(order({ status: 'UNDER_REVIEW', insurer_decision: 'REQUEST_INFO', insurer_decision_at: lalu(2) }));
    expect(info).toMatchObject({ giliran: 'mitra', perlu: null });
    expect(bolehPutusLebihAwal(info)).toBe('putus');
    expect(berkasOrder(order({ status: 'UNDER_REVIEW', insurer_decision: 'REQUEST_INFO', order_source: 'LANGSUNG', agent_code: null })).giliran).toBe('nasabah');
    expect(berkasOrder(order({ status: 'APPROVED', insurer_decision: 'APPROVED', insurer_decision_at: lalu(1) }))).toMatchObject({ giliran: 'ins', perlu: 'polis', sejak: lalu(1) });
    expect(berkasOrder(order({ status: 'ISSUED' }))).toMatchObject({ giliran: null, tahap: 4 });
  });

  it('judul klaim ditulis sebagai kalimat, bukan kode huruf besar', () => {
    expect(berkasKlaim(klaim({ claim_type: 'TABRAKAN' })).judul).toBe('Tabrakan');
    expect(berkasKlaim(klaim({ claim_type: 'RUSAK_SEBAGIAN' })).judul).toBe('Rusak sebagian');
    expect(berkasKlaim(klaim()).judul).toBe('Kaca depan');
  });

  it('order batal dan ditolak tidak dihitung menunggu', () => {
    for (const status of ['CANCELLED', 'REJECTED']) {
      expect(kelompokBerkas(berkasOrder(order({ status })), 'ins')).toBe('selesai');
      expect(telatBerkas(berkasOrder(order({ status })), NOW)).toBe(false);
    }
  });

  it('pengajuan korporat: jawaban klien mengembalikan giliran ke asuransi', () => {
    const minta = { status: 'REQUEST_INFO', updated_at: lalu(10) };
    expect(berkasTugas(tugas(minta))).toMatchObject({ giliran: 'b2b', perlu: null });
    expect(bolehPutusLebihAwal(berkasTugas(tugas(minta)))).toBe('tawar');
    const dijawab = berkasTugas(tugas(minta, { documents: [{ ...dok(2) }, { ...dok(1) }, { ...dok(40) }] }));
    expect(dijawab).toMatchObject({ giliran: 'ins', perlu: 'tawar', baru: '2 dokumen baru dari klien', sejak: lalu(1) });
    expect(berkasTugas(tugas({ status: 'QUOTED', quoted_at: lalu(1) }, { status: 'QUOTED' }))).toMatchObject({ giliran: 'b2b' });
    expect(berkasTugas(tugas({ status: 'QUOTED' }, { status: 'ACCEPTED' }))).toMatchObject({ giliran: null, status: 'Klien sudah memilih' });
  });

  it('hasil penawaran asuransi sendiri dibaca dari server bila ada', () => {
    const quote = (status: string) => ({ status, premium_amount: 90_000_000, valid_until: null, updated_at: lalu(3) });
    const kirim = (status: string, induk: string) => berkasTugas(tugas({ status: 'QUOTED', quoted_at: lalu(9), quote: quote(status) }, { status: induk }));
    expect(kirim('ACCEPTED', 'ACCEPTED')).toMatchObject({ tahap: 3, giliran: null, batal: false, status: 'Penawaran Anda diterima', nilai: 90_000_000, sejak: lalu(3) });
    expect(kirim('REJECTED', 'REJECTED')).toMatchObject({ batal: true, status: 'Tidak dipilih' });
    expect(kirim('PENDING', 'ACCEPTED')).toMatchObject({ batal: true, giliran: null, status: 'Tidak dipilih' });
    expect(kirim('PENDING', 'QUOTED')).toMatchObject({ batal: false, giliran: 'b2b', status: 'Menunggu klien', sejak: lalu(9) });
  });

  it('batch lunas menunggu polis induk; klaim mengikuti statusnya', () => {
    expect(berkasBatchAsuransi(batch({ status: 'PAID' }))).toMatchObject({ giliran: 'ins', perlu: 'polis-induk' });
    expect(berkasBatchAsuransi(batch({ status: 'ISSUED' })).giliran).toBeNull();
    expect(berkasKlaim(klaim())).toMatchObject({ giliran: 'ins', perlu: 'klaim', tahap: 0 });
    expect(berkasKlaim(klaim({ status: 'UNDER_REVIEW', adjuster_notes: 'Mohon foto' })).giliran).toBe('nasabah');
    expect(berkasKlaim(klaim({ status: 'APPROVED' })).giliran).toBe('sp');
    expect(berkasKlaim(klaim({ status: 'PAID' })).giliran).toBeNull();
  });

  it('tidak membawa nama atau kontak agen ke pencarian', () => {
    const b = berkasOrder(order({ agent_name: 'Rahasia', agent_phone: '0812999' }));
    expect(b.cari).not.toContain('rahasia');
    expect(b.cari).not.toContain('0812999');
    expect(b.cari).toContain('sp-20810');
  });
});

describe('order yang diperbaiki pengirimnya', () => {
  const revisi = (o: Record<string, unknown> = {}) => ({
    no: 1, at: lalu(2), after: 'DECLINED', reason: 'Foto depan buram', decided_at: lalu(20), changed: ['Nomor rangka'], documents: 2, note: 'Sudah difoto ulang', ...o,
  });
  const denganJejak = (revisions: unknown[], o: Record<string, unknown> = {}) => order({
    created_at: lalu(90), vehicle_details: { make: 'Toyota', model: 'Avanza', year: 2024, plate: 'B 1234 XYZ', revisions }, ...o,
  });

  it('kembali ke giliran asuransi dengan tandanya, dan lama menunggu dihitung dari kiriman ulang', () => {
    for (const status of ['SUBMITTED', 'UNDER_REVIEW']) {
      const b = berkasOrder(denganJejak([revisi()], { status }));
      expect(b).toMatchObject({ giliran: 'ins', perlu: 'putus', status: 'Putuskan ulang', baru: 'Sudah diperbaiki', batal: false, sejak: lalu(2) });
      expect(kelompokBerkas(b, 'ins')).toBe('anda');
      expect(telatBerkas(b, NOW)).toBe(false);
    }
    expect(telatBerkas(berkasOrder(denganJejak([revisi({ at: lalu(24) })])), NOW)).toBe(true);
  });

  it('kiriman ulang yang terakhir yang dihitung', () => {
    expect(berkasOrder(denganJejak([revisi({ at: lalu(40) }), revisi({ no: 2, at: lalu(3), after: 'REQUEST_INFO' })])).sejak).toBe(lalu(3));
  });

  it('order biasa tidak ikut bertanda', () => {
    expect(berkasOrder(order())).toMatchObject({ status: 'Putuskan', baru: null, sejak: lalu(30) });
    expect(berkasOrder(denganJejak([]))).toMatchObject({ status: 'Putuskan', baru: null, sejak: lalu(90) });
  });

  it('order yang ditolak tetap tertutup sampai dikirim ulang', () => {
    const tolak = { status: 'REJECTED', insurer_decision: 'DECLINED', insurer_decision_at: lalu(1) };
    for (const b of [berkasOrder(order(tolak)), berkasOrder(denganJejak([revisi()], tolak))]) {
      expect(b).toMatchObject({ giliran: null, perlu: null, batal: true, status: 'Ditolak', baru: null, sejak: lalu(1) });
      expect(bolehPutusLebihAwal(b)).toBeNull();
    }
  });

  it('permintaan kedua kembali menunggu pengirimnya, dan asuransi tetap boleh memutus lebih awal', () => {
    const b = berkasOrder(denganJejak([revisi()], { status: 'UNDER_REVIEW', insurer_decision: 'REQUEST_INFO', insurer_decision_at: lalu(1) }));
    expect(b).toMatchObject({ giliran: 'mitra', perlu: null, baru: null, sejak: lalu(1) });
    expect(bolehPutusLebihAwal(b)).toBe('putus');
  });

  it('dokumen baru = dikirim sesudah keputusan yang dijawab', () => {
    const batas = batasDokumenBaru(denganJejak([revisi({ decided_at: lalu(60) }), revisi({ no: 2 })]));
    expect(batas).toBe(lalu(20));
    expect(dokumenBaru(lalu(3), batas)).toBe(true);
    expect(dokumenBaru(lalu(20), batas)).toBe(false);
    expect(dokumenBaru(lalu(89), batas)).toBe(false);
    expect(batasDokumenBaru(order({ status: 'UNDER_REVIEW', insurer_decision: 'REQUEST_INFO', insurer_decision_at: lalu(5) }))).toBe(lalu(5));
    // Order pertama kali masuk, atau yang sudah diputuskan, tidak menandai apa pun.
    expect(batasDokumenBaru(order())).toBeNull();
    expect(batasDokumenBaru(denganJejak([revisi()], { status: 'APPROVED', insurer_decision: 'APPROVED', insurer_decision_at: lalu(1) }))).toBeNull();
    expect(dokumenBaru(lalu(1), null)).toBe(false);
  });
});

describe('satu batas terlambat, urutan, dan pencarian', () => {
  it('batasnya 24 jam dan hanya untuk giliran asuransi', () => {
    expect(BATAS_JAM).toBe(24);
    expect(telatBerkas(berkasOrder(order({ created_at: lalu(23) })), NOW)).toBe(false);
    expect(telatBerkas(berkasOrder(order({ created_at: lalu(24) })), NOW)).toBe(true);
    expect(telatBerkas(berkasBatch(batch({ created_at: lalu(200) }), 'b2b'), NOW)).toBe(false);
  });

  it('yang paling lama menunggu di atas', () => {
    const k = kelompokkan(susunBerkasAsuransi({
      orders: [order(), order({ id: 'o2', created_at: lalu(90) }), order({ id: 'o3', status: 'CANCELLED' })],
      tugas: [tugas()], batches: [], klaim: [klaim()],
    }), 'ins');
    expect(k.anda.map((b) => b.id)).toEqual(['order-o2', 'order-o1', 'pengajuan-as1', 'klaim-k1']);
    expect(k.selesai.map((b) => b.id)).toEqual(['order-o3']);
  });

  it('pelat ditemukan dengan atau tanpa spasi', () => {
    const list = [berkasOrder(order()), berkasOrder(order({ id: 'o2', vehicle_details: { plate: 'D 9 AB' } }))];
    expect(cariBerkas(list, 'b1234xyz')).toHaveLength(1);
    expect(cariBerkas(list, 'B 1234')).toHaveLength(1);
    expect(cariBerkas(list, 'avanza budi')).toHaveLength(1);
    expect(cariBerkas(list, 'tidak ada')).toHaveLength(0);
    expect(cariBerkas(list, '  ')).toHaveLength(2);
  });

  it('alamat berkas menolak bentuk yang tidak dikenal', () => {
    const id = idBerkas('batch', '0B5E2C1A-1111-4222-8333-444455556666');
    expect(bacaIdBerkas(id)).toBe(id);
    for (const v of ['', null, 'batch', 'admin-1', 'batch-../x', 'batch-<b>', `batch-${'a'.repeat(80)}`]) expect(bacaIdBerkas(v)).toBeNull();
  });

  it('notifikasi menunjuk ke berkasnya', () => {
    expect(berkasDariNotifikasi({ metadata: { batch_id: 'X1' } })).toBe('batch-x1');
    expect(berkasDariNotifikasi({ metadata: { submission_id: 's1', quote_id: 'q' } })).toBe('pengajuan-s1');
    expect(berkasDariNotifikasi({ metadata: null })).toBeNull();
  });

  it('kabar klaim membuka klaimnya, juga bila menyebut order asalnya', () => {
    expect(berkasDariNotifikasi({ metadata: { claim_id: 'K1', batch_id: 'x1' } })).toBe('klaim-k1');
  });

  it('kata-kata untuk manusia', () => {
    expect(lamaBerkas(0)).toBe('Baru saja');
    expect(lamaBerkas(5)).toBe('5 jam');
    expect(lamaBerkas(49)).toBe('2 hari');
    expect(jamBerkas({ sejak: 'bukan tanggal' }, NOW)).toBe(0);
    expect(namaPihak('ins', 'ins')).toBe('Anda');
    expect(namaPihak('ins', 'b2b')).toBe('asuransi');
  });
});

describe('klaim armada (v2.90.0)', () => {
  const unit = { id: 'u1', batch_id: 'x1', batch_number: 'B2B-0001', insurer_name: 'OONA', policy_number: 'MP-9', row_no: 1, nama: 'Andi', pelat: 'B 9123 KXA', kendaraan: 'Toyota Avanza 2024', mulai: null, akhir: null };
  const k = (o: Record<string, unknown> = {}) => ({
    id: 'k1', claim_number: 'CLM-1', claim_type: 'TABRAKAN', status: 'SUBMITTED', chronology: 'Cerita.', amount_estimated: 5_000_000, amount_approved: null, adjuster_notes: null,
    photo_count: 1, created_at: lalu(30), updated_at: null, batch_id: 'x1', batch_number: 'B2B-0001', company_name: 'PT Contoh', insurer_name: 'OONA', di_asuransi: true, policy_number: 'MP-9', unit, ...o,
  }) as any;
  const jawab = 'Cerita.\n\n[Permintaan asuransi, 2026-12-25 10:00 WIB]\nKirim STNK\n\n[Jawaban klien, 2026-12-25 13:00 WIB]\nTerlampir';

  it('di Portal B2B: asuransi memeriksa, klien menjawab, SurePath membayar', () => {
    const b = berkasKlaimB2B(k(), 'b2b');
    expect(b).toMatchObject({ id: 'klaim-k1', giliran: 'ins', perlu: null, tahap: 0, judul: 'Tabrakan, B 9123 KXA', ket: 'Toyota Avanza 2024 · CLM-1' });
    expect(telatBerkas(b, NOW)).toBe(true);
    expect(berkasKlaimB2B(k({ di_asuransi: false }), 'b2b')).toMatchObject({ giliran: 'sp', status: 'SurePath memeriksa' });
    expect(berkasKlaimB2B(k({ status: 'UNDER_REVIEW', adjuster_notes: 'Kirim STNK', updated_at: lalu(2) }), 'b2b')).toMatchObject({ giliran: 'b2b', perlu: 'jawab-klaim', tahap: 1 });
    const sudah = berkasKlaimB2B(k({ status: 'UNDER_REVIEW', chronology: jawab, updated_at: lalu(2) }), 'b2b');
    expect(sudah).toMatchObject({ giliran: 'ins', perlu: null, sejak: '2026-12-25T13:00:00+07:00' });
    expect(berkasKlaimB2B(k({ status: 'APPROVED', amount_approved: 4_000_000 }), 'b2b')).toMatchObject({ giliran: 'sp', tahap: 2, nilai: 4_000_000 });
    expect(berkasKlaimB2B(k({ status: 'PAID' }), 'b2b')).toMatchObject({ giliran: null, tahap: 4, batal: false });
    expect(berkasKlaimB2B(k({ status: 'REJECTED' }), 'b2b')).toMatchObject({ giliran: null, batal: true });
    expect(berkasKlaimB2B(k(), 'pantau').ket).toBe('PT Contoh · CLM-1');
  });

  it('di Portal Asuransi: pelat dan perusahaannya terbaca, dan yang ditunggu adalah klien', () => {
    const fleet = { batch_id: 'x1', batch_number: 'B2B-0001', company_name: 'PT Contoh', plate_no: 'B 9123 KXA', vehicle: 'Toyota Avanza 2024', row_no: 1 };
    expect(berkasKlaim(klaim({ fleet, claim_type: 'TABRAKAN' }))).toMatchObject({ judul: 'Tabrakan, B 9123 KXA' });
    expect(cariBerkas([berkasKlaim(klaim({ fleet }))], 'b9123kxa')).toHaveLength(1);
    const tunggu = berkasKlaim(klaim({ fleet, status: 'UNDER_REVIEW', adjuster_notes: 'Kirim STNK' }));
    expect(tunggu).toMatchObject({ giliran: 'b2b', status: 'Menunggu klien' });
    expect(bolehPutusLebihAwal(tunggu)).toBe('klaim');
    expect(berkasKlaim(klaim({ fleet, status: 'UNDER_REVIEW', adjuster_notes: null, chronology: jawab }))).toMatchObject({ giliran: 'ins', perlu: 'klaim', baru: 'Jawaban baru', sejak: '2026-12-25T13:00:00+07:00' });
  });
});

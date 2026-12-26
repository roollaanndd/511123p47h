import { describe, expect, it } from 'vitest';
import { kelompokBerkas, telatBerkas, type Berkas } from '../berkas';
import {
  berkasBatchAdmin, berkasEndorsemen, berkasKlaimAdmin, berkasMitra, berkasOrderAdmin, berkasPengajuanAdmin, berkasPenarikan, berkasTier,
  bolehSetujuiPenarikan, menungguAdmin, susunBerkasAdmin, tahapPenarikan, terjadwal, tingkatPenyetuju,
} from '../berkasAdmin';

const KINI = Date.parse('2026-12-26T03:00:00Z');
const lalu = (jam: number) => new Date(KINI - jam * 3_600_000).toISOString();
const order = (o = {}) => ({
  id: 'O1', order_number: 'SP-1', agent_id: 'a1', client_id: 'c1', client_name: 'Klien Contoh', client_ktp: '3174000000000001', product_code: 'X', product_name: 'Asuransi Mobil',
  vehicle_details: { make: 'Toyota', model: 'Avanza', year: 2023, plate: 'B 1234 SPT' }, total_premium: 5_000_000, status: 'SUBMITTED', created_at: lalu(3), ...o,
}) as never;
const klaim = (o = {}) => ({ id: 'K1', claim_number: 'CLM-1', claim_type: 'TABRAKAN', client_name: 'Joko Contoh', status: 'SUBMITTED', created_at: lalu(3), amount_estimated: 1000, ...o }) as never;
const tarik = (o = {}) => ({
  id: 'W1aaaaaa-1', agent_id: 'a1', amount: 3_000_000, bank_code: 'BCA', account_holder_name: 'Yoga', agent_name: 'Yoga', status: 'PENDING_L1',
  l1_approved_at: null, l2_approved_at: null, l3_approved_at: null, scheduled_disburse_at: null, disbursed_at: null, failure_reason: null, created_at: lalu(5), updated_at: lalu(5), ...o,
}) as never;
const batch = (o = {}) => ({ id: 'B1', batch_number: 'B2B-1', company_name: 'PT Contoh', item_count: 5, total_amount: 9, status: 'PAID', insurer_id: null, insurer_name: null, created_at: lalu(60), updated_at: lalu(30), ...o }) as never;
const pengajuan = (o = {}) => ({ id: 'S1', client_id: 'c', product_type: 'FLEET_MV', company_name: 'PT Contoh', submission_data: { num_vehicles: 4 }, status: 'SUBMITTED', created_at: lalu(100), updated_at: lalu(50), ...o }) as never;
const tugas = (o = {}) => ({ id: 'T1', submission_id: 'S1', insurer_id: 'i1', status: 'ASSIGNED', decision_notes: null, created_at: lalu(40), updated_at: lalu(40), quoted_at: null, insurer: { id: 'i1', name: 'OONA', logo_url: null }, quote: null, ...o }) as never;
const g = (b: Berkas) => kelompokBerkas(b, 'sp', KINI);

describe('order di Admin', () => {
  it('order yang belum diputus tetap masuk antrean Admin, seperti hitungan lama', () => {
    for (const status of ['SUBMITTED', 'UNDER_REVIEW']) {
      const b = berkasOrderAdmin(order({ status }));
      expect(b).toMatchObject({ giliran: 'sp', perlu: 'tinjau' });
      expect(g(b)).toBe('anda');
    }
  });
  it('asuransi meminta dokumen: gilirannya di mitra atau nasabah, bukan Admin', () => {
    const o = { status: 'UNDER_REVIEW', insurer_decision: 'REQUEST_INFO' };
    expect(berkasOrderAdmin(order(o))).toMatchObject({ giliran: 'mitra', perlu: null, status: 'Menunggu mitra' });
    expect(berkasOrderAdmin(order({ ...o, agent_id: 'c1' }))).toMatchObject({ giliran: 'nasabah' });
    expect(g(berkasOrderAdmin(order(o)))).toBe('menunggu');
  });
  it('disetujui berarti polis harus terbit; terbit dan ditolak selesai', () => {
    expect(berkasOrderAdmin(order({ status: 'APPROVED' }))).toMatchObject({ giliran: 'sp', perlu: 'terbitkan' });
    expect(berkasOrderAdmin(order({ status: 'ISSUED' }))).toMatchObject({ giliran: null, tahap: 4, batal: false });
    expect(berkasOrderAdmin(order({ status: 'REJECTED' }))).toMatchObject({ giliran: null, batal: true, status: 'Ditolak' });
  });
  it('KTP bisa dicari tetapi tidak tampil di baris', () => {
    const b = berkasOrderAdmin(order());
    expect(b.cari).toContain('3174000000000001');
    expect(`${b.judul} ${b.ket} ${b.status} ${b.nomor}`).not.toContain('3174');
  });
  it('lewat 24 jam di SurePath dihitung telat', () => {
    expect(telatBerkas(berkasOrderAdmin(order({ created_at: lalu(23) })), KINI)).toBe(false);
    expect(telatBerkas(berkasOrderAdmin(order({ created_at: lalu(25) })), KINI)).toBe(true);
  });
});

describe('klaim di Admin', () => {
  it('baru, diperiksa, menunggu jawaban, disetujui, selesai', () => {
    expect(berkasKlaimAdmin(klaim())).toMatchObject({ giliran: 'sp', perlu: 'klaim', tahap: 0 });
    expect(berkasKlaimAdmin(klaim({ status: 'UNDER_REVIEW' }))).toMatchObject({ giliran: 'sp', perlu: 'klaim', tahap: 1 });
    expect(berkasKlaimAdmin(klaim({ status: 'UNDER_REVIEW', adjuster_notes: 'Kirim STNK' }))).toMatchObject({ giliran: 'nasabah', perlu: null });
    expect(berkasKlaimAdmin(klaim({ status: 'UNDER_REVIEW', adjuster_notes: 'Kirim STNK', b2b_batch_id: 'x' }))).toMatchObject({ giliran: 'b2b', status: 'Menunggu klien' });
    expect(berkasKlaimAdmin(klaim({ status: 'APPROVED' }))).toMatchObject({ giliran: 'sp', perlu: 'bayar-klaim' });
    expect(berkasKlaimAdmin(klaim({ status: 'PAID' }))).toMatchObject({ giliran: null, tahap: 4 });
  });
});

describe('penarikan mitra', () => {
  it('tingkat persetujuan tiap peran sama dengan aturan server', () => {
    expect([tingkatPenyetuju('MASTER_ADMIN'), tingkatPenyetuju('FINANCE_DIRECTOR'), tingkatPenyetuju('FINANCE_MANAGER'), tingkatPenyetuju('FINANCE'), tingkatPenyetuju('ADMIN'), tingkatPenyetuju('MARKETING')])
      .toEqual([3, 3, 2, 1, 1, null]);
    expect(bolehSetujuiPenarikan({ status: 'PENDING_L2' }, 'ADMIN')).toBe(false);
    expect(bolehSetujuiPenarikan({ status: 'PENDING_L2' }, 'FINANCE_MANAGER')).toBe(true);
    expect(bolehSetujuiPenarikan({ status: 'APPROVED' }, 'MASTER_ADMIN')).toBe(false);
    expect(tahapPenarikan({ status: 'PENDING_L3' })).toBe(3);
  });
  it('menunggu persetujuan, dijadwalkan, siap dikirim, di bank, selesai', () => {
    expect(berkasPenarikan(tarik(), KINI)).toMatchObject({ giliran: 'sp', perlu: 'setujui-tarik', sejak: lalu(5) });
    expect(berkasPenarikan(tarik({ status: 'PENDING_L2', l1_approved_at: lalu(2) }), KINI)).toMatchObject({ status: 'Setujui tahap 2', sejak: lalu(2) });
    const jadwal = tarik({ status: 'APPROVED', scheduled_disburse_at: lalu(-4) });
    expect(terjadwal(jadwal, KINI)).toBe(true);
    expect(berkasPenarikan(jadwal, KINI)).toMatchObject({ giliran: 'bank', perlu: null });
    expect(berkasPenarikan(tarik({ status: 'APPROVED', scheduled_disburse_at: lalu(1) }), KINI)).toMatchObject({ giliran: 'sp', perlu: 'cairkan' });
    expect(berkasPenarikan(tarik({ status: 'PROCESSING' }), KINI)).toMatchObject({ giliran: 'bank' });
    expect(berkasPenarikan(tarik({ status: 'PROCESSING', failure_reason: 'cek' }), KINI)).toMatchObject({ giliran: 'sp', status: 'Cek di Xendit' });
    expect(berkasPenarikan(tarik({ status: 'FAILED' }), KINI)).toMatchObject({ batal: true, status: 'Gagal, saldo kembali' });
    expect(berkasPenarikan(tarik({ status: 'DISBURSED' }), KINI)).toMatchObject({ giliran: null, tahap: 4 });
  });
  it('nomor rekening tidak masuk baris maupun pencarian', () => {
    const b = berkasPenarikan(tarik({ account_number: '1234567890' }), KINI);
    expect(JSON.stringify({ ...b, sumber: null })).not.toContain('1234567890');
  });
});

describe('perubahan polis, tier, mitra baru', () => {
  it('yang menunggu masuk giliran SurePath', () => {
    expect(berkasEndorsemen({ id: 'e', type: 'PLATE', status: 'PENDING', description: '', fee: 0, created_at: lalu(2) } as never)).toMatchObject({ giliran: 'sp', perlu: 'endorsemen' });
    expect(berkasTier({ id: 't', requested_tier_code: 'PLATINUM', current_tier_code: 'GOLD', status: 'PENDING', requested_at: lalu(2), updated_at: lalu(2), sp_users: { name: 'Tari', email: '' } } as never))
      .toMatchObject({ judul: 'Tari ke Platinum', ket: 'Sekarang Gold', perlu: 'tier' });
  });
  it('mitra tanpa perjanjian masih gilirannya sendiri', () => {
    const m = { id: 'm', name: 'Fajar', created_at: lalu(30) };
    expect(berkasMitra(m)).toMatchObject({ giliran: 'mitra', perlu: null });
    expect(berkasMitra({ ...m, agreement: { accepted_at: lalu(1) } })).toMatchObject({ giliran: 'sp', perlu: 'verifikasi', sejak: lalu(1) });
    // Pendaftaran yang ditolak (server menandai skor kepercayaan 50) tidak kembali ke antrean.
    expect(berkasMitra({ ...m, agreement: { accepted_at: lalu(1) }, trust_score: 50 })).toMatchObject({ giliran: null, batal: true, status: 'Ditolak', perlu: null });
    expect(berkasMitra({ ...m, agreement: { accepted_at: lalu(1) }, trust_score: 80 })).toMatchObject({ giliran: 'sp', perlu: 'verifikasi' });
  });
});

describe('B2B di Admin', () => {
  it('batch lunas tanpa asuransi: SurePath memilih asuransi', () => {
    expect(berkasBatchAdmin(batch())).toMatchObject({ giliran: 'sp', perlu: 'tugaskan', status: 'Pilih asuransi', judul: 'Armada 5 unit, PT Contoh' });
    expect(berkasBatchAdmin(batch({ status: 'INVOICED' }))).toMatchObject({ giliran: 'b2b' });
  });
  it('asuransi yang lewat 24 jam menjadi pekerjaan Admin, tetapi gilirannya tetap di asuransi', () => {
    const [telat] = susunBerkasAdmin({ batches: [batch({ insurer_id: 'i1', insurer_name: 'OONA' })] }, KINI);
    expect(telat).toMatchObject({ giliran: 'ins', perlu: 'kejar', status: 'Hubungi asuransi' });
    expect(g(telat)).toBe('anda');
    const [baru] = susunBerkasAdmin({ batches: [batch({ insurer_id: 'i1', insurer_name: 'OONA', updated_at: lalu(3) })] }, KINI);
    expect(g(baru)).toBe('menunggu');
  });
  it('pengajuan: diteruskan, ditinjau, penawaran, semua menolak, diterima', () => {
    const b = (s: never, t: never[] = []) => berkasPengajuanAdmin(s, t, KINI);
    expect(b(pengajuan())).toMatchObject({ giliran: 'sp', perlu: 'teruskan', status: 'Teruskan ke asuransi' });
    expect(b(pengajuan({ status: 'REVIEWING' }), [tugas()])).toMatchObject({ giliran: 'ins' });
    const q = { id: 'q', insurer_name: 'OONA', premium_amount: 10, valid_until: null, terms: null, status: 'PENDING', created_at: lalu(5) };
    expect(b(pengajuan({ status: 'QUOTED' }), [tugas({ status: 'QUOTED', quote: q })])).toMatchObject({ giliran: 'b2b', status: 'Klien memilih penawaran', nilai: 10 });
    expect(b(pengajuan({ status: 'REVIEWING' }), [tugas({ status: 'DECLINED', decision_notes: 'Di luar wilayah' })])).toMatchObject({ perlu: 'teruskan', status: 'Cari asuransi lain' });
    expect(b(pengajuan({ status: 'ACCEPTED' }), [tugas({ status: 'QUOTED', quote: { ...q, status: 'ACCEPTED' } })])).toMatchObject({ giliran: 'sp', perlu: null, status: 'Siapkan penerbitan' });
  });
});

it('sumber yang gagal dimuat tidak menghapus yang lain, dan setiap alamat unik', () => {
  const semua = susunBerkasAdmin({ orders: [order()], klaim: [klaim()], penarikan: null, tier: undefined, batches: [batch()] }, KINI);
  expect(semua.map((b) => b.id)).toEqual(['order-o1', 'klaim-k1', 'batch-b1']);
  expect(menungguAdmin(semua, KINI)).toHaveLength(3);
});

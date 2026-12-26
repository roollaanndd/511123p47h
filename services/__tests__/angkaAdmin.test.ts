import { describe, expect, it } from 'vitest';
import { hitungAngka, kalimatTempo, kalimatUbah, lamaJam, type BahanAngka } from '../angkaAdmin';

const KINI = Date.parse('2026-12-26T03:00:00Z');
const lalu = (hari: number) => new Date(KINI - hari * 86_400_000).toISOString();
let n = 0;
const order = (p: Record<string, unknown> = {}) => ({
  id: `o${++n}`, order_number: `SP-${n}`, agent_id: 'mitra-1', client_id: 'nasabah-1', client_name: 'Budi', product_name: 'Mobil All Risk', insurer_name: 'OONA',
  vehicle_details: { make: 'Toyota', model: 'Avanza', year: 2024 }, status: 'ISSUED', payment_status: 'PAID', total_premium: 5_000_000,
  created_at: lalu(6), issued_at: lalu(5), end_date: lalu(-360), ...p,
});
const batch = (p: Record<string, unknown> = {}) => ({ id: `b${++n}`, batch_number: `B-${n}`, company_name: 'PT Contoh', item_count: 10, total_amount: 40_000_000, status: 'ISSUED', insurer_name: 'Intra Asia', created_at: lalu(9), updated_at: lalu(3), issued_at: lalu(3), ...p });
const hitung = (d: Record<string, unknown>, rentang: 30 | 90 | 365 = 30) => hitungAngka(d as unknown as BahanAngka, rentang, KINI);

describe('premi terbit', () => {
  it('hanya menghitung polis yang sudah terbit, retail dan armada', () => {
    const a = hitung({ orders: [order(), order({ status: 'SUBMITTED', issued_at: null }), order({ status: 'CANCELLED' }), order({ status: 'REJECTED' })], batches: [batch(), batch({ status: 'PAID', issued_at: null })] });
    expect(a.premi).toBe(45_000_000);
    expect(a.polis).toBe(11);
  });

  it('memakai tanggal terbit, bukan tanggal order dibuat', () => {
    const a = hitung({ orders: [order({ created_at: lalu(50), issued_at: lalu(2) }), order({ created_at: lalu(50), issued_at: lalu(40) })] });
    expect(a.premi).toBe(5_000_000);
    expect(a.premiDulu).toBe(5_000_000);
    expect(a.ubah).toBe(0);
  });

  it('tidak mengarang persentase bila periode sebelumnya kosong', () => {
    const a = hitung({ orders: [order()] });
    expect(a.ubah).toBeNull();
    expect(kalimatUbah(a, 30)).toBe('Belum ada premi di 30 hari sebelumnya');
    expect(kalimatUbah({ ubah: null, premi: 0 }, 30)).toBe('Belum ada polis terbit');
    expect(kalimatUbah({ ubah: -25, premi: 1 }, 90)).toBe('Turun 25% dari 90 hari sebelumnya');
  });

  it('bulan mengikuti WIB dan jumlahnya sama dengan daftar polisnya', () => {
    // 30 November 18.00 UTC sudah 1 Desember pukul 01.00 di Jakarta.
    const a = hitung({ orders: [order({ issued_at: '2026-11-30T18:00:00Z', total_premium: 7 }), order({ issued_at: '2026-11-30T16:00:00Z', total_premium: 3 })] });
    expect(a.bulan).toHaveLength(12);
    expect(a.bulan[11]).toMatchObject({ kunci: '2026-12', nilai: 7 });
    expect(a.bulan[10]).toMatchObject({ kunci: '2026-11', nilai: 3 });
    for (const b of a.bulan) expect(b.isi.reduce((j, x) => j + x.nilai, 0)).toBe(b.nilai);
  });
});

describe('kelompok', () => {
  it('lima nama saja, sisanya digabung supaya totalnya utuh', () => {
    const orders = Array.from({ length: 7 }, (_, i) => order({ insurer_name: `Asuransi ${i}`, total_premium: (i + 1) * 100 }));
    const a = hitung({ orders });
    expect(a.asuransi).toHaveLength(5);
    expect(a.asuransi[4]).toMatchObject({ id: 'sisa', nama: '3 lainnya', nilai: 600 });
    expect(a.asuransi.reduce((j, x) => j + x.nilai, 0)).toBe(a.premi);
  });

  it('pembelian langsung nasabah tidak dihitung sebagai penjualan mitra', () => {
    const a = hitung({ orders: [order(), order({ agent_id: 'nasabah-1' })], batches: [batch()] });
    expect(a.mitra).toEqual([{ id: 'mitra-1', nama: 'mitra-1', nilai: 5_000_000, jumlah: 1 }]);
  });
});

describe('perjalanan order dan tagihan', () => {
  it('menghitung sampai mana order yang masuk dalam rentang', () => {
    const a = hitung({ orders: [order(), order({ status: 'APPROVED', issued_at: null, payment_status: 'UNPAID' }), order({ status: 'SUBMITTED', issued_at: null, payment_status: 'UNPAID' }), order({ status: 'CANCELLED', issued_at: null }), order({ created_at: lalu(80), issued_at: lalu(70) })] });
    expect(a.corong).toEqual({ masuk: 4, disetujui: 2, dibayar: 1, terbit: 1, batal: 1 });
    expect(a.jamTerbit).toBe(24);
  });

  it('jatuh tempo memakai aturan 30 hari yang sama dengan Agent App', () => {
    const a = hitung({
      orders: [
        order({ payment_status: 'UNPAID', created_at: lalu(35), total_premium: 10 }), order({ payment_status: 'PENDING', created_at: lalu(27), total_premium: 20 }),
        order({ payment_status: 'UNPAID', created_at: lalu(2), total_premium: 30 }), order({ payment_status: 'WAIVED', created_at: lalu(40) }),
        order({ payment_status: 'UNPAID', status: 'CANCELLED', created_at: lalu(40) }),
      ],
      batches: [batch({ status: 'INVOICED', issued_at: null, created_at: lalu(1), total_amount: 40 })],
    });
    expect(a.tagihan.jumlah).toBe(4);
    expect(a.tagihan.nilai).toBe(100);
    expect(a.tagihan.tempo.map((t) => [t.id, t.jumlah, t.nilai])).toEqual([['lewat', 1, 10], ['dekat', 1, 20], ['jauh', 2, 70]]);
    expect(a.tagihan.teratas[0]).toMatchObject({ jenis: 'order', sisa: -5 });
    expect([kalimatTempo(-5), kalimatTempo(0), kalimatTempo(3)]).toEqual(['Lewat 5 hari', 'Jatuh tempo hari ini', '3 hari lagi']);
  });

  it('polis yang habis dalam 60 hari, yang paling dekat di atas', () => {
    const a = hitung({ orders: [order({ end_date: lalu(-50) }), order({ end_date: lalu(-3) }), order({ end_date: lalu(-61) }), order({ end_date: lalu(2) }), order({ status: 'CANCELLED', end_date: lalu(-3) })] });
    expect(a.habis.map((x) => x.hari)).toEqual([3, 50]);
  });
});

describe('uang keluar', () => {
  it('klaim dibayar dan penarikan cair dalam rentang', () => {
    const a = hitung({
      klaim: [{ id: 'k1', status: 'PAID', amount_approved: 100, updated_at: lalu(2) }, { id: 'k2', status: 'PAID', amount_approved: 900, updated_at: lalu(45) }, { id: 'k3', status: 'APPROVED', amount_approved: 50, updated_at: lalu(1) }],
      penarikan: [{ id: 'w1', status: 'DISBURSED', amount: 30, net_amount: 25, disbursed_at: lalu(4) }, { id: 'w2', status: 'PENDING_L1', amount: 70, net_amount: 65, created_at: lalu(1) }],
    });
    expect(a.keluar).toEqual({ klaimDibayar: 100, klaimJumlah: 1, tarikCair: 25, tarikJumlah: 1 });
  });

  it('data kosong tidak membuat halaman gagal', () => {
    const a = hitung({});
    expect(a.premi).toBe(0);
    expect(a.jamTerbit).toBeNull();
    expect(a.tagihan.jumlah).toBe(0);
    expect([lamaJam(0.4), lamaJam(26), lamaJam(72)]).toEqual(['kurang dari 1 jam', '26 jam', '3 hari']);
  });
});

// Angka bisnis Admin (v2.95.0): premi, perjalanan order, tagihan, perpanjangan,
// dan uang keluar. Semuanya dihitung dari baris yang sama dengan Beranda
// (useBerkasAdmin), jadi angka di grafik tidak bisa berbeda dari daftarnya.
//
// Fungsi di sini murni: tanpa React, tanpa server, dan tanpa angka karangan.
// "Terbit" berarti polisnya sudah terbit; order yang masih berjalan, ditolak,
// atau batal tidak pernah dihitung sebagai premi.
import type { KlaimAdmin, OrderAdmin, PenarikanAdmin } from './berkasAdmin';
import type { SpB2BBatch } from './b2bBulk';
import { computeOrderBillingState } from './billingCycle';

export type Rentang = 30 | 90 | 365;
export const RENTANG: Array<{ id: Rentang; label: string; dulu: string }> = [
  { id: 30, label: '30 hari', dulu: '30 hari sebelumnya' },
  { id: 90, label: '90 hari', dulu: '90 hari sebelumnya' },
  { id: 365, label: '1 tahun', dulu: 'tahun sebelumnya' },
];

const HARI = 86_400_000;
// Kalender kerja SurePath mengikuti WIB, di mana pun browser atau server ujinya.
const WIB = 7 * 3_600_000;
const waktu = (iso?: string | null): number | null => { const t = iso ? Date.parse(iso) : NaN; return Number.isNaN(t) ? null : t; };
const uang = (v: unknown): number => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
const bersih = (v?: string | null): string => (v ?? '').trim();

/** Satu polis atau order armada yang sudah terbit, dari sumber mana pun. */
export interface Terbit { id: string; jenis: 'order' | 'batch'; judul: string; ket: string; nilai: number; polis: number; pada: number; asuransi: string; produk: string; mitra: string | null }

export interface Bulan { kunci: string; pendek: string; panjang: string; nilai: number; isi: Terbit[] }
export interface Nama { id: string; nama: string; nilai: number; jumlah: number }
export interface Tempo { id: 'lewat' | 'dekat' | 'jauh'; label: string; jumlah: number; nilai: number }
/** `sisa` dalam hari; negatif berarti sudah lewat jatuh tempo. */
export interface Tagihan { id: string; jenis: 'order' | 'batch'; judul: string; ket: string; nilai: number; sisa: number }
export interface Habis { id: string; judul: string; ket: string; nilai: number; berakhir: string; hari: number }

export interface AngkaBisnis {
  premi: number;
  premiDulu: number;
  polis: number;
  polisDulu: number;
  /** Perubahan premi dalam persen; null bila periode sebelumnya kosong. */
  ubah: number | null;
  bulan: Bulan[];
  /** Order yang masuk dalam rentang, dan sudah sampai mana. */
  corong: { masuk: number; disetujui: number; dibayar: number; terbit: number; batal: number };
  /** Nilai tengah jam dari order masuk sampai polis terbit; null bila belum ada. */
  jamTerbit: number | null;
  produk: Nama[];
  asuransi: Nama[];
  mitra: Nama[];
  tagihan: { jumlah: number; nilai: number; tempo: Tempo[]; teratas: Tagihan[] };
  habis: Habis[];
  keluar: { klaimDibayar: number; klaimJumlah: number; tarikCair: number; tarikJumlah: number };
}

export interface BahanAngka {
  orders?: readonly OrderAdmin[] | null;
  batches?: readonly SpB2BBatch[] | null;
  klaim?: readonly KlaimAdmin[] | null;
  penarikan?: readonly PenarikanAdmin[] | null;
}

const kendaraan = (v: OrderAdmin['vehicle_details']): string => [v?.make ?? v?.brand, v?.model, v?.year].map((x) => bersih(String(x ?? ''))).filter(Boolean).join(' ');

function semuaTerbit(d: BahanAngka): Terbit[] {
  const dariOrder = (d.orders ?? []).filter((o) => o.status === 'ISSUED').flatMap((o): Terbit[] => {
    const pada = waktu(o.issued_at) ?? waktu(o.created_at);
    return pada === null ? [] : [{
      id: o.id, jenis: 'order', judul: kendaraan(o.vehicle_details) || bersih(o.product_name) || 'Polis', ket: [bersih(o.client_name), bersih(o.policy_number) || bersih(o.order_number)].filter(Boolean).join(' · '),
      nilai: uang(o.total_premium), polis: 1, pada, asuransi: bersih(o.insurer_name) || 'Belum dicatat', produk: bersih(o.product_name) || bersih(o.product_code) || 'Lainnya',
      mitra: o.agent_id && o.agent_id !== o.client_id ? o.agent_id : null,
    }];
  });
  const dariArmada = (d.batches ?? []).filter((b) => b.status === 'ISSUED').flatMap((b): Terbit[] => {
    const pada = waktu(b.issued_at) ?? waktu(b.updated_at) ?? waktu(b.created_at);
    const unit = Math.max(1, Number(b.item_count) || 1);
    return pada === null ? [] : [{
      id: b.id, jenis: 'batch', judul: unit > 1 ? `Armada ${unit} unit` : 'Order 1 unit', ket: [bersih(b.company_name), b.batch_number].filter(Boolean).join(' · '),
      nilai: uang(b.total_amount), polis: unit, pada, asuransi: bersih(b.insurer_name) || 'Belum dicatat', produk: 'Armada korporat', mitra: null,
    }];
  });
  return [...dariOrder, ...dariArmada];
}

function duaBelasBulan(terbit: Terbit[], now: number): Bulan[] {
  const kini = new Date(now + WIB);
  const kunci = (t: number) => { const x = new Date(t + WIB); return `${x.getUTCFullYear()}-${String(x.getUTCMonth() + 1).padStart(2, '0')}`; };
  const bulan: Bulan[] = Array.from({ length: 12 }, (_, i) => {
    const x = new Date(Date.UTC(kini.getUTCFullYear(), kini.getUTCMonth() - 11 + i, 1));
    const nama = (month: 'short' | 'long') => x.toLocaleDateString('id-ID', { month, ...(month === 'long' ? { year: 'numeric' } : {}), timeZone: 'UTC' });
    return { kunci: `${x.getUTCFullYear()}-${String(x.getUTCMonth() + 1).padStart(2, '0')}`, pendek: nama('short').replace('.', ''), panjang: nama('long'), nilai: 0, isi: [] };
  });
  const peta = new Map(bulan.map((b) => [b.kunci, b]));
  for (const x of terbit) { const b = peta.get(kunci(x.pada)); if (b) { b.nilai += x.nilai; b.isi.push(x); } }
  for (const b of bulan) b.isi.sort((p, q) => q.nilai - p.nilai);
  return bulan;
}

/** Lima terbesar; sisanya digabung supaya jumlahnya tetap sama dengan totalnya. */
function terbesar(terbit: Terbit[], ambil: (x: Terbit) => string | null, gabung = true): Nama[] {
  const peta = new Map<string, Nama>();
  for (const x of terbit) {
    const id = ambil(x);
    if (!id) continue;
    const n = peta.get(id) ?? { id, nama: id, nilai: 0, jumlah: 0 };
    n.nilai += x.nilai; n.jumlah += x.polis;
    peta.set(id, n);
  }
  const urut = [...peta.values()].sort((a, b) => b.nilai - a.nilai || b.jumlah - a.jumlah);
  if (urut.length <= 5 || !gabung) return urut.slice(0, 5);
  const sisa = urut.slice(4);
  return [...urut.slice(0, 4), { id: 'sisa', nama: `${sisa.length} lainnya`, nilai: sisa.reduce((n, x) => n + x.nilai, 0), jumlah: sisa.reduce((n, x) => n + x.jumlah, 0) }];
}

/**
 * Uang yang belum masuk. Jatuh temponya memakai aturan yang sama dengan Agent
 * App (billingCycle.ts, 30 hari sejak order dibuat bila tidak ditentukan lain).
 */
function tagihan(d: BahanAngka, now: number): AngkaBisnis['tagihan'] {
  const isi: Tagihan[] = [
    ...(d.orders ?? []).flatMap((o): Tagihan[] => {
      const t = computeOrderBillingState(o, null, now);
      return t.isPayable && t.amountDue > 0 ? [{
        id: o.id, jenis: 'order', judul: kendaraan(o.vehicle_details) || bersih(o.product_name) || 'Order', ket: [bersih(o.client_name), bersih(o.order_number)].filter(Boolean).join(' · '),
        nilai: t.amountDue, sisa: t.daysRemaining ?? 0,
      }] : [];
    }),
    ...(d.batches ?? []).filter((b) => b.status === 'INVOICED').map((b): Tagihan => ({
      id: b.id, jenis: 'batch', judul: `Armada ${Number(b.item_count) || 0} unit`, ket: [bersih(b.company_name), b.batch_number].filter(Boolean).join(' · '),
      nilai: uang(b.total_amount), sisa: computeOrderBillingState({ created_at: b.created_at, status: b.status }, null, now).daysRemaining ?? 0,
    })),
  ].sort((a, b) => a.sisa - b.sisa || b.nilai - a.nilai);
  const kelompok = (id: Tempo['id'], label: string, cocok: (x: Tagihan) => boolean): Tempo => {
    const masuk = isi.filter(cocok);
    return { id, label, jumlah: masuk.length, nilai: masuk.reduce((n, x) => n + x.nilai, 0) };
  };
  return {
    jumlah: isi.length, nilai: isi.reduce((n, x) => n + x.nilai, 0), teratas: isi.slice(0, 5),
    tempo: [
      kelompok('lewat', 'Lewat jatuh tempo', (x) => x.sisa < 0),
      kelompok('dekat', 'Jatuh tempo dalam 7 hari', (x) => x.sisa >= 0 && x.sisa <= 7),
      kelompok('jauh', 'Masih lebih dari 7 hari', (x) => x.sisa > 7),
    ],
  };
}

export const kalimatTempo = (sisa: number): string => (sisa < 0 ? `Lewat ${-sisa} hari` : sisa === 0 ? 'Jatuh tempo hari ini' : `${sisa} hari lagi`);

/** Polis yang habis dalam 60 hari ke depan, yang paling dekat di atas. */
function habis(orders: readonly OrderAdmin[], now: number): Habis[] {
  return orders.filter((o) => o.status === 'ISSUED').flatMap((o): Habis[] => {
    const t = waktu(o.end_date);
    if (t === null) return [];
    const hari = Math.ceil((t - now) / HARI);
    return hari < 0 || hari > 60 ? [] : [{
      id: o.id, judul: kendaraan(o.vehicle_details) || bersih(o.product_name) || 'Polis', ket: [bersih(o.client_name), bersih(o.policy_number)].filter(Boolean).join(' · '),
      nilai: uang(o.total_premium), berakhir: o.end_date as string, hari,
    }];
  }).sort((a, b) => a.hari - b.hari);
}

const tengah = (list: number[]): number | null => {
  if (!list.length) return null;
  const s = [...list].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

export function hitungAngka(d: BahanAngka, rentang: Rentang, now = Date.now()): AngkaBisnis {
  const mulai = now - rentang * HARI;
  const dulu = mulai - rentang * HARI;
  const dalam = (t: number | null) => t !== null && t > mulai && t <= now;
  const orders = d.orders ?? [];
  const terbit = semuaTerbit(d);
  const kini = terbit.filter((x) => dalam(x.pada));
  const lalu = terbit.filter((x) => x.pada > dulu && x.pada <= mulai);
  const jumlah = (list: Terbit[]) => list.reduce((n, x) => n + x.nilai, 0);
  const premi = jumlah(kini);
  const premiDulu = jumlah(lalu);

  const masuk = orders.filter((o) => dalam(waktu(o.created_at)));
  const jalan = masuk.filter((o) => o.status !== 'REJECTED' && o.status !== 'CANCELLED');
  const lama = orders.filter((o) => o.status === 'ISSUED' && dalam(waktu(o.issued_at)))
    .map((o) => ((waktu(o.issued_at) ?? 0) - (waktu(o.created_at) ?? 0)) / 3_600_000).filter((j) => j > 0);

  const klaim = (d.klaim ?? []).filter((k) => k.status === 'PAID' && dalam(waktu(k.updated_at) ?? waktu(k.created_at)));
  const cair = (d.penarikan ?? []).filter((w) => w.status === 'DISBURSED' && dalam(waktu(w.disbursed_at) ?? waktu(w.created_at)));

  return {
    premi, premiDulu, polis: kini.reduce((n, x) => n + x.polis, 0), polisDulu: lalu.reduce((n, x) => n + x.polis, 0),
    ubah: premiDulu > 0 ? Math.round(((premi - premiDulu) / premiDulu) * 100) : null,
    bulan: duaBelasBulan(terbit, now),
    corong: {
      masuk: masuk.length,
      disetujui: jalan.filter((o) => o.status === 'APPROVED' || o.status === 'ISSUED').length,
      dibayar: jalan.filter((o) => o.payment_status === 'PAID' || o.payment_status === 'WAIVED').length,
      terbit: jalan.filter((o) => o.status === 'ISSUED').length,
      batal: masuk.length - jalan.length,
    },
    jamTerbit: tengah(lama),
    produk: terbesar(kini, (x) => x.produk),
    asuransi: terbesar(kini, (x) => x.asuransi),
    mitra: terbesar(kini, (x) => x.mitra, false),
    tagihan: tagihan(d, now),
    habis: habis(orders, now),
    keluar: {
      klaimDibayar: klaim.reduce((n, k) => n + uang(k.amount_approved), 0), klaimJumlah: klaim.length,
      tarikCair: cair.reduce((n, w) => n + uang(w.net_amount ?? w.amount), 0), tarikJumlah: cair.length,
    },
  };
}

/** "6 jam" atau "2 hari", untuk waktu yang dibaca sekilas. */
export function lamaJam(jam: number): string {
  if (jam < 1) return 'kurang dari 1 jam';
  if (jam < 48) return `${Math.round(jam)} jam`;
  return `${Math.round(jam / 24)} hari`;
}

export function kalimatUbah(a: Pick<AngkaBisnis, 'ubah' | 'premi'>, rentang: Rentang): string {
  const dulu = RENTANG.find((r) => r.id === rentang)!.dulu;
  if (a.ubah === null) return a.premi ? `Belum ada premi di ${dulu}` : 'Belum ada polis terbit';
  if (a.ubah === 0) return `Sama dengan ${dulu}`;
  return `${a.ubah > 0 ? 'Naik' : 'Turun'} ${Math.abs(a.ubah)}% dari ${dulu}`;
}

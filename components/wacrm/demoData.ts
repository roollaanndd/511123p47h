// Data contoh untuk demo Pathy Coll. SEMUA fiktif: nama dirangkai dari daftar
// nama umum, nomor HP memakai blok +62812000xxxxx, nomor kontrak berawalan
// DEMO-. Dibuat deterministik (seed tetap) dan relatif terhadap tanggal hari
// ini, supaya setiap kali demo dibuka angkanya sama tapi jadwalnya tetap hidup.
// Tidak ada data nasabah Mutiara Finance di sini.
import type { DebtorRecord } from '../../services/wacrmCollectionImport';
import { dpdBucket } from '../../services/wacrmCollectionImport';
import { classifyReply, type ReplyIntent } from '../../services/wacrmCollectionMessages';

export type DebtorStatus = 'open' | 'paid' | 'promise' | 'optout' | 'wrong_number' | 'relief';

export interface DemoDebtor extends DebtorRecord {
  id: string;
  status: DebtorStatus;
  promiseDate?: string;
  source: 'demo' | 'import';
}

export interface DemoReply {
  id: string;
  debtorId: string;
  at: string;      // ISO
  text: string;
  intent: ReplyIntent;
}

const FIRST = ['Agus', 'Budi', 'Citra', 'Dewi', 'Eko', 'Fitri', 'Gilang', 'Hendra', 'Indah', 'Joko', 'Kartika', 'Lestari',
  'Made', 'Nur', 'Oki', 'Putri', 'Rahmat', 'Sari', 'Teguh', 'Umi', 'Wahyu', 'Yanti', 'Zainal', 'Rina', 'Dimas', 'Ayu'];
const LAST = ['Santoso', 'Wijaya', 'Lestari', 'Pratama', 'Saputra', 'Hidayat', 'Kurniawan', 'Rahayu', 'Setiawan', 'Siregar',
  'Nasution', 'Harahap', 'Wibowo', 'Purnama', 'Susanto', 'Hakim', 'Utami', 'Gunawan'];
const BRANCHES = ['Jakarta Timur', 'Bekasi', 'Tangerang', 'Depok', 'Bandung', 'Semarang', 'Surabaya', 'Medan'];
const PLATE_PREFIX: Record<string, string> = {
  'Jakarta Timur': 'B', Bekasi: 'B', Tangerang: 'B', Depok: 'B', Bandung: 'D', Semarang: 'H', Surabaya: 'L', Medan: 'BK',
};
const VEHICLES: Array<[string, number]> = [
  ['Honda Beat', 780000], ['Honda Vario 125', 1050000], ['Yamaha NMAX', 1420000], ['Yamaha Aerox', 1290000],
  ['Honda PCX', 1510000], ['Toyota Avanza', 3850000], ['Daihatsu Xenia', 3420000], ['Mitsubishi Xpander', 4650000],
  ['Honda Brio', 3150000], ['Suzuki Ertiga', 3780000],
];
const COLLECTORS = ['Desk A', 'Desk B', 'Desk C'];

/** PRNG kecil (mulberry32) supaya data contoh selalu sama. */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const toIsoDate = (d: Date): string =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

const addDays = (d: Date, n: number) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };

// Offset jatuh tempo terhadap hari ini: sebagian besar mengenai tahap
// pengingat (H-7 … H+7), sisanya tersebar ke DPD yang lebih tua.
const DUE_OFFSETS = [7, 7, 7, 3, 3, 3, 3, 1, 1, 1, 0, 0, 0, 0, -1, -1, -1, -3, -3, -7, -7,
  12, 18, 22, -5, -10, -14, -21, -28, -35, -42, -50, -63, -75, -88, -97, -120];

export function buildDemoDebtors(today: Date, count = 64): DemoDebtor[] {
  const r = rng(20270101);
  const pick = <T,>(arr: T[]) => arr[Math.floor(r() * arr.length)];
  const out: DemoDebtor[] = [];
  for (let i = 0; i < count; i += 1) {
    const branch = pick(BRANCHES);
    const [vehicle, installment] = pick(VEHICLES);
    const offset = DUE_OFFSETS[i % DUE_OFFSETS.length];
    const due = addDays(today, offset);
    const dpd = Math.max(0, -offset);
    const tenor = installment > 2000000 ? pick([36, 48, 60]) : pick([24, 30, 36]);
    const installmentNo = 1 + Math.floor(r() * (tenor - 1));
    const penalty = dpd > 0 ? Math.round(installment * 0.005 * dpd / 100) * 100 : 0;
    const outstanding = Math.round(installment * (tenor - installmentNo + 1) * 0.86 / 1000) * 1000;
    const letters = String.fromCharCode(65 + Math.floor(r() * 26), 65 + Math.floor(r() * 26), 65 + Math.floor(r() * 26));
    const plate = `${PLATE_PREFIX[branch]} ${1000 + Math.floor(r() * 8999)} ${letters}`;
    let status: DebtorStatus = 'open';
    if (i % 17 === 5) status = 'paid';
    else if (i % 19 === 7) status = 'promise';
    else if (i === 40) status = 'optout';
    else if (i === 52) status = 'wrong_number';
    out.push({
      id: `demo-${i + 1}`,
      contractNo: `DEMO-${String(270000 + i * 7).padStart(6, '0')}`,
      debtorName: `${pick(FIRST)} ${pick(LAST)}`,
      phone: `+62812000${String(10000 + i).slice(-5)}`,
      dueDate: toIsoDate(due),
      installmentAmount: installment,
      penaltyAmount: penalty,
      outstanding,
      dpd,
      installmentNo,
      tenor,
      branch,
      plateNo: plate,
      vehicle,
      collector: pick(COLLECTORS),
      status,
      promiseDate: status === 'promise' ? toIsoDate(addDays(today, 2 + (i % 4))) : undefined,
      source: 'demo',
    });
  }
  return out;
}

const REPLY_SAMPLES = [
  'Sudah transfer tadi pagi ya pak, bukti transfer saya kirim',
  'Saya bayar tanggal 25 setelah gajian',
  'Maaf belum bisa bayar bulan ini, saya baru kena PHK. Ada keringanan?',
  'Ini salah nomor, saya tidak kenal orang itu',
  'Nomor VA untuk bayar berapa ya?',
  'Besok saya bayar',
  'Tolong stop kirim pesan ke nomor ini',
  'Oke terima kasih infonya',
];

export function buildDemoReplies(debtors: DemoDebtor[], now: Date): DemoReply[] {
  const pool = debtors.filter((d) => d.dpd > 0 || d.status !== 'open').slice(0, REPLY_SAMPLES.length);
  return pool.map((d, i) => {
    const text = REPLY_SAMPLES[i];
    const at = new Date(now.getTime() - (i * 47 + 12) * 60_000);
    return { id: `reply-${i + 1}`, debtorId: d.id, at: at.toISOString(), text, intent: classifyReply(text) };
  });
}

export const bucketOf = (d: Pick<DebtorRecord, 'dpd'>) => dpdBucket(d.dpd);

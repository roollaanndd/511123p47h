// Mengelompokkan mutasi dan mencari pasangannya di pembukuan. Aturan tetap,
// bisa dijelaskan satu per satu, dan tidak pernah membukukan apa pun: orang yang
// memutuskan. Yang tidak yakin dibiarkan antre, bukan ditebak.

export type Kelompok = 'PREMI' | 'PENYEDIA' | 'ASURANSI' | 'MITRA' | 'PINDAH' | 'BIAYA_BANK' | 'BUNGA' | 'PAJAK_BUNGA' | 'PAJAK' | 'GAJI' | 'OPERASIONAL' | 'LAIN';
export interface BarisBank { id: string; date: string; desc: string; ref?: string | null; amount: number }
/** Satu baris buku yang menunggu bukti bank, dengan nama yang bisa dicari di keterangan. */
export interface Butir { id: string; akun: string; arah: 'MASUK' | 'KELUAR'; nilai: number; tanggal: string; nomor?: string | null; nama?: string[]; asuransi?: string | null; mitra?: boolean }
export interface Saran { aksi: 'PASANGKAN' | 'BIAYA_BANK' | 'BUNGA' | 'PAJAK_BUNGA' | 'PINDAH'; skor: number; alasan: string[]; butir: Array<{ id: string; amount: number }>; selisih?: number }
export interface HasilCocok { id: string; category: Kelompok; suggestion: Saran | null }
export interface OpsiCocok { batasBiaya: number; rekeningLain?: Array<{ last4: string }>; asuransi?: string[] }

/** Skor mulai ini boleh disetujui sekaligus. Di bawahnya dibuka satu per satu. */
export const SKOR_YAKIN = 90;
export const SKOR_SARAN = 60;
const BIAYA_PER_BUTIR = 10_000, BIAYA_KELUAR = 35_000;

const POLA: Array<[Kelompok, RegExp]> = [
  ['PAJAK_BUNGA', /\b(PAJAK|PPH|TAX)\b.*\b(BUNGA|GIRO|INTEREST)\b/], ['BUNGA', /\b(BUNGA|JASA GIRO|INTEREST)\b/],
  ['BIAYA_BANK', /\b(BIAYA ADM\w*|ADM(IN(ISTRASI)?)? BULANAN|BIAYA (TXN|TRANSAKSI|TRANSFER|KARTU|CEK)|MONTHLY FEE|MATERAI|BIAYA BANK)\b/],
  ['PENYEDIA', /\b(XENDIT|DOKU|NUSA SATU INTI|MIDTRANS|SETTLEMENT|DISBURSEMENT)\b/],
  ['PAJAK', /\b(MPN|DJP|KODE BILLING|PENERIMAAN NEGARA|SETORAN PAJAK|PAJAK|PPH|PPN)\b/], ['GAJI', /\b(GAJI|PAYROLL|THR|BPJS)\b/],
  ['OPERASIONAL', /\b(SEWA|LISTRIK|PLN|TELKOM|INDIHOME|INTERNET|GOOGLE|VERCEL|SUPABASE|HOSTING|DOMAIN|IKLAN|META ADS)\b/],
];
const rapi = (s: string) => ` ${s.toUpperCase().replace(/[^A-Z0-9]+/g, ' ').trim()} `;
const UMUM = new Set(['PT', 'CV', 'TBK', 'ASURANSI', 'INDONESIA', 'BANK', 'BAPAK', 'IBU', 'DAN', 'UMUM', 'PERSERO', 'TRSF', 'TRANSFER']);
const kataNama = (n: string) => rapi(n.slice(0, 120)).trim().split(' ').filter((k) => k.length >= 3 && !UMUM.has(k));
/** Semua kata nama ada = 2, sebagian = 1. Bank sering memotong nama yang panjang. */
function adaNama(desc: string, nama: string[] = [], simpan?: Map<string, string[]>): 0 | 1 | 2 {
  let hasil: 0 | 1 | 2 = 0;
  for (const n of nama) {
    let k = simpan?.get(n);
    if (!k) { k = kataNama(n); simpan?.set(n, k); }
    if (!k.length) continue;
    const kena = k.filter((x) => desc.includes(` ${x} `) || (x.length >= 5 && desc.includes(` ${x.slice(0, 5)}`))).length;
    if (kena === k.length) return 2;
    if (kena > 0 && kena >= k.length / 2) hasil = 1;
  }
  return hasil;
}
const hari = (a: string, b: string) => Math.round((Date.parse(a) - Date.parse(b)) / 86_400_000);
const sen = (n: number) => Math.round(n * 100);

export function kelompokkan(l: BarisBank, opsi: OpsiCocok): Kelompok {
  const d = rapi(`${l.desc} ${l.ref ?? ''}`);
  if ((opsi.asuransi ?? []).some((a) => adaNama(d, [a]) === 2)) return 'ASURANSI';
  if ((opsi.rekeningLain ?? []).some((r) => new RegExp(`\\d*${r.last4} `).test(d)) && /\b(PINDAH|OVERBOOKING|PB|TRSF|TRANSFER)\b/.test(d)) return 'PINDAH';
  for (const [k, re] of POLA) if (re.test(d)) return k === 'BUNGA' && l.amount < 0 ? 'PAJAK_BUNGA' : k;
  if (/\bORD [A-Z0-9]{6,8}\b/.test(d) || /\b(PREMI|POLIS)\b/.test(d)) return 'PREMI';
  return 'LAIN';
}

interface Calon { baris: BarisBank; butir: Butir[]; skor: number; alasan: string[]; selisih: number }

export function cocokkan(baris: BarisBank[], butir: Butir[], opsi: OpsiCocok): HasilCocok[] {
  const kel = new Map(baris.map((l) => [l.id, kelompokkan(l, opsi)]));
  const calon: Calon[] = [], kata = new Map<string, string[]>();
  for (const l of baris) {
    const k = kel.get(l.id)!;
    if (k === 'BIAYA_BANK' || k === 'BUNGA' || k === 'PAJAK_BUNGA') continue;
    const arah = l.amount > 0 ? 'MASUK' : 'KELUAR', nilai = Math.abs(l.amount), d = rapi(`${l.desc} ${l.ref ?? ''}`);
    const layak = butir.filter((b) => b.arah === arah && hari(l.date, b.tanggal) >= -3 && hari(l.date, b.tanggal) <= 45);

    // 1. Satu lawan satu. Pencairan penyedia dihitung di bagian 2, karena satu mutasi biasanya memuat beberapa pembayaran.
    for (const b of layak) {
      if (b.akun === '1130' && k === 'PENYEDIA' && arah === 'MASUK') continue;
      const selisih = arah === 'MASUK' ? b.nilai - nilai : nilai - b.nilai;
      if (sen(selisih) < 0 || selisih > (sen(selisih) === 0 ? 0 : BIAYA_PER_BUTIR)) continue;
      const alasan: string[] = []; let skor = 0;
      if (sen(selisih) === 0) { skor += 45; alasan.push('Nilainya sama persis'); } else { skor += 25; alasan.push(arah === 'MASUK' ? 'Nilainya sama setelah dipotong biaya' : 'Nilainya sama ditambah biaya transfer'); }
      const jarak = Math.abs(hari(l.date, b.tanggal));
      if (jarak === 0) { skor += 15; alasan.push('Tanggalnya sama'); } else if (jarak <= 3) { skor += 10; alasan.push(`Berjarak ${jarak} hari`); } else if (jarak > 14) skor -= 10;
      const nomor = b.nomor ? rapi(b.nomor).trim() : '';
      if (nomor && d.includes(` ${nomor} `)) { skor += 40; alasan.push('Nomornya tertulis di keterangan'); }
      const nama = adaNama(d, [...(b.nama ?? []), ...(b.asuransi ? [b.asuransi] : [])], kata);
      if (nama === 2) { skor += 30; alasan.push('Namanya tertulis di keterangan'); } else if (nama === 1) { skor += 15; alasan.push('Sebagian namanya tertulis di keterangan'); }
      if (b.akun === '1130' && k === 'PENYEDIA') { skor += 25; alasan.push('Lewat penyedia pembayaran'); }
      if (b.akun === '1180' && k === 'PINDAH') skor += 20;
      calon.push({ baris: l, butir: [b], skor, alasan, selisih });
    }

    // 2. Satu mutasi untuk beberapa catatan: pencairan gabungan penyedia, atau setoran ke satu asuransi.
    const grup: Array<{ isi: Butir[]; total: number; sebab: string; dasar: number }> = [];
    const jumlah = (x: Butir[]) => x.reduce((n, b) => n + b.nilai, 0);
    if (k === 'PENYEDIA' && arah === 'MASUK') {
      const penyedia = layak.filter((b) => b.akun === '1130' && hari(l.date, b.tanggal) >= 0 && hari(l.date, b.tanggal) <= 7).sort((a, b) => a.tanggal.localeCompare(b.tanggal));
      for (let i = 0; i < penyedia.length; i++) {
        let total = 0;
        for (let j = i; j < Math.min(penyedia.length, i + 200); j++) {
          total += penyedia[j].nilai;
          const lebih = total - nilai;
          if (sen(lebih) >= 0 && lebih <= BIAYA_PER_BUTIR * (j - i + 1)) grup.push({ isi: penyedia.slice(i, j + 1), total, sebab: 'pembayaran nasabah lewat penyedia', dasar: 80 });
        }
      }
    }
    if (arah === 'KELUAR' || k === 'ASURANSI') {
      const perAsuransi = new Map<string, Butir[]>();
      for (const b of layak) if (b.asuransi && adaNama(d, [b.asuransi], kata) === 2) perAsuransi.set(b.asuransi, [...(perAsuransi.get(b.asuransi) ?? []), b]);
      for (const isi of perAsuransi.values()) if (isi.length > 1) grup.push({ isi, total: jumlah(isi), sebab: 'catatan untuk asuransi yang sama', dasar: 82 });
    }
    for (const g of grup) {
      const selisih = arah === 'MASUK' ? g.total - nilai : nilai - g.total;
      // Biaya wajar paling banyak Rp10.000 per pembayaran. Tanpa batas ini, gabungan yang salah bisa lolos sebagai "biaya".
      const perButirBiaya = selisih / g.isi.length;
      if (sen(selisih) < 0 || (arah === 'KELUAR' && selisih > BIAYA_KELUAR) || perButirBiaya > BIAYA_PER_BUTIR) continue;
      // Biaya yang sama rata per pembayaran jauh lebih meyakinkan daripada selisih yang ganjil.
      const rata = Number.isInteger(perButirBiaya / 50);
      const alasan = [g.isi.length === 1 ? `Satu ${g.sebab}` : `Jumlah ${g.isi.length} ${g.sebab}`, sen(selisih) === 0 ? 'Totalnya sama persis' : rata ? 'Selisihnya biaya yang sama per pembayaran' : 'Selisihnya kira-kira biaya penyedia'];
      calon.push({ baris: l, butir: g.isi, skor: g.dasar + (sen(selisih) === 0 ? 14 : rata ? 10 : 2), alasan, selisih });
    }
  }

  // Bila ada calon lain yang hampir sama kuat, tidak ada yang boleh disebut yakin.
  const perBaris = new Map<string, Calon[]>();
  for (const c of calon) perBaris.set(c.baris.id, [...(perBaris.get(c.baris.id) ?? []), c]);
  const perButir = new Map<string, Calon[]>();
  for (const c of calon) for (const b of c.butir) perButir.set(b.id, [...(perButir.get(b.id) ?? []), c]);
  for (const list of perBaris.values()) list.sort((a, b) => b.skor - a.skor || Math.abs(hari(a.baris.date, a.butir[0].tanggal)) - Math.abs(hari(b.baris.date, b.butir[0].tanggal)));

  const pakaiBaris = new Set<string>(), pakaiButir = new Set<string>(), hasil = new Map<string, Saran>();
  for (const c of [...calon].sort((a, b) => b.skor - a.skor || a.baris.date.localeCompare(b.baris.date) || a.baris.id.localeCompare(b.baris.id))) {
    if (pakaiBaris.has(c.baris.id) || c.butir.some((b) => pakaiButir.has(b.id))) continue;
    const saingan = new Set([...(perBaris.get(c.baris.id) ?? []), ...c.butir.flatMap((b) => perButir.get(b.id) ?? [])].filter((x) => x !== c && x.skor >= c.skor - 8 && !pakaiBaris.has(x.baris.id) && !x.butir.some((b) => pakaiButir.has(b.id))));
    let skor = Math.max(0, Math.min(99, c.skor)); const alasan = [...c.alasan];
    if (saingan.size) { skor = Math.min(skor, 70); alasan.push(`Ada ${saingan.size} kemungkinan lain`); }
    if (skor < SKOR_SARAN) continue;
    pakaiBaris.add(c.baris.id); c.butir.forEach((b) => pakaiButir.add(b.id));
    hasil.set(c.baris.id, { aksi: 'PASANGKAN', skor, alasan, butir: c.butir.map((b) => ({ id: b.id, amount: b.nilai })), ...(sen(c.selisih) ? { selisih: Math.round(c.selisih * 100) / 100 } : {}) });
  }

  return baris.map((l) => {
    let category = kel.get(l.id)!;
    let suggestion = hasil.get(l.id) ?? null;
    // Keterangan bank jarang menyebut maksudnya. Pasangannya di buku lebih tahu.
    const asal = category === 'LAIN' && suggestion ? butir.find((b) => b.id === suggestion!.butir[0]?.id) : undefined;
    if (asal) category = asal.mitra ? 'MITRA' : asal.asuransi ? 'ASURANSI' : asal.akun === '1140' && asal.nomor ? 'PREMI' : category;
    if (!suggestion && (category === 'BIAYA_BANK' || category === 'BUNGA' || category === 'PAJAK_BUNGA') && Math.abs(l.amount) <= opsi.batasBiaya && (category === 'BUNGA') === l.amount > 0) {
      suggestion = { aksi: category, skor: 95, alasan: ['Keterangannya khas dari bank', 'Di bawah batas biaya kecil'], butir: [] };
    }
    if (!suggestion && category === 'PINDAH') suggestion = { aksi: 'PINDAH', skor: 75, alasan: ['Nomor rekening sendiri tertulis di keterangan'], butir: [] };
    return { id: l.id, category, suggestion };
  });
}

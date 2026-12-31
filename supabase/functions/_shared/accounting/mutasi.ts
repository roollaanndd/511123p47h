// Membaca mutasi bank menjadi baris yang seragam. Murni fungsi: dipakai server
// (accounting-api), browser (pratinjau sebelum unggah), dan test.
//
// Prinsipnya: lebih baik menolak daripada salah baca. Hasil baru dianggap sah
// bila saldo awal + semua baris = saldo akhir dan saldo berjalannya cocok baris
// demi baris. Database memeriksa hal yang sama sekali lagi saat menyimpan.

export interface BarisMutasi { date: string; desc: string; ref?: string; amount: number; balance: number | null }
export interface HasilMutasi {
  bank: string | null; format: string; accountDigits: string | null;
  from: string; to: string; opening: number; closing: number; lines: BarisMutasi[];
  /** Periodenya tertulis di berkas. Bila tidak, from dan to hanya tanggal baris pertama dan terakhir. */
  rentangTertulis: boolean;
}
export type KodeMutasi = 'KOSONG' | 'KOLOM_TIDAK_DIKENAL' | 'TANGGAL_TIDAK_TERBACA' | 'ANGKA_TIDAK_TERBACA' | 'TAHUN_TIDAK_ADA' | 'SALDO_TIDAK_ADA' | 'TIDAK_SEIMBANG' | 'TERLALU_BANYAK';
export class GalatMutasi extends Error {
  constructor(public kode: KodeMutasi, public baris?: number) { super(kode); this.name = 'GalatMutasi'; }
}

const BATAS_BARIS = 5000;
/** Sel dan baris dipotong sebelum disentuh pola apa pun, supaya berkas jahat tidak bisa membuat pencarian teks berputar lama. */
const BATAS_SEL = 600, BATAS_KOLOM = 40, BATAS_TEKS = 2000;
const BANK: Array<[string, RegExp]> = [
  ['BCA', /\b(BANK CENTRAL ASIA|KLIKBCA|BCA)\b/i], ['MANDIRI', /\b(BANK MANDIRI|LIVIN|MANDIRI)\b/i], ['BRI', /\b(BANK RAKYAT INDONESIA|BRIMO|BRI)\b/i],
  ['BNI', /\b(BANK NEGARA INDONESIA|BNI)\b/i], ['CIMB', /\bCIMB\b/i], ['PERMATA', /\bPERMATA\b/i], ['DANAMON', /\bDANAMON\b/i], ['BSI', /\b(BANK SYARIAH INDONESIA|BSI)\b/i], ['OCBC', /\bOCBC\b/i],
];
const BULAN: Record<string, number> = {
  jan: 1, januari: 1, january: 1, feb: 2, februari: 2, february: 2, mar: 3, maret: 3, march: 3, apr: 4, april: 4, mei: 5, may: 5, jun: 6, juni: 6, june: 6, jul: 7, juli: 7, july: 7,
  agu: 8, ags: 8, agt: 8, agustus: 8, aug: 8, august: 8, sep: 9, sept: 9, september: 9, okt: 10, oktober: 10, oct: 10, october: 10, nov: 11, november: 11, nop: 11, des: 12, desember: 12, dec: 12, december: 12,
};

/** "1.234.567,89", "1,234,567.89", "1234567", "(5.000,00)", "-5,000.00". Null bila bukan angka uang. */
export function angkaUang(teks: string): number | null {
  let t = teks.replace(/\s|rp\.?|idr/gi, '');
  if (!t) return null;
  const minus = /^\(.*\)$/.test(t) || /^-|-$/.test(t);
  t = t.replace(/^\(|\)$|^[+-]|[+-]$/g, '');
  if (!/^\d[\d.,]*$/.test(t)) return null;
  const titik = t.lastIndexOf('.'), koma = t.lastIndexOf(',');
  const akhir = Math.max(titik, koma);
  let bulat = t, sen = '';
  if (akhir >= 0) {
    const sisa = t.length - akhir - 1;
    const pemisah = t[akhir];
    const berulang = t.split(pemisah).length > 2;
    // Dua angka di belakang tanda terakhir = sen. Tiga angka = pemisah ribuan.
    if ((sisa === 2 || sisa === 1) && !berulang) { bulat = t.slice(0, akhir); sen = t.slice(akhir + 1); }
    else if (sisa !== 3) return null;
  }
  const utuh = bulat.replace(/[.,]/g, '');
  if (!/^\d+$/.test(utuh) || utuh.length > 13) return null;
  const n = Number(`${utuh}.${sen.padEnd(2, '0') || '00'}`);
  return Number.isFinite(n) ? (minus ? -n : n) : null;
}

const dua = (n: number) => String(n).padStart(2, '0');
const sah = (y: number, m: number, d: number) => {
  const t = new Date(Date.UTC(y, m - 1, d));
  return y >= 2000 && y <= 2100 && t.getUTCMonth() === m - 1 && t.getUTCDate() === d ? `${y}-${dua(m)}-${dua(d)}` : null;
};
/** Tanggal di awal sel. `tahun` dipakai untuk "05/01" tanpa tahun (gaya BCA). */
export function tanggalMutasi(teks: string, tahun?: { from: string; to: string } | null): string | null {
  const t = teks.trim().replace(/^'/, '');
  let m = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/.exec(t);
  if (m) return sah(+m[1], +m[2], +m[3]);
  m = /^(\d{1,2})[-/. ](\d{1,2})[-/. ](\d{4}|\d{2})(?!\d)/.exec(t);
  if (m) return sah(m[3].length === 2 ? 2000 + +m[3] : +m[3], +m[2], +m[1]);
  m = /^(\d{1,2})[-/ ]([A-Za-z]{3,9})[-/ ,]+(\d{4}|\d{2})(?!\d)/.exec(t);
  if (m && BULAN[m[2].toLowerCase()]) return sah(m[3].length === 2 ? 2000 + +m[3] : +m[3], BULAN[m[2].toLowerCase()], +m[1]);
  m = /^(\d{1,2})[/-](\d{1,2})(?![\d/-])/.exec(t);
  if (m) {
    if (!tahun) throw new GalatMutasi('TAHUN_TIDAK_ADA');
    // Mutasi Desember sampai Januari: pilih tahun yang jatuh di dalam periodenya.
    for (const y of new Set([+tahun.from.slice(0, 4), +tahun.to.slice(0, 4)])) {
      const iso = sah(y, +m[2], +m[1]);
      if (iso && iso >= tahun.from && iso <= tahun.to) return iso;
    }
    return null;
  }
  return null;
}

/** "PERIODE : JANUARI 2027", "01/01/2027 - 31/01/2027", "01 Jan 2027 s/d 31 Jan 2027". */
export function periodeMutasi(teks: string): { from: string; to: string } | null {
  const potongan = teks.match(/\d{1,2}[-/ ](?:\d{1,2}|[A-Za-z]{3,9})[-/ ]\d{4}|\d{4}-\d{2}-\d{2}/g);
  if (potongan && potongan.length >= 2) {
    const a = tanggalMutasi(potongan[0]), b = tanggalMutasi(potongan[1]);
    if (a && b && a <= b) return { from: a, to: b };
  }
  const m = /\b([A-Za-z]{3,9})\s+(\d{4})\b/.exec(teks.replace(/periode|period|:/gi, ' '));
  const bulan = m && BULAN[m[1].toLowerCase()];
  if (m && bulan) return { from: `${m[2]}-${dua(bulan)}-01`, to: `${m[2]}-${dua(bulan)}-${dua(new Date(Date.UTC(+m[2], bulan, 0)).getUTCDate())}` };
  return null;
}

type Kolom = 'date' | 'desc' | 'ref' | 'debit' | 'credit' | 'amount' | 'marker' | 'balance';
const NAMA_KOLOM: Array<[Kolom, RegExp]> = [
  ['balance', /^(saldo|balance|ledger balance|saldo akhir|running balance)\b/i],
  ['debit', /^(debet|debit|db|withdrawal|uang keluar|keluar|mutasi debet|mutasi debit)\b/i],
  ['credit', /^(kredit|credit|cr|deposit|uang masuk|masuk|mutasi kredit)\b/i],
  ['marker', /^(d\/k|db\/cr|debit\/credit|tipe|type|jenis|dk)$/i],
  ['amount', /^(jumlah|mutasi|nominal|amount|nilai)\b/i],
  ['ref', /^(no\.? ?ref|ref|referensi|reference|no\.? ?referensi|journal)\b/i],
  ['date', /^(tanggal|tgl|date|posting date|transaction date|tgl trans|waktu)/i],
  ['desc', /^(keterangan|uraian|deskripsi|description|rincian|transaksi|remark|detail|berita)/i],
];
function kepalaKolom(baris: string[]): Map<Kolom, number> | null {
  const peta = new Map<Kolom, number>();
  baris.forEach((sel, i) => {
    const s = sel.trim();
    const k = NAMA_KOLOM.find(([, re]) => re.test(s))?.[0];
    if (k && !peta.has(k)) peta.set(k, i);
  });
  // "Debit" dan "Kredit" dalam satu sel berarti kolom penanda, bukan dua kolom.
  const nilai = peta.has('amount') || (peta.has('debit') && peta.has('credit'));
  return peta.has('date') && peta.has('desc') && nilai ? peta : null;
}

const PENANDA = /\s*\b(DB|DR|D|CR|K|C)\b\.?\s*$/i;
const keluar = (p: string) => /^(DB|DR|D|DEBET|DEBIT)/i.test(p.trim());
const bulatSen = (n: number) => Math.round(n * 100) / 100;

/** Tabel sel (dari CSV, atau PDF yang sudah disusun per kolom) menjadi mutasi yang terbukti seimbang. */
export function bacaMutasi(tabel: string[][], petunjuk: { format?: string } = {}): HasilMutasi {
  if (tabel.length > BATAS_BARIS * 3) throw new GalatMutasi('TERLALU_BANYAK');
  const isi = tabel.map((b) => b.slice(0, BATAS_KOLOM).map((s) => String(s ?? '').slice(0, BATAS_SEL * 4).replace(/\s+/g, ' ').trim().slice(0, BATAS_SEL))).filter((b) => b.some(Boolean));
  if (!isi.length) throw new GalatMutasi('KOSONG');

  let mulai = -1, kolom: Map<Kolom, number> | null = null;
  for (let i = 0; i < Math.min(isi.length, 120) && !kolom; i++) { kolom = kepalaKolom(isi[i]); if (kolom) mulai = i; }
  if (!kolom) throw new GalatMutasi('KOLOM_TIDAK_DIKENAL');

  const kepala = isi.slice(0, mulai).map((b) => b.join(' ').slice(0, BATAS_TEKS)), atas = kepala.join('\n').slice(0, BATAS_TEKS * 10);
  const bank = BANK.find(([, re]) => re.test(atas))?.[0] ?? null;
  const rek = /(?:no(?:mor)?\.?\s*rek(?:ening)?|account\s*(?:no|number)?|rekening)\s*\.?\s*:?\s*([\d][\d\s.-]{6,24}\d)/i.exec(atas)?.[1].replace(/\D/g, '') ?? null;
  const periode = periodeMutasi(kepala.find((s) => /periode|period/i.test(s)) ?? '') ?? periodeMutasi(atas);

  const sel = (b: string[], k: Kolom) => { const i = kolom!.get(k); return i === undefined ? '' : b[i] ?? ''; };
  const lines: BarisMutasi[] = [];
  let opening: number | null = null, closing: number | null = null, selesai = false;
  for (let i = mulai + 1; i < isi.length; i++) {
    const b = isi[i], teks = b.join(' ').slice(0, BATAS_TEKS).trim();
    if (kepalaKolom(b)) continue; // kepala tabel berulang di tiap halaman PDF
    const ringkas = /^(saldo awal|opening balance|saldo akhir|closing balance|ending balance)\b/i.exec(teks) ?? /^(saldo awal|opening balance|saldo akhir|closing balance|ending balance)\b/i.exec(sel(b, 'desc'));
    if (ringkas) {
      const angka = b.map(angkaUang).filter((x): x is number => x !== null).pop() ?? angkaUang((/:\s*([\d.,]+)/.exec(teks) ?? [])[1] ?? '');
      if (angka !== null && angka !== undefined) { if (/awal|opening/i.test(ringkas[1])) opening ??= angka; else { closing = angka; selesai = true; } }
      continue;
    }
    if (/^(mutasi (cr|db)|total|jumlah mutasi|bersambung|halaman|page \d)/i.test(teks)) continue;
    let date: string | null;
    try { date = tanggalMutasi(sel(b, 'date'), periode); } catch (e) { if (e instanceof GalatMutasi) e.baris = i + 1; throw e; }
    if (!date) {
      // Baris sambungan keterangan. Baris bernilai tanpa tanggal berarti salah baca.
      const adaNilai = (['amount', 'debit', 'credit'] as Kolom[]).some((k) => { const n = angkaUang(sel(b, k).replace(PENANDA, '')); return n !== null && n !== 0; });
      if (adaNilai && !selesai) throw new GalatMutasi('TANGGAL_TIDAK_TERBACA', i + 1);
      if (lines.length && !selesai) { const s = sel(b, 'desc') || teks; if (s) lines[lines.length - 1].desc = `${lines[lines.length - 1].desc} ${s}`.slice(0, 500); }
      continue;
    }
    const balance = sel(b, 'balance') ? angkaUang(sel(b, 'balance').replace(PENANDA, (m) => (keluar(m) ? '-' : ''))) : null;
    let amount: number | null = null;
    if (kolom.has('debit') && kolom.has('credit')) {
      const d = angkaUang(sel(b, 'debit')) ?? 0, c = angkaUang(sel(b, 'credit')) ?? 0;
      if (d && c) throw new GalatMutasi('ANGKA_TIDAK_TERBACA', i + 1);
      amount = Math.abs(c) - Math.abs(d);
    } else {
      const mentah = sel(b, 'amount');
      const tanda = PENANDA.exec(mentah)?.[1] ?? sel(b, 'marker');
      const n = angkaUang(mentah.replace(PENANDA, ''));
      if (n === null) throw new GalatMutasi('ANGKA_TIDAK_TERBACA', i + 1);
      if (tanda) amount = keluar(tanda) ? -Math.abs(n) : Math.abs(n);
      else if (n < 0 || /^\s*\+/.test(mentah)) amount = n;
      else {
        // Tanpa tanda: BCA PDF hanya menulis "DB" untuk uang keluar. Selain itu saldo berjalan yang memutuskan.
        const lalu: number | null = lines.length ? lines[lines.length - 1].balance : opening;
        amount = balance !== null && lalu !== null && bulatSen(lalu - n) === balance ? -n : n;
      }
    }
    if (!amount) continue;
    if (lines.length >= BATAS_BARIS) throw new GalatMutasi('TERLALU_BANYAK');
    lines.push({ date, desc: (sel(b, 'desc') || 'Tanpa keterangan').slice(0, 500), ...(sel(b, 'ref') ? { ref: sel(b, 'ref').slice(0, 120) } : {}), amount: bulatSen(amount), balance: balance === null ? null : bulatSen(balance) });
  }
  if (!lines.length && (opening === null || closing === null)) throw new GalatMutasi('KOSONG');

  // Beberapa unduhan menulis yang terbaru di atas.
  const turun = lines.length > 1 && (lines[0].date > lines[lines.length - 1].date || (lines[0].date === lines[lines.length - 1].date && rantaiPutus(lines) !== null && rantaiPutus([...lines].reverse()) === null));
  if (turun) lines.reverse();
  for (let i = 1; i < lines.length; i++) if (lines[i].date < lines[i - 1].date) throw new GalatMutasi('TANGGAL_TIDAK_TERBACA', i + 1);

  const pertama = lines[0], terakhir = lines[lines.length - 1];
  if (opening === null && pertama?.balance != null) opening = bulatSen(pertama.balance - pertama.amount);
  if (opening === null) throw new GalatMutasi('SALDO_TIDAK_ADA');
  const hitung = bulatSen(lines.reduce((n, l) => n + l.amount, opening));
  if (closing === null) { if (terakhir?.balance == null) throw new GalatMutasi('SALDO_TIDAK_ADA'); closing = terakhir.balance; }
  const putus = rantaiPutus(lines, opening);
  if (putus !== null) throw new GalatMutasi('TIDAK_SEIMBANG', putus + 1);
  if (hitung !== bulatSen(closing)) throw new GalatMutasi('TIDAK_SEIMBANG');

  return {
    bank, format: petunjuk.format ?? `${bank ?? 'UMUM'}_CSV`, accountDigits: rek,
    from: periode && periode.from <= (pertama?.date ?? periode.from) ? periode.from : pertama!.date,
    to: periode && periode.to >= (terakhir?.date ?? periode.to) ? periode.to : terakhir!.date,
    opening: bulatSen(opening), closing: bulatSen(closing), lines,
    rentangTertulis: !!periode && periode.from <= (pertama?.date ?? periode.from) && periode.to >= (terakhir?.date ?? periode.to),
  };
}

/** Nomor baris pertama yang saldo berjalannya tidak cocok, atau null. */
function rantaiPutus(lines: BarisMutasi[], opening?: number): number | null {
  let jalan: number | null = opening ?? null;
  for (let i = 0; i < lines.length; i++) {
    const { amount, balance } = lines[i];
    if (jalan !== null) jalan = bulatSen(jalan + amount);
    if (balance !== null) { if (jalan !== null && jalan !== balance) return i; jalan = balance; }
  }
  return null;
}

/** CSV dengan kutip, pemisah koma, titik koma, atau tab. */
export function bacaCsv(teks: string): string[][] {
  const t = teks.replace(/^\uFEFF/, '');
  const contoh = t.split(/\r?\n/).slice(0, 30).join('\n');
  const pemisah = [';', '\t', ',', '|'].map((p) => [p, contoh.split(p).length] as const).sort((a, b) => b[1] - a[1])[0][0];
  const hasil: string[][] = [];
  let baris: string[] = [], sel = '', kutip = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (kutip) { if (c === '"') { if (t[i + 1] === '"') { sel += '"'; i++; } else kutip = false; } else sel += c; }
    else if (c === '"') kutip = true;
    else if (c === pemisah) { baris.push(sel); sel = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && t[i + 1] === '\n') i++; baris.push(sel); hasil.push(baris); baris = []; sel = ''; if (hasil.length > BATAS_BARIS * 3) throw new GalatMutasi('TERLALU_BANYAK'); }
    else sel += c;
  }
  if (sel || baris.length) { baris.push(sel); hasil.push(baris); }
  return hasil;
}

export interface KataPdf { hal: number; x: number; y: number; w: number; teks: string }
const UANG = /^\(?[+-]?\d{1,3}(?:[.,]\d{3})*[.,]\d{2}\)?(?:[+-])?$/;
/**
 * Kata berposisi dari PDF menjadi tabel sel. Kolom angka dikenali dari letak
 * tajuknya; sisanya keterangan. Isi PDF hanya dibaca sebagai teks.
 */
export function tabelDariPdf(kata: KataPdf[]): string[][] {
  const urut = [...kata].filter((k) => k.teks.trim()).sort((a, b) => a.hal - b.hal || a.y - b.y || a.x - b.x);
  const barisKata: KataPdf[][] = [];
  for (const k of urut) {
    const akhir = barisKata[barisKata.length - 1];
    if (akhir && akhir[0].hal === k.hal && Math.abs(akhir[0].y - k.y) <= 3) akhir.push(k); else barisKata.push([k]);
  }
  barisKata.forEach((b) => b.sort((a, z) => a.x - z.x));
  const hasil: string[][] = [];
  let tajuk: Array<{ kolom: Kolom; x: number; kanan: number }> | null = null;
  for (const b of barisKata) {
    // Kata yang berdempetan disatukan dulu, supaya "SALDO AWAL" atau "1.000,00 DB" tidak terpecah.
    const sel: Array<{ x: number; kanan: number; teks: string }> = [];
    for (const k of b) {
      const l = sel[sel.length - 1];
      if (l && k.x - l.kanan < 5 && !(UANG.test(k.teks.trim()) || UANG.test(l.teks))) { l.teks += `${k.x - l.kanan > 0.8 ? ' ' : ''}${k.teks.trim()}`; l.kanan = k.x + k.w; }
      else sel.push({ x: k.x, kanan: k.x + k.w, teks: k.teks.trim() });
    }
    const kep = kepalaKolom(sel.map((s) => s.teks));
    if (kep) {
      tajuk = [...kep].map(([kolom, i]) => ({ kolom, x: sel[i].x, kanan: sel[i].kanan }));
      hasil.push(['Tanggal', 'Keterangan', 'Debet', 'Kredit', 'Mutasi', 'Saldo'].filter((_, i) => i < 2 || i === 5 || (kep.has('debit') && kep.has('credit') ? i === 2 || i === 3 : i === 4)));
      continue;
    }
    if (!tajuk) { hasil.push([sel.map((s) => s.teks).join(' ')]); continue; }
    const dua2 = tajuk.some((t) => t.kolom === 'debit') && tajuk.some((t) => t.kolom === 'credit');
    const uang = tajuk.filter((t) => ['debit', 'credit', 'amount', 'balance'].includes(t.kolom));
    const isi: Record<string, string> = {};
    const tgl = tajuk.find((t) => t.kolom === 'date')!;
    sel.forEach((s) => {
      if (UANG.test(s.teks)) {
        const dekat = [...uang].sort((a, z) => Math.min(Math.abs(a.kanan - s.kanan), Math.abs((a.x + a.kanan) / 2 - (s.x + s.kanan) / 2)) - Math.min(Math.abs(z.kanan - s.kanan), Math.abs((z.x + z.kanan) / 2 - (s.x + s.kanan) / 2)))[0];
        isi[dekat.kolom] = isi[dekat.kolom] ? `${isi[dekat.kolom]} ${s.teks}` : s.teks;
      } else if (/^(DB|CR|DR|D|K)$/i.test(s.teks) && isi.amount && !isi.balance) isi.amount += ` ${s.teks}`;
      else if (/^(DB|CR|DR|D|K)$/i.test(s.teks) && isi.balance) isi.balance += ` ${s.teks}`;
      else if (!isi.date && !isi.desc && Math.abs(s.x - tgl.x) < 40 && /^\d/.test(s.teks)) {
        // Tanggal dan keterangan kadang menyatu dalam satu kata.
        const m = /^(\d{1,2}[/-](?:\d{1,2}|[A-Za-z]{3})(?:[/-]\d{2,4})?|\d{1,2} [A-Za-z]{3,9} \d{4}|\d{4}-\d{2}-\d{2})\s*(.*)$/.exec(s.teks);
        if (m) { isi.date = m[1]; if (m[2]) isi.desc = m[2]; } else isi.desc = s.teks;
      } else isi.desc = isi.desc ? `${isi.desc} ${s.teks}` : s.teks;
    });
    hasil.push(dua2 ? [isi.date ?? '', isi.desc ?? '', isi.debit ?? '', isi.credit ?? '', isi.balance ?? ''] : [isi.date ?? '', isi.desc ?? '', isi.amount ?? '', isi.balance ?? '']);
  }
  return hasil;
}

/** Kalimat untuk orang. Dipakai layar dan server supaya sama. */
export const KALIMAT_MUTASI: Record<KodeMutasi, string> = {
  KOSONG: 'Tidak ada transaksi yang terbaca di berkas ini.',
  KOLOM_TIDAK_DIKENAL: 'Kolom tanggal, keterangan, dan nilainya tidak ditemukan. Pastikan ini mutasi rekening, bukan tangkapan layar.',
  TANGGAL_TIDAK_TERBACA: 'Ada tanggal yang tidak terbaca, jadi berkas ini tidak disimpan.',
  ANGKA_TIDAK_TERBACA: 'Ada nilai yang tidak terbaca, jadi berkas ini tidak disimpan.',
  TAHUN_TIDAK_ADA: 'Tahun mutasinya tidak tertulis di berkas ini.',
  SALDO_TIDAK_ADA: 'Saldo awal atau saldo akhirnya tidak ditemukan, jadi isinya tidak bisa dipastikan.',
  TIDAK_SEIMBANG: 'Saldo awal ditambah semua transaksi tidak sama dengan saldo akhir, jadi berkas ini tidak disimpan.',
  TERLALU_BANYAK: 'Berkas ini terlalu panjang. Unggah per bulan.',
};

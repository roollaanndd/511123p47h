// Menyusun laba rugi, neraca, dan arus kas dari saldo akun. Murni fungsi supaya
// layar, Excel, dan PDF selalu memakai angka yang sama.
import type { ArusKas, Bagian, SaldoAkun } from './tipe';

export interface BarisLaporan { kode?: string; nama: string; nilai: number; lalu?: number }
export interface BagianLaporan { judul: string; baris: BarisLaporan[]; jumlah: number; jumlahLalu?: number }

const sen = (n: number) => Math.round(n * 100) / 100;
/** Gerakan dalam periode, dilihat dari sisi wajarnya: pendapatan plus bila kredit, beban plus bila debit. */
const gerak = (a: SaldoAkun) => sen(a.kind === 'PENDAPATAN' ? a.credit - a.debit : a.debit - a.credit);
const akhir = (a: SaldoAkun) => { const n = a.opening + a.debit - a.credit; return sen(a.kind === 'ASET' || a.kind === 'BEBAN' ? n : -n); };

function bagian(judul: string, akun: SaldoAkun[], pilih: Bagian[], nilai: (a: SaldoAkun) => number, lalu?: SaldoAkun[]): BagianLaporan {
  const peta = new Map((lalu ?? []).map((a) => [a.code, a]));
  const baris = akun.filter((a) => pilih.includes(a.section)).map((a) => ({ kode: a.code, nama: a.name, nilai: nilai(a), ...(lalu ? { lalu: peta.has(a.code) ? nilai(peta.get(a.code)!) : 0 } : {}) }))
    .filter((b) => b.nilai !== 0 || (b.lalu ?? 0) !== 0);
  return { judul, baris, jumlah: sen(baris.reduce((n, b) => n + b.nilai, 0)), ...(lalu ? { jumlahLalu: sen(baris.reduce((n, b) => n + (b.lalu ?? 0), 0)) } : {}) };
}

export interface LabaRugi { pendapatan: BagianLaporan; langsung: BagianLaporan; kotor: number; kotorLalu?: number; operasional: BagianLaporan; usaha: number; usahaLalu?: number; lain: BagianLaporan; bebanLain: BagianLaporan; pajak: BagianLaporan; bersih: number; bersihLalu?: number }
export function labaRugi(kini: SaldoAkun[], lalu?: SaldoAkun[]): LabaRugi {
  const b = (j: string, s: Bagian[]) => bagian(j, kini, s, gerak, lalu);
  const pendapatan = b('Pendapatan usaha', ['PENDAPATAN_USAHA']), langsung = b('Beban langsung', ['BEBAN_LANGSUNG']), operasional = b('Beban operasional', ['BEBAN_OPERASIONAL']);
  const lain = b('Pendapatan lain', ['PENDAPATAN_LAIN']), bebanLain = b('Beban lain', ['BEBAN_LAIN']), pajak = b('Pajak penghasilan', ['PAJAK']);
  const hitung = (k: 'jumlah' | 'jumlahLalu') => {
    const n = (x: BagianLaporan) => x[k] ?? 0;
    const kotor = sen(n(pendapatan) - n(langsung)), usaha = sen(kotor - n(operasional));
    return { kotor, usaha, bersih: sen(usaha + n(lain) - n(bebanLain) - n(pajak)) };
  };
  const a = hitung('jumlah'), z = lalu ? hitung('jumlahLalu') : null;
  return { pendapatan, langsung, operasional, lain, bebanLain, pajak, ...a, ...(z ? { kotorLalu: z.kotor, usahaLalu: z.usaha, bersihLalu: z.bersih } : {}) };
}

interface JumlahNeraca { totalAset: number; totalKewajiban: number; totalEkuitas: number }
export interface Neraca extends JumlahNeraca { aset: BagianLaporan[]; kewajiban: BagianLaporan[]; ekuitas: BagianLaporan; seimbang: boolean; lalu?: JumlahNeraca }
/**
 * `akun` harus dari 1 Januari tahun itu sampai tanggal neraca: saldo awalnya
 * berisi laba tahun-tahun lalu, gerakannya laba tahun berjalan. Jadi tidak
 * perlu jurnal penutup tahunan, dan neraca selalu ikut jurnal terakhir.
 * `dulu`: hal yang sama untuk tanggal pembandingnya.
 */
export function neraca(akun: SaldoAkun[], dulu?: SaldoAkun[]): Neraca {
  const b = (judul: string, pilih: Bagian[]) => bagian(judul, akun, pilih, akhir, dulu);
  const aset = [b('Kas dan uang dalam perjalanan', ['KAS']), b('Piutang', ['PIUTANG']), b('Aset lancar lain', ['ASET_LAIN']), b('Aset tetap', ['ASET_TETAP'])].filter((x) => x.baris.length);
  const kewajiban = [b('Uang titipan nasabah dan asuransi', ['TITIPAN']), b('Utang ke mitra', ['UTANG_MITRA']), b('Utang pajak', ['UTANG_PAJAK']), b('Utang lain', ['UTANG_LAIN']), b('Pinjaman', ['UTANG_PANJANG'])].filter((x) => x.baris.length);
  const ekuitas = b('Modal dan laba', ['EKUITAS']);
  const laba = (l?: SaldoAkun[]) => { const x = (l ?? []).filter((a) => a.kind === 'PENDAPATAN' || a.kind === 'BEBAN'); return { lama: sen(-x.reduce((n, a) => n + a.opening, 0)), jalan: sen(x.reduce((n, a) => n + a.credit - a.debit, 0)) }; };
  const kini = laba(akun), lalu = laba(dulu);
  const tambah = (nama: string, nilai: number, sebelum: number) => { if (nilai || (dulu && sebelum)) ekuitas.baris.push({ nama, nilai, ...(dulu ? { lalu: sebelum } : {}) }); };
  tambah('Laba tahun-tahun lalu', kini.lama, lalu.lama); tambah('Laba tahun berjalan', kini.jalan, lalu.jalan);
  ekuitas.jumlah = sen(ekuitas.jumlah + kini.lama + kini.jalan);
  if (dulu) ekuitas.jumlahLalu = sen((ekuitas.jumlahLalu ?? 0) + lalu.lama + lalu.jalan);
  const jml = (l: BagianLaporan[], k: 'jumlah' | 'jumlahLalu') => sen(l.reduce((n, x) => n + (x[k] ?? 0), 0));
  const totalAset = jml(aset, 'jumlah'), totalKewajiban = jml(kewajiban, 'jumlah');
  return { aset, kewajiban, ekuitas, totalAset, totalKewajiban, totalEkuitas: ekuitas.jumlah, seimbang: totalAset === sen(totalKewajiban + ekuitas.jumlah), ...(dulu ? { lalu: { totalAset: jml(aset, 'jumlahLalu'), totalKewajiban: jml(kewajiban, 'jumlahLalu'), totalEkuitas: ekuitas.jumlahLalu ?? 0 } } : {}) };
}

export interface LaporanKas { titipan: BagianLaporan; operasi: BagianLaporan; investasi: BagianLaporan; pendanaan: BagianLaporan; awal: number; akhir: number; cocok: boolean }
export function laporanKas(k: ArusKas): LaporanKas {
  const b = (judul: string, pilih: (s: Bagian) => boolean): BagianLaporan => {
    const baris = k.rows.filter((r) => pilih(r.section)).flatMap((r) => [...(r.in ? [{ kode: r.code, nama: `${r.name}, masuk`, nilai: sen(r.in) }] : []), ...(r.out ? [{ kode: r.code, nama: `${r.name}, keluar`, nilai: sen(-r.out) }] : [])]);
    return { judul, baris, jumlah: sen(baris.reduce((n, x) => n + x.nilai, 0)) };
  };
  const titipan = b('Uang titipan', (s) => s === 'TITIPAN'), investasi = b('Investasi', (s) => s === 'ASET_TETAP'), pendanaan = b('Pendanaan', (s) => s === 'EKUITAS' || s === 'UTANG_PANJANG');
  const operasi = b('Usaha sendiri', (s) => !['TITIPAN', 'ASET_TETAP', 'EKUITAS', 'UTANG_PANJANG'].includes(s));
  return { titipan, operasi, investasi, pendanaan, awal: k.opening, akhir: k.closing, cocok: sen(k.opening + titipan.jumlah + operasi.jumlah + investasi.jumlah + pendanaan.jumlah) === sen(k.closing) };
}

export interface BarisNeracaSaldo { kode: string; nama: string; debit: number; kredit: number }
export function neracaSaldo(akun: SaldoAkun[]): { baris: BarisNeracaSaldo[]; debit: number; kredit: number; seimbang: boolean } {
  const baris = akun.map((a) => { const n = sen(a.opening + a.debit - a.credit); return { kode: a.code, nama: a.name, debit: n > 0 ? n : 0, kredit: n < 0 ? -n : 0 }; }).filter((b) => b.debit || b.kredit);
  const debit = sen(baris.reduce((n, b) => n + b.debit, 0)), kredit = sen(baris.reduce((n, b) => n + b.kredit, 0));
  return { baris, debit, kredit, seimbang: debit === kredit };
}

export interface KelompokUmur { insurer_id: string; nama: string; total: number; telat: number; order: number; ember: [number, number, number, number] }
/** Umur per asuransi: 0 sampai 7 hari, 8 sampai 30, 31 sampai 60, lebih dari 60. */
export function umurPerAsuransi(list: Array<{ insurer_id: string; insurer_name: string | null; amount: number; days: number; overdue: boolean }>): KelompokUmur[] {
  const peta = new Map<string, KelompokUmur>();
  for (const u of list) {
    const k = peta.get(u.insurer_id) ?? { insurer_id: u.insurer_id, nama: u.insurer_name ?? 'Tanpa nama', total: 0, telat: 0, order: 0, ember: [0, 0, 0, 0] as [number, number, number, number] };
    k.total = sen(k.total + u.amount); k.order += 1; if (u.overdue) k.telat = sen(k.telat + u.amount);
    const i = u.days <= 7 ? 0 : u.days <= 30 ? 1 : u.days <= 60 ? 2 : 3;
    k.ember[i] = sen(k.ember[i] + u.amount); peta.set(u.insurer_id, k);
  }
  return [...peta.values()].sort((a, b) => b.telat - a.telat || b.total - a.total);
}

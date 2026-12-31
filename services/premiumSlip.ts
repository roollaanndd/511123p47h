// Lembar rincian premi (v2.112.0): satu bentuk data untuk layar dan gambarnya.
//
// Kalkulator, penawaran, dan order memanggil buildPremiumSlip dengan baris yang
// sudah dihitung buildPremiumLines. Layar (components/shared/premium) dan gambar
// unduhan (premiumSlipImage.ts) menulis teks yang sama dari sini, jadi angkanya
// tidak bisa berbeda. Tidak ada hitungan premi di berkas ini.
//
// Lembar ini bisa dikirim ke nasabah. Karena itu tidak ada komisi, koin, nama,
// nomor HP, KTP, NPWP, atau nomor polisi di dalamnya.
import { resolveOfficialInsurerLogo } from './insurerLogoPresets';
import type { PremiumLine, PremiumLineGroup } from './premiumLines';

export type SlipLang = 'id' | 'en';

export interface SlipInsurer { name: string; logoUrl: string | null }

export interface PremiumSlipRow {
  key: string;
  label: string;
  /** Dasar hitungan singkat, misalnya "0,15%" atau "4 kursi". */
  basis?: string;
  amount: number;
  /** Teks nominalnya; "Termasuk" bila tanpa biaya tambahan. */
  value: string;
  group: PremiumLineGroup;
}

export interface PremiumSlip {
  /** null = asuransinya belum dipilih (kalkulator tarif OJK). */
  insurer: SlipInsurer | null;
  title: string;
  date: string;
  subject: string;
  facts: string[];
  rows: PremiumSlipRow[];
  total: number;
  totalLabel: string;
  totalValue: string;
  notes: string[];
  madeWith: string;
}

export interface PremiumSlipInput {
  insurer?: { name?: string | null; code?: string | null; logoUrl?: string | null } | null;
  /** Kendaraan yang dihitung, tanpa nomor polisi. */
  vehicle: string;
  coverage: string;
  sumInsured?: number;
  termYears?: number;
  /** Wilayah tarif OJK (1 sampai 3). */
  zone?: number | string | null;
  /** Periode polis untuk order, sudah berbentuk teks. */
  period?: string;
  /** Nomor order bila sudah ada. */
  reference?: string | null;
  lines: ReadonlyArray<Pick<PremiumLine, 'key' | 'label' | 'note' | 'amount' | 'group'>>;
  total: number;
  /** 'order' = angka order yang tersimpan, 'estimate' = perkiraan. */
  kind?: 'estimate' | 'order';
  date?: Date;
  lang?: SlipLang;
}

const LABELS: Record<string, readonly [string, string]> = {
  base: ['Premi dasar', 'Base premium'],
  loading: ['Tambahan usia mobil', 'Vehicle age loading'],
  authorized: ['Bengkel resmi', 'Authorized workshop'],
  flood: ['Banjir dan angin topan', 'Flood and windstorm'],
  earthquake: ['Gempa bumi dan tsunami', 'Earthquake and tsunami'],
  riot: ['Huru-hara dan kerusuhan', 'Strike, riot, civil commotion'],
  terrorism: ['Terorisme dan sabotase', 'Terrorism and sabotage'],
  tpl: ['Tanggung jawab pihak ketiga', 'Third party liability'],
  paDriver: ['Kecelakaan diri pengemudi', 'Driver personal accident'],
  paPassenger: ['Kecelakaan diri penumpang', 'Passenger personal accident'],
  admin: ['Biaya polis', 'Policy fee'],
  stamp: ['Bea materai', 'Stamp duty'],
  application: ['Biaya layanan aplikasi', 'App service fee'],
  delivery: ['Ongkos kirim polis cetak', 'Printed policy delivery'],
  discount: ['Diskon', 'Discount'],
  rounding: ['Pembulatan', 'Rounding'],
};

const NBSP = '\u00a0';
export const slipRupiah = (n: number): string => {
  const text = `Rp${NBSP}${Math.abs(Math.round(n)).toLocaleString('id-ID')}`;
  return n < 0 ? `−${text}` : text;
};

const shortRupiah = (raw: string, lang: SlipLang): string => {
  const value = Number(raw.replace(/\D/g, ''));
  return value >= 1_000_000 && value % 1_000_000 === 0
    ? `Rp${NBSP}${(value / 1_000_000).toLocaleString('id-ID')} ${lang === 'en' ? 'million' : 'juta'}`
    : slipRupiah(value);
};

/**
 * Dasar hitungan yang ringkas, dibaca dari catatan baris. Dipakai juga untuk
 * hitungan lama yang tersimpan. Catatan yang tidak dikenal tidak ditulis:
 * catatan diskon, misalnya, menyebut komisi mitra.
 */
export function slipBasis(line: Pick<PremiumLine, 'key' | 'note' | 'amount'>, zone?: number | string | null, lang: SlipLang = 'id'): string | undefined {
  const note = line.note ?? '';
  const en = lang === 'en';
  const rate = /^(?:Tarif OJK )?(\d[\d.,]*%)/.exec(note)?.[1];
  const years = /jumlah (\d+) tahun/.exec(note)?.[1];
  const parts: string[] = [];
  if (line.key === 'base') {
    if (rate) parts.push(rate);
    if (rate && zone) parts.push(`${en ? 'region' : 'wilayah'} ${zone}`);
  } else if (line.key === 'loading') {
    if (rate) parts.push(en ? `${rate} of base` : `${rate} premi dasar`);
  } else if (line.key === 'tpl') {
    const limit = /Rp[\s\u00a0]?([\d.]+)/.exec(note)?.[1];
    if (limit) parts.push(`${en ? 'up to' : 'batas'} ${shortRupiah(limit, lang)}`);
  } else if (line.key === 'paPassenger') {
    const seats = /^(\d+) kursi/.exec(note)?.[1];
    if (seats) parts.push(`${seats} ${en ? 'seats' : 'kursi'}`);
  } else if (rate && line.amount !== 0) {
    parts.push(rate);
  }
  if (years && Number(years) > 1) parts.push(`${years} ${en ? 'years' : 'tahun'}`);
  return parts.length ? parts.join(', ') : undefined;
}

export function slipDate(date: Date, lang: SlipLang = 'id'): string {
  return date.toLocaleDateString(lang === 'en' ? 'en-GB' : 'id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
}

export function buildPremiumSlip(input: PremiumSlipInput): PremiumSlip {
  const lang = input.lang ?? 'id';
  const en = lang === 'en';
  const at = en ? 1 : 0;
  const order = input.kind === 'order';
  const name = input.insurer?.name?.trim() || '';
  const total = Math.round(input.total);

  const rows: PremiumSlipRow[] = input.lines.map(line => ({
    key: line.key,
    label: LABELS[line.key]?.[at] ?? line.label,
    basis: slipBasis(line, input.zone, lang),
    amount: line.amount,
    value: line.amount === 0 ? (en ? 'Included' : 'Termasuk') : slipRupiah(line.amount),
    group: line.group,
  }));
  // Setiap rupiah punya barisnya: kalau jumlah baris berbeda dari total yang
  // ditagih, selisihnya ditulis, tidak disembunyikan.
  const gap = total - rows.reduce((sum, row) => sum + row.amount, 0);
  if (gap !== 0) {
    rows.push({
      key: 'rounding',
      label: Math.abs(gap) <= 10 ? LABELS.rounding[at] : (en ? 'System adjustment' : 'Penyesuaian hitungan'),
      amount: gap,
      value: slipRupiah(gap),
      group: 'fee',
    });
  }

  const years = Math.max(1, Math.round(input.termYears ?? 1));
  const facts = [
    [input.coverage, `${years} ${en ? (years > 1 ? 'years' : 'year') : 'tahun'}`].filter(Boolean).join(' · '),
    input.sumInsured && input.sumInsured > 0 ? `${en ? 'Sum insured' : 'Harga pertanggungan'} ${slipRupiah(input.sumInsured)}` : '',
    input.period ?? '',
    input.reference ? `${en ? 'Order' : 'No. order'} ${input.reference}` : '',
  ].filter(Boolean);

  const usesRates = rows.some(row => row.group === 'extension' && /%/.test(row.basis ?? '')) || rows.some(row => row.key === 'base' && row.basis);
  const notes = [
    usesRates ? (en ? 'Percentages are of the sum insured.' : 'Persen dihitung dari harga pertanggungan.') : '',
    order
      ? (en ? `Figures from this order. The policy is issued by ${name || 'the insurer'}.` : `Angka dari order ini. Polis diterbitkan ${name || 'perusahaan asuransi'}.`)
      : name
        ? (en ? `Estimate. ${name} sets the final premium when the policy is issued.` : `Perkiraan. Premi akhir ditetapkan ${name} saat polis terbit.`)
        : (en ? 'Estimate from OJK rates. The insurer you choose sets the final premium.' : 'Perkiraan dari tarif OJK. Premi akhir ditetapkan perusahaan asuransi yang dipilih.'),
  ].filter(Boolean);

  return {
    insurer: name
      ? { name, logoUrl: input.insurer?.logoUrl?.trim() || resolveOfficialInsurerLogo(input.insurer?.code, name)?.path || null }
      : null,
    title: en ? 'Premium breakdown' : 'Rincian premi',
    date: slipDate(input.date ?? new Date(), lang),
    subject: input.vehicle.replace(/\s+/g, ' ').trim(),
    facts,
    rows,
    total,
    totalLabel: en ? 'Total to pay' : 'Total bayar',
    totalValue: slipRupiah(total),
    notes,
    madeWith: en ? 'Calculated on SurePath' : 'Dihitung di SurePath',
  };
}

/** Huruf pengganti bila asuransi belum punya logo: "Asuransi Maju Jaya" jadi "MJ". */
export function insurerInitials(name: string): string {
  const words = name.split(/[^\p{L}\p{N}]+/u).filter(w => w && !/^(pt|tbk|asuransi|insurance|indonesia)$/i.test(w));
  const picked = (words.length ? words : name.split(/\s+/)).filter(Boolean);
  return (picked.length > 1 ? picked[0][0] + picked[1][0] : (picked[0] ?? 'A').slice(0, 2)).toUpperCase();
}

/** Nama berkas tanpa data nasabah: asuransi dan kendaraannya saja. */
export function slipFileName(slip: PremiumSlip): string {
  const slug = [slip.insurer?.name, slip.subject].filter(Boolean).join(' ')
    .normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/[\s_]+/g, '-').slice(0, 60).replace(/-+$/, '');
  return `Rincian-premi${slug ? `-${slug}` : ''}.png`;
}

export const slipShareText = (slip: PremiumSlip): string =>
  [slip.title, slip.subject, slip.insurer?.name].filter(Boolean).join(', ') + `. ${slip.totalLabel} ${slip.totalValue}.`;

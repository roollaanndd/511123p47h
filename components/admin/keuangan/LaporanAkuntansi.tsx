// Laba rugi, neraca, arus kas, buku besar, dan neraca saldo. Layar, Excel, dan
// PDF memakai susunan yang sama dari services/akuntansi/laporan.ts.
import React, { useMemo, useState } from 'react';
import { AlertTriangle, FileDown, FileSpreadsheet } from 'lucide-react';
import { catatUnduhan, mintaArusKas, mintaBukuBesar, mintaPer, mintaSaldo, mintaUmur } from '../../../services/akuntansi/api';
import type { SaldoAkun, Umur } from '../../../services/akuntansi/tipe';
import { labaRugi, laporanKas, neraca, neracaSaldo, umurPerAsuransi, type BagianLaporan } from '../../../services/akuntansi/laporan';
import { hariIniWib, namaTanggal, sejakAwalTahun, tanggalPendek } from '../../../services/akuntansi/periode';
import type { IsiLaporan } from '../../../services/akuntansi/ekspor';
import { BatangNama } from '../../shared/meja/Halaman';
import { Tombol } from '../../shared/meja/Meja';
import { BelumAda, PilihPeriode, useMuat, usePeriode, useTindakan, useUang } from './bersama';

type Jenis = 'laba' | 'neraca' | 'kas' | 'besar' | 'saldo' | 'per' | 'umur';
const JENIS: Array<[Jenis, string]> = [['laba', 'Laba rugi'], ['neraca', 'Neraca'], ['kas', 'Arus kas'], ['per', 'Per asuransi'], ['umur', 'Umur utang dan piutang'], ['besar', 'Buku besar'], ['saldo', 'Neraca saldo']];

type BarisTabel = { jenis: 'judul' | 'isi' | 'jumlah' | 'akhir'; nama: string; nilai?: number; lalu?: number; kode?: string };
const susun = (b: BagianLaporan, jumlah = `Jumlah ${b.judul.toLowerCase()}`): BarisTabel[] => (b.baris.length ? [{ jenis: 'judul', nama: b.judul }, ...b.baris.map((x): BarisTabel => ({ jenis: 'isi', nama: x.nama, nilai: x.nilai, lalu: x.lalu, kode: x.kode })), { jenis: 'jumlah', nama: jumlah, nilai: b.jumlah, lalu: b.jumlahLalu }] : []);

const Tabel: React.FC<{ baris: BarisTabel[]; kini: string; lalu?: string; onAkun?: (kode: string) => void }> = ({ baris, kini, lalu, onAkun }) => {
  const uang = useUang();
  const sel = (n: number | undefined, l?: boolean) => <td data-uang="" data-lalu={l ? '' : undefined} data-lebar={l ? '' : undefined} data-minus={!l && n !== undefined && n < 0 ? '' : undefined}>{n === undefined ? '' : uang.penuh(n)}</td>;
  return (
    <div className="ku-tabel-w"><table className="ku-tabel">
      <thead><tr><th scope="col">Akun</th><th scope="col" data-uang="">{kini}</th>{lalu && <th scope="col" data-uang="" data-lebar="">{lalu}</th>}</tr></thead>
      <tbody>{baris.map((b, i) => (
        <tr key={i} data-judul={b.jenis === 'judul' ? '' : undefined} data-isi={b.jenis === 'isi' ? '' : undefined} data-jumlah={b.jenis === 'jumlah' ? '' : undefined} data-akhir={b.jenis === 'akhir' ? '' : undefined}>
          <th scope="row">{b.kode && onAkun ? <button type="button" className="ku-akun" onClick={() => onAkun(b.kode!)}>{b.nama}</button> : b.nama}</th>{sel(b.nilai)}{lalu && sel(b.lalu, true)}
        </tr>
      ))}</tbody>
    </table></div>
  );
};

/** Isi yang sama untuk layar dan unduhan. */
export function barisLaba(kini: SaldoAkun[], dulu: SaldoAkun[]): BarisTabel[] {
  const l = labaRugi(kini, dulu);
  return [
    ...susun(l.pendapatan), ...susun(l.langsung), { jenis: 'akhir', nama: 'Laba kotor', nilai: l.kotor, lalu: l.kotorLalu }, ...susun(l.operasional), { jenis: 'jumlah', nama: 'Laba usaha', nilai: l.usaha, lalu: l.usahaLalu },
    ...susun(l.lain), ...susun(l.bebanLain), ...susun(l.pajak), { jenis: 'akhir', nama: l.bersih < 0 ? 'Rugi bersih' : 'Laba bersih', nilai: l.bersih, lalu: l.bersihLalu },
  ];
}
export function barisNeraca(akun: SaldoAkun[], dulu?: SaldoAkun[]): { baris: BarisTabel[]; seimbang: boolean } {
  const n = neraca(akun, dulu);
  return { seimbang: n.seimbang, baris: [...n.aset.flatMap((b) => susun(b)), { jenis: 'akhir', nama: 'Total aset', nilai: n.totalAset, lalu: n.lalu?.totalAset }, ...n.kewajiban.flatMap((b) => susun(b)), ...susun(n.ekuitas), { jenis: 'akhir', nama: 'Total kewajiban dan modal', nilai: n.totalKewajiban + n.totalEkuitas, lalu: n.lalu && n.lalu.totalKewajiban + n.lalu.totalEkuitas }] };
}

const LaporanAkuntansi: React.FC = () => {
  const uang = useUang();
  const p = usePeriode();
  const { sibuk, lakukan } = useTindakan();
  const [jenis, setJenis] = useState<Jenis>('laba'), [akun, setAkun] = useState('');
  const { from, to, label, lalu } = p.rentang;
  const m = useMuat(async () => {
    if (jenis === 'laba') { const [kini, dulu] = await Promise.all([mintaSaldo(from, to), mintaSaldo(lalu.from, lalu.to)]); return { jenis, kini, dulu } as const; }
    if (jenis === 'neraca') { const [kini, dulu] = await Promise.all([mintaSaldo(sejakAwalTahun(to), to), mintaSaldo(sejakAwalTahun(lalu.to), lalu.to)]); return { jenis, kini, dulu } as const; }
    if (jenis === 'umur') { const [premi, komisi] = await Promise.all([mintaUmur('UTANG_PREMI', to), mintaUmur('PIUTANG_KOMISI', to)]); return { jenis, premi, komisi } as const; }
    if (jenis === 'saldo') return { jenis, kini: await mintaSaldo(from, to) } as const;
    if (jenis === 'kas') return { jenis, kas: await mintaArusKas(from, to) } as const;
    if (jenis === 'per') { const [asuransi, produk, mitra] = await Promise.all([mintaPer(from, to, 'ASURANSI'), mintaPer(from, to, 'PRODUK'), mintaPer(from, to, 'MITRA')]); return { jenis, asuransi, produk, mitra } as const; }
    const daftar = await mintaSaldo(from, to); const kode = akun || daftar.find((a) => a.opening || a.debit || a.credit)?.code || daftar[0]?.code || '';
    return { jenis, daftar, kode, buku: kode ? await mintaBukuBesar(kode, from, to, 1000) : null } as const;
  }, [jenis, from, to, jenis === 'besar' ? akun : ''].join('|'));
  const d = m.data?.jenis === jenis ? m.data : null;
  const bukaAkun = (kode: string) => { setAkun(kode); setJenis('besar'); };
  const judul = JENIS.find(([id]) => id === jenis)![1];
  const waktu = jenis === 'neraca' || jenis === 'umur' ? `Per ${namaTanggal(to)}` : `${namaTanggal(from)} sampai ${namaTanggal(to)}`;

  const isi = useMemo((): IsiLaporan | null => {
    if (!d) return null;
    const kepala = { judul, waktu, slug: `${jenis}-${from}-${to}` };
    if (d.jenis === 'laba') return { ...kepala, kolom: ['Akun', label, 'Periode sebelumnya'], baris: barisLaba(d.kini, d.dulu).map((b) => ({ gaya: b.jenis, sel: [b.nama, b.nilai, b.lalu] })) };
    if (d.jenis === 'neraca') return { ...kepala, kolom: ['Akun', namaTanggal(to), namaTanggal(lalu.to)], baris: barisNeraca(d.kini, d.dulu).baris.map((b) => ({ gaya: b.jenis, sel: [b.nama, b.nilai, b.lalu] })) };
    if (d.jenis === 'umur') return { ...kepala, kolom: ['Asuransi', ...EMBER, 'Jumlah'], baris: ([['Premi yang harus disetor', d.premi], ['Komisi yang belum diterima', d.komisi]] as const).flatMap(([j, l]) => [{ gaya: 'judul' as const, sel: [j] }, ...umurPerAsuransi(l).map((g) => ({ gaya: 'isi' as const, sel: [g.nama, ...g.ember, g.total] }))]) };
    if (d.jenis === 'saldo') { const n = neracaSaldo(d.kini); return { ...kepala, kolom: ['Kode', 'Akun', 'Debit', 'Kredit'], baris: [...n.baris.map((b) => ({ gaya: 'isi' as const, sel: [b.kode, b.nama, b.debit || undefined, b.kredit || undefined] })), { gaya: 'akhir', sel: ['', 'Jumlah', n.debit, n.kredit] }] }; }
    if (d.jenis === 'kas') { const k = laporanKas(d.kas); return { ...kepala, kolom: ['Uraian', label], baris: barisKas(k).map((b) => ({ gaya: b.jenis, sel: [b.nama, b.nilai] })) }; }
    if (d.jenis === 'per') return { ...kepala, kolom: ['Nama', 'Pendapatan', 'Beban langsung', 'Selisih'], baris: ([['Asuransi', d.asuransi], ['Produk', d.produk], ['Mitra', d.mitra]] as const).flatMap(([j, l]) => [{ gaya: 'judul' as const, sel: [j] }, ...l.map((x) => ({ gaya: 'isi' as const, sel: [x.name ?? 'Tanpa nama', x.income, x.cost, x.income - x.cost] }))]) };
    if (!d.buku) return null;
    return { ...kepala, judul: `Buku besar, ${d.daftar.find((a) => a.code === d.kode)?.name ?? d.kode}`, kolom: ['Tanggal', 'Jurnal', 'Keterangan', 'Debit', 'Kredit', 'Saldo'], baris: [{ gaya: 'judul', sel: ['', '', 'Saldo awal', undefined, undefined, d.buku.opening] }, ...d.buku.rows.map((r) => ({ gaya: 'isi' as const, sel: [r.date, r.journal_no, r.memo, r.debit || undefined, r.credit || undefined, r.balance] }))] };
  }, [d, judul, waktu, jenis, from, to, label, lalu.to]);
  /** Buku besar yang panjang diunduh utuh, halaman demi halaman, bukan hanya yang tampil. */
  const isiUtuh = async (): Promise<IsiLaporan> => {
    if (d?.jenis !== 'besar' || !d.buku || d.buku.total <= d.buku.rows.length) return isi!;
    const baris = [...isi!.baris];
    for (let i = d.buku.rows.length; i < d.buku.total; i += 5000) for (const r of (await mintaBukuBesar(d.kode, from, to, 5000, i)).rows) baris.push({ gaya: 'isi', sel: [r.date, r.journal_no, r.memo, r.debit || undefined, r.credit || undefined, r.balance] });
    if (baris.length !== d.buku.total + 1) throw new Error('Bukunya berubah saat diunduh. Coba lagi.');
    return { ...isi!, baris };
  };
  const unduh = (bentuk: 'XLSX' | 'PDF') => lakukan(bentuk, async () => { const e = await import('../../../services/akuntansi/ekspor'), utuh = await isiUtuh(); if (bentuk === 'XLSX') await e.unduhExcel(utuh); else await e.unduhPdf(utuh); void catatUnduhan(jenis, from, to, bentuk); return true; }, 'Laporan terunduh');

  return (
    <div className="mj-wadah mj-hal">
      <div className="mj-geser" role="group" aria-label="Jenis laporan">{JENIS.map(([id, l]) => <button key={id} type="button" aria-pressed={jenis === id} onClick={() => setJenis(id)}>{l}</button>)}</div>
      <PilihPeriode p={p} />
      <section className="mj-lbr ku-laporan" aria-label={judul}>
        <header><div><h2>{jenis === 'besar' && d?.jenis === 'besar' ? d.daftar.find((a) => a.code === d.kode)?.name ?? judul : judul}</h2><p>{waktu}</p></div>
          <div className="mj-kepala__alat"><Tombol kecil sibuk={sibuk === 'XLSX'} disabled={!isi} onClick={() => void unduh('XLSX')}><FileSpreadsheet size={16} aria-hidden />Excel</Tombol><Tombol kecil sibuk={sibuk === 'PDF'} disabled={!isi} onClick={() => void unduh('PDF')}><FileDown size={16} aria-hidden />PDF</Tombol></div></header>
        {!d ? <BelumAda m={m} label={`Memuat ${judul.toLowerCase()}`} /> : (
          <>
            {d.jenis === 'laba' && <Tabel baris={barisLaba(d.kini, d.dulu)} kini={label} lalu="Periode sebelumnya" onAkun={bukaAkun} />}
            {d.jenis === 'neraca' && (() => { const n = barisNeraca(d.kini, d.dulu); return <>{!n.seimbang && <div className="mj-galat" role="alert"><AlertTriangle size={17} aria-hidden />Aset tidak sama dengan kewajiban dan modal. Jalankan pemeriksaan di Ringkasan keuangan.</div>}<Tabel baris={n.baris} kini={namaTanggal(to)} lalu={namaTanggal(lalu.to)} onAkun={bukaAkun} /></>; })()}
            {d.jenis === 'umur' && <><TabelUmur judul="Premi yang harus disetor" list={d.premi} /><TabelUmur judul="Komisi yang belum diterima" list={d.komisi} /></>}
            {d.jenis === 'kas' && <Tabel baris={barisKas(laporanKas(d.kas))} kini={label} />}
            {d.jenis === 'saldo' && <NeracaSaldo akun={d.kini} onAkun={bukaAkun} />}
            {d.jenis === 'per' && <div className="mj-kolom" data-kolom="rata">{([['Asuransi', d.asuransi], ['Produk', d.produk], ['Mitra', d.mitra]] as const).map(([j, l]) => <section key={j} className="mj-tumpuk"><h3>{j}</h3>{l.length ? <BatangNama isi={l.slice(0, 10).map((x) => ({ id: x.key ?? '-', nama: x.name ?? 'Tanpa nama', nilai: Math.max(0, x.income - x.cost), teks: uang.penuh(x.income - x.cost) }))} /> : <p className="mj-sepi">Belum ada pendapatan di periode ini.</p>}</section>)}</div>}
            {d.jenis === 'besar' && (
              <>
                <label className="mj-isian">Akun<select value={d.kode} onChange={(e) => setAkun(e.target.value)}>{d.daftar.map((a) => <option key={a.code} value={a.code}>{a.code} {a.name}</option>)}</select></label>
                {d.buku && <div className="ku-tabel-w"><table className="ku-tabel"><thead><tr><th scope="col">Tanggal</th><th scope="col">Keterangan</th><th scope="col" data-uang="">Debit</th><th scope="col" data-uang="">Kredit</th><th scope="col" data-uang="">Saldo</th></tr></thead><tbody>
                  <tr data-jumlah=""><th scope="row" /><td>Saldo awal</td><td /><td /><td data-uang="">{uang.penuh(d.buku.opening)}</td></tr>
                  {d.buku.rows.map((r) => <tr key={r.n}><th scope="row">{tanggalPendek(r.date)}</th><td>{r.memo}<small>{r.journal_no}</small></td><td data-uang="">{r.debit ? uang.penuh(r.debit) : ''}</td><td data-uang="">{r.credit ? uang.penuh(r.credit) : ''}</td><td data-uang="" data-minus={r.balance < 0 ? '' : undefined}>{uang.penuh(r.balance)}</td></tr>)}
                </tbody></table></div>}
                {d.buku && d.buku.total > d.buku.rows.length && <p>Yang tampil {d.buku.rows.length.toLocaleString('id-ID')} dari {d.buku.total.toLocaleString('id-ID')} baris. Unduhannya berisi semuanya.</p>}
              </>
            )}
          </>
        )}
      </section>
      {jenis === 'laba' && to === hariIniWib() && <p className="mj-hal__catatan">Bulan ini belum selesai, jadi angkanya masih bergerak.</p>}
    </div>
  );
};

function barisKas(k: ReturnType<typeof laporanKas>): BarisTabel[] {
  return [{ jenis: 'jumlah', nama: 'Kas awal', nilai: k.awal }, ...susun(k.operasi), ...susun(k.titipan), ...susun(k.investasi), ...susun(k.pendanaan), { jenis: 'akhir', nama: 'Kas akhir', nilai: k.akhir }];
}
const EMBER = ['Sampai 7 hari', '8 sampai 30', '31 sampai 60', 'Lebih dari 60'];
const TabelUmur: React.FC<{ judul: string; list: Umur[] }> = ({ judul, list }) => {
  const uang = useUang();
  const grup = umurPerAsuransi(list), jumlah = [0, 1, 2, 3].map((i) => grup.reduce((n, g) => n + g.ember[i], 0));
  return (
    <section className="mj-tumpuk"><h3>{judul}</h3>
      {!grup.length ? <p className="mj-sepi">Tidak ada.</p> : <div className="ku-tabel-w"><table className="ku-tabel" data-rata=""><thead><tr><th scope="col">Asuransi</th>{EMBER.map((e) => <th key={e} scope="col" data-uang="">{e}</th>)}<th scope="col" data-uang="">Jumlah</th></tr></thead><tbody>
        {grup.map((g) => <tr key={g.insurer_id}><th scope="row">{g.nama}<small>{g.order} polis</small></th>{g.ember.map((n, i) => <td key={i} data-uang="">{n ? uang.penuh(n) : ''}</td>)}<td data-uang="">{uang.penuh(g.total)}</td></tr>)}
        <tr data-akhir=""><th scope="row">Jumlah</th>{jumlah.map((n, i) => <td key={i} data-uang="">{n ? uang.penuh(n) : ''}</td>)}<td data-uang="">{uang.penuh(jumlah.reduce((a, b) => a + b, 0))}</td></tr>
      </tbody></table></div>}
    </section>
  );
};
const NeracaSaldo: React.FC<{ akun: SaldoAkun[]; onAkun: (k: string) => void }> = ({ akun, onAkun }) => {
  const uang = useUang();
  const n = neracaSaldo(akun);
  return (
    <div className="ku-tabel-w"><table className="ku-tabel"><thead><tr><th scope="col">Akun</th><th scope="col" data-uang="">Debit</th><th scope="col" data-uang="">Kredit</th></tr></thead><tbody>
      {n.baris.map((b) => <tr key={b.kode}><th scope="row"><button type="button" className="ku-akun" onClick={() => onAkun(b.kode)}>{b.nama}</button><small>{b.kode}</small></th><td data-uang="">{b.debit ? uang.penuh(b.debit) : ''}</td><td data-uang="">{b.kredit ? uang.penuh(b.kredit) : ''}</td></tr>)}
      <tr data-akhir=""><th scope="row">Jumlah</th><td data-uang="">{uang.penuh(n.debit)}</td><td data-uang="">{uang.penuh(n.kredit)}</td></tr>
    </tbody></table></div>
  );
};
export default LaporanAkuntansi;

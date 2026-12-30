// Ringkasan keuangan: uang siapa yang ada di rekening, laba berjalan, yang
// menunggu keputusan, dan hasil pemeriksaan harian.
import React, { useMemo, useState } from 'react';
import { AlertTriangle, Check } from 'lucide-react';
import { jalankanCek, mintaKejadian, mintaRingkasan, selesaikanKejadian } from '../../../services/akuntansi/api';
import type { Bagian, HasilCek, Kejadian, Ringkasan } from '../../../services/akuntansi/tipe';
import { CEK, NAMA_KEJADIAN, sebabKejadian } from '../../../services/akuntansi/kalimat';
import { geserBulan, namaBulan, namaTanggal, tanggalPendek } from '../../../services/akuntansi/periode';
import { AngkaRingkas, Baris, GagalSegar, Grup, Kosong } from '../../shared/meja/Halaman';
import { kapan } from '../../shared/meja/format';
import Lembar from '../../shared/meja/Lembar';
import { Tombol } from '../../shared/meja/Meja';
import { AlatAdmin } from '../meja/BerandaAdmin';
import { BelumAda, PenyediaMasukUlang, useMuat, useTindakan, useUang } from './bersama';

/** Uang di semua rekening, dibagi menurut pemiliknya. */
const UangSiapa: React.FC<{ kas: number; titipan: number }> = ({ kas, titipan }) => {
  const uang = useUang();
  const milik = kas - titipan, total = Math.max(kas, titipan, 1);
  return (
    <div className="ku-uang">
      <div className="ku-uang__batang" aria-hidden="true">
        {titipan > 0 && <i data-milik="titipan" style={{ flexGrow: Math.min(titipan, Math.max(kas, 0)) / total }} />}
        {milik !== 0 && <i data-milik={milik < 0 ? 'kurang' : undefined} style={{ flexGrow: Math.abs(milik) / total }} />}
      </div>
      <dl>
        <div data-milik="titipan"><dt>Titipan nasabah dan asuransi</dt><dd>{uang.penuh(titipan)}</dd></div>
        <div data-milik={milik < 0 ? 'kurang' : undefined}><dt>{milik < 0 ? 'Titipan yang tidak tertutup' : 'Milik SurePath'}</dt><dd>{uang.penuh(Math.abs(milik))}</dd></div>
      </dl>
    </div>
  );
};

const LANGSUNG: Bagian[] = ['BEBAN_LANGSUNG', 'BEBAN_OPERASIONAL', 'BEBAN_LAIN', 'PAJAK'];
interface AngkaBulan { bulan: string; pendapatan: number; laba: number }
function perBulanan(r: Ringkasan): AngkaBulan[] {
  const kini = r.today.slice(0, 7);
  // Bulan sebelum pembukuan dimulai tidak digambar, paling sedikit enam bulan supaya bentuknya tetap terbaca.
  const awal = r.months.reduce((a, m) => (m.month < a ? m.month : a), geserBulan(kini, -5));
  return Array.from({ length: 12 }, (_, i) => geserBulan(kini, i - 11)).filter((b) => b >= awal).map((bulan) => {
    const isi = r.months.filter((m) => m.month === bulan);
    const pendapatan = -isi.filter((m) => m.section === 'PENDAPATAN_USAHA' || m.section === 'PENDAPATAN_LAIN').reduce((n, m) => n + m.net, 0);
    return { bulan, pendapatan, laba: pendapatan - isi.filter((m) => LANGSUNG.includes(m.section)).reduce((n, m) => n + m.net, 0) };
  });
}
const Grafik: React.FC<{ bulan: AngkaBulan[] }> = ({ bulan }) => {
  const uang = useUang();
  const [pilih, setPilih] = useState(bulan[bulan.length - 1].bulan);
  const kini = bulan.find((b) => b.bulan === pilih) ?? bulan[bulan.length - 1];
  const puncak = Math.max(1, ...bulan.flatMap((b) => [b.pendapatan, Math.abs(b.laba)]));
  const tinggi = (n: number) => (n ? { height: `${Math.max(3, (Math.abs(n) / puncak) * 100)}%` } : undefined);
  return (
    <>
      <div className="ku-baca" aria-live="polite">
        <div><span>Pendapatan, {namaBulan(kini.bulan)}</span><b>{uang.penuh(kini.pendapatan)}</b></div>
        <div><span>{kini.laba < 0 ? 'Rugi' : 'Laba'}</span><b data-nada={kini.laba < 0 ? 'merah' : undefined}>{uang.penuh(Math.abs(kini.laba))}</b></div>
      </div>
      <div className="ku-grafik" role="group" aria-label="Pendapatan dan laba per bulan">
        {bulan.map((b) => (
          <button key={b.bulan} type="button" aria-pressed={b.bulan === pilih} aria-label={`${namaBulan(b.bulan)}: pendapatan ${uang.penuh(b.pendapatan)}, ${b.laba < 0 ? 'rugi' : 'laba'} ${uang.penuh(Math.abs(b.laba))}`} onClick={() => setPilih(b.bulan)}>
            <span className="ku-grafik__b" aria-hidden="true"><i data-nol={b.pendapatan ? undefined : ''} style={tinggi(b.pendapatan)} /><i data-nol={b.laba ? undefined : ''} data-laba={b.laba > 0 ? '' : undefined} data-rugi={b.laba < 0 ? '' : undefined} style={tinggi(b.laba)} /></span>
            <span aria-hidden="true">{tanggalPendek(`${b.bulan}-01`).slice(2)}</span>
          </button>
        ))}
      </div>
      <p className="ku-legenda" aria-hidden="true"><span><i />Pendapatan</span><span><i data-laba="" />Laba</span></p>
    </>
  );
};

export const DaftarCek: React.FC<{ hasil: HasilCek[]; semua?: boolean }> = ({ hasil, semua }) => {
  const uang = useUang();
  const urut = [...hasil].sort((a, b) => Number(a.ok) - Number(b.ok) || Number(b.level === 'KRITIS') - Number(a.level === 'KRITIS'));
  const tampil = semua ? urut : urut.filter((c) => !c.ok).concat(urut.filter((c) => c.ok)).slice(0, 6);
  return (
    <ul className="ku-cek" data-dua={semua || undefined}>
      {tampil.map((c) => (
        <li key={c.key} data-nada={c.ok ? undefined : c.level === 'KRITIS' ? 'merah' : 'emas'}>
          {c.ok ? <Check size={18} aria-hidden /> : <AlertTriangle size={18} aria-hidden />}
          <span>{c.ok ? CEK[c.key]?.baik ?? 'Sesuai' : CEK[c.key]?.masalah(c, uang.penuh) ?? 'Ada yang tidak sesuai'}</span>
        </li>
      ))}
    </ul>
  );
};

const LembarKejadian: React.FC<{ buka: boolean; onTutup: () => void; bolehSetuju: boolean; onBerubah: () => void }> = ({ buka, onTutup, bolehSetuju, onBerubah }) => {
  const m = useMuat<Kejadian[]>(() => (buka ? mintaKejadian() : Promise.resolve([])), buka ? 'buka' : 'tutup');
  const { sibuk, lakukan } = useTindakan();
  const [pilih, setPilih] = useState<string | null>(null);
  const [alasan, setAlasan] = useState('');
  return (
    <Lembar buka={buka} onTutup={onTutup} judul="Transaksi yang belum dibukukan" labelTutup="Tutup">
      {!m.data ? <BelumAda m={m} label="Memuat transaksi" baris={3} /> : !m.data.length ? <Kosong ikon="check" judul="Semua sudah dibukukan" /> : m.data.map((k) => (
        <div key={k.id} className="mj-kertas" data-tenang="">
          <h3>{NAMA_KEJADIAN[k.event_type] ?? 'Transaksi'}{k.order_number ? `, ${k.order_number}` : ''}</h3>
          <p>{sebabKejadian(k)}</p>
          <small>{namaTanggal(k.event_date)}</small>
          {bolehSetuju && k.status !== 'MENUNGGU' && (pilih === k.id ? (
            <div className="ku-form">
              <label className="mj-isian">Apa yang sudah Anda lakukan?<textarea rows={2} maxLength={300} value={alasan} onChange={(e) => setAlasan(e.target.value)} placeholder="Contoh: jurnal polis ini sudah dibalik tanggal 5 Januari" /></label>
              <Tombol kecil sibuk={sibuk === k.id} disabled={alasan.trim().length < 10} onClick={async () => { if (await lakukan(k.id, () => selesaikanKejadian(k.id, alasan), 'Ditandai selesai') === null) return; setPilih(null); setAlasan(''); void m.ulang(); onBerubah(); }}>Simpan</Tombol>
            </div>
          ) : <div className="mj-aksi"><Tombol kecil onClick={() => { setPilih(k.id); setAlasan(''); }}>Tandai sudah diurus</Tombol></div>)}
        </div>
      ))}
    </Lembar>
  );
};

const Isi: React.FC<{ onMenu: (id: string) => void }> = ({ onMenu }) => {
  const m = useMuat(mintaRingkasan, 'ringkasan');
  const uang = useUang();
  const { sibuk, lakukan } = useTindakan();
  const [kejadian, setKejadian] = useState(false);
  const bulanan = useMemo(() => (m.data ? perBulanan(m.data) : []), [m.data]);
  if (!m.data) return <div className="mj-wadah mj-hal"><BelumAda m={m} angka label="Memuat ringkasan keuangan" /></div>;
  const r = m.data, kini = bulanan[bulanan.length - 1];
  const saldo = (kode: string) => r.balances[kode] ?? 0;
  const tugas = [
    r.todo.overdue.count > 0 && { id: 'telat', ikon: 'bank' as const, judul: `${r.todo.overdue.count} premi lewat tenggat setor`, ket: 'Premi nasabah harus segera sampai ke asuransi.', kanan: uang.ringkas(r.todo.overdue.amount), nada: 'merah' as const, status: 'Terlambat', ke: () => onMenu('acc_insurer') },
    r.todo.requests > 0 && { id: 'setuju', ikon: 'check' as const, judul: `${r.todo.requests} permintaan menunggu persetujuan`, ket: 'Beban, setoran, dan jurnal yang dicatat tim.', ke: () => onMenu('acc_requests') },
    r.todo.bank_lines > 0 && { id: 'mutasi', ikon: 'wallet' as const, judul: `${r.todo.bank_lines} mutasi bank belum selesai`, ket: 'Pathy sudah mencarikan pasangannya.', ke: () => onMenu('acc_bank') },
    r.todo.events > 0 && { id: 'kejadian', ikon: 'policy' as const, judul: `${r.todo.events} transaksi belum bisa dibukukan`, ket: 'Ada data yang kurang di ordernya.', ke: () => setKejadian(true) },
  ].filter((x) => !!x);
  const cek = r.last_check;
  return (
    <div className="mj-wadah mj-hal">
      {m.gagal && <GagalSegar isi="Data terbaru belum bisa dimuat. Yang tampil adalah data terakhir." label="Coba lagi" onUlang={() => void m.ulang()} />}
      <AngkaRingkas label="Angka keuangan" angka={[
        { id: 'laba', label: `${kini.laba < 0 ? 'Rugi' : 'Laba'} ${namaBulan(kini.bulan).split(' ')[0]}`, nilai: uang.ringkas(Math.abs(kini.laba)), ket: `Pendapatan ${uang.ringkas(kini.pendapatan)}`, nada: kini.laba < 0 ? 'merah' : undefined, onPilih: () => onMenu('acc_reports') },
        { id: 'komisi', label: 'Komisi yang belum dibayar asuransi', nilai: uang.ringkas(saldo('1210')), onPilih: () => onMenu('acc_insurer') },
        { id: 'premi', label: 'Premi yang harus disetor', nilai: uang.ringkas(-saldo('2120')), nada: r.todo.overdue.count ? 'merah' : undefined, onPilih: () => onMenu('acc_insurer') },
        { id: 'mitra', label: 'Utang ke mitra', nilai: uang.ringkas(-(saldo('2130') + saldo('2140') + saldo('2150') + saldo('2160'))), ket: 'Saldo dompet, penarikan, dan koin' },
      ]} />
      <div className="mj-kolom" data-kolom="isi">
        <div className="mj-tumpuk">
          <section className="mj-lbr"><header><div><h2>Uang di rekening</h2><p>{r.banks.length ? `${uang.penuh(r.cash)} di ${r.banks.length} rekening, saldo penyedia, dan uang dalam perjalanan` : 'Belum ada rekening bank yang didaftarkan'}</p></div><div className="mj-kepala__alat"><AlatAdmin menyegarkan={m.memuat} diperbarui={m.pada} onUlang={() => void m.ulang()} /></div></header><UangSiapa kas={r.cash} titipan={r.client_money} /></section>
          <section className="mj-lbr"><header><div><h2>Pendapatan dan laba</h2></div></header><Grafik bulan={bulanan} /></section>
        </div>
        <div className="mj-tumpuk">
          <Grup judul="Perlu Anda lihat" hitung={tugas.length || undefined}>
            {tugas.length ? tugas.map((t) => <Baris key={t.id} ikon={t.ikon} judul={t.judul} ket={t.ket} kanan={t.kanan} nada={t.nada} status={t.status} onBuka={t.ke} />) : <Kosong ikon="check" judul="Tidak ada yang menunggu" />}
          </Grup>
          <section className="mj-lbr">
            <header><div><h2>Pemeriksaan harian</h2><p>{cek ? `Terakhir ${kapan(cek.at).toLowerCase()}` : 'Belum pernah dijalankan'}</p></div><Tombol kecil sibuk={sibuk === 'cek'} onClick={async () => { if (await lakukan('cek', jalankanCek, (x) => (x.ok ? 'Semua sesuai' : 'Ada yang perlu dilihat'))) void m.ulang(); }}>Periksa sekarang</Tombol></header>
            {cek && <DaftarCek hasil={cek.results} />}
          </section>
        </div>
      </div>
      <LembarKejadian buka={kejadian} onTutup={() => setKejadian(false)} bolehSetuju={r.role !== 'FINANCE'} onBerubah={() => void m.ulang()} />
    </div>
  );
};

const RingkasanKeuangan: React.FC<{ onMenu: (id: string) => void }> = (p) => <PenyediaMasukUlang><Isi {...p} /></PenyediaMasukUlang>;
export default RingkasanKeuangan;

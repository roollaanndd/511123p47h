// Catat dan setujui: beban, pemasukan, pembayaran, dan jurnal yang dicatat
// orang. Yang mencatat tidak bisa menyetujui catatannya sendiri.
import React, { useState } from 'react';
import { Paperclip, Plus } from 'lucide-react';
import { batalkanPermintaan, buatPermintaan, bukaBukti, mintaPermintaan, mintaRingkasan, mintaSaldo, pratinjauPermintaan, putuskanPermintaan, unggahBukti } from '../../../services/akuntansi/api';
import type { JenisPermintaan, Permintaan, Pratinjau, SaldoAkun } from '../../../services/akuntansi/tipe';
import { bolehCatat, bolehSetuju, kurangSetuju, NAMA_PERAN, NAMA_PERMINTAAN, rincianPermintaan } from '../../../services/akuntansi/kalimat';
import { hariIniWib, namaBulan, namaTanggal, tanggalPendek } from '../../../services/akuntansi/periode';
import { Baris, GagalSegar, Grup, Kosong, type BarisIsi } from '../../shared/meja/Halaman';
import { kapan } from '../../shared/meja/format';
import Lembar from '../../shared/meja/Lembar';
import { Data, Tombol } from '../../shared/meja/Meja';
import type { PaperIconName } from '../../shared/meja/ikon';
import { AlatAdmin } from '../meja/BerandaAdmin';
import { barisKirim, barisKosong, BelumAda, EditorJurnal, IsianUang, keSusunan, kunciBaru, PenyediaMasukUlang, SusunanJurnal, useMuat, useTindakan, useUang } from './bersama';

const IKON: Partial<Record<JenisPermintaan, PaperIconName>> = { BEBAN: 'withdraw', BAYAR: 'withdraw', PENDAPATAN_LAIN: 'wallet', SETORAN: 'bank', KOMISI_MASUK: 'commission', PEMBALIK: 'history', JURNAL: 'document', SALDO_AWAL: 'document', BUKA_PERIODE: 'calendar', SETELAN: 'settings', ATURAN_ASURANSI: 'endorsements', KEJADIAN: 'policy', BATAL_MUTASI: 'history' };
const STATUS: Record<Permintaan['status'], { label: string; nada?: BarisIsi['nada'] }> = { MENUNGGU: { label: 'Menunggu', nada: 'emas' }, SELESAI: { label: 'Dibukukan', nada: 'ok' }, DITOLAK: { label: 'Ditolak', nada: 'merah' }, DIBATALKAN: { label: 'Dibatalkan' } };

type JenisCatat = 'BEBAN' | 'BAYAR' | 'PENDAPATAN_LAIN' | 'JURNAL';
const PILIHAN: Array<{ id: JenisCatat; label: string; ket: string }> = [
  { id: 'BEBAN', label: 'Beban', ket: 'Sewa, gaji, server, dan pengeluaran lain' }, { id: 'PENDAPATAN_LAIN', label: 'Pemasukan lain', ket: 'Selain premi dan komisi polis' },
  { id: 'BAYAR', label: 'Bayar utang atau pajak', ket: 'Tagihan dan pajak yang sudah dicatat' }, { id: 'JURNAL', label: 'Jurnal manual', ket: 'Untuk akuntan' },
];
const AKUN_UNTUK: Record<Exclude<JenisCatat, 'JURNAL'>, (a: SaldoAkun) => boolean> = {
  BEBAN: (a) => ['BEBAN_OPERASIONAL', 'BEBAN_LAIN', 'ASET_TETAP'].includes(a.section) && a.code !== '1590' || ['1320', '5140', '5160', '8110'].includes(a.code),
  BAYAR: (a) => ['2210', '2410', '2160', '2510', '2310', '2320', '2330', '2390'].includes(a.code), PENDAPATAN_LAIN: (a) => ['4120', '4910', '4990'].includes(a.code),
};

const Catat: React.FC<{ akun: SaldoAkun[]; onSelesai: () => void }> = ({ akun, onSelesai }) => {
  const uang = useUang();
  const { sibuk, lakukan } = useTindakan();
  const [jenis, setJenis] = useState<JenisCatat>('BEBAN');
  const [kode, setKode] = useState(''), [nilai, setNilai] = useState<number | null>(null), [memo, setMemo] = useState(''), [tanggal, setTanggal] = useState(hariIniWib());
  const [lunas, setLunas] = useState(true), [potong, setPotong] = useState<number | null>(null), [akunPotong, setAkunPotong] = useState('2320');
  const [baris, setBaris] = useState(barisKosong), [ke, setKe] = useState(''), [aset, setAset] = useState(false);
  const [bukti, setBukti] = useState<File | null>(null);
  const [cek, setCek] = useState<Pratinjau | null>(null);
  const [kunci] = useState(kunciBaru);
  const ubah = <T,>(set: (v: T) => void) => (v: T) => { set(v); setCek(null); };
  const isi = jenis === 'JURNAL' ? { lines: barisKirim(baris) }
    : { account: kode, amount: nilai ?? 0, ...(ke.trim() ? { vendor: ke.trim() } : {}), ...(jenis === 'BAYAR' && kode === '2210' && aset ? { asset: true } : {}), ...(jenis === 'BEBAN' ? { paid: lunas, ...(potong ? { withheld: potong, withheld_account: akunPotong } : {}) } : jenis === 'PENDAPATAN_LAIN' ? { received: lunas } : {}) };
  const siap = memo.trim().length >= 3 && !!tanggal && (jenis === 'JURNAL' ? isi.lines!.length >= 2 : !!kode && !!nilai);
  const kirim = async () => {
    const jadi = await lakukan('kirim', async () => buatPermintaan({ kind: jenis, date: tanggal, memo: memo.trim(), payload: isi, client_key: kunci, document: bukti ? await unggahBukti(bukti) : null }), 'Dikirim untuk disetujui');
    if (jadi) onSelesai();
  };
  return (
    <div className="ku-form">
      <fieldset className="mj-isian"><legend>Yang dicatat</legend><div className="mj-keping">{PILIHAN.map((p) => <button key={p.id} type="button" aria-pressed={jenis === p.id} title={p.ket} onClick={() => { setJenis(p.id); setKode(''); setCek(null); }}>{p.label}</button>)}</div></fieldset>
      {jenis !== 'JURNAL' ? (
        <>
          <label className="mj-isian">Akun<select value={kode} onChange={(e) => ubah(setKode)(e.target.value)}><option value="">Pilih akun</option>{akun.filter((a) => a.active && AKUN_UNTUK[jenis](a)).map((a) => <option key={a.code} value={a.code}>{a.name}</option>)}</select></label>
          <label className="mj-isian">{jenis === 'PENDAPATAN_LAIN' ? 'Diterima dari' : 'Dibayar ke'}<input value={ke} maxLength={80} onChange={(e) => ubah(setKe)(e.target.value)} placeholder={jenis === 'PENDAPATAN_LAIN' ? 'Contoh: pengelola gedung' : 'Contoh: PT Gedung Contoh'} /></label>
          <IsianUang label="Nilai" nilai={nilai} onUbah={ubah(setNilai)} ket={jenis === 'BEBAN' ? 'Sebelum dipotong pajak' : undefined} />
          {jenis !== 'BAYAR' && <label className="ku-centang"><input type="checkbox" checked={lunas} onChange={(e) => ubah(setLunas)(e.target.checked)} /><span>{jenis === 'BEBAN' ? 'Sudah dibayar' : 'Uangnya sudah masuk'}<small>{jenis === 'BEBAN' ? 'Bila belum, dicatat sebagai utang usaha.' : 'Bila belum, dicatat sebagai piutang.'}</small></span></label>}
          {jenis === 'BAYAR' && kode === '2210' && <label className="ku-centang"><input type="checkbox" checked={aset} onChange={(e) => ubah(setAset)(e.target.checked)} /><span>Untuk pembelian aset tetap<small>Misalnya laptop atau perabot. Masuk ke arus kas investasi.</small></span></label>}
          {jenis === 'BEBAN' && <div className="ku-form__dua"><IsianUang label="Pajak yang Anda potong" nilai={potong} onUbah={ubah(setPotong)} ket="Kosongkan bila tidak ada" /><label className="mj-isian">Jenis pajaknya<select value={akunPotong} disabled={!potong} onChange={(e) => ubah(setAkunPotong)(e.target.value)}><option value="2320">PPh 23 atau PPh 4 ayat 2</option><option value="2310">PPh 21</option></select></label></div>}
        </>
      ) : (
        <EditorJurnal akun={akun.filter((a) => a.active && a.allow_manual)} baris={baris} onUbah={ubah(setBaris)} />
      )}
      <label className="mj-isian">Keterangan<input value={memo} maxLength={200} onChange={(e) => ubah(setMemo)(e.target.value)} placeholder="Contoh: sewa kantor Januari" /></label>
      <label className="mj-isian">Tanggal<input type="date" value={tanggal} max={hariIniWib()} onChange={(e) => ubah(setTanggal)(e.target.value)} /></label>
      <label className="mj-jatuh"><Paperclip size={20} aria-hidden /><span>{bukti?.name ?? 'Lampirkan bukti'}</span><small>PDF atau foto, paling besar 10 MB. Wajib mulai Rp 1.000.000.</small><input type="file" accept="application/pdf,image/jpeg,image/png,image/webp" onChange={(e) => { setBukti(e.target.files?.[0] ?? null); e.target.value = ''; }} /></label>
      {cek && <><SusunanJurnal baris={keSusunan(cek.lines, akun)} /><p>{cek.need_approvals > 1 ? `${uang.penuh(cek.amount)} butuh dua penyetuju, salah satunya Master Admin.` : 'Dibukukan setelah disetujui satu orang lain.'}</p>{cek.need_document && !bukti && <div className="mj-galat" role="alert">Lampirkan buktinya dulu.</div>}</>}
      {cek ? <Tombol jenis="utama" sibuk={sibuk === 'kirim'} disabled={cek.need_document && !bukti} onClick={() => void kirim()}>Kirim untuk disetujui</Tombol>
        : <Tombol jenis="utama" sibuk={sibuk === 'cek'} disabled={!siap} onClick={async () => { const p = await lakukan('cek', () => pratinjauPermintaan(jenis, tanggal, isi)); if (p) setCek(p); }}>Lihat jurnalnya</Tombol>}
    </div>
  );
};

const RincianPermintaan: React.FC<{ p: Permintaan; akun: SaldoAkun[] | null; saya: string; tingkat: number; onBerubah: () => void }> = ({ p, akun, saya, tingkat, onBerubah }) => {
  const uang = useUang();
  const { sibuk, lakukan } = useTindakan();
  const [tolak, setTolak] = useState(false), [alasan, setAlasan] = useState('');
  const milikSaya = p.created_by === saya, sudah = p.approvals.some((a) => a.actor === saya), bisa = p.status === 'MENUNGGU' && bolehSetuju(tingkat) && !milikSaya && !sudah;
  const putuskan = async (d: 'SETUJU' | 'TOLAK') => {
    const h = await lakukan(d, () => putuskanPermintaan(p.id, d, p.content_hash, alasan.trim() || undefined), (x) => (x.status === 'SELESAI' ? 'Disetujui dan dibukukan' : x.status === 'DITOLAK' ? 'Permintaan ditolak' : 'Disetujui, menunggu penyetuju berikutnya'));
    if (h) onBerubah();
  };
  return (
    <>
      <Data baris={[['Jenis', NAMA_PERMINTAAN[p.kind]], p.amount > 0 && ['Nilai', uang.penuh(p.amount)], ['Tanggal', namaTanggal(p.event_date)], ...rincianPermintaan(p, uang.penuh, namaTanggal, namaBulan), ['Dibuat oleh', `${p.created_by_name}, ${kapan(p.created_at).toLowerCase()}`]]} />
      {p.lines.length > 0 && <SusunanJurnal baris={keSusunan(p.lines, akun)} />}
      {p.has_document && <Tombol kecil sibuk={sibuk === 'bukti'} onClick={async () => { const u = await lakukan('bukti', () => bukaBukti(p.id)); if (u) window.open(u.url, '_blank', 'noopener,noreferrer'); }}><Paperclip size={16} aria-hidden />Buka buktinya</Tombol>}
      {!!p.document_reused && p.status === 'MENUNGGU' && <div className="mj-galat" role="alert">Bukti yang sama sudah dipakai di {p.document_reused} catatan lain. Pastikan ini bukan pembayaran kedua.</div>}
      {p.approvals.length > 0 && <ul className="ku-orang">{p.approvals.map((a) => <li key={a.actor}><span><b>{a.name}</b>, {NAMA_PERAN[a.role] ?? 'Admin'}{a.note ? `. ${a.note}` : ''}</span><small>{a.decision === 'SETUJU' ? 'Setuju' : 'Menolak'}, {kapan(a.at).toLowerCase()}</small></li>)}</ul>}
      {p.status === 'MENUNGGU' && !bisa && <p>{milikSaya ? 'Ini catatan Anda sendiri, jadi orang lain yang menyetujuinya.' : sudah ? 'Anda sudah menyetujuinya.' : ''} {kurangSetuju(p)}.</p>}
      {bisa && (tolak ? (
        <div className="ku-form"><label className="mj-isian">Alasan menolak<textarea rows={2} maxLength={300} value={alasan} onChange={(e) => setAlasan(e.target.value)} placeholder="Contoh: nilainya beda dengan tagihan" /></label><div className="mj-aksi"><Tombol onClick={() => setTolak(false)}>Kembali</Tombol><Tombol jenis="bahaya" sibuk={sibuk === 'TOLAK'} disabled={alasan.trim().length < 5} onClick={() => void putuskan('TOLAK')}>Tolak permintaan</Tombol></div></div>
      ) : <div className="mj-aksi"><Tombol jenis="utama" sibuk={sibuk === 'SETUJU'} onClick={() => void putuskan('SETUJU')}>{p.amount > 0 ? `Setujui ${uang.penuh(p.amount)}` : 'Setujui'}</Tombol><Tombol onClick={() => setTolak(true)}>Tolak</Tombol></div>)}
      {p.status === 'MENUNGGU' && milikSaya && <Tombol kecil sibuk={sibuk === 'batal'} onClick={async () => { await lakukan('batal', () => batalkanPermintaan(p.id), 'Permintaan dibatalkan'); onBerubah(); }}>Batalkan permintaan</Tombol>}
    </>
  );
};

const Isi: React.FC = () => {
  const uang = useUang();
  const m = useMuat(async () => { const hari = hariIniWib(); const [daftar, r, akun] = await Promise.all([mintaPermintaan('SEMUA'), mintaRingkasan(), mintaSaldo(hari, hari)]); return { daftar, tingkat: r.level, saya: r.me, akun }; }, 'permintaan');
  const [catat, setCatat] = useState(false), [buka, setBuka] = useState<Permintaan | null>(null);
  if (!m.data) return <div className="mj-wadah mj-hal"><BelumAda m={m} label="Memuat permintaan" /></div>;
  const { daftar, tingkat, saya, akun } = m.data;
  const tunggu = daftar.filter((p) => p.status === 'MENUNGGU'), giliran = tunggu.filter((p) => bolehSetuju(tingkat) && p.created_by !== saya && !p.approvals.some((a) => a.actor === saya)), lain = tunggu.filter((p) => !giliran.includes(p)), riwayat = daftar.filter((p) => p.status !== 'MENUNGGU');
  const baris = (p: Permintaan) => <Baris key={p.id} ikon={IKON[p.kind] ?? 'document'} judul={p.memo} ket={[NAMA_PERMINTAAN[p.kind], p.created_by_name, tanggalPendek(p.event_date)].join(', ')} kanan={p.amount > 0 ? uang.penuh(p.amount) : undefined} status={p.status === 'MENUNGGU' ? kurangSetuju(p) : STATUS[p.status].label} nada={STATUS[p.status].nada} onBuka={() => setBuka(p)} />;
  return (
    <div className="mj-wadah mj-hal">
      {m.gagal && <GagalSegar isi="Data terbaru belum bisa dimuat. Yang tampil adalah data terakhir." label="Coba lagi" onUlang={() => void m.ulang()} />}
      <div className="mj-saring-alat">{bolehCatat(tingkat) ? <Tombol jenis="utama" onClick={() => setCatat(true)}><Plus size={18} aria-hidden />Catat</Tombol> : <span />}<div className="mj-kepala__alat"><AlatAdmin menyegarkan={m.memuat} diperbarui={m.pada} onUlang={() => void m.ulang()} /></div></div>
      {giliran.length > 0 && <Grup judul="Menunggu Anda" hitung={giliran.length}>{giliran.map(baris)}</Grup>}
      {lain.length > 0 && <Grup judul="Menunggu orang lain" hitung={lain.length}>{lain.map(baris)}</Grup>}
      {riwayat.length > 0 && <Grup judul="Sudah diputuskan">{riwayat.map(baris)}</Grup>}
      {!daftar.length && <Grup><Kosong ikon="document" judul="Belum ada catatan" isi="Beban dan pemasukan yang dicatat tim muncul di sini untuk disetujui." /></Grup>}
      <Lembar buka={catat} onTutup={() => setCatat(false)} judul="Catat transaksi" labelTutup="Tutup">{catat && <Catat akun={akun} onSelesai={() => { setCatat(false); void m.ulang(); }} />}</Lembar>
      <Lembar buka={!!buka} onTutup={() => setBuka(null)} judul={buka?.memo ?? ''} labelTutup="Tutup">{buka && <RincianPermintaan p={buka} akun={akun} saya={saya} tingkat={tingkat} onBerubah={() => { setBuka(null); void m.ulang(); }} />}</Lembar>
    </div>
  );
};

const CatatSetujui: React.FC = () => <PenyediaMasukUlang><Isi /></PenyediaMasukUlang>;
export default CatatSetujui;

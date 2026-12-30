// Menu Polis manual: polis yang ditutup di luar aplikasi, dicatat sebagai
// produksi resmi. Yang menunggu keputusan Anda selalu di atas.
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Plus } from 'lucide-react';
import { listOfflinePolicies, offlineState, type OfflineCase, type OfflineRow } from '../../../../services/offlinePolicies';
import { APPROVER_ROLES, PRODUCT_LINES, type ProductLine } from '../../../../supabase/functions/_shared/offlinePolicy';
import { maskAmount } from '../../../../services/opsInsurerSecurity';
import { AngkaRingkas, Baris, GagalSegar, Grup, Kerangka, Kosong, KotakCari, SaringKeping } from '../../../shared/meja/Halaman';
import type { PaperIconName } from '../../../shared/meja/ikon';
import { Tombol } from '../../../shared/meja/Meja';
import { perBulan, rupiah, rupiahRingkas } from '../../../shared/meja/format';
import { AlatAdmin } from '../BerandaAdmin';
import { useSamarAdmin } from '../samarAdmin';
import { kalimat } from './bagian';
import FormPolis from './FormPolis';
import RincianPolis from './RincianPolis';

type Saring = 'semua' | 'anda' | 'setuju' | 'premi' | 'tahan' | 'selesai' | 'batal';
const IKON: Partial<Record<ProductLine, PaperIconName>> = { PROPERTY: 'home', CAR: 'car', MOTORCYCLE: 'motor' };
const golongan = (r: OfflineRow): Exclude<Saring, 'semua' | 'anda'> | 'isi' =>
  ['REJECTED', 'CANCELLED'].includes(r.status) ? 'batal' : r.status === 'SUBMITTED' || r.status === 'CANCEL_REQUESTED' ? 'setuju'
    : r.status === 'APPROVED' ? (r.order?.commission_credited_at ? 'selesai' : r.order?.payment_status === 'PAID' ? 'tahan' : 'premi') : 'isi';

const PolisManualAdmin: React.FC<{ peran: string }> = ({ peran }) => {
  const [samar] = useSamarAdmin();
  const [rows, setRows] = useState<OfflineRow[] | null>(null);
  const [memuat, setMemuat] = useState(true);
  const [gagal, setGagal] = useState('');
  const [pada, setPada] = useState<number | null>(null);
  const [kata, setKata] = useState('');
  const [saring, setSaring] = useState<Saring>('semua');
  const [layar, setLayar] = useState<{ jenis: 'daftar' } | { jenis: 'isi'; c: OfflineCase | null; ganti?: OfflineCase } | { jenis: 'rinci'; id: string }>({ jenis: 'daftar' });
  const penyetuju = APPROVER_ROLES.includes(peran);

  const muat = useCallback(async () => {
    setMemuat(true);
    try { setRows(await listOfflinePolicies()); setGagal(''); setPada(Date.now()); } catch (e) { setGagal(kalimat(e, 'Daftar polis manual belum bisa dimuat.')); } finally { setMemuat(false); }
  }, []);
  useEffect(() => { void muat(); }, [muat]);
  useEffect(() => { window.scrollTo?.({ top: 0 }); }, [layar]);

  /** Giliran saya: melengkapi, memutuskan, atau memastikan pembayaran yang dicatat orang lain. */
  const giliran = useCallback((r: OfflineRow) => ['REPORTED', 'RETURNED', 'DRAFT'].includes(r.status) || (penyetuju && !r.mine && ['SUBMITTED', 'CANCEL_REQUESTED'].includes(r.status)) || (r.status === 'APPROVED' && r.payments_waiting_me > 0), [penyetuju]);
  const terlihat = useMemo(() => {
    const q = kata.trim().toLowerCase();
    return (rows ?? []).filter((r) => (saring === 'semua' || (saring === 'anda' ? giliran(r) : golongan(r) === saring))
      && (!q || [r.client_name, r.policy_number, r.case_number, r.agent?.name, r.agent?.agent_code, r.insurer_name].some((x) => x?.toLowerCase().includes(q))));
  }, [rows, kata, saring, giliran]);

  if (layar.jenis === 'isi') return <FormPolis key={layar.c?.id ?? 'baru'} awal={layar.c} gantiDari={layar.ganti} onKembali={() => { setLayar(layar.c ? { jenis: 'rinci', id: layar.c.id } : { jenis: 'daftar' }); void muat(); }} onSelesai={(c) => { setLayar({ jenis: 'rinci', id: c.id }); void muat(); }} />;
  if (layar.jenis === 'rinci') return <RincianPolis key={layar.id} id={layar.id} onKembali={() => setLayar({ jenis: 'daftar' })} onUbah={(c) => setLayar({ jenis: 'isi', c })} onBerubah={() => void muat()} onGanti={(c) => setLayar({ jenis: 'isi', c: null, ganti: c })} />;
  if (!rows) return <div className="mj-wadah mj-hal">{gagal && !memuat ? <Grup><Kosong gagal ikon="policy" judul="Polis manual belum bisa dimuat" isi={gagal} tombol={{ label: 'Coba lagi', onPilih: () => void muat(), utama: true }} /></Grup> : <Kerangka angka label="Memuat polis manual" />}</div>;
  const catat = () => setLayar({ jenis: 'isi', c: null });
  if (!rows.length) return <div className="mj-wadah mj-hal"><Grup><Kosong ikon="policy" judul="Belum ada polis manual" isi="Catat polis yang ditutup lewat telepon, kunjungan, atau email. Setelah disetujui, polisnya masuk produksi mitra beserta komisi dan koinnya." tombol={{ label: 'Catat polis', onPilih: catat, utama: true }} /></Grup></div>;

  const hitung = (g: ReturnType<typeof golongan>) => rows.filter((r) => golongan(r) === g).length;
  const anda = rows.filter(giliran);
  const resmi = rows.filter((r) => r.status === 'APPROVED');
  const menunggu = resmi.reduce((n, r) => n + Math.max(0, r.total_premium - r.paid_total), 0);
  const baris = (r: OfflineRow) => {
    const s = offlineState(r);
    return <Baris key={r.id} ikon={IKON[r.product_line] ?? 'policy'} judul={r.client_name} ket={[PRODUCT_LINES[r.product_line].label, r.insurer_name, r.policy_number, r.agent?.name].filter(Boolean).join(', ')} kanan={r.total_premium > 0 ? maskAmount(rupiah(r.total_premium), samar) : undefined} status={r.status === 'APPROVED' && r.payments_waiting > 0 ? 'Pastikan pembayaran' : s.label} nada={r.status === 'APPROVED' && r.payments_waiting > 0 ? 'emas' : s.nada} onBuka={() => setLayar({ jenis: 'rinci', id: r.id })} />;
  };
  const atas = saring === 'semua' ? terlihat.filter(giliran) : [];
  const sisanya = terlihat.filter((r) => !atas.includes(r));
  return (
    <div className="mj-wadah mj-hal">
      {gagal && <GagalSegar isi="Data terbaru belum bisa dimuat. Yang tampil adalah data terakhir." label="Coba lagi" onUlang={() => void muat()} />}
      <AngkaRingkas label="Ringkasan polis manual" angka={[
        { id: 'anda', label: 'Menunggu Anda', nilai: String(anda.length), nada: anda.length ? 'emas' : undefined, aktif: saring === 'anda', onPilih: () => setSaring((v) => (v === 'anda' ? 'semua' : 'anda')) },
        { id: 'premi', label: 'Premi belum masuk', nilai: maskAmount(rupiahRingkas(menunggu), samar), ket: `${hitung('premi')} polis`, aktif: saring === 'premi', onPilih: () => setSaring((v) => (v === 'premi' ? 'semua' : 'premi')) },
        { id: 'resmi', label: 'Masuk produksi', nilai: maskAmount(rupiahRingkas(resmi.reduce((n, r) => n + r.total_premium, 0)), samar), ket: `${resmi.length} polis` },
      ]} />
      <div className="mj-hal__saring mj-saring-alat mj-pm-alat">
        <KotakCari nilai={kata} onUbah={setKata} petunjuk="Cari nama, nomor polis, atau mitra" labelHapus="Hapus kata pencarian" />
        <div className="mj-kepala__alat"><AlatAdmin menyegarkan={memuat} diperbarui={pada} onUlang={() => void muat()} /><Tombol jenis="utama" onClick={catat}><Plus size={18} aria-hidden />Catat polis</Tombol></div>
      </div>
      <SaringKeping<Saring> label="Saring polis manual" nilai={saring} semua="semua" onPilih={setSaring} pilihan={[
        { id: 'semua', label: 'Semua' }, { id: 'setuju', label: 'Menunggu persetujuan', hitung: hitung('setuju') }, { id: 'premi', label: 'Menunggu premi', hitung: hitung('premi') }, { id: 'tahan', label: 'Komisi ditahan', hitung: hitung('tahan') }, { id: 'selesai', label: 'Selesai', hitung: hitung('selesai') }, { id: 'batal', label: 'Ditolak atau batal', hitung: hitung('batal') },
      ]} />
      {atas.length > 0 && <Grup judul="Menunggu Anda" hitung={atas.length}>{atas.map(baris)}</Grup>}
      {perBulan(sisanya, (r) => r.issued_date ?? r.created_at).map((g) => <Grup key={g.bulan} judul={g.bulan} hitung={g.isi.length}>{g.isi.map(baris)}</Grup>)}
      {!terlihat.length && <Grup><Kosong ikon="document" judul="Tidak ada polis di saringan ini" tombol={{ label: 'Tampilkan semua', onPilih: () => { setSaring('semua'); setKata(''); } }} /></Grup>}
    </div>
  );
};

export default PolisManualAdmin;

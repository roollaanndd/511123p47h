// Pembayaran — premi dari nasabah dan mitra, plus armada B2B yang sudah
// dibayar klien. Tiap baris membuka berkasnya. Laporan dinetralkan dari
// formula oleh services/policyReportExport.ts (CWE-1236).
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Eye, EyeOff, RefreshCw } from 'lucide-react';
import { listInsurerPayments, type InsurerBulkBatch, type InsurerPayment } from '../../services/insurerService';
import { maskAmount } from '../../services/opsInsurerSecurity';
import { idBerkas, type Berkas } from '../../services/berkas';
import PolicyReportExportMenu from '../shared/PolicyReportExportMenu';
import {
  AngkaRingkas, Baris, GagalSegar, Grup, Halaman, Kerangka, Kosong, KotakCari, SaringKeping, type BarisIsi,
} from '../shared/meja/Halaman';
import { perBulan, rupiah, rupiahRingkas, tanggal, tanggalJam } from '../shared/meja/format';
import { useToast } from '../ui/Toast';
import { useSamar } from './meja/samar';

interface Props {
  authToken: string;
  refreshTick: number;
  batches: InsurerBulkBatch[];
  berkas: Berkas[];
  onBerkas: (id: string) => void;
}

type Saring = 'semua' | 'lunas' | 'tunggu' | 'batch' | 'lain';
const STATUS: Record<string, { label: string; nada?: BarisIsi['nada'] }> = {
  PAID: { label: 'Lunas', nada: 'ok' }, PENDING: { label: 'Menunggu dibayar', nada: 'emas' },
  EXPIRED: { label: 'Kedaluwarsa', nada: 'merah' }, FAILED: { label: 'Gagal', nada: 'merah' }, REFUNDED: { label: 'Dikembalikan' },
};
const CARA: Record<string, string> = { VIRTUAL_ACCOUNT: 'Virtual account', EWALLET: 'Dompet digital', QR_CODE: 'QRIS', QRIS: 'QRIS', CREDIT_CARD: 'Kartu kredit', BANK_TRANSFER: 'Transfer bank', RETAIL_OUTLET: 'Gerai ritel' };
const cara = (m: string | null, kanal: string | null) =>
  [m ? CARA[m] ?? m.toLowerCase().split('_').map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ') : '', kanal ?? ''].filter(Boolean).join(' ');

/** Satu bentuk untuk order satuan dan batch B2B, dipakai daftar dan laporan. */
interface Bayaran { id: string; berkas: string; nomor: string; dari: string; untuk: string; nilai: number; golongan: Exclude<Saring, 'semua'>; status: string; cara: string; pada: string | null; dibuat: string }

const dariOrder = (p: InsurerPayment): Bayaran => ({
  id: p.id, berkas: idBerkas('order', p.order_id), nomor: p.order_number ?? '-', dari: p.client_name ?? '-', untuk: p.product_name ?? '-',
  nilai: (p.status === 'PAID' ? p.paid_amount : null) ?? p.amount ?? 0,
  golongan: p.status === 'PAID' ? 'lunas' : p.status === 'PENDING' ? 'tunggu' : 'lain',
  status: p.status, cara: cara(p.payment_method, p.payment_channel), pada: p.paid_at, dibuat: p.created_at,
});
// Server mengirim batch ke asuransi hanya setelah dibayar; tanggal bayarnya tidak ikut dikirim.
const dariBatch = (b: InsurerBulkBatch): Bayaran => ({
  id: `batch-${b.id}`, berkas: idBerkas('batch', b.id), nomor: b.batch_number, dari: b.company_name, untuk: `Armada ${b.item_count} unit`,
  nilai: b.total_amount ?? 0, golongan: 'batch', status: 'PAID', cara: '', pada: null, dibuat: b.created_at,
});
const jumlah = (list: Bayaran[]) => list.reduce((s, x) => s + x.nilai, 0);
const JEDA = 300_000;

const InsurerPayments: React.FC<Props> = ({ authToken, refreshTick, batches, berkas, onBerkas }) => {
  const toast = useToast();
  const [samar, gantiSamar] = useSamar();
  const [orders, setOrders] = useState<Bayaran[] | null>(null);
  const [memuat, setMemuat] = useState(true);
  const [gagal, setGagal] = useState('');
  const [saring, setSaring] = useState<Saring>('semua');
  const [kata, setKata] = useState('');

  const muat = useCallback(async () => {
    setMemuat(true);
    try { setOrders((await listInsurerPayments(authToken)).map(dariOrder)); setGagal(''); }
    catch (e) { console.error('InsurerPayments:', e); setGagal('Periksa koneksi internet Anda, lalu coba lagi.'); }
    finally { setMemuat(false); }
  }, [authToken]);
  // Jeda sama dengan portalnya: gateway membatasi 60 permintaan per jam.
  useEffect(() => {
    void muat();
    const timer = window.setInterval(() => { if (document.visibilityState === 'visible') void muat(); }, JEDA);
    return () => window.clearInterval(timer);
  }, [muat, refreshTick]);

  const semua = useMemo(() => [...(orders ?? []), ...batches.map(dariBatch)], [orders, batches]);
  const ada = useMemo(() => new Set(berkas.map((b) => b.id)), [berkas]);
  const per = useMemo(() => {
    const g = (x: Bayaran['golongan']) => semua.filter((b) => b.golongan === x);
    return { lunas: g('lunas'), tunggu: g('tunggu'), batch: g('batch'), lain: g('lain') };
  }, [semua]);
  const terlihat = useMemo(() => {
    const q = kata.trim().toLowerCase();
    return semua.filter((b) => (saring === 'semua' || b.golongan === saring) && (!q || `${b.nomor} ${b.dari} ${b.untuk}`.toLowerCase().includes(q)));
  }, [semua, saring, kata]);
  const tunggu = terlihat.filter((b) => b.golongan === 'tunggu');
  const armada = terlihat.filter((b) => b.golongan === 'batch');
  const riwayat = perBulan(terlihat.filter((b) => b.golongan === 'lunas' || b.golongan === 'lain'), (b) => b.pada ?? b.dibuat);
  const uang = (n: number) => maskAmount(rupiah(n), samar);
  const ringkas = (n: number) => maskAmount(rupiahRingkas(n), samar);
  const pilih = (s: Saring) => setSaring((v) => (v === s ? 'semua' : s));

  const laporan = () => ({
    filenameBase: 'SurePath-Laporan-Pembayaran-Insurer', title: 'Laporan Pembayaran Premi', subtitle: `${terlihat.length} pembayaran`, sheetName: 'Pembayaran Premi',
    summary: [
      { label: 'Sudah dibayar', value: rupiah(jumlah(terlihat.filter((b) => b.status === 'PAID'))) },
      { label: 'Menunggu dibayar', value: rupiah(jumlah(tunggu)) },
    ],
    columns: [
      { header: 'Nomor', width: 20, value: (b: Bayaran) => b.nomor },
      { header: 'Dari', width: 24, value: (b: Bayaran) => b.dari },
      { header: 'Untuk', width: 24, value: (b: Bayaran) => b.untuk },
      { header: 'Nominal (IDR)', width: 18, align: 'right' as const, value: (b: Bayaran) => b.nilai },
      { header: 'Status', width: 16, value: (b: Bayaran) => STATUS[b.status]?.label ?? b.status },
      { header: 'Cara bayar', width: 20, value: (b: Bayaran) => b.cara || '-' },
      { header: 'Dibayar pada', width: 20, value: (b: Bayaran) => (b.pada ? tanggalJam(b.pada) : '-') },
    ],
    rows: terlihat,
  });

  const baris = (b: Bayaran) => {
    const s = STATUS[b.status];
    return (
      <Baris
        key={b.id} ikon={b.golongan === 'batch' ? 'box' : 'policy'} judul={b.dari} kanan={uang(b.nilai)} status={s?.label ?? b.status} nada={s?.nada}
        ket={[b.untuk, b.nomor, b.cara, b.pada ? tanggal(b.pada) : b.golongan === 'tunggu' ? `ditagih ${tanggal(b.dibuat)}` : ''].filter(Boolean).join(' · ')}
        onBuka={ada.has(b.berkas) ? () => onBerkas(b.berkas) : undefined}
      />
    );
  };

  const siap = semua.length > 0;
  return (
    <Halaman
      judul="Pembayaran" idJudul="insurer-payments-title"
      ket={siap ? (per.tunggu.length ? `${per.tunggu.length} pembayaran belum masuk` : 'Semua premi sudah dibayar') : undefined}
      alat={(
        <>
          {siap && (
            <PolicyReportExportMenu
              getSpec={laporan} label="Laporan" variant="compact" disabled={!terlihat.length}
              onExported={(f) => toast.success(`Laporan ${f.toUpperCase()} diunduh.`)} onError={() => toast.error('Laporan belum bisa dibuat. Coba lagi.')}
            />
          )}
          <button type="button" className="mj-bulat" onClick={gantiSamar} aria-pressed={samar} aria-label={samar ? 'Tampilkan nominal' : 'Sembunyikan nominal'}>{samar ? <EyeOff size={18} aria-hidden /> : <Eye size={18} aria-hidden />}</button>
          <button type="button" className="mj-bulat" onClick={() => void muat()} disabled={memuat} aria-label="Perbarui"><RefreshCw size={18} className={memuat ? 'mj-putar' : ''} aria-hidden /></button>
        </>
      )}
    >
      {memuat && orders === null ? <Kerangka angka label="Memuat pembayaran" />
        : gagal && !siap ? (
          <Grup><Kosong gagal ikon="wallet" judul="Pembayaran belum bisa dimuat" isi={gagal} tombol={{ label: 'Coba lagi', onPilih: () => void muat(), utama: true, sibuk: memuat }} /></Grup>
        ) : !siap ? (
          <Grup><Kosong ikon="wallet" judul="Belum ada pembayaran" isi="Premi yang dibayar nasabah, mitra, atau klien B2B tampil di sini." /></Grup>
        ) : (
          <>
            {gagal && <GagalSegar isi={`Data mungkin belum terbaru. ${gagal}`} label="Coba lagi" onUlang={() => void muat()} />}
            <AngkaRingkas label="Ringkasan pembayaran" angka={[
              { id: 'lunas', label: 'Order sudah dibayar', nilai: ringkas(jumlah(per.lunas)), ket: `${per.lunas.length} order`, aktif: saring === 'lunas', onPilih: () => pilih('lunas') },
              { id: 'batch', label: 'Armada B2B sudah dibayar', nilai: ringkas(jumlah(per.batch)), ket: `${per.batch.length} batch`, aktif: saring === 'batch', onPilih: () => pilih('batch') },
              { id: 'tunggu', label: 'Menunggu dibayar', nilai: ringkas(jumlah(per.tunggu)), ket: `${per.tunggu.length} order`, nada: per.tunggu.length ? 'emas' : undefined, aktif: saring === 'tunggu', onPilih: () => pilih('tunggu') },
            ]} />
            <div className="mj-hal__saring">
              <KotakCari nilai={kata} onUbah={setKata} petunjuk="Cari nama, nomor, atau produk" labelHapus="Hapus kata pencarian" />
              <SaringKeping<Saring>
                label="Saring pembayaran" nilai={saring} semua="semua" onPilih={setSaring}
                pilihan={[{ id: 'semua', label: 'Semua' }, { id: 'lunas', label: 'Lunas', hitung: per.lunas.length }, { id: 'batch', label: 'Armada B2B', hitung: per.batch.length }, { id: 'tunggu', label: 'Menunggu dibayar', hitung: per.tunggu.length }, { id: 'lain', label: 'Gagal atau kedaluwarsa', hitung: per.lain.length }]}
              />
            </div>
            {tunggu.length > 0 && <Grup judul="Menunggu dibayar" hitung={tunggu.length}>{tunggu.map(baris)}</Grup>}
            {armada.length > 0 && <Grup judul="Armada B2B yang sudah dibayar" hitung={armada.length}>{armada.map(baris)}</Grup>}
            {riwayat.map((g) => <Grup key={g.bulan} judul={g.bulan} hitung={g.isi.length}>{g.isi.map(baris)}</Grup>)}
            {!terlihat.length && <Grup><Kosong ikon="document" judul="Tidak ada pembayaran di saringan ini" tombol={{ label: 'Tampilkan semua', onPilih: () => { setSaring('semua'); setKata(''); } }} /></Grup>}
          </>
        )}
    </Halaman>
  );
};

export default InsurerPayments;

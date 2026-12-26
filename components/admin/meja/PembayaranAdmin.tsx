// Pembayaran premi Admin (v2.95.0): setiap tagihan yang dibuat untuk nasabah,
// yang masih menunggu selalu di atas. Tautan tagihan hanya dibuka bila lolos
// safeAdminUrl(), dan tiap baris membuka order-nya bila peran ini boleh.
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ExternalLink } from 'lucide-react';
import { getAdminPayments, type SpPayment } from '../../../services/supabaseService';
import { kalimatGalat } from '../../../services/adminBerkas';
import { safeAdminUrl } from '../../../services/adminSecurity';
import { maskAmount } from '../../../services/opsInsurerSecurity';
import { idBerkas } from '../../../services/berkas';
import { namaCaraBayar } from '../../../lib/namaAdmin';
import { AngkaRingkas, Baris, GagalSegar, Grup, Kerangka, Kosong, KotakCari, SaringKeping, type BarisIsi } from '../../shared/meja/Halaman';
import { perBulan, rupiah, rupiahRingkas, tanggal } from '../../shared/meja/format';
import { AlatAdmin } from './BerandaAdmin';
import { useSamarAdmin } from './samarAdmin';

/** Baris server menempelkan order-nya; nama kolomnya sama di kedua tempat. */
type IsiOrder = { order_number?: string; client_name?: string; product_name?: string };
type Pembayaran = SpPayment & IsiOrder & { sp_policy_orders?: IsiOrder | null };
type Saring = 'semua' | 'tunggu' | 'lunas' | 'lain';
const STATUS: Record<string, { label: string; nada?: BarisIsi['nada'] }> = {
  PAID: { label: 'Lunas', nada: 'ok' }, PENDING: { label: 'Menunggu dibayar', nada: 'emas' },
  EXPIRED: { label: 'Kedaluwarsa', nada: 'merah' }, FAILED: { label: 'Gagal', nada: 'merah' }, REFUNDED: { label: 'Dikembalikan' },
};
const golongan = (p: Pembayaran): Exclude<Saring, 'semua'> => (p.status === 'PAID' ? 'lunas' : p.status === 'PENDING' ? 'tunggu' : 'lain');
const nilai = (p: Pembayaran) => Number((p.status === 'PAID' ? p.paid_amount : null) ?? p.amount) || 0;
const jumlah = (list: Pembayaran[]) => list.reduce((n, p) => n + nilai(p), 0);
const dari = (p: Pembayaran, k: keyof IsiOrder) => p[k] ?? p.sp_policy_orders?.[k];
const BATAS = 200;

const PembayaranAdmin: React.FC<{ onBerkas?: (id: string) => void }> = ({ onBerkas }) => {
  const [samar] = useSamarAdmin();
  const uang = (n: number) => maskAmount(rupiahRingkas(n), samar);
  const [rows, setRows] = useState<Pembayaran[] | null>(null);
  const [memuat, setMemuat] = useState(true);
  const [pada, setPada] = useState<number | null>(null);
  const [gagal, setGagal] = useState('');
  const [saring, setSaring] = useState<Saring>('semua');
  const [kata, setKata] = useState('');

  const muat = useCallback(async () => {
    setMemuat(true);
    try {
      setRows(await getAdminPayments(BATAS, true) as Pembayaran[]);
      setGagal(''); setPada(Date.now());
    } catch (e) {
      // Gagal memuat tidak boleh terlihat sebagai "belum ada pembayaran".
      setGagal(kalimatGalat(e, 'Periksa koneksi internet Anda, lalu coba lagi.'));
    } finally { setMemuat(false); }
  }, []);
  useEffect(() => { void muat(); }, [muat]);

  const per = useMemo(() => {
    const semua = rows ?? [];
    const ambil = (g: Saring) => semua.filter((p) => golongan(p) === g);
    return { tunggu: ambil('tunggu'), lunas: ambil('lunas'), lain: ambil('lain') };
  }, [rows]);
  const terlihat = useMemo(() => {
    const q = kata.trim().toLowerCase();
    return (rows ?? []).filter((p) => (saring === 'semua' || golongan(p) === saring)
      && (!q || [dari(p, 'order_number'), dari(p, 'client_name'), dari(p, 'product_name'), p.external_id].some((x) => x?.toLowerCase().includes(q))));
  }, [rows, saring, kata]);
  const pilih = (s: Saring) => setSaring((v) => (v === s ? 'semua' : s));

  const baris = (p: Pembayaran) => {
    const tautan = p.status === 'PENDING' ? safeAdminUrl(p.invoice_url) : null;
    const nomor = dari(p, 'order_number');
    return (
      <Baris
        key={p.id} ikon="policy" judul={dari(p, 'client_name') ?? nomor ?? 'Tanpa nama'}
        ket={[nomor, p.status === 'PAID' ? `dibayar ${tanggal(p.paid_at ?? p.updated_at)}` : `dibuat ${tanggal(p.created_at)}`, p.status === 'PAID' && namaCaraBayar(p.payment_method, p.payment_channel)].filter(Boolean).join(', ')}
        kanan={maskAmount(rupiah(nilai(p)), samar)} status={STATUS[p.status]?.label ?? 'Belum jelas'} nada={STATUS[p.status]?.nada}
        onBuka={onBerkas && p.order_id ? () => onBerkas(idBerkas('order', p.order_id)) : undefined}
        aksi={tautan && <a className="mj-b" data-kecil href={tautan} target="_blank" rel="noopener noreferrer">Buka tagihan<ExternalLink size={15} aria-hidden /></a>}
      />
    );
  };

  if (!rows) {
    return (
      <div className="mj-wadah mj-hal">
        {gagal && !memuat
          ? <Grup><Kosong gagal ikon="wallet" judul="Pembayaran belum bisa dimuat" isi={gagal} tombol={{ label: 'Coba lagi', onPilih: () => void muat(), utama: true, sibuk: memuat }} /></Grup>
          : <Kerangka angka label="Memuat pembayaran" />}
      </div>
    );
  }
  if (!rows.length) return <div className="mj-wadah mj-hal"><Grup><Kosong ikon="wallet" judul="Belum ada pembayaran" isi="Tagihan muncul di sini setelah order disetujui dan tautan bayarnya dibuat." /></Grup></div>;

  const tunggu = terlihat.filter((p) => golongan(p) === 'tunggu');
  const riwayat = perBulan(terlihat.filter((p) => golongan(p) !== 'tunggu'), (p) => p.paid_at ?? p.created_at);
  return (
    <div className="mj-wadah mj-hal">
      {gagal && <GagalSegar isi="Data terbaru belum bisa dimuat. Yang tampil adalah data terakhir." label="Coba lagi" onUlang={() => void muat()} />}
      <AngkaRingkas label="Ringkasan pembayaran" angka={[
        { id: 'tunggu', label: 'Menunggu dibayar', nilai: uang(jumlah(per.tunggu)), ket: `${per.tunggu.length} tagihan`, nada: per.tunggu.length ? 'emas' : undefined, aktif: saring === 'tunggu', onPilih: () => pilih('tunggu') },
        { id: 'lunas', label: 'Sudah dibayar', nilai: uang(jumlah(per.lunas)), ket: `${per.lunas.length} pembayaran`, aktif: saring === 'lunas', onPilih: () => pilih('lunas') },
        { id: 'lain', label: 'Gagal atau kedaluwarsa', nilai: String(per.lain.length), ket: 'Tidak jadi dibayar', aktif: saring === 'lain', onPilih: () => pilih('lain') },
      ]} />
      <div className="mj-hal__saring mj-saring-alat">
        <KotakCari nilai={kata} onUbah={setKata} petunjuk="Cari nama atau nomor order" labelHapus="Hapus kata pencarian" />
        <div className="mj-kepala__alat"><AlatAdmin menyegarkan={memuat} diperbarui={pada} onUlang={() => void muat()} /></div>
      </div>
      <SaringKeping<Saring>
        label="Saring pembayaran" nilai={saring} semua="semua" onPilih={setSaring}
        pilihan={[{ id: 'semua', label: 'Semua' }, { id: 'tunggu', label: 'Menunggu', hitung: per.tunggu.length }, { id: 'lunas', label: 'Lunas', hitung: per.lunas.length }, { id: 'lain', label: 'Gagal atau kedaluwarsa', hitung: per.lain.length }]}
      />
      {tunggu.length > 0 && <Grup judul="Menunggu dibayar" hitung={tunggu.length}>{tunggu.map(baris)}</Grup>}
      {riwayat.map((g) => <Grup key={g.bulan} judul={g.bulan} hitung={g.isi.length}>{g.isi.map(baris)}</Grup>)}
      {!terlihat.length && <Grup><Kosong ikon="document" judul="Tidak ada pembayaran di saringan ini" tombol={{ label: 'Tampilkan semua', onPilih: () => { setSaring('semua'); setKata(''); } }} /></Grup>}
      {rows.length >= BATAS && <p className="mj-hal__catatan">Yang tampil adalah {BATAS} tagihan terbaru.</p>}
    </div>
  );
};

export default PembayaranAdmin;

// Pembayaran — semua tagihan klien B2B (order armada dan polis satuan), yang
// harus dibayar selalu di atas. Tautan tagihan hanya dibuka bila lolos
// safeExternalUrl(). Tiap tagihan order membuka berkas order-nya.
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ExternalLink, RefreshCw } from 'lucide-react';
import { Language } from '../../types';
import { b2bFriendlyError, getMyB2BPayments, type B2BPaymentEntry } from '../../services/b2bBulk';
import { safeExternalUrl } from '../../services/b2bSecurity';
import {
  AngkaRingkas, Baris, GagalSegar, Grup, Halaman, Kerangka, Kosong, KotakCari, SaringKeping, type BarisIsi,
} from '../shared/meja/Halaman';
import { perBulan, rupiah, rupiahRingkas, tanggal } from '../shared/meja/format';

interface Props {
  lang: Language;
  /** Buka berkas order milik tagihan ini. */
  onBerkas?: (id: string) => void;
}

type Saring = 'semua' | 'bayar' | 'lunas' | 'lain';
const STATUS: Record<string, { nada?: BarisIsi['nada']; id: string; en: string }> = {
  PAID: { nada: 'ok', id: 'Lunas', en: 'Paid' },
  PENDING: { nada: 'emas', id: 'Harus dibayar', en: 'To pay' },
  EXPIRED: { nada: 'merah', id: 'Kedaluwarsa', en: 'Expired' },
  FAILED: { nada: 'merah', id: 'Gagal', en: 'Failed' },
  REFUNDED: { id: 'Dikembalikan', en: 'Refunded' },
};
const golongan = (r: B2BPaymentEntry): Saring => (r.status === 'PENDING' ? 'bayar' : r.status === 'PAID' ? 'lunas' : 'lain');
const jumlah = (list: B2BPaymentEntry[]) => list.reduce((s, r) => s + (r.paid_amount ?? 0), 0);
const PER_HALAMAN = 100;

const B2BPayments: React.FC<Props> = ({ lang, onBerkas }) => {
  const en = lang === Language.EN;
  const t = (id: string, eng: string) => (en ? eng : id);
  const [rows, setRows] = useState<B2BPaymentEntry[]>([]);
  const [memuat, setMemuat] = useState(true);
  const [gagal, setGagal] = useState('');
  const [adaLagi, setAdaLagi] = useState(false);
  const [saring, setSaring] = useState<Saring>('semua');
  const [kata, setKata] = useState('');

  const muat = useCallback(async (dari: number) => {
    setMemuat(true); setGagal('');
    try {
      const baru = await getMyB2BPayments({ limit: PER_HALAMAN, offset: dari });
      setRows((lama) => (dari ? [...lama, ...baru] : baru));
      setAdaLagi(baru.length === PER_HALAMAN);
    } catch (err) {
      // Galat tidak boleh tampil sebagai "Belum ada pembayaran".
      setGagal(b2bFriendlyError(err, en));
    } finally { setMemuat(false); }
  }, [en]);
  useEffect(() => { void muat(0); }, [muat]);

  const per = useMemo(() => {
    const kini = new Date();
    const bulanIni = rows.filter((r) => {
      const d = r.status === 'PAID' && r.paid_at ? new Date(r.paid_at) : null;
      return !!d && d.getFullYear() === kini.getFullYear() && d.getMonth() === kini.getMonth();
    });
    const ambil = (g: Saring) => rows.filter((r) => golongan(r) === g);
    return { bayar: ambil('bayar'), lunas: ambil('lunas'), lain: ambil('lain'), bulanIni };
  }, [rows]);

  const terlihat = useMemo(() => {
    const q = kata.trim().toLowerCase();
    return rows.filter((r) => (saring === 'semua' || golongan(r) === saring) && (!q || `${r._title} ${r._subtitle}`.toLowerCase().includes(q)));
  }, [rows, saring, kata]);
  const harusDibayar = terlihat.filter((r) => golongan(r) === 'bayar');
  const riwayat = perBulan(terlihat.filter((r) => golongan(r) !== 'bayar'), (r) => r.paid_at ?? r.created_at, en);
  const pilih = (s: Saring) => setSaring((v) => (v === s ? 'semua' : s));

  const baris = (r: B2BPaymentEntry) => {
    const s = STATUS[r.status];
    const tautan = safeExternalUrl(r.invoice_url);
    const batch = r.batch_id;
    const waktu = r.status === 'PAID' && r.paid_at ? t(`Dibayar ${tanggal(r.paid_at)}`, `Paid ${tanggal(r.paid_at, true)}`)
      : r.status === 'PENDING' && r.expired_at ? t(`Bayar sebelum ${tanggal(r.expired_at)}`, `Pay before ${tanggal(r.expired_at, true)}`)
        : t(`Dibuat ${tanggal(r.created_at)}`, `Created ${tanggal(r.created_at, true)}`);
    return (
      <Baris
        key={r.id} ikon={r._kind === 'batch' ? 'box' : 'policy'} judul={r._title} ket={[r._subtitle, waktu].filter(Boolean).join(' · ')} kanan={rupiah(r.paid_amount)}
        status={s ? (en ? s.en : s.id) : r.status} nada={s?.nada}
        onBuka={batch && onBerkas ? () => onBerkas(`batch-${batch}`) : undefined}
        aksi={tautan && (
          <a className="mj-b" data-kecil data-jenis={r.status === 'PENDING' ? 'utama' : undefined} href={tautan} target="_blank" rel="noopener noreferrer">
            {r.status === 'PENDING' ? t('Bayar', 'Pay') : t('Lihat tagihan', 'View invoice')}<ExternalLink size={15} aria-hidden />
          </a>
        )}
      />
    );
  };

  const siap = rows.length > 0;
  return (
    <Halaman
      judul={t('Pembayaran', 'Payments')} idJudul="b2b-payments-title"
      ket={siap ? (per.bayar.length ? t(`${per.bayar.length} tagihan menunggu dibayar`, `${per.bayar.length} ${per.bayar.length === 1 ? 'invoice' : 'invoices'} to pay`) : t('Semua tagihan sudah dibayar', 'All invoices are paid')) : undefined}
      alat={<button type="button" className="mj-bulat" onClick={() => void muat(0)} disabled={memuat} aria-label={t('Perbarui', 'Refresh')}><RefreshCw size={18} className={memuat ? 'mj-putar' : ''} aria-hidden /></button>}
    >
      {memuat && !siap ? <Kerangka angka label={t('Memuat pembayaran', 'Loading payments')} />
        : gagal && !siap ? (
          <Grup><Kosong gagal ikon="history" judul={t('Pembayaran belum bisa dimuat', 'Payments could not load')} isi={gagal} tombol={{ label: t('Coba lagi', 'Try again'), onPilih: () => void muat(0), utama: true, sibuk: memuat }} /></Grup>
        ) : !siap ? (
          <Grup><Kosong ikon="wallet" judul={t('Belum ada tagihan', 'No invoices yet')} isi={t('Tagihan muncul setelah Anda membuatnya di berkas order.', 'Invoices appear once you create one from an order.')} /></Grup>
        ) : (
          <>
            {gagal && <GagalSegar isi={gagal} label={t('Coba lagi', 'Try again')} onUlang={() => void muat(0)} />}
            <AngkaRingkas label={t('Ringkasan pembayaran', 'Payment summary')} angka={[
              { id: 'bayar', label: t('Harus dibayar', 'To pay'), nilai: rupiahRingkas(jumlah(per.bayar), en), ket: t(`${per.bayar.length} tagihan`, `${per.bayar.length} invoices`), nada: per.bayar.length ? 'emas' : undefined, aktif: saring === 'bayar', onPilih: () => pilih('bayar') },
              { id: 'lunas', label: t('Sudah dibayar', 'Paid'), nilai: rupiahRingkas(jumlah(per.lunas), en), ket: t(`${per.lunas.length} tagihan`, `${per.lunas.length} invoices`), aktif: saring === 'lunas', onPilih: () => pilih('lunas') },
              { id: 'bulan', label: t('Dibayar bulan ini', 'Paid this month'), nilai: rupiahRingkas(jumlah(per.bulanIni), en), ket: t(`${per.bulanIni.length} tagihan`, `${per.bulanIni.length} invoices`) },
            ]} />
            <div className="mj-hal__saring">
              <KotakCari nilai={kata} onUbah={setKata} petunjuk={t('Cari nomor order atau polis', 'Search order or policy')} labelHapus={t('Hapus kata pencarian', 'Clear search')} />
              <SaringKeping<Saring>
                label={t('Saring tagihan', 'Filter invoices')} nilai={saring} semua="semua" onPilih={setSaring}
                pilihan={[{ id: 'semua', label: t('Semua', 'All') }, { id: 'bayar', label: t('Harus dibayar', 'To pay'), hitung: per.bayar.length }, { id: 'lunas', label: t('Lunas', 'Paid'), hitung: per.lunas.length }, { id: 'lain', label: t('Gagal atau kedaluwarsa', 'Failed or expired'), hitung: per.lain.length }]}
              />
            </div>
            {harusDibayar.length > 0 && <Grup judul={t('Harus dibayar', 'To pay')} hitung={harusDibayar.length}>{harusDibayar.map(baris)}</Grup>}
            {riwayat.map((g) => <Grup key={g.bulan} judul={g.bulan} hitung={g.isi.length}>{g.isi.map(baris)}</Grup>)}
            {!terlihat.length && <Grup><Kosong ikon="document" judul={t('Tidak ada tagihan di saringan ini', 'No invoices in this filter')} tombol={{ label: t('Tampilkan semua', 'Show all'), onPilih: () => { setSaring('semua'); setKata(''); } }} /></Grup>}
            {adaLagi && <button type="button" className="mj-lagi" disabled={memuat} onClick={() => void muat(rows.length)}>{memuat ? t('Memuat', 'Loading') : t('Tampilkan yang lebih lama', 'Show older')}</button>}
            <p className="mj-hal__catatan">{t('Tagihan dan kuitansi terbit lewat gerbang pembayaran resmi SurePath. Untuk pencocokan pembukuan, hubungi SurePath.', 'Invoices and receipts are issued through SurePath\'s official payment gateway. For reconciliation, contact SurePath.')}</p>
          </>
        )}
    </Halaman>
  );
};

export default B2BPayments;

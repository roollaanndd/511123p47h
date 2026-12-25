// Riwayat Aktivitas — siapa melakukan apa di akun klien B2B, dikelompokkan per
// hari. Nama staf, alamat IP, dan path penyimpanan sudah disaring di server.
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { Language } from '../../types';
import { b2bFriendlyError, getMyB2BActivity, type SpB2BActivityEntry } from '../../services/b2bBulk';
import { Baris, GagalSegar, Grup, Halaman, Kerangka, Kosong, KotakCari, SaringKeping } from '../shared/meja/Halaman';
import type { PaperIconName } from '../shared/meja/ikon';

interface Props {
  lang: Language;
  onBerkas?: (id: string) => void;
}

type Golongan = 'semua' | 'order' | 'bayar' | 'tawaran' | 'klaim';

const AKSI: Record<string, { id: string; en: string }> = {
  bulk_batch_created: { id: 'Order dibuat', en: 'Order created' },
  bulk_batch_viewed: { id: 'Order dibuka', en: 'Order viewed' },
  bulk_batch_cancelled: { id: 'Order dibatalkan', en: 'Order cancelled' },
  bulk_batch_cancelled_by_admin: { id: 'Order dibatalkan SurePath', en: 'Order cancelled by SurePath' },
  bulk_batch_expired: { id: 'Order kedaluwarsa otomatis', en: 'Order expired automatically' },
  bulk_invoice_created: { id: 'Tagihan dibuat', en: 'Invoice created' },
  bulk_paid: { id: 'Pembayaran diterima', en: 'Payment received' },
  bulk_invoice_expired: { id: 'Tagihan kedaluwarsa', en: 'Invoice expired' },
  bulk_insurer_assigned: { id: 'Asuransi ditugaskan', en: 'Insurer assigned' },
  bulk_master_policy_issued: { id: 'Polis induk terbit', en: 'Master policy issued' },
  bulk_insurer_uploaded_master_policy: { id: 'Polis induk diunggah', en: 'Master policy uploaded' },
  bulk_source_file_downloaded: { id: 'File sumber diunduh', en: 'Source file downloaded' },
  claim_submitted: { id: 'Klaim dilaporkan', en: 'Claim reported' },
  claim_answered: { id: 'Permintaan klaim dijawab', en: 'Claim request answered' },
  quote_decided: { id: 'Keputusan penawaran', en: 'Quote decided' },
};

const golonganAksi = (aksi: string): Golongan => (aksi.includes('claim') ? 'klaim' : aksi.includes('paid') || aksi.includes('invoice') ? 'bayar' : aksi.includes('quote') ? 'tawaran' : 'order');
const ikonAksi = (aksi: string): PaperIconName => (aksi.includes('claim') ? 'claims' : aksi.includes('quote') ? 'quote'
  : aksi.includes('paid') || aksi.includes('invoice') ? 'wallet'
    : aksi.includes('download') ? 'download'
      : aksi.includes('policy') || aksi.includes('insurer') ? 'policy' : 'box');
const PER_HALAMAN = 50;

const B2BAuditLog: React.FC<Props> = ({ lang, onBerkas }) => {
  const en = lang === Language.EN;
  const t = (id: string, eng: string) => (en ? eng : id);
  const [entri, setEntri] = useState<SpB2BActivityEntry[]>([]);
  const [memuat, setMemuat] = useState(true);
  const [gagal, setGagal] = useState('');
  const [adaLagi, setAdaLagi] = useState(false);
  const [golongan, setGolongan] = useState<Golongan>('semua');
  const [kata, setKata] = useState('');

  const muat = useCallback(async (dari: number) => {
    setMemuat(true); setGagal('');
    try {
      const baru = await getMyB2BActivity({ limit: PER_HALAMAN, offset: dari });
      setEntri((lama) => (dari ? [...lama, ...baru] : baru));
      setAdaLagi(baru.length === PER_HALAMAN);
    } catch (err) { setGagal(b2bFriendlyError(err, en)); }
    finally { setMemuat(false); }
  }, [en]);
  useEffect(() => { void muat(0); }, [muat]);

  const pelaku = (peran: string | null) => (peran === 'B2B_CLIENT' ? t('Anda', 'You')
    : peran === 'ADMIN' || peran === 'MASTER_ADMIN' ? 'SurePath'
      : peran === 'INSURER' ? t('Asuransi', 'Insurer') : t('Otomatis', 'Automatic'));
  const hitung = (g: Golongan) => entri.filter((e) => golonganAksi(e.action) === g).length;

  const hari = useMemo(() => {
    const q = kata.trim().toLowerCase();
    const cocok = entri.filter((e) => (golongan === 'semua' || golonganAksi(e.action) === golongan)
      && (!q || `${e.summary ?? ''} ${e.batch_number ?? ''} ${AKSI[e.action]?.id ?? ''} ${AKSI[e.action]?.en ?? ''}`.toLowerCase().includes(q)));
    const nama = (iso: string) => {
      const d = new Date(iso); const kini = new Date(); const kemarin = new Date(kini.getTime() - 86_400_000);
      if (d.toDateString() === kini.toDateString()) return en ? 'Today' : 'Hari ini';
      if (d.toDateString() === kemarin.toDateString()) return en ? 'Yesterday' : 'Kemarin';
      return d.toLocaleDateString(en ? 'en-GB' : 'id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    };
    const peta = new Map<string, SpB2BActivityEntry[]>();
    for (const e of cocok) { const k = nama(e.created_at); peta.set(k, [...(peta.get(k) ?? []), e]); }
    return [...peta];
  }, [entri, golongan, kata, en]);

  const siap = entri.length > 0;
  return (
    <Halaman
      judul={t('Riwayat Aktivitas', 'Activity')} idJudul="b2b-audit-title" ket={t('Semua yang terjadi di akun perusahaan Anda', 'Everything that happened in your company account')}
      alat={<button type="button" className="mj-bulat" onClick={() => void muat(0)} disabled={memuat} aria-label={t('Perbarui', 'Refresh')}><RefreshCw size={18} className={memuat ? 'mj-putar' : ''} aria-hidden /></button>}
    >
      {memuat && !siap ? <Kerangka label={t('Memuat riwayat', 'Loading activity')} />
        : gagal && !siap ? (
          <Grup><Kosong gagal ikon="history" judul={t('Riwayat belum bisa dimuat', 'Activity could not load')} isi={gagal} tombol={{ label: t('Coba lagi', 'Try again'), onPilih: () => void muat(0), utama: true, sibuk: memuat }} /></Grup>
        ) : !siap ? (
          <Grup><Kosong ikon="history" judul={t('Belum ada aktivitas', 'No activity yet')} isi={t('Order, tagihan, dan keputusan penawaran akan tercatat di sini.', 'Orders, invoices, and quote decisions will be recorded here.')} /></Grup>
        ) : (
          <>
            {gagal && <GagalSegar isi={gagal} label={t('Coba lagi', 'Try again')} onUlang={() => void muat(0)} />}
            <div className="mj-hal__saring">
              <KotakCari nilai={kata} onUbah={setKata} petunjuk={t('Cari kejadian atau nomor order', 'Search events or orders')} labelHapus={t('Hapus kata pencarian', 'Clear search')} />
              <SaringKeping<Golongan>
                label={t('Saring aktivitas', 'Filter activity')} nilai={golongan} semua="semua" onPilih={setGolongan}
                pilihan={[{ id: 'semua', label: t('Semua', 'All') }, { id: 'order', label: t('Order dan polis', 'Orders and policies'), hitung: hitung('order') }, { id: 'bayar', label: t('Pembayaran', 'Payments'), hitung: hitung('bayar') }, { id: 'tawaran', label: t('Penawaran', 'Quotes'), hitung: hitung('tawaran') }, { id: 'klaim', label: t('Klaim', 'Claims'), hitung: hitung('klaim') }]}
              />
            </div>
            {hari.map(([nama, isi]) => (
              <Grup key={nama} judul={nama}>
                {isi.map((e) => {
                  const batch = e.batch_id;
                  return (
                    <Baris
                      key={e.id} ikon={ikonAksi(e.action)} judul={AKSI[e.action] ? (en ? AKSI[e.action].en : AKSI[e.action].id) : t('Aktivitas lain', 'Other activity')}
                      ket={e.summary || e.batch_number || ''}
                      kanan={new Date(e.created_at).toLocaleTimeString(en ? 'en-GB' : 'id-ID', { hour: '2-digit', minute: '2-digit' })}
                      status={pelaku(e.actor_role)} onBuka={batch && onBerkas ? () => onBerkas(`batch-${batch}`) : undefined}
                    />
                  );
                })}
              </Grup>
            ))}
            {!hari.length && <Grup><Kosong ikon="history" judul={t('Tidak ada aktivitas di saringan ini', 'No activity in this filter')} tombol={{ label: t('Tampilkan semua', 'Show all'), onPilih: () => { setGolongan('semua'); setKata(''); } }} /></Grup>}
            {adaLagi && <button type="button" className="mj-lagi" disabled={memuat} onClick={() => void muat(entri.length)}>{memuat ? t('Memuat', 'Loading') : t('Tampilkan yang lebih lama', 'Show older')}</button>}
          </>
        )}
    </Halaman>
  );
};

export default B2BAuditLog;

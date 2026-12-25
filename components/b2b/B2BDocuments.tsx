// Dokumen — polis induk tiap order. Alamat bertanda tangan (berlaku 5 menit)
// diminta saat dokumen dibuka, bukan saat layar dimuat, sehingga tautannya
// tidak pernah sudah mati ketika dipilih. Protokolnya diperiksa safeExternalUrl.
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Download, RefreshCw } from 'lucide-react';
import { Language } from '../../types';
import {
  b2bFriendlyError, getMyB2BBatchesWithDocuments, getMyB2BMasterPolicyUrl, type SpB2BBatchWithSignedUrl,
} from '../../services/b2bBulk';
import { safeExternalUrl } from '../../services/b2bSecurity';
import { GagalSegar, Grup, Halaman, Kerangka, Kosong, KotakCari, Baris } from '../shared/meja/Halaman';
import { Tombol } from '../shared/meja/Meja';
import { tanggal } from '../shared/meja/format';
import { useToast } from '../ui/Toast';

interface Props {
  lang: Language;
  onBerkas?: (id: string) => void;
}

/** Polis induk tersedia bila order terbit dan path penyimpanannya ada (bukan URL lama). */
const bisaDiunduh = (b: SpB2BBatchWithSignedUrl) =>
  b.status === 'ISSUED' && !!b.master_policy_document_url && !b.master_policy_document_url.startsWith('http');
const tautanLama = (b: SpB2BBatchWithSignedUrl) => !!b.master_policy_document_url?.startsWith('http');

const B2BDocuments: React.FC<Props> = ({ lang, onBerkas }) => {
  const en = lang === Language.EN;
  const t = useCallback((id: string, eng: string) => (en ? eng : id), [en]);
  const toast = useToast();
  const [batches, setBatches] = useState<SpB2BBatchWithSignedUrl[]>([]);
  const [memuat, setMemuat] = useState(true);
  const [gagal, setGagal] = useState('');
  const [membuka, setMembuka] = useState<string | null>(null);
  const [kata, setKata] = useState('');

  const muat = useCallback(async () => {
    setMemuat(true); setGagal('');
    try { setBatches(await getMyB2BBatchesWithDocuments()); }
    catch (err) { setGagal(b2bFriendlyError(err, en)); }
    finally { setMemuat(false); }
  }, [en]);
  useEffect(() => { void muat(); }, [muat]);

  // Jendela dibuka dulu (agar tidak diblokir), lalu diarahkan ke alamat segar.
  const buka = async (b: SpB2BBatchWithSignedUrl) => {
    if (membuka) return;
    setMembuka(b.id);
    const win = window.open('', '_blank');
    try {
      const url = safeExternalUrl(await getMyB2BMasterPolicyUrl(b.id));
      if (!url) throw new Error('Dokumen belum tersedia.');
      if (win) { win.opener = null; win.location.href = url; } else window.open(url, '_blank', 'noopener,noreferrer');
    } catch (err) {
      win?.close();
      toast.error(b2bFriendlyError(err, en));
    } finally { setMembuka(null); }
  };

  const terlihat = useMemo(() => {
    const q = kata.trim().toLowerCase();
    return batches.filter((b) => b.status !== 'CANCELLED' && (!q || `${b.batch_number} ${b.master_policy_number ?? ''} ${b.insurer_name ?? ''}`.toLowerCase().includes(q)));
  }, [batches, kata]);
  const terbit = terlihat.filter((b) => b.status === 'ISSUED');
  const belum = terlihat.filter((b) => b.status !== 'ISSUED');
  const jumlahSiap = batches.filter(bisaDiunduh).length;
  const siap = batches.length > 0;

  const baris = (b: SpB2BBatchWithSignedUrl) => {
    const terbitSudah = b.status === 'ISSUED';
    return (
      <Baris
        key={b.id} ikon={terbitSudah ? 'policy' : 'box'}
        judul={terbitSudah ? b.master_policy_number ?? b.batch_number : b.batch_number}
        ket={[terbitSudah && b.master_policy_number ? b.batch_number : '', b.insurer_name ?? '', t(`${b.item_count} unit`, `${b.item_count} units`), terbitSudah && b.issued_at ? t(`terbit ${tanggal(b.issued_at)}`, `issued ${tanggal(b.issued_at, true)}`) : ''].filter(Boolean).join(' · ')}
        status={terbitSudah ? (tautanLama(b) ? t('Minta tautan baru ke SurePath', 'Ask SurePath for a new link') : undefined)
          : b.status === 'PAID' ? t('Polis sedang diterbitkan', 'Policy being issued') : t('Belum dibayar', 'Not paid yet')}
        nada={tautanLama(b) ? 'emas' : undefined}
        onBuka={onBerkas ? () => onBerkas(`batch-${b.id}`) : undefined}
        samping
        aksi={bisaDiunduh(b) && (
          <Tombol kecil onClick={() => void buka(b)} sibuk={membuka === b.id} disabled={!!membuka} aria-label={t(`Unduh polis ${b.master_policy_number ?? b.batch_number}`, `Download policy ${b.master_policy_number ?? b.batch_number}`)}>
            {membuka !== b.id && <Download size={16} aria-hidden />}<span>{t('Unduh polis', 'Download policy')}</span>
          </Tombol>
        )}
      />
    );
  };

  return (
    <Halaman
      judul={t('Dokumen', 'Documents')} idJudul="b2b-documents-title"
      ket={siap ? t(`${jumlahSiap} polis bisa diunduh`, `${jumlahSiap} ${jumlahSiap === 1 ? 'policy' : 'policies'} to download`) : undefined}
      alat={<button type="button" className="mj-bulat" onClick={() => void muat()} disabled={memuat} aria-label={t('Perbarui', 'Refresh')}><RefreshCw size={18} className={memuat ? 'mj-putar' : ''} aria-hidden /></button>}
    >
      {memuat && !siap ? <Kerangka label={t('Memuat dokumen', 'Loading documents')} />
        : gagal && !siap ? (
          <Grup><Kosong gagal ikon="history" judul={t('Dokumen belum bisa dimuat', 'Documents could not load')} isi={gagal} tombol={{ label: t('Coba lagi', 'Try again'), onPilih: () => void muat(), utama: true, sibuk: memuat }} /></Grup>
        ) : !siap ? (
          <Grup><Kosong ikon="document" judul={t('Belum ada dokumen', 'No documents yet')} isi={t('Polis induk muncul di sini setelah order Anda dibayar dan diterbitkan asuransi.', 'Master policies appear here once your order is paid and issued by the insurer.')} /></Grup>
        ) : (
          <>
            {gagal && <GagalSegar isi={gagal} label={t('Coba lagi', 'Try again')} onUlang={() => void muat()} />}
            <div className="mj-hal__saring"><KotakCari nilai={kata} onUbah={setKata} petunjuk={t('Cari nomor polis, order, atau asuransi', 'Search policy, order, or insurer')} labelHapus={t('Hapus kata pencarian', 'Clear search')} /></div>
            {terbit.length > 0 && <Grup judul={t('Polis terbit', 'Issued policies')} hitung={terbit.length}>{terbit.map(baris)}</Grup>}
            {belum.length > 0 && <Grup judul={t('Belum terbit', 'Not issued yet')} hitung={belum.length}>{belum.map(baris)}</Grup>}
            {!terlihat.length && <Grup><Kosong ikon="document" judul={t('Tidak ada dokumen dengan kata itu', 'No documents match that')} tombol={{ label: t('Tampilkan semua', 'Show all'), onPilih: () => setKata('') }} /></Grup>}
            <p className="mj-hal__catatan">{t('Setiap unduhan memakai tautan baru yang berlaku 5 menit.', 'Each download uses a fresh link that is valid for 5 minutes.')}</p>
          </>
        )}
    </Halaman>
  );
};

export default B2BDocuments;

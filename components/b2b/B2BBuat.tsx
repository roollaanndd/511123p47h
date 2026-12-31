// Buat pengajuan — satu pintu untuk semua yang bisa diajukan klien B2B
// (v2.112.0). Dulu empat menu terpisah: Kalkulator, Order Unit, Impor Massal,
// dan Pengajuan Lain. Formulirnya tetap sama; di sini klien cukup memilih apa
// yang mau dilindungi.
import React, { useState } from 'react';
import { Trash2 } from 'lucide-react';
import { Language } from '../../types';
import { Baris, Grup, Halaman } from '../shared/meja/Halaman';
import { Tombol } from '../shared/meja/Meja';
import { kapan } from '../shared/meja/format';
import { B2B_ORDER_DRAFT_DAYS, clearB2BOrderDraft, loadB2BOrderDraft } from '../../services/b2bOrderDraft';
import { PILIHAN_BUAT, type DuaBahasa } from './menuB2B';

interface Props {
  clientId: string;
  lang: Language;
  onNavigate: (tujuan: string) => void;
  /** Membuka lagi order satu kendaraan yang belum dikirim. */
  onLanjutkan: () => void;
}

const B2BBuat: React.FC<Props> = ({ clientId, lang, onNavigate, onLanjutkan }) => {
  const en = lang === Language.EN;
  const p = (x: DuaBahasa) => x[en ? 0 : 1];
  const [draf, setDraf] = useState(() => loadB2BOrderDraft(clientId));
  const namaDraf = [draf?.values.make, draf?.values.model, draf?.values.modelYear].filter(Boolean).join(' ') || p(['Vehicle not chosen yet', 'Kendaraan belum dipilih']);

  const daftar = (grup: 'kendaraan' | 'lainnya') => PILIHAN_BUAT.filter((x) => x.grup === grup).map((x) => (
    <Baris key={x.id} ikon={x.ikon} judul={p(x.judul)} ket={p(x.isi)} status={p(x.tombol)} nada="ok" onBuka={() => onNavigate(x.tuju)} />
  ));

  return (
    <Halaman
      judul={p(['Create a request', 'Buat pengajuan'])} idJudul="b2b-buat-title"
      ket={p(['Choose what you want to protect. We guide you through the next steps.', 'Pilih yang mau dilindungi. Langkah berikutnya kami pandu.'])}
    >
      {draf && (
        <Grup judul={p(['Continue what you saved', 'Lanjutkan yang tersimpan'])}>
          <Baris
            ikon="car" judul={namaDraf} samping
            ket={en
              ? `Saved ${kapan(draf.updatedAt, true).toLowerCase()}, kept for ${B2B_ORDER_DRAFT_DAYS} days`
              : `Disimpan ${kapan(draf.updatedAt).toLowerCase()}, bertahan ${B2B_ORDER_DRAFT_DAYS} hari`}
            status={p(['Continue', 'Lanjutkan'])} nada="ok" onBuka={onLanjutkan}
            aksi={(
              <Tombol kecil jenis="polos" aria-label={p(['Delete the saved order', 'Hapus order tersimpan'])} onClick={() => { clearB2BOrderDraft(clientId); setDraf(null); }}>
                <Trash2 size={17} aria-hidden /><span>{p(['Delete', 'Hapus'])}</span>
              </Tombol>
            )}
          />
        </Grup>
      )}
      <Grup judul={p(['Vehicles', 'Kendaraan'])}>{daftar('kendaraan')}</Grup>
      <Grup judul={p(['Other cover', 'Lainnya'])}>{daftar('lainnya')}</Grup>
    </Halaman>
  );
};

export default B2BBuat;

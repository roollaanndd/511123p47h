// Tanya jawab — dipakai Bantuan Portal B2B dan Portal Asuransi. Satu jawaban
// terbuka pada satu waktu, dan jawaban bisa membawa tombol ke menunya.
import React, { useId, useMemo, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { Kosong, KotakCari, SaringKeping } from './Halaman';
import { Tombol } from './Meja';

export interface ButirTanya { id: string; kelompok: string; tanya: string; jawab: string; tuju?: { label: string; onPilih: () => void } }
interface LabelTanya { cari: string; hapus: string; semua: string; saring: string; kosong: string; tampilkan: string }

const LABEL_ID: LabelTanya = {
  cari: 'Cari pertanyaan', hapus: 'Hapus kata pencarian', semua: 'Semua', saring: 'Saring topik',
  kosong: 'Tidak ada jawaban dengan kata itu', tampilkan: 'Tampilkan semua',
};

const Tanya: React.FC<{ isi: ButirTanya[]; label?: LabelTanya }> = ({ isi, label = LABEL_ID }) => {
  const dasar = useId();
  const [kata, setKata] = useState('');
  const [topik, setTopik] = useState('');
  const [buka, setBuka] = useState<string | null>(isi[0]?.id ?? null);
  const topikAda = useMemo(() => [...new Set(isi.map((x) => x.kelompok))], [isi]);
  const terlihat = useMemo(() => {
    const q = kata.trim().toLowerCase();
    return isi.filter((x) => (!topik || x.kelompok === topik) && (!q || `${x.tanya} ${x.jawab} ${x.kelompok}`.toLowerCase().includes(q)));
  }, [isi, kata, topik]);

  return (
    <>
      <div className="mj-hal__saring">
        <KotakCari nilai={kata} onUbah={setKata} petunjuk={label.cari} labelHapus={label.hapus} />
        <SaringKeping label={label.saring} nilai={topik} semua="" onPilih={setTopik} pilihan={[{ id: '', label: label.semua }, ...topikAda.map((k) => ({ id: k, label: k }))]} />
      </div>
      <div className="mj-kartu mj-tanya">
        {terlihat.map((x) => {
          const terbuka = buka === x.id;
          const panel = `${dasar}-${x.id}`;
          return (
            <div key={x.id} data-buka={terbuka || undefined}>
              <h3><button type="button" aria-expanded={terbuka} aria-controls={panel} onClick={() => setBuka(terbuka ? null : x.id)}><span>{x.tanya}</span><ChevronDown size={18} aria-hidden /></button></h3>
              <div id={panel} className="mj-tanya__isi"><div><p>{x.jawab}</p>{x.tuju && <Tombol kecil onClick={x.tuju.onPilih}>{x.tuju.label}</Tombol>}</div></div>
            </div>
          );
        })}
        {!terlihat.length && <Kosong ikon="help" judul={label.kosong} tombol={{ label: label.tampilkan, onPilih: () => { setKata(''); setTopik(''); } }} />}
      </div>
    </>
  );
};

export default Tanya;

// Foto kejadian untuk klaim: pilih beberapa sekaligus, lihat, hapus, ulangi yang
// gagal. Foto besar dikecilkan di browser supaya terkirim di sinyal lemah.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AlertCircle, Camera, Loader2, RotateCcw, X } from 'lucide-react';
import { compressPhoto } from '../../../services/agentKyc';
import { unggahFotoKlaim } from '../../../services/b2bClaims';

export interface FotoBaru { kunci: string; lihat: string; keadaan: 'kirim' | 'ok' | 'gagal'; url: string | null; file: File }

export interface KumpulanFoto {
  foto: FotoBaru[];
  sibuk: boolean;
  urls: string[];
  sisa: number;
  tambah: (files: FileList | null) => void;
  hapus: (kunci: string) => void;
  ulang: (kunci: string) => void;
  kosongkan: () => void;
}

/** Di bawah batas ini foto dikirim apa adanya, supaya jejak keasliannya tetap ada. */
const BESAR = 3.8 * 1024 * 1024;
let nomor = 0;

export function useFotoKlaim(maks: number): KumpulanFoto {
  const [foto, setFoto] = useState<FotoBaru[]>([]);
  const kini = useRef<FotoBaru[]>([]);
  kini.current = foto;
  // Pratinjau memakai memori browser; dilepas saat formulirnya pergi.
  useEffect(() => () => { kini.current.forEach((f) => URL.revokeObjectURL(f.lihat)); }, []);

  const kirim = useCallback(async (f: FotoBaru) => {
    setFoto((p) => p.map((x) => (x.kunci === f.kunci ? { ...x, keadaan: 'kirim' } : x)));
    const kecil = f.file.size > BESAR ? await compressPhoto(f.file) : f.file;
    const file = kecil instanceof File ? kecil : new File([kecil], 'klaim.jpg', { type: kecil.type || 'image/jpeg' });
    const url = await unggahFotoKlaim(file).catch(() => null);
    setFoto((p) => p.map((x) => (x.kunci === f.kunci ? { ...x, keadaan: url ? 'ok' : 'gagal', url } : x)));
  }, []);

  const tambah = useCallback((files: FileList | null) => {
    const ruang = maks - kini.current.length;
    const baru = Array.from(files ?? []).filter((f) => f.type.startsWith('image/')).slice(0, Math.max(0, ruang))
      .map((file): FotoBaru => ({ kunci: `foto-${++nomor}`, lihat: URL.createObjectURL(file), keadaan: 'kirim', url: null, file }));
    if (!baru.length) return;
    setFoto((p) => [...p, ...baru]);
    void (async () => { for (const f of baru) await kirim(f); })();
  }, [kirim, maks]);

  const hapus = useCallback((kunci: string) => {
    setFoto((p) => { const f = p.find((x) => x.kunci === kunci); if (f) URL.revokeObjectURL(f.lihat); return p.filter((x) => x.kunci !== kunci); });
  }, []);
  const ulang = useCallback((kunci: string) => { const f = kini.current.find((x) => x.kunci === kunci); if (f) void kirim(f); }, [kirim]);
  const kosongkan = useCallback(() => { kini.current.forEach((f) => URL.revokeObjectURL(f.lihat)); setFoto([]); }, []);

  return {
    foto, sibuk: foto.some((f) => f.keadaan === 'kirim'), urls: foto.filter((f) => f.keadaan === 'ok' && f.url).map((f) => f.url!),
    sisa: Math.max(0, maks - foto.length), tambah, hapus, ulang, kosongkan,
  };
}

const UnggahFoto: React.FC<{ kumpulan: KumpulanFoto; en: boolean; judul: string; petunjuk: string }> = ({ kumpulan, en, judul, petunjuk }) => {
  const { foto, sisa, tambah, hapus, ulang } = kumpulan;
  const t = (id: string, eng: string) => (en ? eng : id);
  const [atas, setAtas] = useState(false);
  return (
    <>
      {foto.length > 0 && (
        <ul className="mj-muat-foto" aria-live="polite">
          {foto.map((f, i) => (
            <li key={f.kunci} data-keadaan={f.keadaan}>
              <img src={f.lihat} alt={t(`Foto ${i + 1}`, `Photo ${i + 1}`)} />
              {f.keadaan === 'kirim' && <span role="status"><Loader2 size={20} className="mj-putar" aria-hidden />{t('Mengirim', 'Sending')}</span>}
              {f.keadaan === 'gagal' && <button type="button" onClick={() => ulang(f.kunci)}><AlertCircle size={18} aria-hidden />{t('Gagal, coba lagi', 'Failed, try again')}<RotateCcw size={15} aria-hidden /></button>}
              <button type="button" data-hapus="" onClick={() => hapus(f.kunci)} aria-label={t(`Hapus foto ${i + 1}`, `Remove photo ${i + 1}`)}><X size={16} aria-hidden /></button>
            </li>
          ))}
        </ul>
      )}
      {sisa > 0 && (
        <label
          className="mj-jatuh" data-atas={atas || undefined}
          onDragOver={(e) => { e.preventDefault(); setAtas(true); }} onDragLeave={() => setAtas(false)}
          onDrop={(e) => { e.preventDefault(); setAtas(false); tambah(e.dataTransfer.files); }}
        >
          <Camera size={22} aria-hidden />
          <span>{foto.length ? t(`Tambah foto, sisa ${sisa}`, `Add photos, ${sisa} left`) : judul}</span>
          <small>{petunjuk}</small>
          <input type="file" accept="image/*" multiple onChange={(e) => { tambah(e.target.files); e.target.value = ''; }} />
        </label>
      )}
    </>
  );
};

export default UnggahFoto;

// Daftar dokumen di dalam berkas: gambar terbuka penuh di tempat, file lain di
// tab baru. Dipakai Portal Asuransi dan Admin (dipisah dari IsiAsuransi, v2.94.0).
import React, { useState } from 'react';
import { ExternalLink } from 'lucide-react';
import { FotoPenuh } from './Lembar';
import { PaperIcon } from './ikon';

export const Memuat: React.FC<{ label: string }> = ({ label }) => (
  <div className="mj-skel" role="status" aria-label={label}>{[0, 1, 2].map((i) => <i key={i} style={{ height: 52, borderRadius: 12 }} />)}</div>
);

export interface Dok { id: string; nama: string; ket: string; url: string | null; foto: boolean; /** Kalimat bila memang belum ada filenya. */ tanpaTautan?: string }

export const DaftarDok: React.FC<{ dok: Dok[]; kosong: string }> = ({ dok, kosong }) => {
  const [foto, setFoto] = useState<{ url: string; nama: string } | null>(null);
  if (!dok.length) return <p className="mj-sepi">{kosong}</p>;
  return (
    <>
      <ul className="mj-dok">
        {dok.map((d) => (
          <li key={d.id}>
            <button type="button" disabled={!d.url} onClick={() => { if (!d.url) return; if (d.foto) setFoto({ url: d.url, nama: d.nama }); else window.open(d.url, '_blank', 'noopener,noreferrer'); }}>
              {d.foto && d.url ? <img src={d.url} alt="" loading="lazy" /> : <PaperIcon name="document" size={36} />}
              <span><b>{d.nama}</b><small>{d.url ? d.ket : d.tanpaTautan ?? 'Tautannya tidak tersedia'}</small></span>
              {d.url && !d.foto && <ExternalLink size={17} aria-hidden />}
            </button>
          </li>
        ))}
      </ul>
      <FotoPenuh foto={foto} onTutup={() => setFoto(null)} labelTutup="Tutup foto" />
    </>
  );
};

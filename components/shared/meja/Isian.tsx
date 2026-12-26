// Isian yang sama di panel Portal Asuransi dan Admin: alasan siap pakai plus
// catatan bebas, dan pemilih PDF polis (dipisah dari PanelAsuransi, v2.94.0).
import React, { useState } from 'react';
import { FileCheck2 } from 'lucide-react';
import { appendTemplate } from '../../../services/insurerOrderQueue';
import { validatePolicyPdfFile } from '../../../services/opsInsurerSecurity';
import { ukuranFile } from './format';

/** Kalimat dari server bila layak dibaca orang, selain itu kalimat umumnya. */
export const pesan = (e: unknown, umum: string) => {
  const m = e instanceof Error ? e.message.trim() : '';
  return m && !/[_{}]|\b(error|failed|invalid|null|undefined)\b/i.test(m) ? m : umum;
};

/** Alasan siap pakai plus catatan bebas; dipakai permintaan dokumen dan penolakan. */
export const Catatan: React.FC<{ label: string; pilihan: string[]; nilai: string; onUbah: (v: string) => void; contoh: string }> = ({ label, pilihan, nilai, onUbah, contoh }) => (
  <>
    {pilihan.length > 0 && (
      <div className="mj-keping" role="group" aria-label="Kalimat siap pakai">
        {pilihan.map((p) => {
          const ada = nilai.includes(p);
          return <button key={p} type="button" aria-pressed={ada} onClick={() => onUbah(ada ? nilai.replace(p, '').replace(/\s{2,}/g, ' ').trim() : appendTemplate(nilai, p))}>{p}</button>;
        })}
      </div>
    )}
    <label className="mj-isian">{label}<textarea rows={3} maxLength={1000} value={nilai} onChange={(e) => onUbah(e.target.value)} placeholder={contoh} /></label>
  </>
);

export const PilihPdf: React.FC<{ file: File | null; onPilih: (f: File | null, galat: string) => void }> = ({ file, onPilih }) => {
  const [atas, setAtas] = useState(false);
  const terima = (f: File | undefined) => {
    if (!f) return;
    const cek = validatePolicyPdfFile(f);
    if ('error' in cek) onPilih(null, cek.error); else onPilih(f, '');
  };
  return (
    <label
      className="mj-jatuh" data-atas={atas || undefined}
      onDragOver={(e) => { e.preventDefault(); setAtas(true); }} onDragLeave={() => setAtas(false)}
      onDrop={(e) => { e.preventDefault(); setAtas(false); terima(e.dataTransfer.files[0]); }}
    >
      {file && <FileCheck2 size={24} aria-hidden />}
      <span>{file ? file.name : 'Pilih atau seret PDF polis ke sini'}</span>
      <small>{file ? `${ukuranFile(file.size)}, pilih lagi untuk mengganti` : 'Hanya PDF, paling besar 15 MB'}</small>
      <input type="file" accept="application/pdf" onChange={(e) => { terima(e.target.files?.[0]); e.target.value = ''; }} />
    </label>
  );
};

// Bagian kecil yang dipakai layar Polis manual: kolom isian, uang, dan linimasa.
import React, { useMemo, useState } from 'react';
import { FileText, ImageIcon, Loader2, Upload } from 'lucide-react';
import { drawnEvents, offlineDocumentUrl, offlineEventText, type OfflineCase, type OfflineDocument } from '../../../../services/offlinePolicies';
import { CHANNELS, DOCUMENT_KINDS } from '../../../../supabase/functions/_shared/offlinePolicy';
import { tanggal, tanggalJam, ukuranFile } from '../../../shared/meja/format';
import { Galat } from '../../../shared/meja/Meja';

export const hariIni = (): string => new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10);
export const persen = (n: number | null | undefined): string => (n === null || n === undefined ? '-' : `${(Number(n) * 100).toLocaleString('id-ID', { maximumFractionDigits: 2 })}%`);
export const koin = (n: number | null | undefined): string => `${Number(n ?? 0).toLocaleString('id-ID')} koin`;
export const kalimat = (e: unknown, umum = 'Belum berhasil. Coba lagi.'): string => (e instanceof Error && e.message ? e.message : umum);

interface KolomProps { label: string; nama: string; galat?: string; ket?: string; lebar?: boolean; wajib?: boolean; children: (p: { id: string; 'aria-invalid'?: true; 'aria-describedby'?: string }) => React.ReactNode }
export const Kolom: React.FC<KolomProps> = ({ label, nama, galat, ket, lebar, wajib, children }) => (
  <div className="mj-isian" data-lebar={lebar || undefined}>
    <label htmlFor={`pm-${nama}`} className="mj-isian__k">{label}{!wajib && <i>opsional</i>}</label>
    {children({ id: `pm-${nama}`, ...(galat ? { 'aria-invalid': true as const } : {}), ...(galat || ket ? { 'aria-describedby': `pm-${nama}-ket` } : {}) })}
    {(galat || ket) && <small id={`pm-${nama}-ket`} data-galat={galat ? '' : undefined}>{galat ?? ket}</small>}
  </div>
);

/** Rupiah diketik dengan titik ribuan, disimpan sebagai angka polos. */
export const Uang: React.FC<{ nilai: string; onUbah: (v: string) => void } & Record<string, unknown>> = ({ nilai, onUbah, ...rest }) => (
  <span className="mj-uang"><i aria-hidden="true">Rp</i><input {...rest} inputMode="numeric" autoComplete="off" value={nilai ? Number(nilai).toLocaleString('id-ID') : ''} onChange={(e) => onUbah(e.target.value.replace(/\D/g, '').slice(0, 13))} placeholder="0" /></span>
);

/** Persen diketik seperti dibaca orang: 12,5. */
export const Persen: React.FC<{ nilai: string; onUbah: (v: string) => void } & Record<string, unknown>> = ({ nilai, onUbah, ...rest }) => (
  <span className="mj-uang" data-akhir=""><input {...rest} inputMode="decimal" autoComplete="off" value={nilai} onChange={(e) => onUbah(e.target.value.replace('.', ',').replace(/[^\d,]/g, '').slice(0, 6))} placeholder="0" /><i aria-hidden="true">%</i></span>
);
export const dariPersen = (v: string): number | null => { const n = Number(v.replace(',', '.')); return v.trim() && Number.isFinite(n) ? Math.round(n * 100) / 10_000 : null; };
export const kePersen = (n: number | null | undefined): string => (n === null || n === undefined ? '' : String(Math.round(Number(n) * 10_000) / 100).replace('.', ','));

/** Satu berkas dipilih atau diseret, langsung diperiksa sebelum diunggah. */
export const Jatuhkan: React.FC<{ judul: string; ket: string; sibuk?: boolean; onPilih: (f: File) => void }> = ({ judul, ket, sibuk, onPilih }) => {
  const [atas, setAtas] = useState(false);
  return (
    <label
      className="mj-jatuh" data-atas={atas || undefined}
      onDragOver={(e) => { e.preventDefault(); setAtas(true); }} onDragLeave={() => setAtas(false)}
      onDrop={(e) => { e.preventDefault(); setAtas(false); const f = e.dataTransfer.files[0]; if (f && !sibuk) onPilih(f); }}
    >
      {sibuk ? <Loader2 size={24} className="mj-putar" aria-hidden /> : <Upload size={24} aria-hidden />}
      <span>{judul}</span><small>{ket}</small>
      <input type="file" disabled={sibuk} accept="application/pdf,image/jpeg,image/png,image/webp" aria-label={judul} onChange={(e) => { const f = e.target.files?.[0]; if (f) onPilih(f); e.target.value = ''; }} />
    </label>
  );
};

/** Berkas yang tersimpan. Tautannya dibuat saat dibuka dan berlaku 5 menit. */
export const DaftarBerkas: React.FC<{ berkas: OfflineDocument[]; kosong?: string }> = ({ berkas, kosong }) => {
  const [buka, setBuka] = useState('');
  const [galat, setGalat] = useState('');
  const lihat = async (d: OfflineDocument) => {
    // Jendela dibuka dulu supaya tidak diblokir browser, isinya menyusul.
    const w = window.open('', '_blank');
    if (w) w.opener = null;
    setBuka(d.id); setGalat('');
    try {
      const { url } = await offlineDocumentUrl(d.id);
      if (w) w.location.replace(url); else window.location.assign(url);
    } catch (e) { w?.close(); setGalat(kalimat(e, 'Berkas belum bisa dibuka. Coba lagi.')); } finally { setBuka(''); }
  };
  if (!berkas.length) return kosong ? <p className="mj-sepi">{kosong}</p> : null;
  return (
    <>
      <ul className="mj-lampir">
        {berkas.map((d) => (
          <li key={d.id}>
            {d.mime.startsWith('image/') ? <ImageIcon size={18} aria-hidden /> : <FileText size={18} aria-hidden />}
            <b>{DOCUMENT_KINDS[d.kind]}<small>{[d.file_name, ukuranFile(d.size_bytes)].filter(Boolean).join(', ')}</small></b>
            <button type="button" className="mj-b" data-kecil data-jenis="polos" disabled={!!buka} onClick={() => void lihat(d)}>{buka === d.id ? 'Membuka' : 'Lihat'}</button>
          </li>
        ))}
      </ul>
      <Galat>{galat}</Galat>
    </>
  );
};

const PENTING = new Set(['APPROVED', 'PREMIUM_PAID', 'EARNINGS_CREDITED', 'CANCELLED', 'REJECTED']);
/** Semua yang terjadi pada polis ini, dari pencatatan sampai komisi ditarik, dalam satu urutan. */
export const Linimasa: React.FC<{ c: OfflineCase }> = ({ c }) => {
  const isi = useMemo(() => [
    ...c.events.map((e) => ({ id: `e${e.id}`, urut: e.id, at: e.at, tgl: e.occurred_on, teks: offlineEventText(e), oleh: e.by, catatan: e.note, internal: e.visibility === 'INTERNAL', lewat: e.channel && e.kind === 'NOTE' ? CHANNELS[e.channel as keyof typeof CHANNELS] : null, penting: PENTING.has(e.kind) })),
    ...drawnEvents(c.drawn.parts).map((d) => ({ id: d.id, urut: Number.MAX_SAFE_INTEGER, at: d.at, tgl: null, teks: d.text, oleh: c.agent?.name ?? null, catatan: null, internal: false, lewat: null, penting: true })),
  // Kejadian dalam satu transaksi berjam sama, jadi nomor urutnya ikut menentukan.
  ].sort((a, b) => Date.parse(b.at) - Date.parse(a.at) || b.urut - a.urut), [c]);
  return (
    <ol className="mj-wkt mj-wkt--rapat">
      {isi.map((e) => (
        <li key={e.id} data-penting={e.penting || undefined}>
          <i aria-hidden="true" /><b>{e.teks}</b>
          {e.catatan && <p>{e.catatan}</p>}
          <small>
            {e.tgl && e.tgl !== new Date(Date.parse(e.at) + 7 * 3_600_000).toISOString().slice(0, 10) ? `Terjadi ${tanggal(`${e.tgl}T00:00:00`)}, dicatat ${tanggalJam(e.at)}` : tanggalJam(e.at)}
            {e.oleh ? `, ${e.oleh}` : ''}{e.internal ? ', hanya tim SurePath' : ''}
          </small>
        </li>
      ))}
    </ol>
  );
};

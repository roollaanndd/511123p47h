// Kartu Foto STNK yang mengilap (v2.75.0 di Hitung cepat, v2.76.0 juga jadi
// layar pertama jual polis). Seluruh bingkainya tombol kamera: satu ketukan,
// tanpa mencari tombol. Gayanya di src/styles/agent-quick.css dan
// agent-bukit.css bagian 4b.
//
// Murni tampilan: berkas dan pembacaan STNK tetap milik layar pemanggil.
import React, { useRef } from 'react';
import '../../../src/styles/agent-quick.css';
import { AgButton, AgIcon } from './kit';

export interface StnkScanHeroProps {
  eyebrow: string;
  title: string;
  body: string;
  scanning: boolean;
  preview: string | null;
  onPick: (file: File) => void;
  onManual: () => void;
  manualLabel?: string;
}

const StnkScanHero: React.FC<StnkScanHeroProps> = ({
  eyebrow, title, body, scanning, preview, onPick, onManual, manualLabel = 'Tanpa STNK, isi data kendaraan sendiri',
}) => {
  const cameraRef = useRef<HTMLInputElement>(null);
  const galleryRef = useRef<HTMLInputElement>(null);
  const openCamera = () => cameraRef.current?.click();
  const pick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) onPick(file);
  };
  return (
    <section className="aqq-hero" aria-label="Pindai STNK">
      <p className="aqq-hero__eyebrow">{eyebrow}</p>
      <h2 className="aqq-hero__title">{title}</h2>
      <p className="aqq-hero__body">{body}</p>
      <div className="mt-4" aria-live="polite">
        {scanning || preview ? (
          <div className="aqq-scan">
            {preview && <img src={preview} alt="Foto STNK yang dipindai" />}
            <div className="aqq-scan__frame" aria-hidden="true"><i /><i /><i /><i /></div>
            {scanning && <div className="aqq-scan__laser" aria-hidden="true" />}
            {scanning && (
              <div className="aqq-scan__status" role="status"><span className="aqq-scan__dot" aria-hidden="true" />Pathy sedang membaca STNK…</div>
            )}
          </div>
        ) : (
          <button type="button" onClick={openCamera} aria-label="Buka kamera untuk memotret STNK" data-coach="stnk-camera" className="aqq-scan aqq-scan--tap ag-press">
            <span className="aqq-scan__frame" aria-hidden="true"><i /><i /><i /><i /></span>
            <span className="aqq-scan__hint">
              <span className="aqq-scan__cam" aria-hidden="true"><AgIcon name="camera" size={30} strokeWidth={1.9} /></span>
              Ketuk untuk memotret STNK
            </span>
          </button>
        )}
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        <AgButton variant="spark" icon="camera" onClick={openCamera} loading={scanning}>Foto STNK</AgButton>
        <AgButton variant="glass" onClick={() => galleryRef.current?.click()} disabled={scanning}>Pilih dari galeri</AgButton>
      </div>
      <button type="button" onClick={onManual} disabled={scanning} className="ag-press aqq-hero__link">
        {manualLabel}
      </button>
      <input ref={cameraRef} type="file" accept="image/*" capture="environment" className="sr-only" tabIndex={-1} aria-hidden="true" onChange={pick} />
      <input ref={galleryRef} type="file" accept="image/*" className="sr-only" tabIndex={-1} aria-hidden="true" onChange={pick} />
    </section>
  );
};

export default StnkScanHero;

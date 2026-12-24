// Yang terbaca dari STNK, di atas formulir (v2.79.0). Dipakai Jual polis dan
// Hitung cepat, supaya mitra selalu melihat dan memeriksa data kendaraan
// sebelum asuransi dan harga muncul.
//
// Yang tidak terbaca ditulis "Belum terbaca", tidak pernah diganti tebakan.
import React from 'react';
import '../../../src/styles/agent-quick.css';
import { formatIDR } from '../../../src/i18n';
import type { VehicleMatchCandidate } from '../../../services/quickQuote';
import { AgIcon } from './kit';

export interface StnkReadCardProps {
  preview: string | null;
  plate: string;
  owner?: string | null;
  /** Merek dan tipe persis seperti di STNK. */
  typeOnStnk: string;
  year: number | null;
  color?: string | null;
  chassis?: string | null;
  engine?: string | null;
  /** Isian penentu harga yang masih kosong, sudah berupa kalimat pendek. */
  missing: string;
  /** Catatan lain, misalnya jenis kendaraan yang dipindahkan. */
  note?: string;
  candidates: VehicleMatchCandidate[];
  selectedModel: string;
  onPickCandidate: (c: VehicleMatchCandidate) => void;
  onRescan: () => void;
}

const Item: React.FC<{ label: string; value?: string | null; wide?: boolean }> = ({ label, value, wide }) => (
  <div className={wide ? 'col-span-2' : undefined}>
    <dt>{label}</dt>
    <dd data-empty={!value || undefined}>{value || 'Belum terbaca'}</dd>
  </div>
);

const StnkReadCard: React.FC<StnkReadCardProps> = ({
  preview, plate, owner, typeOnStnk, year, color, chassis, engine, missing, note, candidates, selectedModel, onPickCandidate, onRescan,
}) => (
  <section className="aqq agb-read" aria-label="Hasil pindai STNK">
    <div className="flex items-center gap-3">
      {preview
        ? <img src={preview} alt="" className="agb-read__photo" />
        : <span className="agb-read__photo agb-read__photo--none" aria-hidden="true"><AgIcon name="document" size={20} /></span>}
      <div className="min-w-0 flex-1">
        <h2 className="agb-read__title">{missing ? 'STNK terbaca sebagian' : 'STNK terbaca'}</h2>
        <p className="agb-read__hint">{missing ? `Isi ${missing} di bawah.` : 'Cocokkan dengan STNK asli.'}</p>
      </div>
      <button type="button" onClick={onRescan} className="ag-btn ag-btn--glass ag-btn--sm ag-press shrink-0">Foto ulang</button>
    </div>

    <dl className="aqq-readout mt-4">
      <Item label="Nomor polisi" value={plate} />
      <Item label="Tahun" value={year ? String(year) : null} />
      <Item label="Merek dan tipe di STNK" value={typeOnStnk} wide />
      <Item label="Pemilik" value={owner} wide />
      <Item label="Nomor rangka" value={chassis} wide />
      <Item label="Nomor mesin" value={engine} />
      <Item label="Warna" value={color} />
    </dl>

    {note && (
      <p className="aqq-note mt-3" data-tone="warn" role="status">
        <AgIcon name="info" size={16} strokeWidth={2} className="mt-0.5 shrink-0" />
        <span>{note}</span>
      </p>
    )}

    {candidates.length > 0 && (
      <div className="mt-4">
        <p className="aqq-label">{selectedModel ? 'Tipe yang paling mirip' : 'Pilih tipe yang sesuai, harganya berbeda'}</p>
        <div className="space-y-2" role="radiogroup" aria-label="Pilih tipe kendaraan">
          {candidates.map(c => (
            <button key={c.model} type="button" role="radio" aria-checked={selectedModel === c.model}
              onClick={() => onPickCandidate(c)} className="aqq-option ag-press items-center">
              <span className="aqq-option__check" aria-hidden="true">{selectedModel === c.model && <AgIcon name="check" size={13} strokeWidth={3} />}</span>
              <span className="min-w-0 flex-1">
                <span className="block text-[14px] font-bold">{c.model}</span>
                <span className="ag-caption">{c.marketValue ? `Nilai pasar ${formatIDR(c.marketValue)}` : 'Nilai pasar menunggu tahun'}</span>
              </span>
            </button>
          ))}
        </div>
        <p className="ag-caption mt-2">Tidak ada yang cocok? Pilih dari daftar lengkap di bawah.</p>
      </div>
    )}
  </section>
);

export default StnkReadCard;

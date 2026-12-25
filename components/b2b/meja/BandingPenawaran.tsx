// Penawaran berdampingan (v2.87.0): harga, masa berlaku dan jaminan tiap
// asuransi dalam satu tabel, supaya bedanya terlihat tanpa membuka satu-satu.
import React, { useState } from 'react';
import { Download } from 'lucide-react';
import { Language } from '../../../types';
import type { SpB2BQuote } from '../../../services/supabaseService';
import { sisaHari } from '../../../services/berkas';
import { publishAndDownloadQuotation } from '../../../services/quotationService';
import { fromB2BQuote } from '../../../services/quotationSlipAdapter';
import { Tombol } from '../../shared/meja/Meja';
import { rupiah, tanggal } from '../../shared/meja/format';
import { useToast } from '../../ui/Toast';
import { coverageLabel, coverageValue } from './labelPengajuan';

const jaminan = (q: SpB2BQuote) => Object.entries(q.coverage_details ?? {})
  .filter(([k, v]) => !k.startsWith('__') && k !== 'underwriting_notes' && v !== null && v !== '' && typeof v !== 'object');

/** Penawaran termurah yang masih bisa dipilih, atau dari semuanya bila tidak ada. */
export function palingHemat(list: SpB2BQuote[]): string | null {
  const terbuka = list.filter((q) => q.status === 'PENDING' && (sisaHari(q.valid_until) ?? 0) >= 0);
  const calon = (terbuka.length ? terbuka : list).filter((q) => Number(q.premium_amount) > 0);
  if (calon.length < 2) return null;
  return calon.reduce((a, b) => (Number(b.premium_amount) < Number(a.premium_amount) ? b : a)).id;
}

const BandingPenawaran: React.FC<{ penawaran: SpB2BQuote[]; perusahaan: string; bahasa: Language }> = ({ penawaran, perusahaan, bahasa }) => {
  const en = bahasa === Language.EN;
  const t = (id: string, eng: string) => (en ? eng : id);
  const toast = useToast();
  const [unduh, setUnduh] = useState<string | null>(null);
  const hemat = palingHemat(penawaran);
  const kolom = [...new Set(penawaran.flatMap((q) => jaminan(q).map(([k]) => k)))];
  const status = (q: SpB2BQuote) => {
    const sisa = sisaHari(q.valid_until);
    if (q.status === 'ACCEPTED') return t('Diterima', 'Accepted');
    if (q.status === 'REJECTED') return t('Ditolak', 'Declined');
    return sisa !== null && sisa < 0 ? t('Kedaluwarsa', 'Expired') : t('Bisa dipilih', 'Available');
  };
  const simpan = async (q: SpB2BQuote) => {
    setUnduh(q.id);
    try { await publishAndDownloadQuotation(fromB2BQuote(q, perusahaan), { sourceApp: 'B2B', totalPremiumNumeric: q.premium_amount ?? undefined }); }
    catch { toast.error(t('PDF penawaran belum bisa diunduh. Coba lagi.', 'The quote PDF could not be downloaded. Try again.')); }
    finally { setUnduh(null); }
  };
  const baris: Array<{ id: string; label: string; isi: (q: SpB2BQuote) => React.ReactNode }> = [
    { id: 'premi', label: t('Premi setahun', 'Annual premium'), isi: (q) => <><strong>{rupiah(q.premium_amount)}</strong>{q.id === hemat && <><br /><span className="mj-pil" data-nada="ok">{t('Paling hemat', 'Lowest price')}</span></>}</> },
    { id: 'status', label: 'Status', isi: status },
    { id: 'berlaku', label: t('Berlaku sampai', 'Valid until'), isi: (q) => (q.valid_until ? tanggal(q.valid_until, en) : t('Tanpa batas waktu', 'No expiry')) },
    ...kolom.map((k) => ({ id: k, label: coverageLabel(k, bahasa), isi: (q: SpB2BQuote) => { const v = q.coverage_details?.[k]; return v === undefined || v === null || v === '' ? '-' : coverageValue(k, v, bahasa); } })),
    ...(penawaran.some((q) => q.terms || q.coverage_details?.underwriting_notes) ? [{ id: 'syarat', label: t('Syarat', 'Terms'), isi: (q: SpB2BQuote) => [q.terms, q.coverage_details?.underwriting_notes].filter(Boolean).join(' ') || '-' }] : []),
    { id: 'pdf', label: t('Dokumen', 'Document'), isi: (q) => <Tombol kecil onClick={() => void simpan(q)} sibuk={unduh === q.id} disabled={unduh !== null} aria-label={t(`Unduh PDF ${q.insurer_name ?? ''}`, `Download PDF ${q.insurer_name ?? ''}`)}>{unduh !== q.id && <Download size={16} aria-hidden />}PDF</Tombol> },
  ];
  return (
    <div className="mj-banding" role="region" aria-label={t('Perbandingan penawaran', 'Quote comparison')} tabIndex={0}>
      <table>
        <thead><tr><th scope="col">{t('Asuransi', 'Insurer')}</th>{penawaran.map((q) => <th key={q.id} scope="col" data-unggul={q.id === hemat || undefined}>{q.insurer_name ?? t('Asuransi', 'Insurer')}</th>)}</tr></thead>
        <tbody>
          {baris.map((r) => (
            <tr key={r.id}><th scope="row">{r.label}</th>{penawaran.map((q) => <td key={q.id} data-unggul={q.id === hemat || undefined}>{r.isi(q)}</td>)}</tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};

export default BandingPenawaran;

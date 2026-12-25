// Tab Unit di berkas order armada (v2.87.0): cari, saring yang bercatatan, buka
// rincian tiap unit, dan unduh daftarnya. Menggantikan layar rincian batch lama.
import React, { useMemo, useState } from 'react';
import { Download, Search } from 'lucide-react';
import type { SpB2BBatch, SpB2BBatchItem } from '../../../services/supabaseService';
import type { Berkas } from '../../../services/berkas';
import { safeExternalUrl, sanitizeCsvCell } from '../../../services/b2bSecurity';
import { Data, Galat, Tombol, useMeja } from '../../shared/meja/Meja';
import { FotoPenuh } from '../../shared/meja/Lembar';
import { rupiah, rupiahRingkas, tanggal } from '../../shared/meja/format';
import { useToast } from '../../ui/Toast';
import { useRincianBatch, type RincianBatch } from './PanelB2B';
import { useLaporKlaim } from './konteksKlaim';

const punyaCatatan = (i: SpB2BBatchItem) => Array.isArray(i.flags) && i.flags.length > 0;
const rapat = (v: string) => v.toLowerCase().replace(/[\s.-]+/g, '');

const unduhCsv = (batch: SpB2BBatch, items: SpB2BBatchItem[]) => {
  const kepala = 'row_no,nasabah_name,make,model,plate_no,coverage,zone,total_premium,policy_number';
  const baris = items.map((i) => [
    sanitizeCsvCell(i.row_no), sanitizeCsvCell(i.nasabah_name, true), sanitizeCsvCell(i.make ?? '', true), sanitizeCsvCell(i.model ?? '', true),
    sanitizeCsvCell(i.plate_no ?? ''), sanitizeCsvCell(i.coverage_type), sanitizeCsvCell(i.zone), sanitizeCsvCell(i.total_premium), sanitizeCsvCell(i.policy_number ?? ''),
  ].join(','));
  const url = URL.createObjectURL(new Blob([[kepala, ...baris].join('\n')], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `${batch.batch_number}-unit.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
};

const UnduhUnit: React.FC<{ batch: SpB2BBatch; rincian: RincianBatch }> = ({ batch, rincian }) => {
  const { lang } = useMeja();
  const t = (id: string, en: string) => (lang === 'EN' ? en : id);
  const toast = useToast();
  const [sibuk, setSibuk] = useState<'excel' | 'csv' | 'lampiran' | null>(null);
  // Pustaka Excel dan PDF baru dimuat saat dipakai, supaya Beranda tetap ringan.
  const unduh = async (apa: 'excel' | 'csv' | 'lampiran') => {
    setSibuk(apa);
    try {
      if (apa === 'csv') unduhCsv(batch, rincian.items);
      else if (apa === 'excel') {
        const { downloadBulkQuoteExcel, quoteRowFromBatchItem } = await import('../../../services/b2bBulkQuoteExcel');
        downloadBulkQuoteExcel(rincian.items.map(quoteRowFromBatchItem), { companyName: batch.company_name, batchNumber: batch.batch_number });
      } else {
        const { generateB2BBulkSchedulePDF } = await import('../../../services/pdfService');
        generateB2BBulkSchedulePDF({
          batchNumber: batch.batch_number, companyName: batch.company_name, masterPolicyNumber: batch.master_policy_number ?? '', insurerName: batch.insurer_name,
          issuedAt: batch.issued_at ?? new Date().toISOString(), totalAmount: batch.total_amount,
          rows: rincian.items.map((i) => ({ rowNo: i.row_no, nasabahName: i.nasabah_name, make: i.make, model: i.model, plateNo: i.plate_no, totalPremium: i.total_premium })),
        });
      }
    } catch (e) {
      console.error('UnduhUnit:', e);
      toast.error(t('File belum bisa disiapkan. Coba lagi.', 'The file could not be prepared. Try again.'));
    } finally { setSibuk(null); }
  };
  const pilihan: Array<['excel' | 'csv' | 'lampiran', string]> = [
    ['excel', t('Penawaran Excel', 'Excel quotation')], ['csv', 'CSV'],
    ...(batch.status === 'ISSUED' && batch.master_policy_number ? [['lampiran', t('Lampiran polis PDF', 'Policy schedule PDF')] as ['lampiran', string]] : []),
  ];
  return (
    <div className="mj-unduh" role="group" aria-label={t('Unduh daftar unit', 'Download the unit list')}>
      {pilihan.map(([id, label]) => (
        <Tombol key={id} kecil onClick={() => void unduh(id)} sibuk={sibuk === id} disabled={sibuk !== null}>{sibuk !== id && <Download size={16} aria-hidden />}{label}</Tombol>
      ))}
    </div>
  );
};

const lamaUnit = (i: SpB2BBatchItem, en: boolean) => (i.tenor_months % 12 === 0
  ? (en ? `${i.tenor_months / 12} yr` : `${i.tenor_months / 12} tahun`)
  : (en ? `${i.tenor_months} mo` : `${i.tenor_months} bulan`));

const BarisUnit: React.FC<{ i: SpB2BBatchItem; onFoto: (f: { url: string; nama: string }) => void; onLapor?: () => void }> = ({ i, onFoto, onLapor }) => {
  const { lang } = useMeja();
  const en = lang === 'EN';
  const t = (id: string, eng: string) => (en ? eng : id);
  const mobil = [i.make, i.model, i.model_year].filter(Boolean).join(' ');
  const foto = (i.vehicle_photos ?? []).map((f) => ({ nama: f.slot, url: safeExternalUrl(f.url) })).filter((f): f is { nama: string; url: string } => !!f.url);
  return (
    <details className="mj-unit">
      <summary className="mj-ur">
        <b>{i.plate_no || t('Belum berpelat', 'No plate yet')}</b>
        <span>{mobil || i.nasabah_name}</span>
        <span className="mj-ur__angka">{rupiahRingkas(i.total_premium, en)}</span>
        <span className="mj-pil" data-nada={punyaCatatan(i) ? 'emas' : undefined}>{lamaUnit(i, en)}</span>
      </summary>
      <div>
        <Data baris={[
          [t('Nama', 'Name'), i.nasabah_name],
          [t('Jaminan', 'Coverage'), i.coverage_type === 'COMPREHENSIVE' ? t('Komprehensif', 'Comprehensive') : t('Kehilangan total (TLO)', 'Total loss only')],
          i.coverage_start_date && i.coverage_end_date ? [t('Berlaku', 'Period'), `${tanggal(i.coverage_start_date, en)} ${t('sampai', 'to')} ${tanggal(i.coverage_end_date, en)}`] : null,
          [t('Kondisi', 'Condition'), i.vehicle_condition === 'BARU' ? t('Baru', 'New') : t('Bekas', 'Used')],
          [t('Premi', 'Premium'), <b key="p">{rupiah(i.total_premium)}</b>],
          i.depreciation_rate > 0 ? [t('Nilai pertanggungan', 'Sum insured'), t(`Turun ${Number((i.depreciation_rate * 100).toFixed(2))}% per tahun`, `Falls ${Number((i.depreciation_rate * 100).toFixed(2))}% a year`)] : null,
          i.discount_amount > 0 && i.discount_shown_on_policy === false ? [t('Diskon', 'Discount'), t('Tidak tertera di polis', 'Not shown on the policy')] : null,
          i.policy_number ? [t('Nomor polis', 'Policy no.'), i.policy_number] : null,
          i.policy_copy_expiry ? [t('Polis lama sampai', 'Old policy until'), tanggal(i.policy_copy_expiry, en)] : null,
        ]} />
        {punyaCatatan(i) && i.flags.map((f) => <p key={f} className="mj-catatan">{f}</p>)}
        {foto.length > 0 && (
          <div className="mj-foto">
            {foto.map((f) => (
              <button key={f.nama} type="button" onClick={() => onFoto(f)} aria-label={t(`Lihat foto ${f.nama}`, `View photo ${f.nama}`)}><img src={f.url} alt="" loading="lazy" /><span>{f.nama}</span></button>
            ))}
          </div>
        )}
        {onLapor && <div className="mj-aksi" style={{ marginTop: 10 }}><Tombol kecil onClick={onLapor}>{t('Lapor klaim unit ini', 'Report a claim for this unit')}</Tombol></div>}
      </div>
    </details>
  );
};

export const UnitBatch: React.FC<{ b: Berkas<SpB2BBatch>; memuat: React.ReactNode }> = ({ b, memuat: kerangka }) => {
  const { lang } = useMeja();
  const t = (id: string, en: string) => (lang === 'EN' ? en : id);
  const { rincian, memuat, gagal, ulang } = useRincianBatch(b.sumber);
  const lapor = useLaporKlaim();
  const [kata, setKata] = useState('');
  const [hanyaCatatan, setHanyaCatatan] = useState(false);
  const [semua, setSemua] = useState(false);
  const [foto, setFoto] = useState<{ url: string; nama: string } | null>(null);
  const bercatatan = useMemo(() => (rincian?.items ?? []).filter(punyaCatatan).length, [rincian]);
  const cocok = useMemo(() => {
    const q = rapat(kata);
    return (rincian?.items ?? []).filter((i) => (!hanyaCatatan || punyaCatatan(i))
      && (!q || rapat(`${i.plate_no ?? ''}${i.make ?? ''}${i.model ?? ''}${i.nasabah_name ?? ''}${i.policy_number ?? ''}`).includes(q)));
  }, [rincian, kata, hanyaCatatan]);
  if (memuat) return <>{kerangka}</>;
  if (gagal || !rincian) return <><Galat>{t('Daftar unit belum bisa dimuat.', 'The unit list could not load.')}</Galat><div className="mj-aksi" style={{ marginTop: 10 }}><Tombol kecil onClick={ulang}>{t('Coba lagi', 'Try again')}</Tombol></div></>;
  if (!rincian.items.length) return <p className="mj-sepi">{t('Belum ada unit di order ini.', 'No units in this order yet.')}</p>;
  const tampil = semua ? cocok : cocok.slice(0, 50);
  return (
    <>
      <UnduhUnit batch={b.sumber} rincian={rincian} />
      {rincian.items.length > 6 && (
        <div className="mj-cari-k"><Search size={17} aria-hidden /><input type="search" value={kata} onChange={(e) => setKata(e.target.value)} placeholder={t('Cari pelat atau mobil', 'Search plate or vehicle')} aria-label={t('Cari unit', 'Search units')} /></div>
      )}
      {bercatatan > 0 && (
        <div className="mj-geser" style={{ marginBottom: 4 }}>
          <button type="button" aria-pressed={hanyaCatatan} onClick={() => setHanyaCatatan((v) => !v)}>{t('Ada catatan', 'With notes')}<i>{bercatatan}</i></button>
        </div>
      )}
      {!cocok.length && <p className="mj-sepi">{t('Tidak ada unit dengan kata itu.', 'No unit matches that.')}</p>}
      {tampil.map((i) => <BarisUnit key={i.id} i={i} onFoto={setFoto} onLapor={lapor && b.sumber.status === 'ISSUED' ? () => lapor({ batchId: b.sumber.id, itemId: i.id, nomor: b.sumber.batch_number }) : undefined} />)}
      {cocok.length > tampil.length && <button type="button" className="mj-lagi" onClick={() => setSemua(true)}>{t(`Lihat semua ${cocok.length} unit`, `Show all ${cocok.length} units`)}</button>}
      <FotoPenuh foto={foto} onTutup={() => setFoto(null)} labelTutup={t('Tutup foto', 'Close photo')} />
    </>
  );
};

// B2BDashboard — Beranda Portal B2B sebagai Meja kerja (v2.86.0).
//
// Dulu ringkasan angka dan dua tabel yang hanya membuka daftar lain. Sekarang
// daftar pekerjaan di kiri dan berkasnya di kanan: tagihan dibuat dan dibayar,
// penawaran diterima, dan permintaan dokumen dijawab tanpa pindah layar.
// Aturan giliran: services/berkas.ts. Tata letak: components/shared/meja.
import React, { useCallback, useEffect, useMemo } from 'react';
import { RefreshCw } from 'lucide-react';
import { Language } from '../../types';
import type { SpB2BBatch, SpNotification } from '../../services/supabaseService';
import { berjalan, type Berkas, type LangBerkas } from '../../services/berkas';
import { formatIDR } from '../car-wizard/WizardUI';
import PolicyReportExportMenu from '../shared/PolicyReportExportMenu';
import Meja, { Tombol, type AngkaMeja } from '../shared/meja/Meja';
import { PaperIcon, type PaperIconName } from '../shared/meja/ikon';
import { rupiahRingkas } from '../shared/meja/format';
import { PanelB2B, lupakanRincianBatch } from './meja/PanelB2B';
import { lupakanAktivitas, tabB2B } from './meja/IsiB2B';
import { b2bBerkasPath } from './b2bRoutes';
import { humanizeStatus } from './dashboard/ui';

interface Props {
  client: { id?: string; company_name?: string; name?: string; role?: string };
  /** Mode pantau: Master Admin melihat berkas semua klien, tanpa aksi klien. */
  pantau?: boolean;
  berkas: Berkas[];
  bulkBatches: SpB2BBatch[];
  notifikasi: SpNotification[];
  buka: string | null;
  onBuka: (id: string | null) => void;
  onNavigate: (section: string) => void;
  lang: Language;
  loading?: boolean;
  refreshing?: boolean;
  lastUpdatedAt?: number | null;
  loadError?: boolean;
  loadErrorDetail?: string;
  onRefresh: () => void;
}

const B2BDashboard: React.FC<Props> = ({
  client, pantau = false, berkas, bulkBatches, notifikasi, buka, onBuka, onNavigate, lang,
  loading = false, refreshing = false, lastUpdatedAt = null, loadError = false, loadErrorDetail = '', onRefresh,
}) => {
  const en = lang === Language.EN;
  const t = useCallback((eng: string, id: string) => (en ? eng : id), [en]);
  const bahasa: LangBerkas = en ? 'EN' : 'ID';
  const sisi = pantau ? 'pantau' as const : 'b2b' as const;
  const clientId = client?.id ?? '';
  const perusahaan = client?.company_name ?? client?.name ?? t('Your company', 'Perusahaan Anda');

  useEffect(() => () => { lupakanRincianBatch(); lupakanAktivitas(); }, []);

  const angka = useMemo<AngkaMeja[]>(() => {
    const tagihan = berkas.filter((b) => b.perlu === 'bayar');
    const tawaran = berkas.filter((b) => b.perlu === 'tawaran').length;
    const terlindungi = bulkBatches.filter((b) => b.status === 'ISSUED').reduce((n, b) => n + (Number(b.item_count) || 0), 0);
    const jumlah = tagihan.reduce((n, b) => n + (b.nilai ?? 0), 0);
    return [
      { id: 'bayar', label: t('To pay', 'Harus dibayar'), nilai: tagihan.length ? rupiahRingkas(jumlah, en) : t('None', 'Tidak ada'), nada: tagihan.length ? 'emas' : undefined, cocok: (b) => b.perlu === 'bayar' },
      { id: 'tawaran', label: t('Quotes to decide', 'Penawaran masuk'), nilai: String(tawaran), cocok: (b) => b.perlu === 'tawaran' },
      { id: 'lindung', label: t('Units covered', 'Unit terlindungi'), nilai: terlindungi.toLocaleString(en ? 'en-GB' : 'id-ID'), cocok: (b) => b.jenis === 'batch' && !b.giliran && !b.batal },
      { id: 'jalan', label: t('In progress', 'Sedang berjalan'), nilai: String(berkas.filter(berjalan).length), cocok: berjalan },
    ];
  }, [berkas, bulkBatches, en, t]);

  const laporan = () => ({
    filenameBase: 'SurePath-Portofolio-Polis-B2B', title: `Laporan Polis Armada, ${perusahaan}`,
    subtitle: `Total ${bulkBatches.length} batch / order korporat`, sheetName: 'Portofolio Polis',
    summary: [
      { label: 'Total Batch / Order', value: String(bulkBatches.length) },
      { label: 'Polis Terbit (Issued)', value: String(bulkBatches.filter((b) => b.status === 'ISSUED').length) },
      { label: 'Total Unit', value: String(bulkBatches.reduce((s, b) => s + (b.item_count ?? 0), 0)) },
      { label: 'Total Premi', value: formatIDR(bulkBatches.reduce((s, b) => s + (b.total_amount ?? 0), 0)) },
    ],
    columns: [
      { header: 'No. Batch', width: 20, value: (b: SpB2BBatch) => b.batch_number },
      { header: 'No. Polis Induk', width: 20, value: (b: SpB2BBatch) => b.master_policy_number ?? '-' },
      { header: 'Asuransi', width: 20, value: (b: SpB2BBatch) => b.insurer_name ?? '-' },
      { header: 'Unit', width: 10, align: 'right' as const, value: (b: SpB2BBatch) => b.item_count ?? 0 },
      { header: 'Total (IDR)', width: 18, align: 'right' as const, value: (b: SpB2BBatch) => b.total_amount ?? 0 },
      { header: 'Status', width: 14, value: (b: SpB2BBatch) => humanizeStatus(b.status) },
      { header: 'Tanggal', width: 14, value: (b: SpB2BBatch) => new Date(b.created_at).toLocaleDateString('id-ID') },
    ],
    rows: bulkBatches,
  });

  const jam = lastUpdatedAt ? new Date(lastUpdatedAt).toLocaleTimeString(en ? 'en-GB' : 'id-ID', { hour: '2-digit', minute: '2-digit' }) : '';
  const mulai: Array<{ id: string; ikon: PaperIconName; judul: string; isi: string }> = [
    { id: 'new-unit', ikon: 'car', judul: t('Order one unit', 'Order satu unit'), isi: t('Enter the vehicle, see the price, order.', 'Isi data mobil, lihat harga, lalu order.') },
    { id: 'new-bulk', ikon: 'box', judul: t('Import a fleet', 'Impor banyak unit'), isi: t('Upload one Excel file for the whole fleet.', 'Unggah satu file Excel untuk seluruh armada.') },
    { id: 'new-single', ikon: 'document', judul: t('Other request', 'Pengajuan lain'), isi: t('Project bonds and employee health.', 'Jaminan proyek dan kesehatan karyawan.') },
  ];

  return (
    <Meja
      sisi={sisi} lang={bahasa} berkas={berkas} buka={buka} onBuka={onBuka}
      nama={pantau ? t('Monitor mode, all clients', 'Mode pantau, semua klien') : perusahaan} idJudul="b2b-dash-title"
      angka={angka} memuat={loading || (refreshing && !berkas.length && loadError)}
      gagal={loadError ? loadErrorDetail || t('Check your connection, then try again.', 'Periksa koneksi internet Anda, lalu coba lagi.') : null}
      onUlang={onRefresh}
      alamat={(id) => `${window.location.origin}${b2bBerkasPath(id)}`}
      alat={(
        <>
          <button type="button" className="mj-bulat" onClick={onRefresh} disabled={refreshing} title={jam ? t(`Updated ${jam}`, `Diperbarui ${jam}`) : undefined} aria-label={jam ? t(`Refresh, last updated ${jam}`, `Perbarui, terakhir ${jam}`) : t('Refresh', 'Perbarui')}>
            <RefreshCw size={18} className={refreshing ? 'mj-putar' : ''} aria-hidden />
          </button>
          <PolicyReportExportMenu getSpec={laporan} label={t('Download report', 'Unduh laporan')} variant="compact" disabled={bulkBatches.length === 0} />
        </>
      )}
      kosong={(
        <div className="mj-kosong">
          <PaperIcon name="home" size={84} />
          <h2>{pantau ? t('No client has ordered yet', 'Belum ada klien yang order') : t('Your workspace is ready', 'Meja kerja Anda sudah siap')}</h2>
          <p>{pantau
            ? t('Client orders and requests will show here.', 'Order dan pengajuan klien akan muncul di sini.')
            : t('Start with one of these. Every step after that can be followed and finished on this page.', 'Mulai dari salah satu ini. Semua langkah sesudahnya bisa dilihat dan diselesaikan di halaman ini.')}</p>
          {!pantau && (
            <div className="mj-mulai">
              {mulai.map((m) => (
                <button key={m.id} type="button" onClick={() => onNavigate(m.id)}>
                  <PaperIcon name={m.ikon} size={44} /><span><b>{m.judul}</b><small>{m.isi}</small></span>
                </button>
              ))}
            </div>
          )}
          {pantau && <Tombol onClick={onRefresh}>{t('Refresh', 'Perbarui')}</Tombol>}
        </div>
      )}
      panel={(b) => <PanelB2B b={b} clientId={clientId} perusahaan={pantau ? String((b.sumber as { pengajuan?: { company_name?: string } }).pengajuan?.company_name ?? perusahaan) : perusahaan} bahasa={lang} onAjukan={() => onNavigate('new-single')} />}
      tab={(b) => tabB2B(b, { bahasa: lang, clientId, perusahaan, notifikasi, sisi })}
    />
  );
};

export default B2BDashboard;

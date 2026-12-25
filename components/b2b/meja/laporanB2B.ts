// Laporan order armada untuk diunduh, dipakai Beranda dan menu Order.
import type { SpB2BBatch } from '../../../services/supabaseService';
import type { PolicyReportSpec } from '../../../services/policyReportExport';
import { formatIDR } from '../../car-wizard/WizardUI';
import { humanizeStatus } from '../dashboard/ui';

export const laporanBatch = (batches: SpB2BBatch[], perusahaan: string, banyakKlien = false): PolicyReportSpec<SpB2BBatch> => ({
  filenameBase: 'SurePath-Portofolio-Polis-B2B',
  title: `Laporan Polis Armada, ${perusahaan}`,
  subtitle: `Total ${batches.length} batch / order korporat`,
  sheetName: 'Portofolio Polis',
  summary: [
    { label: 'Total Batch / Order', value: String(batches.length) },
    { label: 'Polis Terbit (Issued)', value: String(batches.filter((b) => b.status === 'ISSUED').length) },
    { label: 'Total Unit', value: String(batches.reduce((s, b) => s + (b.item_count ?? 0), 0)) },
    { label: 'Total Premi', value: formatIDR(batches.reduce((s, b) => s + (b.total_amount ?? 0), 0)) },
  ],
  columns: [
    { header: 'No. Batch', width: 20, value: (b) => b.batch_number },
    { header: 'No. Polis Induk', width: 20, value: (b) => b.master_policy_number ?? '-' },
    ...(banyakKlien ? [{ header: 'Perusahaan', width: 22, value: (b: SpB2BBatch) => b.company_name ?? '-' }] : []),
    { header: 'Asuransi', width: 20, value: (b) => b.insurer_name ?? '-' },
    { header: 'Unit', width: 10, align: 'right', value: (b) => b.item_count ?? 0 },
    { header: 'Total (IDR)', width: 18, align: 'right', value: (b) => b.total_amount ?? 0 },
    { header: 'Status', width: 14, value: (b) => humanizeStatus(b.status) },
    { header: 'Tanggal', width: 14, value: (b) => new Date(b.created_at).toLocaleDateString('id-ID') },
  ],
  rows: batches,
});

// Laporan polis Portal Asuransi untuk diunduh, dipakai Beranda dan menu Polis.
import type { InsurerOrder } from '../../../services/insurerService';
import type { Berkas } from '../../../services/berkas';
import type { PolicyReportSpec } from '../../../services/policyReportExport';
import { agentCodeLabel } from '../../../services/insurerAgentCode';
import { rupiah } from '../../shared/meja/format';

export const laporanPolis = (nama: string, orders: InsurerOrder[], berkas: Berkas[]): PolicyReportSpec<InsurerOrder> => ({
  filenameBase: 'SurePath-Laporan-Polis-Insurer',
  title: `Laporan Polis, ${nama}`,
  subtitle: 'Ringkasan pengajuan & polis terdaftar di portal asuransi',
  sheetName: 'Laporan Polis',
  summary: [
    { label: 'Total Pengajuan', value: String(orders.length) },
    { label: 'Polis Terbit', value: String(orders.filter((o) => o.status === 'ISSUED').length) },
    { label: 'Menunggu Keputusan', value: String(berkas.filter((b) => b.jenis === 'order' && b.perlu === 'putus').length) },
    { label: 'Total Premi', value: rupiah(orders.reduce((s, o) => s + (o.total_premium ?? 0), 0)) },
  ],
  columns: [
    { header: 'No. Order', width: 18, value: (o) => o.order_number ?? o.id.slice(0, 8) },
    { header: 'No. Polis', width: 18, value: (o) => o.policy_number ?? '-' },
    { header: 'Nasabah', width: 22, value: (o) => o.client_name ?? '-' },
    { header: 'Kode Agen', width: 14, value: (o) => agentCodeLabel(o).text },
    { header: 'Produk', width: 22, value: (o) => o.product_name ?? '-' },
    { header: 'Jaminan', width: 14, value: (o) => o.coverage_type ?? '-' },
    { header: 'Total Premi (IDR)', width: 18, align: 'right', value: (o) => o.total_premium ?? 0 },
    { header: 'Status', width: 14, value: (o) => o.status },
    { header: 'Keputusan', width: 14, value: (o) => o.insurer_decision ?? '-' },
    { header: 'Tanggal', width: 14, value: (o) => new Date(o.created_at).toLocaleDateString('id-ID') },
  ],
  rows: orders,
});

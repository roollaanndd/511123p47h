// services/orderExport.ts
// Baris ekspor lengkap untuk order kendaraan (Admin SurePath & Admin Asuransi).
// Kolom dibangun murni dari satu order agar Excel/CSV kedua portal identik.
// Ekspor tetap lewat services/policyReportExport.ts (penjaga formula injection
// ada di sana: sanitizeSpreadsheetCell untuk Excel, sanitizeCsvCell untuk CSV).

import { callGateway } from './db';
import type { PolicyReportColumn, PolicyReportSpec, PolicyReportSummaryItem } from './policyReportExport';
import {
  coverageLabel,
  deliveryLabel,
  readDeclarations,
  readInsured,
  readSppaConsent,
  readVehicle,
  SPPA_DECLARATIONS,
  type SppaOrderInput,
} from './sppaPdf';
import { buildStoredOrderLines } from './premiumLines';

export type ExportableOrder = SppaOrderInput & {
  status?: string | null;
  insurer_decision?: string | null;
  insurer_decision_at?: string | null;
  policy_number?: string | null;
  issued_at?: string | null;
  paid_at?: string | null;
  payment_status?: string | null;
  net_premium?: number | null;
  commission_amount?: number | null;
  [key: string]: unknown;
};

const dash = (v: string) => (v === '-' ? '' : v);
const num = (v: unknown): number | '' => {
  const n = Number(v);
  return v === null || v === undefined || v === '' || !Number.isFinite(n) ? '' : n;
};
/** Tanggal ISO → "YYYY-MM-DD" (stabil untuk spreadsheet, mudah diurutkan). */
const ymd = (v: unknown): string => {
  if (!v) return '';
  const s = String(v);
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? s : d.toISOString().slice(0, 10);
};
const ymdhm = (v: unknown): string => {
  if (!v) return '';
  const d = new Date(String(v));
  if (Number.isNaN(d.getTime())) return String(v);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
const yesNo = (v: boolean) => (v ? 'Ya' : 'Tidak');

export interface FullOrderColumnOptions {
  /** Admin SurePath melihat komisi dan agen; Admin Asuransi tidak. */
  audience: 'admin' | 'insurer';
}

/** Kolom lengkap (satu baris per order) untuk Excel dan CSV. */
export function buildFullOrderColumns(
  opts: FullOrderColumnOptions,
): PolicyReportColumn<ExportableOrder>[] {
  const cols: PolicyReportColumn<ExportableOrder>[] = [
    { header: 'No. Order', width: 18, value: o => o.order_number ?? '' },
    { header: 'Tanggal Order', width: 17, value: o => ymdhm(o.created_at) },
    { header: 'Status', width: 14, value: o => o.status ?? '' },
    { header: 'Status Bayar', width: 12, value: o => o.payment_status ?? '' },
    { header: 'Tanggal Bayar', width: 17, value: o => ymdhm(o.paid_at) },
    { header: 'Keputusan Asuransi', width: 14, value: o => o.insurer_decision ?? '' },
    { header: 'No. Polis', width: 20, value: o => o.policy_number ?? '' },
    { header: 'Tanggal Terbit', width: 12, value: o => ymd(o.issued_at) },
    { header: 'Asuransi', width: 22, value: o => o.insurer_name ?? '' },
    { header: 'Produk', width: 24, value: o => o.product_name ?? o.product_code ?? '' },
    // Pemegang polis / tertanggung (KYC)
    { header: 'Nama Tertanggung', width: 24, value: o => dash(readInsured(o).name) },
    { header: 'NIK / NPWP', width: 20, value: o => dash(readInsured(o).idValue) },
    { header: 'Tanggal Lahir', width: 12, value: o => ymd((o.vehicle_details as any)?.insured?.birth_date) },
    { header: 'Pekerjaan', width: 16, value: o => dash(readInsured(o).occupation) },
    { header: 'No. HP', width: 15, value: o => dash(readInsured(o).phone) },
    { header: 'Email', width: 24, value: o => dash(readInsured(o).email) },
    { header: 'Alamat', width: 32, value: o => dash(readInsured(o).address) },
    { header: 'Kota', width: 14, value: o => dash(readInsured(o).city) },
    { header: 'Kode Pos', width: 9, value: o => dash(readInsured(o).postalCode) },
    // Kendaraan
    { header: 'Jenis Kendaraan', width: 13, value: o => readVehicle(o).type },
    { header: 'Merek / Model', width: 24, value: o => dash(readVehicle(o).makeModel) },
    { header: 'Tahun', width: 7, value: o => dash(readVehicle(o).year) },
    { header: 'Warna', width: 10, value: o => dash(readVehicle(o).color) },
    { header: 'No. Polisi', width: 12, value: o => dash(readVehicle(o).plate) },
    { header: 'No. Rangka', width: 20, value: o => dash(readVehicle(o).chassis) },
    { header: 'No. Mesin', width: 18, value: o => dash(readVehicle(o).engine) },
    { header: 'Penggunaan', width: 18, value: o => dash(readVehicle(o).use) },
    { header: 'Kendaraan Baru', width: 10, value: o => readVehicle(o).brandNew },
    { header: 'Leasing', width: 16, value: o => dash(readVehicle(o).leasing) },
    { header: 'Wilayah', width: 14, value: o => dash(readVehicle(o).province) },
    { header: 'Zona', width: 6, value: o => o.zone ?? '' },
    // Pertanggungan
    { header: 'Jenis Jaminan', width: 18, value: o => coverageLabel(o.coverage_type) },
    { header: 'Harga Pertanggungan', width: 16, align: 'right', value: o => num(o.sum_insured) },
    { header: 'Periode Mulai', width: 12, value: o => ymd(o.start_date) },
    { header: 'Periode Akhir', width: 12, value: o => ymd(o.end_date) },
    {
      header: 'Perluasan',
      width: 30,
      value: o => buildStoredOrderLines(o).lines.filter(l => l.group === 'extension').map(l => l.label).join('; '),
    },
    // Premi
    { header: 'Rate OJK', width: 9, align: 'right', value: o => num(o.ojk_rate) },
    { header: 'Premi Dasar', width: 14, align: 'right', value: o => num(o.base_premium) },
    { header: 'Premi Perluasan', width: 14, align: 'right', value: o => num(o.addon_premium) },
    { header: 'Biaya Polis', width: 11, align: 'right', value: o => num(o.admin_fee) },
    { header: 'Materai', width: 9, align: 'right', value: o => num(o.stamp_duty) },
    { header: 'Biaya Aplikasi', width: 11, align: 'right', value: o => num(o.application_fee) },
    { header: 'Pengiriman Polis', width: 18, value: o => dash(deliveryLabel((o as any).delivery_method)) },
    { header: 'Biaya Kirim', width: 11, align: 'right', value: o => num((o as any).delivery_fee) },
    { header: 'Diskon', width: 12, align: 'right', value: o => num(o.discount_amount) },
    { header: 'Total Premi', width: 14, align: 'right', value: o => num(o.total_premium) },
    // Pernyataan SPPA
    ...SPPA_DECLARATIONS.map<PolicyReportColumn<ExportableOrder>>((_d, i) => ({
      header: `Pernyataan ${i + 1}`,
      width: 10,
      value: o => yesNo(readDeclarations(o).items[i].accepted),
    })),
    { header: 'Pernyataan Disetujui', width: 17, value: o => ymdhm(readDeclarations(o).acceptedAt) },
    // Persetujuan elektronik SPPA (vehicle_details.sppa_consent, ditulis server).
    {
      header: 'Persetujuan SPPA',
      width: 22,
      value: o => ({ CUSTOMER: 'Disetujui pemohon', AGENT: 'Atestasi agen', NONE: 'Belum disetujui', LEGACY: 'Tidak ada (order lama)' })[readSppaConsent(o).status],
    },
    {
      header: 'Waktu Persetujuan SPPA',
      width: 17,
      value: o => ymdhm((o.vehicle_details as Record<string, any> | null | undefined)?.sppa_consent?.consented_at ?? null),
    },
    {
      header: 'Sidik SPPA',
      width: 20,
      value: o => {
        const h = (o.vehicle_details as Record<string, any> | null | undefined)?.sppa_consent?.content_hash;
        return typeof h === 'string' ? h.slice(0, 16) : '';
      },
    },
    // v2.35.0 — kode agen untuk kedua audiens; nama agen hanya untuk admin.
    { header: 'Kode Agen', width: 14, value: o => o.agent_code ?? '' },
  ];

  if (opts.audience === 'admin') {
    cols.push(
      { header: 'Premi Neto', width: 14, align: 'right', value: o => num(o.net_premium) },
      { header: 'Komisi', width: 12, align: 'right', value: o => num(o.commission_amount) },
      { header: 'Agen / Mitra', width: 22, value: o => o.agent_name ?? o.agent_id ?? '' },
    );
  }
  return cols;
}

/** Kolom ringkas untuk PDF (landscape), agar tetap terbaca. */
export function buildSummaryOrderColumns(): PolicyReportColumn<ExportableOrder>[] {
  return [
    { header: 'No. Order', width: 16, value: o => o.order_number ?? '' },
    { header: 'Tertanggung', width: 20, value: o => dash(readInsured(o).name) },
    { header: 'No. Polisi', width: 11, value: o => dash(readVehicle(o).plate) },
    { header: 'Produk', width: 20, value: o => o.product_name ?? '' },
    { header: 'Jaminan', width: 14, align: 'right', value: o => num(o.sum_insured) },
    { header: 'Premi', width: 13, align: 'right', value: o => num(o.total_premium) },
    { header: 'Periode', width: 20, value: o => `${ymd(o.start_date)} s/d ${ymd(o.end_date)}` },
    { header: 'Status', width: 12, value: o => o.status ?? '' },
  ];
}

export interface OrderReportOptions extends FullOrderColumnOptions {
  filenameBase: string;
  title: string;
  subtitle?: string;
  summary?: PolicyReportSummaryItem[];
}

export function buildFullOrderReportSpec(
  rows: ExportableOrder[],
  opts: OrderReportOptions,
): PolicyReportSpec<ExportableOrder> {
  return {
    filenameBase: opts.filenameBase,
    title: opts.title,
    subtitle: opts.subtitle,
    summary: opts.summary,
    columns: buildFullOrderColumns(opts),
    rows,
    sheetName: 'Order',
  };
}

export function buildSummaryOrderReportSpec(
  rows: ExportableOrder[],
  opts: OrderReportOptions,
): PolicyReportSpec<ExportableOrder> {
  return { ...buildFullOrderReportSpec(rows, opts), columns: buildSummaryOrderColumns() };
}

// ── Dokumen order (Admin SurePath) ─────────────────────────────────────────

export interface OrderDocument {
  id: string;
  doc_type: string;
  bucket?: string | null;
  path?: string | null;
  url?: string | null;
  mime_type?: string | null;
  size_bytes?: number | null;
  created_at?: string | null;
  meta?: { slot?: string | null; kind?: string | null } | null;
}

export const DOC_TYPE_LABEL: Record<string, string> = {
  STNK: 'STNK',
  KTP: 'KTP',
  BSTK: 'BSTK (serah terima kendaraan baru)',
  SURVEY_PHOTO: 'Foto survei',
  SURVEY_AUDIT_REPORT: 'Laporan audit survei',
};

export const docTypeLabel = (t: string) => DOC_TYPE_LABEL[t] ?? t;

/** Jenis dokumen pelengkap (meta.kind) untuk doc_type OTHER. */
export const DOC_KIND_LABEL: Record<string, string> = {
  BSTK: 'BSTK (serah terima kendaraan baru)',
  PRIOR_POLICY: 'Copy polis sebelumnya',
};

/** Label dokumen; OTHER dibaca dari meta.kind bila dikenal. */
export function orderDocumentLabel(d: Pick<OrderDocument, 'doc_type' | 'meta'>): string {
  const kind = d.meta?.kind ? DOC_KIND_LABEL[d.meta.kind] : undefined;
  if (d.doc_type === 'OTHER' && kind) return kind;
  return docTypeLabel(d.doc_type);
}

/** URL yang dimengerti resolveDocumentUrl (ditandatangani lewat gateway). */
export function orderDocumentUrl(d: OrderDocument): string {
  if (d.url) return d.url;
  if (d.bucket && d.path) return `/storage/v1/object/${d.bucket}/${d.path}`;
  return '';
}

/** Daftar dokumen satu order (admin melihat semua). */
export async function listAdminOrderDocuments(orderNumber: string): Promise<OrderDocument[]> {
  if (!orderNumber) return [];
  const res = await callGateway('documents_list', {
    entity_type: 'policy_order',
    entity_id: orderNumber,
    limit: 100,
  });
  if (res.error) throw new Error(res.error);
  return Array.isArray(res.data) ? (res.data as OrderDocument[]) : [];
}

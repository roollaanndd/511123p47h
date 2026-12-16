// services/sppaPdf.ts
// SPPA (Surat Permohonan Penutupan Asuransi) per order kendaraan, dipakai oleh
// Admin SurePath dan Admin Asuransi. buildSppaModel() murni (diuji unit);
// downloadSppaPdf() memuat jspdf secara lazy agar bundel portal tetap ringan.
//
// Kontrak data (v2.35.0): vehicle_details.insured berisi KYC pemegang polis,
// vehicle_details.declarations berisi pernyataan SPPA. Order lama tidak punya
// keduanya, jadi setiap field jatuh kembali ke kolom order (client_name, dst.).

import { buildStoredOrderLines, type StoredOrderForLines } from './premiumLines';
import { UW_USE_CATEGORIES } from '../supabase/functions/_shared/underwriting';

export interface SppaOrderInput extends StoredOrderForLines {
  id?: string | null;
  order_number?: string | null;
  agent_id?: string | null;
  agent_name?: string | null;
  /** Kode agen: satu-satunya data agen yang boleh sampai ke asuransi. */
  agent_code?: string | null;
  client_name?: string | null;
  client_phone?: string | null;
  client_email?: string | null;
  client_ktp?: string | null;
  product_code?: string | null;
  product_name?: string | null;
  insurer_name?: string | null;
  vehicle_details?: Record<string, any> | null;
  start_date?: string | null;
  end_date?: string | null;
  status?: string | null;
  payment_status?: string | null;
  policy_number?: string | null;
  created_at?: string | null;
}

export interface SppaField {
  label: string;
  value: string;
}

export interface SppaSection {
  title: string;
  fields: SppaField[];
}

export interface SppaDeclaration {
  key: string;
  text: string;
  accepted: boolean;
}

export interface SppaModel {
  orderNumber: string;
  title: string;
  insurerName: string;
  sections: SppaSection[];
  premiumLines: SppaField[];
  premiumTotal: string;
  declarations: SppaDeclaration[];
  declarationsAcceptedAt: string | null;
  filename: string;
}

/** Teks pernyataan SPPA, urutan tetap, dipakai di PDF dan layar. */
export const SPPA_DECLARATIONS: { key: string; text: string }[] = [
  { key: 'private_use', text: 'Kendaraan digunakan untuk keperluan pribadi.' },
  { key: 'not_ride_hailing_or_rental', text: 'Kendaraan tidak dipakai sebagai taksi online, rental, atau angkutan berbayar.' },
  { key: 'no_existing_damage', text: 'Tidak ada kerusakan pada kendaraan saat permohonan diajukan.' },
  { key: 'no_running_claims', text: 'Tidak ada klaim yang sedang berjalan atas kendaraan ini.' },
  { key: 'info_true', text: 'Seluruh keterangan dalam permohonan ini benar dan lengkap.' },
];

const DASH = '-';

const str = (v: unknown): string => {
  if (v === null || v === undefined) return '';
  const s = String(v).trim();
  return s;
};

const orDash = (...vals: unknown[]): string => {
  for (const v of vals) {
    const s = str(v);
    if (s) return s;
  }
  return DASH;
};

export const rupiah = (n: unknown): string => {
  const num = Number(n);
  if (!Number.isFinite(num)) return DASH;
  return `Rp ${Math.round(num).toLocaleString('id-ID')}`;
};

/** "2026-12-20" / ISO → "20 Des 2026". */
export const formatIdDate = (v: unknown, withTime = false): string => {
  const s = str(v);
  if (!s) return DASH;
  const d = /^\d{4}-\d{2}-\d{2}$/.test(s) ? new Date(`${s}T00:00:00`) : new Date(s);
  if (Number.isNaN(d.getTime())) return s;
  return d.toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    ...(withTime ? { hour: '2-digit', minute: '2-digit' } : {}),
  });
};

const COVERAGE_LABEL: Record<string, string> = {
  COMPREHENSIVE: 'Comprehensive (All Risk)',
  TLO: 'Total Loss Only (TLO)',
};

const DELIVERY_LABEL: Record<string, string> = {
  DIGITAL: 'Polis digital (e-polis)',
  POS_STANDARD: 'Pos reguler',
  POS_OVERNIGHT: 'Pos kilat (one night)',
};

export const coverageLabel = (v: unknown): string => COVERAGE_LABEL[str(v)] ?? orDash(v);
export const deliveryLabel = (v: unknown): string => DELIVERY_LABEL[str(v)] ?? orDash(v);

export function vehicleUseLabel(vd: Record<string, any>): string {
  const uw = (vd.uw ?? {}) as Record<string, any>;
  const cat = str(uw.use_category);
  if (cat) return UW_USE_CATEGORIES.find(u => u.value === cat)?.label ?? cat;
  const legacy = str(vd.usage);
  if (legacy === 'PRIVATE') return 'Pribadi / keluarga';
  if (legacy === 'COMMERCIAL') return 'Niaga';
  return orDash(legacy);
}

/** KYC pemegang polis dengan fallback ke kolom order lama. */
export function readInsured(order: SppaOrderInput) {
  const vd = (order.vehicle_details ?? {}) as Record<string, any>;
  const ins = (vd.insured ?? {}) as Record<string, any>;
  return {
    name: orDash(ins.name, order.client_name),
    nik: orDash(ins.nik, order.client_ktp),
    phone: orDash(ins.phone, order.client_phone),
    email: orDash(ins.email, order.client_email),
    birthDate: ins.birth_date ? formatIdDate(ins.birth_date) : DASH,
    occupation: orDash(ins.occupation),
    address: orDash(ins.address),
    city: orDash(ins.city),
    postalCode: orDash(ins.postal_code),
  };
}

/** Identitas kendaraan; rangka/mesin dibaca dari kedua nama kunci. */
export function readVehicle(order: SppaOrderInput) {
  const vd = (order.vehicle_details ?? {}) as Record<string, any>;
  const uw = (vd.uw ?? {}) as Record<string, any>;
  return {
    type: order.vehicle_type === 'MOTORCYCLE' ? 'Roda 2 (motor)' : 'Roda 4 (mobil)',
    makeModel: orDash([str(vd.make), str(vd.model), str(vd.variant)].filter(Boolean).join(' ')),
    year: orDash(vd.year),
    color: orDash(vd.color),
    plate: orDash(vd.plate),
    chassis: orDash(vd.chassis_number, vd.chassis),
    engine: orDash(vd.engine_number, vd.engine),
    use: vehicleUseLabel(vd),
    brandNew: uw.is_brand_new === true ? `Ya${uw.bstk_date ? ` (BSTK ${formatIdDate(uw.bstk_date)})` : ''}` : 'Tidak',
    leasing: orDash(uw.leasing_company),
    province: orDash(vd.province),
  };
}

export function readDeclarations(order: SppaOrderInput): { items: SppaDeclaration[]; acceptedAt: string | null } {
  const vd = (order.vehicle_details ?? {}) as Record<string, any>;
  const dec = (vd.declarations ?? null) as Record<string, any> | null;
  return {
    items: SPPA_DECLARATIONS.map(d => ({ ...d, accepted: dec?.[d.key] === true })),
    acceptedAt: dec && str(dec.accepted_at) ? str(dec.accepted_at) : null,
  };
}

/** Perluasan jaminan yang aktif, dari baris premi tersimpan. */
function extensionLabels(order: SppaOrderInput): string {
  const lines = buildStoredOrderLines(order).lines.filter(l => l.group === 'extension');
  return lines.length ? lines.map(l => l.label).join(', ') : 'Tidak ada';
}

export function buildSppaModel(order: SppaOrderInput): SppaModel {
  const vd = (order.vehicle_details ?? {}) as Record<string, any>;
  const orderNumber = orDash(order.order_number, order.id ? String(order.id).slice(0, 8) : '');
  const insured = readInsured(order);
  const vehicle = readVehicle(order);
  const dec = readDeclarations(order);
  const insurerName = orDash(order.insurer_name);

  const deductibles = Array.isArray(vd.uw?.deductibles)
    ? (vd.uw.deductibles as Array<{ label?: string; value?: string }>)
      .map(d => `${str(d.label)}: ${str(d.value)}`.replace(/^: |: $/g, ''))
      .filter(Boolean)
      .join('; ')
    : '';

  const sections: SppaSection[] = [
    {
      title: 'Pemegang polis / tertanggung',
      fields: [
        { label: 'Nama lengkap', value: insured.name },
        { label: 'NIK (KTP)', value: insured.nik },
        { label: 'Tanggal lahir', value: insured.birthDate },
        { label: 'Pekerjaan', value: insured.occupation },
        { label: 'Nomor HP / WhatsApp', value: insured.phone },
        { label: 'Email', value: insured.email },
        { label: 'Alamat', value: insured.address },
        { label: 'Kota', value: insured.city },
        { label: 'Kode pos', value: insured.postalCode },
      ],
    },
    {
      title: 'Kendaraan',
      fields: [
        { label: 'Jenis', value: vehicle.type },
        { label: 'Merek / model', value: vehicle.makeModel },
        { label: 'Tahun', value: vehicle.year },
        { label: 'Warna', value: vehicle.color },
        { label: 'Nomor polisi', value: vehicle.plate },
        { label: 'Nomor rangka', value: vehicle.chassis },
        { label: 'Nomor mesin', value: vehicle.engine },
        { label: 'Penggunaan', value: vehicle.use },
        { label: 'Kendaraan baru', value: vehicle.brandNew },
        { label: 'Leasing', value: vehicle.leasing },
        { label: 'Wilayah', value: order.zone != null ? `${vehicle.province} (zona ${order.zone})` : vehicle.province },
      ],
    },
    {
      title: 'Pertanggungan',
      fields: [
        { label: 'Asuransi', value: insurerName },
        { label: 'Produk', value: orDash(order.product_name, order.product_code) },
        { label: 'Jenis jaminan', value: coverageLabel(order.coverage_type) },
        { label: 'Harga pertanggungan', value: rupiah(order.sum_insured) },
        { label: 'Periode', value: `${formatIdDate(order.start_date)} s/d ${formatIdDate(order.end_date)}` },
        { label: 'Perluasan jaminan', value: extensionLabels(order) },
        ...(deductibles ? [{ label: 'Risiko sendiri', value: deductibles }] : []),
      ],
    },
    {
      title: 'Order & mitra',
      fields: [
        { label: 'Nomor order', value: orderNumber },
        { label: 'Tanggal pengajuan', value: formatIdDate(order.created_at, true) },
        // v2.35.0 — SPPA dicetak juga oleh admin asuransi: hanya kode agen.
        { label: 'Kode agen', value: orDash(order.agent_code) },
        { label: 'Pengiriman polis', value: deliveryLabel((order as any).delivery_method) },
        ...(order.policy_number ? [{ label: 'Nomor polis', value: str(order.policy_number) }] : []),
      ],
    },
  ];

  const lines = buildStoredOrderLines(order);
  const premiumLines: SppaField[] = lines.lines.map(l => ({
    // Catatan diskon menyebut komisi agen: urusan internal, tidak untuk SPPA.
    label: l.note && l.group !== 'discount' ? `${l.label} (${l.note})` : l.label,
    value: l.amount < 0 ? `- ${rupiah(-l.amount)}` : rupiah(l.amount),
  }));

  const safeNumber = orderNumber.replace(/[^A-Za-z0-9-_]/g, '') || 'order';
  return {
    orderNumber,
    title: 'SURAT PERMOHONAN PENUTUPAN ASURANSI (SPPA)',
    insurerName,
    sections,
    premiumLines,
    premiumTotal: rupiah(order.total_premium),
    declarations: dec.items,
    declarationsAcceptedAt: dec.acceptedAt,
    filename: `SPPA-${safeNumber}.pdf`,
  };
}

// ── PDF ─────────────────────────────────────────────────────────────────────

const EMERALD: [number, number, number] = [24, 112, 56];
const LEAF: [number, number, number] = [141, 198, 63];
const INK: [number, number, number] = [28, 28, 28];
const MUTED: [number, number, number] = [100, 100, 100];
const SOFT_BG: [number, number, number] = [245, 248, 245];
const BORDER: [number, number, number] = [225, 232, 226];

/** Bangun dokumen jsPDF SPPA (A4 potret). Dipisah agar bisa diuji/diarsipkan. */
export async function buildSppaPdfDocument(order: SppaOrderInput): Promise<any> {
  const model = buildSppaModel(order);
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const mx = 40;
  const usableW = pageW - mx * 2;
  const labelW = 150;
  let page = 1;
  let y = 0;

  const header = () => {
    doc.setFillColor(...EMERALD);
    doc.rect(0, 0, pageW, 62, 'F');
    doc.setFillColor(...LEAF);
    doc.rect(0, 62, pageW, 3, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(15);
    doc.text('SurePath', mx, 28);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.text('PT Ruang Proteksi Indonesia', mx, 44);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.text(`No. Order ${model.orderNumber}`, pageW - mx, 28, { align: 'right' });
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.text(`Halaman ${page}`, pageW - mx, 44, { align: 'right' });
    y = 84;
  };

  const ensure = (h: number) => {
    if (y + h > pageH - 48) {
      doc.addPage();
      page += 1;
      header();
    }
  };

  header();
  doc.setTextColor(...INK);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12.5);
  doc.text(model.title, pageW / 2, y, { align: 'center' });
  y += 16;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(...MUTED);
  doc.text(`Ditujukan kepada: ${model.insurerName}`, pageW / 2, y, { align: 'center' });
  y += 20;

  const sectionTitle = (title: string) => {
    ensure(34);
    doc.setFillColor(...SOFT_BG);
    doc.setDrawColor(...BORDER);
    doc.rect(mx, y, usableW, 20, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(...EMERALD);
    doc.text(title.toUpperCase(), mx + 8, y + 13.5);
    y += 26;
  };

  const kvRow = (label: string, value: string, alignRight = false) => {
    doc.setFontSize(9);
    const valueLines: string[] = doc.splitTextToSize(value || DASH, usableW - labelW - 12);
    const h = Math.max(1, valueLines.length) * 11.5 + 4;
    ensure(h);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(...MUTED);
    const labelLines: string[] = doc.splitTextToSize(label, labelW - 8);
    doc.text(labelLines, mx + 8, y + 9);
    doc.setTextColor(...INK);
    doc.setFont('helvetica', 'bold');
    if (alignRight) doc.text(valueLines, mx + usableW - 8, y + 9, { align: 'right' });
    else doc.text(valueLines, mx + labelW, y + 9);
    y += Math.max(h, labelLines.length * 11.5 + 4);
    doc.setDrawColor(...BORDER);
    doc.line(mx, y - 2, mx + usableW, y - 2);
  };

  for (const section of model.sections) {
    sectionTitle(section.title);
    section.fields.forEach(f => kvRow(f.label, f.value));
    y += 8;
  }

  sectionTitle('Rincian premi');
  model.premiumLines.forEach(l => kvRow(l.label, l.value, true));
  ensure(24);
  doc.setFillColor(...EMERALD);
  doc.rect(mx, y, usableW, 22, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('Total premi dibayar', mx + 8, y + 15);
  doc.text(model.premiumTotal, mx + usableW - 8, y + 15, { align: 'right' });
  y += 34;

  sectionTitle('Pernyataan pemohon');
  doc.setFontSize(9);
  for (const d of model.declarations) {
    const lines: string[] = doc.splitTextToSize(d.text, usableW - 40);
    ensure(lines.length * 11.5 + 6);
    doc.setDrawColor(...EMERALD);
    doc.rect(mx + 8, y + 1, 9, 9);
    if (d.accepted) {
      doc.setTextColor(...EMERALD);
      doc.setFont('helvetica', 'bold');
      doc.text('X', mx + 10.2, y + 8.8);
    }
    doc.setTextColor(...INK);
    doc.setFont('helvetica', 'normal');
    doc.text(lines, mx + 26, y + 9);
    y += lines.length * 11.5 + 6;
  }
  ensure(30);
  doc.setFontSize(8.5);
  doc.setTextColor(...MUTED);
  doc.text(
    model.declarationsAcceptedAt
      ? `Pernyataan disetujui pemohon melalui mitra SurePath pada ${formatIdDate(model.declarationsAcceptedAt, true)}.`
      : 'Pernyataan belum tercatat untuk order ini (order dibuat sebelum formulir SPPA digital).',
    mx + 8,
    y + 10,
  );
  y += 24;

  ensure(24);
  doc.setFontSize(7.5);
  doc.text(`Dicetak ${new Date().toLocaleString('id-ID')} dari SurePath.`, mx, pageH - 28);

  return { doc, filename: model.filename };
}

export async function downloadSppaPdf(order: SppaOrderInput): Promise<void> {
  const { doc, filename } = await buildSppaPdfDocument(order);
  doc.save(filename);
}

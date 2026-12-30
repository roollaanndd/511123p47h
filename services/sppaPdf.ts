// services/sppaPdf.ts
// SPPA (Surat Permintaan Penutupan Asuransi) per order kendaraan, dipakai oleh
// Admin SurePath dan Admin Asuransi, dan sebagai tampilan baca-saja di halaman
// konfirmasi nasabah (/sppa/:token). buildSppaModel() murni (diuji unit);
// downloadSppaPdf() memuat jspdf secara lazy agar bundel portal tetap ringan.
//
// Kontrak data (v2.35.0): vehicle_details.insured berisi KYC pemegang polis,
// vehicle_details.declarations berisi pernyataan SPPA. Order lama tidak punya
// keduanya, jadi setiap field jatuh kembali ke kolom order (client_name, dst.).
// vehicle_details.sppa_consent (ditulis server, lihat docs/SPPA.md) berisi
// catatan persetujuan nasabah atau atestasi agen; ikut dicetak.

import { buildStoredOrderLines, type StoredOrderForLines } from './premiumLines';
import { UW_USE_CATEGORIES } from '../supabase/functions/_shared/underwriting';
import {
  AGENT_ATTESTATION_ITEMS,
  CUSTOMER_CONSENT_ITEMS,
  readConsentRecord,
  requiresSppaConsent,
} from '../supabase/functions/_shared/sppaConsent';
import { PURCHASE_TERMS_TITLE } from '../supabase/functions/_shared/purchaseTerms';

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

export type SppaConsentStatus = 'CUSTOMER' | 'AGENT' | 'NONE' | 'LEGACY';

export interface SppaConsentView {
  status: SppaConsentStatus;
  /** Ringkasan satu kalimat. */
  summary: string;
  rows: SppaField[];
  /** Butir yang dicentang saat menyetujui (teks lengkap). */
  items: string[];
  /** Peringatan untuk peninjau (mis. perangkat sama dengan agen). */
  warning: string | null;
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
  consent: SppaConsentView;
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
  const company = ins.holder_type === 'COMPANY';
  return {
    company,
    name: orDash(ins.name, order.client_name),
    nik: company ? DASH : orDash(ins.nik, order.client_ktp),
    npwp: company ? orDash(ins.npwp) : DASH,
    /** Nomor identitas sesuai jenis pemegang polis: NPWP perusahaan atau NIK. */
    idLabel: company ? 'NPWP perusahaan' : 'NIK (KTP)',
    idValue: company ? orDash(ins.npwp) : orDash(ins.nik, order.client_ktp),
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

/** Waktu dalam WIB, misalnya "16 Des 2026 14.05 WIB". */
export function formatJakartaDateTime(v: unknown): string {
  const t = str(v);
  if (!t) return DASH;
  const d = new Date(t);
  if (Number.isNaN(d.getTime())) return t;
  return `${d.toLocaleString('id-ID', {
    timeZone: 'Asia/Jakarta', day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
  })} WIB`;
}

/** Catatan persetujuan SPPA untuk cetak dan layar admin/asuransi. */
export function readSppaConsent(order: SppaOrderInput): SppaConsentView {
  const vd = (order.vehicle_details ?? {}) as Record<string, any>;
  if (!requiresSppaConsent(vd)) {
    return {
      status: 'LEGACY',
      summary: 'Order dibuat sebelum persetujuan SPPA digital; tidak ada catatan persetujuan elektronik.',
      rows: [], items: [], warning: null,
    };
  }
  const rec = readConsentRecord(vd.sppa_consent);
  if (!rec) {
    return {
      status: 'NONE',
      summary: 'Belum disetujui pemohon. Pembayaran tidak dapat dibuat sebelum SPPA disetujui.',
      rows: [], items: [], warning: null,
    };
  }
  const prevAgent = rec.method === 'CUSTOMER_LINK' ? readConsentRecord(vd.sppa_agent_attestation) : null;
  const rows: SppaField[] = [
    {
      label: 'Cara persetujuan',
      value: rec.method === 'CUSTOMER_LINK'
        ? 'Disetujui sendiri oleh pemohon melalui tautan SPPA SurePath'
        : 'Atestasi agen: pemohon membayar di perangkat agen',
    },
    ...(rec.method === 'CUSTOMER_LINK'
      ? [{ label: 'Nama yang diketik pemohon', value: orDash(rec.typed_name) }]
      : [{ label: 'Kode agen', value: orDash(rec.agent_code) }]),
    { label: 'Waktu persetujuan', value: formatJakartaDateTime(rec.consented_at) },
    { label: 'Versi Syarat & Ketentuan', value: orDash(rec.terms_version) },
    { label: 'Sidik isi SPPA (SHA-256)', value: rec.content_hash },
    {
      label: 'Sidik perangkat (tersamar)',
      value: `IP ${rec.ip_hash ? rec.ip_hash.slice(0, 12) : DASH} · Perangkat ${rec.ua_hash ? rec.ua_hash.slice(0, 12) : DASH}`,
    },
    ...(prevAgent ? [{ label: 'Atestasi agen sebelumnya', value: formatJakartaDateTime(prevAgent.consented_at) }] : []),
  ];
  const catalog = rec.method === 'CUSTOMER_LINK' ? CUSTOMER_CONSENT_ITEMS : AGENT_ATTESTATION_ITEMS;
  const items = catalog.filter(i => rec.items?.[i.key] === true).map(i => i.label);
  const m = rec.agent_device_match;
  const warning = m && (m.ip || m.ua)
    ? `Perhatian: persetujuan dikirim dari ${m.ip && m.ua ? 'jaringan dan perangkat' : m.ip ? 'jaringan' : 'jenis perangkat'} yang sama dengan pengajuan agen. Pastikan pemohon benar-benar menyetujui sendiri.`
    : rec.method === 'AGENT_ATTESTED'
      ? 'Persetujuan dicatat oleh agen, bukan langsung oleh pemohon.'
      : null;
  return {
    status: rec.method === 'CUSTOMER_LINK' ? 'CUSTOMER' : 'AGENT',
    summary: rec.method === 'CUSTOMER_LINK'
      ? `Disetujui pemohon pada ${formatJakartaDateTime(rec.consented_at)}.`
      : `Diatestasi agen pada ${formatJakartaDateTime(rec.consented_at)}.`,
    rows,
    items,
    warning,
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
        { label: insured.company ? 'Nama perusahaan' : 'Nama lengkap', value: insured.name },
        { label: insured.idLabel, value: insured.idValue },
        ...(insured.company ? [] : [
          { label: 'Tanggal lahir', value: insured.birthDate },
          { label: 'Pekerjaan', value: insured.occupation },
        ]),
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
    title: 'SURAT PERMINTAAN PENUTUPAN ASURANSI (SPPA)',
    insurerName,
    sections,
    premiumLines,
    premiumTotal: rupiah(order.total_premium),
    declarations: dec.items,
    declarationsAcceptedAt: dec.acceptedAt,
    consent: readSppaConsent(order),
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
      ? `Pernyataan dikonfirmasi agen bersama pemohon saat pengisian pada ${formatJakartaDateTime(model.declarationsAcceptedAt)}.`
      : 'Pernyataan belum tercatat untuk order ini (order dibuat sebelum formulir SPPA digital).',
    mx + 8,
    y + 10,
  );
  y += 24;

  sectionTitle('Persetujuan elektronik pemohon');
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(...INK);
  {
    const lines: string[] = doc.splitTextToSize(model.consent.summary, usableW - 16);
    ensure(lines.length * 11.5 + 6);
    doc.text(lines, mx + 8, y + 9);
    y += lines.length * 11.5 + 6;
  }
  model.consent.rows.forEach(r => kvRow(r.label, r.value));
  for (const item of model.consent.items) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    const lines: string[] = doc.splitTextToSize(item, usableW - 40);
    ensure(lines.length * 11 + 6);
    doc.setDrawColor(...EMERALD);
    doc.rect(mx + 8, y + 1, 9, 9);
    doc.setTextColor(...EMERALD);
    doc.setFont('helvetica', 'bold');
    doc.text('X', mx + 10.2, y + 8.8);
    doc.setTextColor(...INK);
    doc.setFont('helvetica', 'normal');
    doc.text(lines, mx + 26, y + 9);
    y += lines.length * 11 + 6;
  }
  if (model.consent.warning) {
    doc.setFontSize(8.5);
    const lines: string[] = doc.splitTextToSize(model.consent.warning, usableW - 16);
    ensure(lines.length * 11 + 8);
    doc.setTextColor(180, 83, 9);
    doc.setFont('helvetica', 'bold');
    doc.text(lines, mx + 8, y + 9);
    y += lines.length * 11 + 8;
  }
  if (model.consent.status === 'CUSTOMER' || model.consent.status === 'AGENT') {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...MUTED);
    const lines: string[] = doc.splitTextToSize(
      `Pemohon menyetujui SPPA ini dan ${PURCHASE_TERMS_TITLE} secara elektronik. Sidik isi SPPA adalah SHA-256 atas isi SPPA dan versi Syarat & Ketentuan saat disetujui; pembayaran hanya dibuka bila isi order masih sama dengan sidik ini.`,
      usableW - 16,
    );
    ensure(lines.length * 10.5 + 8);
    doc.text(lines, mx + 8, y + 9);
    y += lines.length * 10.5 + 8;
  }

  ensure(24);
  doc.setFontSize(7.5);
  doc.text(`Dicetak ${new Date().toLocaleString('id-ID')} dari SurePath.`, mx, pageH - 28);

  return { doc, filename: model.filename };
}

export async function downloadSppaPdf(order: SppaOrderInput): Promise<void> {
  const { doc, filename } = await buildSppaPdfDocument(order);
  doc.save(filename);
}

// surveyReportPdf.ts — Laporan Hasil Audit Foto Survey (PDF).
//
// Audit 28 Okt 2026: hasil analisa AI atas foto survey sebelumnya hanya
// sebagian tersimpan (ai_findings) dan tidak pernah diarsipkan sebagai
// dokumen pelengkap order. Kini laporan ini dibuat saat checkout, diunggah ke
// bucket privat order-documents, dan bisa diunduh admin/asuransi.

import {
  PASS_THRESHOLD as RULE_PASS_THRESHOLD,
  SCORING_FORMULA_LINES,
  SURVEY_AI_DISCLAIMER,
  SURVEY_AI_DISCLAIMER_TITLE,
  ruleGroupsForDisplay,
  type RuleGroupView,
} from '../supabase/functions/_shared/surveyPhotoRules';
import {
  FORENSIC_LEVEL_LABEL,
  forensicNotes,
  forensicSignals,
} from '../supabase/functions/_shared/surveyPhotoForensics';
import type { SurveyDeduction, SurveyPhotoDetail, SurveyScore } from './surveyPhotoVerification';

// Lazy-load jsPDF to keep it out of the main bundle (same pattern as
// agreementPdf.ts / pdfService.ts).
let _jsPDF: any = null;
async function getJsPDF(): Promise<any> {
  if (!_jsPDF) {
    const mod = await import('jspdf');
    _jsPDF = mod.jsPDF;
  }
  return _jsPDF;
}

export interface SurveyReportInput {
  orderNumber: string;
  clientName: string;
  productName: string;
  vehicle: {
    make?: string; model?: string; year?: string | number;
    plate?: string; color?: string;
  };
  stnk?: {
    ownerName?: string; plate?: string; vin?: string; engine?: string;
    color?: string; year?: string; confidence?: number; source?: string;
  } | null;
  audit: {
    score?: number;
    verdict?: string;                       // CLEAN | MANUAL_REQUIRED | REJECTED | ...
    summary?: string;
    underwritingReport?: string;
    detailedIssues?: string[];
    photoFlags?: string[];
    recommendations?: string[];
    fraudAnalysis?: string;
    fraudRiskScore?: number;
    identityMatchScore?: number;
    bodyConditionScore?: number;
    paintConditionScore?: number;
    glassConditionScore?: number;
    interiorConditionScore?: number;
    degraded?: boolean;                     // AI gagal → verifikasi manual
  };
  photos: Array<{ slot: string; label: string; archived: boolean }>;
  stnkArchived: boolean;
  generatedByRole?: string;
}

export const VERDICT_LABEL: Record<string, string> = {
  CLEAN: 'LOLOS CEK AI',
  MANUAL_REQUIRED: 'SURVEI MANUAL',
  REJECTED: 'DITOLAK',
  REVIEW_REQUIRED: 'BUTUH TINJAUAN',
};

const EMERALD_DK: [number, number, number] = [6, 78, 59];
const EMERALD: [number, number, number]    = [5, 150, 105];
const INK: [number, number, number]        = [17, 24, 39];
const MUTED: [number, number, number]      = [107, 114, 128];

let logoCache: string | null = null;
async function loadLogo(): Promise<string | null> {
  if (logoCache) return logoCache;
  try {
    const blob = await (await fetch('/logo.png')).blob();
    logoCache = await new Promise<string>((res, rej) => {
      const r = new FileReader();
      r.onload = () => res(r.result as string);
      r.onerror = rej;
      r.readAsDataURL(blob);
    });
    return logoCache;
  } catch { return null; }
}

const fmtWib = (iso: string) =>
  new Date(iso).toLocaleString('id-ID', {
    day: '2-digit', month: 'long', year: 'numeric',
    hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta',
  }) + ' WIB';

/** Bangun PDF laporan audit (Blob) — tidak menyentuh DOM / unduhan. */
export async function buildSurveyAuditReportPdf(d: SurveyReportInput): Promise<Blob> {
  const doc = new (await getJsPDF())({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pw = doc.internal.pageSize.getWidth();
  const ph = doc.internal.pageSize.getHeight();
  const mL = 18, mR = pw - 18, cw = pw - 36;
  const logo = await loadLogo();
  const generatedAt = fmtWib(new Date().toISOString());

  let page = 1;
  const drawHeader = () => {
    doc.setFillColor(...EMERALD_DK);
    doc.rect(0, 0, pw, 26, 'F');
    if (logo) doc.addImage(logo, 'PNG', mL, 5, 14, 16);
    doc.setFont('helvetica', 'bold'); doc.setFontSize(12); doc.setTextColor(255, 255, 255);
    doc.text('SurePath', mL + 18, 12);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(6.5); doc.setTextColor(167, 243, 208);
    doc.text('Laporan Hasil Audit Foto Survey', mL + 18, 18);
    doc.setFontSize(6.5); doc.setTextColor(190, 242, 220);
    doc.text(`No. Order: ${d.orderNumber}`, mR, 12, { align: 'right' });
    doc.text(`Hal. ${page}`, mR, 18, { align: 'right' });
    doc.setFillColor(...EMERALD); doc.rect(0, 26, pw, 0.8, 'F');
  };
  const drawFooter = () => {
    doc.setDrawColor(226, 232, 240); doc.setLineWidth(0.3);
    doc.line(mL, ph - 14, mR, ph - 14);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(6); doc.setTextColor(...MUTED);
    doc.text(`Dokumen pelengkap order ${d.orderNumber} · dibuat otomatis ${generatedAt}`, mL, ph - 9);
    doc.text('SurePath', mR, ph - 9, { align: 'right' });
  };
  const ensure = (needed: number, y: number): number => {
    if (y + needed > ph - 20) { drawFooter(); doc.addPage(); page++; drawHeader(); return 36; }
    return y;
  };
  const section = (title: string, y: number): number => {
    y = ensure(12, y);
    doc.setFont('helvetica', 'bold'); doc.setFontSize(8.5); doc.setTextColor(...EMERALD_DK);
    doc.text(title, mL, y);
    doc.setFillColor(...EMERALD); doc.rect(mL, y + 1.2, 26, 0.6, 'F');
    return y + 7;
  };
  const row = (label: string, value: string, y: number): number => {
    y = ensure(5.5, y);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(6.6); doc.setTextColor(...MUTED);
    doc.text(label.toUpperCase(), mL, y);
    doc.setFont('helvetica', 'bold'); doc.setFontSize(7.6); doc.setTextColor(...INK);
    const lines = doc.splitTextToSize(String(value || '—'), cw - 52);
    doc.text(lines, mL + 52, y);
    return y + Math.max(1, lines.length) * 4.2 + 1.2;
  };

  drawHeader();
  let y = 36;

  // Ringkasan order & nasabah
  y = section('RINGKASAN ORDER', y);
  y = row('Nomor Order', d.orderNumber, y);
  y = row('Nasabah', d.clientName, y);
  y = row('Produk', d.productName, y);
  y = row('Dibuat', generatedAt, y);
  y += 3;

  // Data kendaraan & STNK
  y = section('DATA KENDARAAN & STNK', y);
  const v = d.vehicle ?? {};
  y = row('Merk / Model / Tahun', `${v.make ?? '—'} ${v.model ?? ''} ${v.year ?? ''}`.trim(), y);
  y = row('Nomor Plat', v.plate ?? '—', y);
  y = row('Warna', v.color ?? '—', y);
  if (d.stnk) {
    y = row('Pemilik STNK (OCR)', d.stnk.ownerName ?? '—', y);
    y = row('No. Rangka (OCR)', d.stnk.vin ?? '—', y);
    y = row('No. Mesin (OCR)', d.stnk.engine ?? '—', y);
    y = row('Sumber Bacaan', `${d.stnk.source ?? 'OCR'} · confidence ${d.stnk.confidence ?? '—'}`, y);
  } else {
    y = row('STNK', 'Tidak ada hasil OCR tercatat', y);
  }
  y = row('Arsip Foto STNK', d.stnkArchived ? 'Tersimpan pada bucket dokumen order' : 'Tidak terarsip', y);
  y += 3;

  // Hasil audit AI
  const a = d.audit ?? {};
  const verdictLabel = a.degraded
    ? 'VERIFIKASI MANUAL (ANALISA AI TIDAK TERSEDIA SAAT SUBMIT)'
    : (VERDICT_LABEL[a.verdict ?? ''] ?? a.verdict ?? '—');
  y = section('HASIL AUDIT FOTO SURVEY (AI)', y);
  y = row('Skor Audit', a.score != null ? `${a.score}/100` : '—', y);
  y = row('Vonis', verdictLabel, y);
  if (a.identityMatchScore != null) y = row('Kecocokan Identitas', `${a.identityMatchScore}/100`, y);
  if (a.bodyConditionScore != null) y = row('Kondisi Bodi', `${a.bodyConditionScore}/100`, y);
  if (a.paintConditionScore != null) y = row('Kondisi Cat', `${a.paintConditionScore}/100`, y);
  if (a.glassConditionScore != null) y = row('Kondisi Kaca', `${a.glassConditionScore}/100`, y);
  if (a.interiorConditionScore != null) y = row('Kondisi Interior', `${a.interiorConditionScore}/100`, y);
  if (a.fraudRiskScore != null) y = row('Risiko Fraud', `${a.fraudRiskScore}/100`, y);
  if (a.summary) {
    const lines = doc.splitTextToSize(a.summary, cw);
    y = ensure(lines.length * 3.9 + 3, y);
    doc.setFont('helvetica', 'italic'); doc.setFontSize(7.2); doc.setTextColor(...MUTED);
    doc.text(lines, mL, y);
    y += lines.length * 3.9 + 3;
  }
  y += 2;

  // Temuan detail
  const issues = (a.detailedIssues ?? []).filter(Boolean);
  if (issues.length > 0) {
    y = section('TEMUAN DETAIL', y);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(7.4); doc.setTextColor(...INK);
    issues.slice(0, 12).forEach((issue, i) => {
      const lines = doc.splitTextToSize(`${i + 1}. ${issue}`, cw);
      y = ensure(lines.length * 3.8 + 1, y);
      doc.text(lines, mL, y);
      y += lines.length * 3.8 + 1;
    });
    y += 2;
  }

  // Flag foto & rekomendasi
  const flags = (a.photoFlags ?? []).filter(Boolean);
  if (flags.length > 0) {
    y = section('FLAG FOTO', y);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(7.4); doc.setTextColor(...INK);
    flags.slice(0, 12).forEach((flag) => {
      const lines = doc.splitTextToSize(`• ${flag}`, cw);
      y = ensure(lines.length * 3.8 + 1, y);
      doc.text(lines, mL, y);
      y += lines.length * 3.8 + 1;
    });
    y += 2;
  }

  const recs = (a.recommendations ?? []).filter(Boolean);
  if (recs.length > 0) {
    y = section('REKOMENDASI UNDERWRITING', y);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(7.4); doc.setTextColor(...INK);
    recs.slice(0, 10).forEach((rec) => {
      const lines = doc.splitTextToSize(`• ${rec}`, cw);
      y = ensure(lines.length * 3.8 + 1, y);
      doc.text(lines, mL, y);
      y += lines.length * 3.8 + 1;
    });
    y += 2;
  }

  if (a.fraudAnalysis) {
    y = section('ANALISA FRAUD', y);
    const lines = doc.splitTextToSize(a.fraudAnalysis, cw);
    y = ensure(lines.length * 3.8 + 1, y);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(7.4); doc.setTextColor(...INK);
    doc.text(lines, mL, y);
    y += lines.length * 3.8 + 2;
  }

  // Inventaris dokumen arsip
  y = section('INVENTARIS DOKUMEN ARSIP', y);
  y = row('Folder Storage', `order-documents/${d.orderNumber}/`, y);
  const photoRows = d.photos.length > 0
    ? d.photos.map(p => `${p.label}: ${p.archived ? 'terarsip' : 'gagal terarsip'}`).join(' · ')
    : 'Tidak ada foto survey';
  y = row('Foto Survey', photoRows, y);
  y = row('Laporan Ini', `survey-audit-report.pdf (dibuat ${generatedAt})`, y);
  y += 3;

  // Penutup
  doc.setFont('helvetica', 'italic'); doc.setFontSize(6.8); doc.setTextColor(...MUTED);
  const disc = doc.splitTextToSize(
    'Dokumen ini merupakan laporan pelengkap pengajuan polis, dibuat otomatis oleh platform SurePath ' +
    'berdasarkan hasil analisa foto survey dan data yang disubmit nasabah/agen. Dokumen tersimpan pada ' +
    'arsip dokumen order dan dapat diunduh oleh admin maupun perusahaan asuransi untuk keperluan audit ' +
    'dan keputusan underwriting.',
    cw);
  y = ensure((disc as string[]).length * 3.6 + 4, y);
  doc.text(disc, mL, y);

  drawFooter();
  return doc.output('blob');
}

// ════════════════════════════════════════════════════════════════════════════
// v2.35 — Laporan Analisa Foto Survei (skor-foto-v1) untuk admin & asuransi.
//
// Permintaan pemilik (16 Des 2026): hasil analisa foto 5 sisi lengkap dengan
// rincian skor dilampirkan ke asuransi dan admin, bisa dicetak atau diunduh,
// dengan catatan bahwa hasil dicek AI sehingga bisa keliru, dan aturan
// penilaiannya jelas. Laporan ini dibangun dari hasil RESMI yang tersimpan di
// vehicle_details.photo_verification (bukan dari analisa lama di atas).
//
// Dua tahap supaya bisa diuji tanpa jsPDF:
//   1. buildSurveyVerificationReportModel — murni, menyusun seluruh isi.
//   2. buildSurveyVerificationPdf — menggambar model ke PDF.
// Model tidak pernah memuat data agen selain kode agen (aturan v2.35.0).
// ════════════════════════════════════════════════════════════════════════════

export const SURVEY_REPORT_STATUS_LABEL: Record<SurveyScore['status'], string> = {
  LOLOS: 'LOLOS',
  DITOLAK: 'DITOLAK',
  BELUM_DAPAT_DINILAI: 'BELUM DAPAT DINILAI',
};

const REPORT_SLOT_LABEL: Record<string, string> = {
  front: 'Depan',
  left: 'Sisi kiri',
  right: 'Sisi kanan',
  back: 'Belakang',
  interior: 'Interior (dashboard)',
  chassis: 'Nomor rangka',
};
const REPORT_SLOT_ORDER = ['front', 'left', 'right', 'back', 'interior', 'chassis'];
const SEV_LABEL: Record<string, string> = { RINGAN: 'Ringan', SEDANG: 'Sedang', BERAT: 'Berat' };

export interface SurveyVerificationReportContext {
  orderNumber: string;
  productName?: string | null;
  insurerName?: string | null;
  clientName?: string | null;
  /** Hanya KODE agen; nama/telepon agen tidak pernah masuk laporan. */
  agentCode?: string | null;
  vehicle?: {
    make?: string | null; model?: string | null; year?: string | number | null;
    plate?: string | null; color?: string | null; chassis?: string | null;
  } | null;
  /** Untuk siapa laporan dicetak (tercetak di kepala laporan). */
  audience: 'ADMIN' | 'INSURER';
  /** Waktu cetak (ISO). Default: sekarang. */
  generatedAt?: string;
}

export interface ReportDeductionRow {
  code: string;
  label: string;
  photo: string;
  points: string;
  detail: string;
}

export interface ReportPhotoSection {
  slot: string;
  title: string;
  sha256: string;
  pointsLine: string;
  deductions: ReportDeductionRow[];
  signals: string[];
  readLines: string[];
  fileLines: string[];
  notes: string[];
}

export interface SurveyVerificationReportModel {
  title: string;
  orderNumber: string;
  audienceLabel: string;
  generatedAt: string;
  summaryRows: Array<[string, string]>;
  status: SurveyScore['status'];
  statusLabel: string;
  score: number;
  threshold: number;
  summary: string;
  deductions: ReportDeductionRow[];
  setLines: string[];
  photos: ReportPhotoSection[];
  missingSlots: string[];
  unreadSlots: string[];
  formula: string[];
  ruleGroups: RuleGroupView[];
  disclaimerTitle: string;
  disclaimer: string;
}

/** PDF memakai huruf standar (WinAnsi): ganti tanda minus Unicode dengan "-". */
const pdfSafe = (t: string): string => t.replace(/−/g, '-').replace(/…/g, '...');

const pointsText = (d: Pick<SurveyDeduction, 'hard' | 'points'>): string => {
  if (d.hard || d.points === null) return 'Tolak';
  if (d.points === 0) return '0';
  return String(d.points);
};

const wib = (iso?: string | null): string => {
  if (!iso) return '-';
  const t = Date.parse(iso);
  return Number.isFinite(t) ? fmtWib(new Date(t).toISOString()) : '-';
};

const slotName = (slot: string | null | undefined): string => (slot ? REPORT_SLOT_LABEL[slot] ?? slot : 'Seluruh pengajuan');

/** Susun isi laporan (murni). */
export function buildSurveyVerificationReportModel(
  pv: SurveyScore & { checked_at?: string | null; checked_by_role?: string | null },
  ctx: SurveyVerificationReportContext,
): SurveyVerificationReportModel {
  const v = ctx.vehicle ?? {};
  const vehicleLine = [v.make, v.model, v.year].filter((x) => x !== null && x !== undefined && String(x).trim()).join(' ') || '-';
  const deductionRow = (d: SurveyDeduction): ReportDeductionRow => ({
    code: d.code, label: d.label, photo: slotName(d.slot), points: pointsText(d), detail: pdfSafe(d.detail || ''),
  });
  const photos = [...(pv.photos ?? [])].sort((a, b) => REPORT_SLOT_ORDER.indexOf(a.slot) - REPORT_SLOT_ORDER.indexOf(b.slot));

  const photoSections: ReportPhotoSection[] = photos.map((p: SurveyPhotoDetail) => {
    const own = pv.deductions.filter((d) => d.slot === p.slot);
    const hard = own.some((d) => d.hard);
    const total = own.reduce((s, d) => s + (d.points ?? 0), 0);
    const read = p.read;
    const meta = p.meta ?? {};
    const signals = forensicSignals(read ?? null).map((x) =>
      `${x.label}: ${FORENSIC_LEVEL_LABEL[x.level]}${x.level !== 'TIDAK' && x.evidence ? ` (${x.evidence})` : ''}`);
    const readLines: string[] = read ? [
      ...(read.detectedAngle ? [`Sudut terlihat: ${read.detectedAngle}`] : []),
      `Plat: ${read.plateText || 'tidak terbaca'} · Rangka: ${read.chassisText || 'tidak terbaca'}`,
      `Warna: ${read.bodyColor || '-'} · Merek: ${read.make || '-'} · Cap tanggal: ${read.stampDate || '-'}`,
      ...((read.damages ?? []).length > 0
        ? (read.damages ?? []).slice(0, 8).map((d) => `Kerusakan: ${d.part} (${SEV_LABEL[d.severity] ?? d.severity})${d.description ? ` - ${d.description}` : ''}`)
        : ['Kerusakan: tidak ada yang jelas terlihat']),
    ] : ['Foto ini belum terbaca AI.'];
    const hasGps = meta.hasGps ?? Boolean(meta.gps);
    const hasDevice = meta.hasDevice ?? Boolean(meta.device);
    const fileLines = [
      `Tanggal ambil (EXIF): ${meta.takenAt ? wib(meta.takenAt) : 'tidak ada'}`,
      `Aplikasi pembuat: ${meta.software || 'tidak tercatat'} · Format asli: ${meta.originalMime || '-'}`,
      `Perangkat: ${ctx.audience === 'ADMIN' && meta.device ? meta.device : hasDevice ? 'tercatat' : 'tidak tercatat'} · GPS: ${ctx.audience === 'ADMIN' && meta.gps ? `${meta.gps.lat.toFixed(5)}, ${meta.gps.lng.toFixed(5)}` : hasGps ? 'tercatat' : 'tidak tercatat'}`,
      ...(ctx.audience === 'ADMIN' && meta.fileName ? [`Nama berkas asli: ${meta.fileName}`] : []),
      ...(meta.aiMarkers && meta.aiMarkers.length > 0 ? [`Penanda AI di data berkas: ${meta.aiMarkers.join(', ')}`] : []),
      ...(p.duplicate && p.duplicate.kind && p.duplicate.kind !== 'NONE' ? [`Duplikat: ${p.duplicate.kind}${typeof p.duplicate.similarity === 'number' ? ` (mirip ${p.duplicate.similarity}%)` : ''}`] : []),
      ...(p.same_as_slot ? [`Sama dengan foto ${slotName(p.same_as_slot)}`] : []),
    ];
    const notes = forensicNotes({ ...p, read: read ?? null }).map((n) => `${n.text}${n.tone === 'info' ? ' (0 poin)' : ''}`);
    return {
      slot: p.slot,
      title: REPORT_SLOT_LABEL[p.slot] ?? p.label ?? p.slot,
      sha256: p.sha256 || '-',
      pointsLine: hard ? 'Tolak' : total < 0 ? `${total} poin` : 'Tanpa potongan',
      deductions: own.map(deductionRow),
      signals: signals.map(pdfSafe),
      readLines: readLines.map(pdfSafe),
      fileLines: fileLines.map(pdfSafe),
      notes: notes.map(pdfSafe),
    };
  });

  const setLines: string[] = [];
  const sr = pv.set_read;
  if (sr) {
    setLines.push(`Kendaraan berbeda antar foto: ${FORENSIC_LEVEL_LABEL[sr.differentVehicle ?? 'TIDAK']}${sr.differentVehicleEvidence ? ` (${sr.differentVehicleEvidence})` : ''}`);
    setLines.push(`Lokasi atau waktu berbeda antar foto: ${FORENSIC_LEVEL_LABEL[sr.differentLocation ?? 'TIDAK']}${sr.differentLocationEvidence ? ` (${sr.differentLocationEvidence})` : ''}`);
  }

  const summaryRows: Array<[string, string]> = [
    ['Nomor order', ctx.orderNumber],
    ...(ctx.productName ? [['Produk', ctx.productName] as [string, string]] : []),
    ...(ctx.insurerName ? [['Asuransi', ctx.insurerName] as [string, string]] : []),
    ...(ctx.clientName ? [['Tertanggung', ctx.clientName] as [string, string]] : []),
    ...(ctx.agentCode ? [['Kode agen', ctx.agentCode] as [string, string]] : []),
    ['Kendaraan', vehicleLine],
    ['Plat / warna (STNK)', `${v.plate || '-'} / ${v.color || '-'}`],
    ...(v.chassis ? [['Nomor rangka (STNK)', String(v.chassis)] as [string, string]] : []),
    ['Dinilai', wib(pv.checked_at ?? null)],
    ['Acuan waktu unggah', wib(pv.reference_time ?? null)],
    ['Versi aturan / panduan AI', `${pv.version || '-'} / ${pv.prompt_version || '-'}`],
  ];

  return {
    title: 'Laporan Analisa Foto Survei Kendaraan',
    orderNumber: ctx.orderNumber,
    audienceLabel: ctx.audience === 'INSURER' ? 'Salinan untuk perusahaan asuransi' : 'Salinan admin SurePath',
    generatedAt: wib(ctx.generatedAt ?? new Date().toISOString()),
    summaryRows: summaryRows.map(([a, b]) => [a, pdfSafe(b)]),
    status: pv.status,
    statusLabel: SURVEY_REPORT_STATUS_LABEL[pv.status],
    score: pv.score,
    threshold: pv.threshold || RULE_PASS_THRESHOLD,
    summary: pdfSafe(pv.summary || ''),
    deductions: pv.deductions.map(deductionRow),
    setLines: setLines.map(pdfSafe),
    photos: photoSections,
    missingSlots: (pv.missing_slots ?? []).map(slotName),
    unreadSlots: (pv.unread_slots ?? []).map(slotName),
    formula: SCORING_FORMULA_LINES.map(pdfSafe),
    ruleGroups: ruleGroupsForDisplay().map((g) => ({ ...g, rules: g.rules.map((r) => ({ ...r, points: pdfSafe(r.points) })) })),
    disclaimerTitle: SURVEY_AI_DISCLAIMER_TITLE,
    disclaimer: SURVEY_AI_DISCLAIMER,
  };
}

/** Gambar model ke PDF A4. images: slot → dataURL JPEG/PNG (opsional). */
export async function buildSurveyVerificationPdf(
  m: SurveyVerificationReportModel,
  images: Record<string, string> = {},
): Promise<Blob> {
  const doc = new (await getJsPDF())({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pw = doc.internal.pageSize.getWidth();
  const ph = doc.internal.pageSize.getHeight();
  const mL = 16, mR = pw - 16, cw = pw - 32;
  const logo = await loadLogo();
  let page = 1;

  const drawHeader = () => {
    doc.setFillColor(...EMERALD_DK);
    doc.rect(0, 0, pw, 24, 'F');
    if (logo) doc.addImage(logo, 'PNG', mL, 4.5, 13, 15);
    doc.setFont('helvetica', 'bold'); doc.setFontSize(11.5); doc.setTextColor(255, 255, 255);
    doc.text('SurePath', mL + 17, 11);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(6.8); doc.setTextColor(190, 242, 220);
    doc.text(m.title, mL + 17, 16.5);
    doc.text(`No. Order: ${m.orderNumber}`, mR, 11, { align: 'right' });
    doc.text(`Hal. ${page}`, mR, 16.5, { align: 'right' });
    doc.setFillColor(...EMERALD); doc.rect(0, 24, pw, 0.8, 'F');
  };
  const drawFooter = () => {
    doc.setDrawColor(226, 232, 240); doc.setLineWidth(0.3);
    doc.line(mL, ph - 15, mR, ph - 15);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(5.8); doc.setTextColor(...MUTED);
    const foot = doc.splitTextToSize(`${m.disclaimerTitle}: keputusan akhir pada underwriter asuransi. ${m.audienceLabel} · dicetak ${m.generatedAt}.`, cw);
    doc.text(foot, mL, ph - 11);
  };
  const ensure = (needed: number, y: number): number => {
    if (y + needed > ph - 19) { drawFooter(); doc.addPage(); page++; drawHeader(); return 33; }
    return y;
  };
  const section = (title: string, y: number): number => {
    y = ensure(12, y);
    doc.setFont('helvetica', 'bold'); doc.setFontSize(8.5); doc.setTextColor(...EMERALD_DK);
    doc.text(title, mL, y);
    doc.setFillColor(...EMERALD); doc.rect(mL, y + 1.2, 24, 0.6, 'F');
    return y + 6.5;
  };
  const para = (text: string, y: number, opts: { size?: number; bold?: boolean; color?: [number, number, number]; indent?: number } = {}): number => {
    const size = opts.size ?? 7.2;
    const lh = size * 0.5;
    doc.setFont('helvetica', opts.bold ? 'bold' : 'normal'); doc.setFontSize(size); doc.setTextColor(...(opts.color ?? INK));
    const lines = doc.splitTextToSize(text, cw - (opts.indent ?? 0));
    y = ensure(lines.length * lh + 1, y);
    doc.text(lines, mL + (opts.indent ?? 0), y);
    return y + lines.length * lh + 1;
  };
  const kv = (label: string, value: string, y: number): number => {
    doc.setFont('helvetica', 'bold'); doc.setFontSize(7.4);
    const lines = doc.splitTextToSize(value || '-', cw - 50);
    y = ensure(lines.length * 3.8 + 1, y);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(6.6); doc.setTextColor(...MUTED);
    doc.text(label.toUpperCase(), mL, y);
    doc.setFont('helvetica', 'bold'); doc.setFontSize(7.4); doc.setTextColor(...INK);
    doc.text(lines, mL + 50, y);
    return y + lines.length * 3.8 + 1;
  };
  const deductionTable = (rows: ReportDeductionRow[], y: number, withPhoto: boolean): number => {
    for (const r of rows) {
      const left = `${r.code}${withPhoto ? ` · ${r.photo}` : ''}`;
      doc.setFont('helvetica', 'normal'); doc.setFontSize(7);
      const labelLines = doc.splitTextToSize(`${r.label}${r.detail ? `. ${r.detail}` : ''}`, cw - 62);
      y = ensure(labelLines.length * 3.5 + 2, y);
      doc.setFont('courier', 'normal'); doc.setFontSize(6.4); doc.setTextColor(...MUTED);
      doc.text(doc.splitTextToSize(left, 44), mL, y);
      doc.setFont('helvetica', 'normal'); doc.setFontSize(7); doc.setTextColor(...INK);
      doc.text(labelLines, mL + 46, y);
      doc.setFont('helvetica', 'bold');
      if (r.points === 'Tolak') doc.setTextColor(190, 18, 60); else doc.setTextColor(...INK);
      doc.text(r.points, mR, y, { align: 'right' });
      y += Math.max(labelLines.length * 3.5, 3.5) + 1.6;
    }
    return y;
  };

  drawHeader();
  let y = 33;

  // Catatan AI di halaman pertama, sebelum angka apa pun.
  doc.setFillColor(248, 250, 249); doc.setDrawColor(209, 213, 219); doc.setLineWidth(0.3);
  doc.setFont('helvetica', 'normal'); doc.setFontSize(7);
  const discLines = doc.splitTextToSize(m.disclaimer, cw - 6);
  const boxH = discLines.length * 3.5 + 8;
  doc.roundedRect(mL, y - 4, cw, boxH, 1.5, 1.5, 'FD');
  doc.setFont('helvetica', 'bold'); doc.setFontSize(7.6); doc.setTextColor(...INK);
  doc.text(m.disclaimerTitle, mL + 3, y);
  doc.setFont('helvetica', 'normal'); doc.setFontSize(7); doc.setTextColor(55, 65, 81);
  doc.text(discLines, mL + 3, y + 4);
  y += boxH + 3;

  y = section('RINGKASAN', y);
  for (const [a, b] of m.summaryRows) y = kv(a, b, y);
  y += 2;

  // Hasil
  y = section('HASIL PENILAIAN', y);
  y = ensure(16, y);
  const tone: [number, number, number] = m.status === 'LOLOS' ? [4, 120, 87] : m.status === 'DITOLAK' ? [190, 18, 60] : [180, 83, 9];
  doc.setFont('helvetica', 'bold'); doc.setFontSize(15); doc.setTextColor(...tone);
  doc.text(`${m.score} / 100`, mL, y + 4);
  doc.setFontSize(9);
  doc.text(m.statusLabel, mL + 38, y + 4);
  doc.setFont('helvetica', 'normal'); doc.setFontSize(7); doc.setTextColor(...MUTED);
  doc.text(`Batas lulus ${m.threshold}`, mL + 38, y + 8.5);
  y += 13;
  if (m.summary) y = para(m.summary, y, { size: 7.4 });
  if (m.missingSlots.length) y = para(`Foto belum ada: ${m.missingSlots.join(', ')}`, y, { color: [180, 83, 9] });
  if (m.unreadSlots.length) y = para(`Belum terbaca AI: ${m.unreadSlots.join(', ')}`, y, { color: [180, 83, 9] });
  y += 2;

  y = section('RINCIAN POTONGAN (KODE ATURAN · FOTO · POIN)', y);
  if (m.deductions.length === 0) y = para('Tidak ada potongan poin.', y);
  else y = deductionTable(m.deductions, y, true);
  if (m.setLines.length) {
    y += 1;
    y = para('Pemeriksaan antar foto (AI):', y, { bold: true });
    for (const l of m.setLines) y = para(`- ${l}`, y, { indent: 2 });
  }
  y += 2;

  // Per foto
  y = section('TEMUAN PER FOTO', y);
  for (const p of m.photos) {
    const img = images[p.slot];
    const imgH = img ? 30 : 0;
    y = ensure(Math.max(imgH, 14) + 6, y);
    const top = y;
    if (img) {
      try {
        const fmt = img.startsWith('data:image/png') ? 'PNG' : 'JPEG';
        doc.addImage(img, fmt, mR - 40, top - 3, 40, 30);
      } catch { /* gambar rusak dilewati, laporan tetap dibuat */ }
    }
    const textW = img ? cw - 44 : cw;
    doc.setFont('helvetica', 'bold'); doc.setFontSize(8); doc.setTextColor(...INK);
    doc.text(`${p.title} · ${p.pointsLine}`, mL, y);
    y += 4;
    doc.setFont('courier', 'normal'); doc.setFontSize(6.2); doc.setTextColor(...MUTED);
    const shaLines = doc.splitTextToSize(`SHA-256 ${p.sha256}`, textW);
    doc.text(shaLines, mL, y);
    y += shaLines.length * 3 + 1;
    const block = (lines: string[], heading: string) => {
      if (lines.length === 0) return;
      doc.setFont('helvetica', 'bold'); doc.setFontSize(6.8); doc.setTextColor(...EMERALD_DK);
      y = ensure(4, y);
      doc.text(heading, mL, y);
      y += 3.4;
      for (const l of lines) {
        doc.setFont('helvetica', 'normal'); doc.setFontSize(6.8); doc.setTextColor(...INK);
        const width = y < top + imgH + 2 ? textW : cw;
        const ls = doc.splitTextToSize(l, width - 2);
        y = ensure(ls.length * 3.3 + 0.6, y);
        doc.text(ls, mL + 2, y);
        y += ls.length * 3.3 + 0.6;
      }
    };
    if (p.deductions.length) {
      doc.setFont('helvetica', 'bold'); doc.setFontSize(6.8); doc.setTextColor(...EMERALD_DK);
      doc.text('Potongan di foto ini', mL, y);
      y += 3.4;
      y = deductionTable(p.deductions, y, false);
    }
    block(p.signals, 'Forensik visual (AI)');
    block(p.readLines, 'Terbaca AI');
    block(p.fileLines, 'Data berkas');
    block(p.notes, 'Catatan forensik');
    y = Math.max(y, top + imgH) + 3;
    doc.setDrawColor(229, 231, 235); doc.setLineWidth(0.2);
    doc.line(mL, y - 1.5, mR, y - 1.5);
    y += 1.5;
  }
  if (m.photos.length === 0) y = para('Rincian per foto tidak tersedia.', y);
  y += 2;

  // Aturan penilaian
  y = section('ATURAN PENILAIAN (SAMA DENGAN YANG DIPAKAI SERVER)', y);
  for (const l of m.formula) y = para(`- ${l}`, y, { size: 6.8, indent: 1 });
  y += 1.5;
  for (const g of m.ruleGroups) {
    y = para(`${g.title}${g.cap !== null ? ` (maks. ${g.cap} poin)` : ''}`, y, { bold: true, size: 7.2 });
    y = para(g.how, y, { size: 6.6, color: MUTED });
    for (const r of g.rules) {
      doc.setFont('helvetica', 'normal'); doc.setFontSize(6.6);
      const ls = doc.splitTextToSize(`${r.label} (${r.per})`, cw - 64);
      y = ensure(ls.length * 3.2 + 0.8, y);
      doc.setFont('courier', 'normal'); doc.setFontSize(6.2); doc.setTextColor(...MUTED);
      doc.text(r.code, mL + 2, y);
      doc.setFont('helvetica', 'normal'); doc.setFontSize(6.6); doc.setTextColor(...INK);
      doc.text(ls, mL + 46, y);
      doc.setFont('helvetica', 'bold');
      doc.text(r.points, mR, y, { align: 'right' });
      y += ls.length * 3.2 + 0.8;
    }
    y += 1.5;
  }

  y += 2;
  y = para(`${m.disclaimerTitle}. ${m.disclaimer}`, y, { size: 7, color: [55, 65, 81] });

  drawFooter();
  return doc.output('blob');
}

/** Unduh gambar (URL bertanda tangan) dan kecilkan jadi JPEG untuk PDF. */
export async function imageUrlToJpegDataUrl(url: string, maxPx = 640): Promise<string | null> {
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const blob = await res.blob();
    const bitmapUrl = URL.createObjectURL(blob);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = reject;
        el.src = bitmapUrl;
      });
      const scale = Math.min(1, maxPx / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round((img.naturalWidth || 1) * scale));
      canvas.height = Math.max(1, Math.round((img.naturalHeight || 1) * scale));
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      return canvas.toDataURL('image/jpeg', 0.72);
    } finally {
      URL.revokeObjectURL(bitmapUrl);
    }
  } catch {
    return null;
  }
}

/** Nama berkas unduhan laporan. */
export function surveyVerificationFileName(orderNumber: string): string {
  return `analisa-foto-survei-${orderNumber.replace(/[^A-Za-z0-9_-]/g, '_')}.pdf`;
}

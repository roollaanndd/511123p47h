// quotationSlipPdf.ts
// SurePath Executive Quotation Slip Generator — 3-page US Letter PDF (v5)
// Renders directly in browser via jsPDF — no backend needed.
//
// Layout (minimum 3 pages):
//  Page 1: Full-page premium welcoming cover, visual banner, total highlight, QR & concierge card
//  Page 2: Customer & vehicle/object details, insurer placement, coverage, clauses & sum insured
//  Page 3: Itemized premium breakdown, selectable payment routing (SurePath Bank / tautan online /
//          Insurer Bank Manual Transfer), regulatory notice, subjectivity & terms.
//
// Every PDF embeds a unique QR pointing at https://myinsurepath.com/q/{code}
// (see services/quotationService.ts) where the customer can view the
// e-quotation and confirm/pay online.

import { displayDate } from '../lib/displayFormat';
import { isNativeShell } from './appViewport';
import { shareFile } from './nativeBridge';
import {
  resolveQuotationPayment,
  type QuotationPaymentMethod,
} from './quotationPayment';

let _jsPDF: any = null;
async function getJsPDF(): Promise<any> {
  if (!_jsPDF) {
    const mod = await import('jspdf');
    _jsPDF = mod.jsPDF;
  }
  return _jsPDF;
}

// ─── Brand colors ───────────────────────────────────────────────────────────
const COLOR = {
  forestDeep:    [9, 33, 25] as [number, number, number],     // #092119 cover canvas
  forestPanel:   [14, 48, 37] as [number, number, number],    // #0E3025 glass cards on cover/payment
  forestBorder:  [38, 92, 72] as [number, number, number],    // #265C48 subtle dark-mode border
  forestArc1:    [13, 45, 34] as [number, number, number],    // subtle cover arc
  forestArc2:    [17, 56, 42] as [number, number, number],    // subtle cover arc 2
  lime:          [132, 204, 69] as [number, number, number],  // #84CC45 signature lime accent
  limeSoft:      [237, 247, 228] as [number, number, number], // #EDF7E4 soft chip fill
  emeraldDeep:   [11, 94, 46] as [number, number, number],    // #0B5E2E table headers & totals
  emeraldMid:    [47, 133, 74] as [number, number, number],   // #2F854A subtle accent
  mintText:      [198, 222, 210] as [number, number, number], // #C6DED2 readable body on dark
  mintMuted:     [148, 182, 166] as [number, number, number], // #94B6A6 secondary label on dark
  white:         [255, 255, 255] as [number, number, number],
  lightBg:       [244, 250, 246] as [number, number, number], // #F4FAF6 light card surface
  zebraBg:       [249, 252, 250] as [number, number, number], // #F9FCFA alternating row tint
  borderLight:   [206, 220, 212] as [number, number, number], // #CEDCD4 clean light card border
  dividerLight:  [226, 236, 230] as [number, number, number], // #E2ECE6 subtle inner row rule
  ink:           [20, 38, 32] as [number, number, number],    // #142620 high-contrast primary text
  inkMuted:      [84, 102, 95] as [number, number, number],   // #54665F muted body text
  amberBg:       [255, 249, 230] as [number, number, number], // #FFF9E6 regulatory notice fill
  amberBorder:   [194, 138, 14] as [number, number, number],  // #C28A0E notice accent bar
  amberText:     [96, 68, 8] as [number, number, number],     // #604408 readable notice text
};

// ─── Page geometry (US Letter) ──────────────────────────────────────────────
const PAGE_W = 612;   // 8.5in
const PAGE_H = 792;   // 11in
const MARGIN = 38;
const CONTENT_W = PAGE_W - 2 * MARGIN; // 536pt

// ─── Data interface ────────────────────────────────────────────────────────
export type QuotationProductType = 'MOTOR' | 'PA' | 'PROPERTY' | 'TRAVEL' | 'HEALTH' | 'OTHER';

export interface QuotationObjectField {
  label: string;
  value: string;
  mono?: boolean;
}

/** Penawaran tidak punya jatuh tempo: nominal dan batas waktunya ada di tagihan resmi. */
const PAY_WHEN_BILLED = 'Sesuai tagihan resmi';

export interface QuotationSlipData {
  // Quotation metadata
  quotationNumber: string;        // e.g. "QS/SP/2026/VII/0092"
  slipType?: string;              // e.g. "PENUTUPAN ASURANSI" / "RENEWAL 2026/2027"
  issueDate: string;              // e.g. "09 Juli 2026"
  yearTag?: string;               // e.g. "2026" (auto-extracted if missing)
  validUntil?: string;            // ISO date the offer expires (e-quotation)

  // Product (generic — motor, personal accident, property, travel, health, …)
  productType?: QuotationProductType;   // default 'MOTOR'
  productName?: string;                 // e.g. "Asuransi Kecelakaan Diri (Personal Accident)"
  objectSectionTitle?: string;          // default derived from productType
  objectDetails?: QuotationObjectField[]; // generic object rows; falls back to vehicle fields
  objectSummary?: string;               // one-liner used on the cover & e-quotation page
  coverPhotoUrl?: string;               // optional product-specific photo; falls back to a product category image

  // Parties
  preparedForCompany: string;     // Customer / company name
  preparedForPerson: string;      // Customer contact person
  previousPolicyNumber?: string;  // For renewals
  insurer: string;                // Full insurer name
  insurerShort: string;           // e.g. "Zurich"
  insurerLogoUrl?: string;        // insurer brand logo (URL or data URL)

  // Agent (when the quotation is generated by/for an agent)
  agentName?: string;
  agentPhone?: string;
  agentCode?: string;

  // Period
  periodStart: string;            // e.g. "17 Juli 2026"
  periodEnd: string;              // e.g. "17 Juli 2027"
  periodStartShort?: string;      // e.g. "17 Jul 2026"
  periodEndShort?: string;

  // Cover page text
  titleMain?: string;             // default "Penawaran"
  titleMid?: string;              // default "Asuransi"
  titleAccent?: string;           // default "Anda."
  ledeHtml?: string;              // Lede paragraph (HTML stripped, plain text used)

  // Insured & object (legacy vehicle fields — used when objectDetails absent)
  insuredName: string;
  insuredAddress: string;
  vehicleBrand?: string;
  vehicleType?: string;
  vehicleYear?: string;
  engineNumber?: string;
  chassisNumber?: string;
  plateNumber?: string;
  seats?: string;
  color?: string;
  usage?: string;

  // Coverage
  coverageCondition: string;
  additionalCoverage: string;
  deductible: string;
  klausulList: string[];          // up to 3 strings rendered as Klausul chips

  // Sum insured table
  sumInsuredItems: { no: string; desc: string; amount: string }[];
  totalSumInsured: string;
  currency?: string;              // default "IDR"

  // Premium calculation
  premiumComponents: { component: string; basis: string; rate: string; premium: string }[];
  subtotalPremium: string;
  discountLabel: string;          // e.g. "Diskon Perpanjangan 25%"
  discountAmount: string;         // e.g. "(1.492.000,00)"
  premiumAfterDiscount: string;
  policyFee: string;
  stampDuty: string;
  totalPremium: string;

  // Lists
  subjectivityList: string[];
  termsList: string[];

  // Payment details & selectable payment channel
  paymentMethod?: QuotationPaymentMethod; // 'SUREPATH_BANK' | 'PAYMENT_GATEWAY' | 'INSURER_BANK'
  paymentNote?: string;
  closingTitle?: string;
  closingAccent?: string;
  closingDesc?: string;
  bankName: string;               // e.g. "BANK BCA"
  bankNameShort?: string;         // e.g. "BCA"
  bankAccount: string;            // e.g. "5730 - 807 - 807"
  bankAccountName: string;
  /** Tersimpan di payload lama; tidak lagi dicetak. */
  paymentDueDate: string;
  transferMemo: string;

  // E-quotation link (QR target). Set by quotationService before generating.
  eQuoteCode?: string;
  eQuoteUrl?: string;             // e.g. https://myinsurepath.com/q/ab12cd34ef56

  // Optional logo override (data URL or URL string)
  logoUrl?: string;
  // INSURER mode uses the verified insurer asset as the document identity on every page.
  brandMode?: 'SUREPATH' | 'INSURER';
}

// ─── Helpers ───────────────────────────────────────────────────────────────
const stripHtml = (s: string): string =>
  (s ?? '').replace(/<[^>]+>/g, '').replace(/&[a-z]+;/g, ' ').trim();

const fmtIDRShort = (s: string): string =>
  (s ?? '').replace(/^IDR\s*/i, '').replace(/[()]/g, '').trim();

const humanUrl = (url: string): string => url.replace(/^https?:\/\//i, '');

const OBJECT_SECTION_TITLES: Record<QuotationProductType, string> = {
  MOTOR:    '// DETAIL KENDARAAN BERMOTOR',
  PA:       '// OBJEK PERTANGGUNGAN — TERTANGGUNG',
  PROPERTY: '// OBJEK PERTANGGUNGAN — PROPERTI',
  TRAVEL:   '// OBJEK PERTANGGUNGAN — PERJALANAN',
  HEALTH:   '// OBJEK PERTANGGUNGAN — PESERTA',
  OTHER:    '// OBJEK PERTANGGUNGAN',
};

function resolveObjectDetails(d: QuotationSlipData): QuotationObjectField[] {
  if (d.objectDetails && d.objectDetails.length > 0) return d.objectDetails;
  return [
    { label: 'MERK / TIPE / TAHUN', value: `${d.vehicleBrand ?? '-'} / ${d.vehicleType ?? '-'} / ${d.vehicleYear ?? '-'}` },
    { label: 'NOMOR POLISI', value: d.plateNumber ?? 'TBA', mono: true },
    { label: 'NOMOR RANGKA (VIN)', value: d.chassisNumber ?? '-', mono: true },
    { label: 'NOMOR MESIN', value: d.engineNumber ?? '-', mono: true },
    { label: 'TEMPAT DUDUK / WARNA', value: `${d.seats ?? '-'} Kursi · ${d.color ?? '-'}` },
    { label: 'PENGGUNAAN', value: d.usage ?? 'Pribadi' },
  ];
}

const NOT_CONFIRMATION_ID =
  'Dokumen ini adalah penawaran (quotation), BUKAN surat konfirmasi penutupan asuransi. Seluruh konfirmasi, akseptasi, dan penerbitan polis merupakan kewenangan penuh perusahaan asuransi (Penanggung).';

// ─── QR code generation ─────────────────────────────────────────────────────
async function makeQrDataUrl(text: string, dark: string, light: string): Promise<string | null> {
  try {
    const QRCode = (await import('qrcode')).default;
    return await QRCode.toDataURL(text, {
      errorCorrectionLevel: 'M',
      margin: 0,
      width: 480,
      color: { dark, light },
    });
  } catch (e) {
    console.warn('QuotationSlip: QR generation failed', e);
    return null;
  }
}

// ─── Document builder (exported for tests & preview verification) ──────────
export async function buildQuotationSlipDocument(data: QuotationSlipData): Promise<any> {
  const jsPDF = await getJsPDF();
  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'letter' });

  // ─── Pre-load assets ────────────────────────────────────────────────────
  let logoDataUrl: string | null = null;
  let insurerLogoDataUrl: string | null = null;

  if (data.brandMode === 'INSURER') {
    if (!data.insurerLogoUrl) {
      throw new Error('Logo resmi Penanggung belum dikonfigurasi. PDF tidak dibuat agar tidak memakai identitas merek yang salah.');
    }
    insurerLogoDataUrl = await loadImageAsDataUrl(data.insurerLogoUrl);
    if (!insurerLogoDataUrl) {
      throw new Error('Logo resmi Penanggung tidak dapat dimuat. Periksa URL logo dan izin akses aset sebelum mencetak PDF.');
    }
    logoDataUrl = insurerLogoDataUrl;
  } else {
    try {
      logoDataUrl = await loadLogoAsDataUrl(data.logoUrl);
    } catch (e) {
      console.warn('QuotationSlip: logo load failed, falling back to drawn shield', e);
    }
    if (data.insurerLogoUrl) {
      try {
        insurerLogoDataUrl = await loadImageAsDataUrl(data.insurerLogoUrl);
      } catch { /* decorative in SUREPATH mode */ }
    }
  }

  const eQuoteUrl = data.eQuoteUrl
    || (data.eQuoteCode ? `https://myinsurepath.com/q/${data.eQuoteCode}` : 'https://myinsurepath.com');
  const qrDataUrl = await makeQrDataUrl(eQuoteUrl, '#092119', '#FFFFFF');

  const yearTag = data.yearTag || (() => {
    const m = (data.quotationNumber || '').match(/\/(\d{4})\//);
    return m ? m[1] : String(new Date().getFullYear());
  })();

  const productType: QuotationProductType = data.productType ?? 'MOTOR';
  const titleMain = data.titleMain || 'Penawaran';
  const titleMid = data.titleMid || 'Asuransi';
  const titleAccent = data.titleAccent || 'Anda.';
  const slipType = data.slipType || 'PENUTUPAN ASURANSI';
  const currency = data.currency || 'IDR';
  const periodStartShort = data.periodStartShort || data.periodStart;
  const periodEndShort = data.periodEndShort || data.periodEnd;
  const totalPremiumClean = fmtIDRShort(data.totalPremium);
  const discountAmountClean = fmtIDRShort(data.discountAmount);

  const payment = resolveQuotationPayment(
    {
      method: data.paymentMethod ?? 'SUREPATH_BANK',
      bankName: data.bankName,
      bankAccount: data.bankAccount,
      bankAccountName: data.bankAccountName,
      paymentNote: data.paymentNote,
    },
    data.insurer,
    {
      bankName: data.bankName,
      bankNameShort: data.bankNameShort,
      bankAccount: data.bankAccount,
      bankAccountName: data.bankAccountName,
    },
  );

  const coverPhotoByProduct: Record<QuotationProductType, string> = {
    MOTOR: 'https://images.unsplash.com/photo-1492144534655-ae79c964c9d7?auto=format&fit=crop&w=900&q=80',
    PA: 'https://images.unsplash.com/photo-1538108149393-fbbd81895907?auto=format&fit=crop&w=900&q=80',
    PROPERTY: 'https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?auto=format&fit=crop&w=900&q=80',
    TRAVEL: 'https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?auto=format&fit=crop&w=900&q=80',
    HEALTH: 'https://images.unsplash.com/photo-1538108149393-fbbd81895907?auto=format&fit=crop&w=900&q=80',
    OTHER: 'https://images.unsplash.com/photo-1497366754035-f200968a6e72?auto=format&fit=crop&w=900&q=80',
  };
  let coverPhotoDataUrl: string | null = null;
  try {
    coverPhotoDataUrl = await loadImageAsDataUrl(data.coverPhotoUrl || coverPhotoByProduct[productType]);
  } catch { /* decorative; cover renders luxury architectural fallback when unavailable */ }

  // Minimum 3 pages:
  //   Page 1: Premium full-page welcoming cover
  //   Page 2: Vehicle / Object details & coverage schedule
  //   Page 3: Premium details, payment routing details, subjectivity & terms
  const totalPages = 3;

  const ctxShared = {
    yearTag,
    titleMain,
    titleMid,
    titleAccent,
    slipType,
    currency,
    periodStartShort,
    periodEndShort,
    totalPremiumClean,
    discountAmountClean,
    payment,
    logoDataUrl,
    insurerLogoDataUrl,
    qrDataUrl,
    eQuoteUrl,
    productType,
    coverPhotoDataUrl,
    brandMode: data.brandMode,
    totalPages,
  };

  drawCoverPage(doc, data, ctxShared);
  doc.addPage();
  drawVehicleDetailsPage(doc, data, ctxShared);
  doc.addPage();
  drawPremiumAndPaymentPage(doc, data, ctxShared);

  doc.setProperties({
    title: `${data.quotationNumber} — Penawaran Asuransi`,
    subject: `Quotation Slip — ${data.insurerShort}`,
    author: data.brandMode === 'INSURER' ? data.insurer : 'SurePath · PT. Ruang Proteksi Indonesia',
    creator: 'SurePath Digital Insurance Platform',
    keywords: 'SurePath, Quotation, Asuransi, ' + data.quotationNumber,
  });

  return doc;
}

// ─── Main generator ────────────────────────────────────────────────────────
export async function generateQuotationSlipPDF(data: QuotationSlipData): Promise<void> {
  const doc = await buildQuotationSlipDocument(data);
  const filename = `${data.quotationNumber.replace(/[/\s]/g, '_')}_Penawaran_${data.insurerShort}_${data.preparedForCompany.replace(/[^a-zA-Z0-9]/g, '').slice(0, 20)}.pdf`;
  deliverPdf(doc, filename);
}

/**
 * Menyerahkan PDF yang sudah jadi ke pengguna: unduhan biasa di browser,
 * lembar bagikan sistem (simpan ke File, WhatsApp, email) di app Android/iOS.
 */
function deliverPdf(doc: any, filename: string): void {
  if (!isNativeShell()) {
    doc.save(filename);
    return;
  }
  void shareFile(doc.output('blob'), filename);
}

// ═══════════════════════════════════════════════════════════════════════════
// PAGE 1 — PREMIUM FULL-PAGE WELCOMING COVER
// ═══════════════════════════════════════════════════════════════════════════
function drawCoverPage(doc: any, d: QuotationSlipData, ctx: any) {
  const {
    yearTag, titleMain, titleMid, titleAccent, slipType, currency,
    periodStartShort, periodEndShort, totalPremiumClean, payment,
    logoDataUrl, qrDataUrl, eQuoteUrl, coverPhotoDataUrl, totalPages,
  } = ctx;

  // Full-bleed deep forest executive background
  doc.setFillColor(...COLOR.forestDeep);
  doc.rect(0, 0, PAGE_W, PAGE_H, 'F');

  // Subtle architectural geometric accents
  doc.setFillColor(...COLOR.forestArc1);
  doc.circle(PAGE_W - 24, 155, 190, 'F');
  doc.setFillColor(...COLOR.forestArc2);
  doc.circle(48, PAGE_H - 135, 145, 'F');

  // Top luxury lime accent bar
  doc.setFillColor(...COLOR.lime);
  doc.rect(0, 0, PAGE_W, 5, 'F');

  // ─── Top Brand Header Bar ──────────────────────────────────────────────
  // Tightly-fitted white pill stage so any insurer/SurePath logo pops cleanly on dark forest
  const stageH = 42;
  const stageW = computeLogoStageWidth(doc, logoDataUrl, 144, stageH - 12);
  doc.setFillColor(...COLOR.white);
  doc.roundedRect(MARGIN, 26, stageW, stageH, 10, 10, 'F');
  drawBrandLogoInBox(doc, MARGIN + 10, 32, stageW - 20, stageH - 12, logoDataUrl, 'dark', true);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(...COLOR.lime);
  doc.text(
    ctx.brandMode === 'INSURER' ? 'INDICATIVE INSURER QUOTATION' : 'EXECUTIVE QUOTATION SLIP',
    PAGE_W - MARGIN,
    37,
    { align: 'right' },
  );
  doc.setFont('courier', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(...COLOR.white);
  doc.text(d.quotationNumber, PAGE_W - MARGIN, 52, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(...COLOR.mintMuted);
  doc.text(`Diterbitkan ${d.issueDate}`, PAGE_W - MARGIN, 64, { align: 'right' });

  // ─── Editorial Welcoming Hero ──────────────────────────────────────────
  const pillY = 92;
  const pillText = `SELAMAT DATANG · ${slipType}`;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.2);
  const pillW = Math.min(CONTENT_W, doc.getTextWidth(pillText) + 24);
  doc.setFillColor(...COLOR.forestPanel);
  doc.setDrawColor(...COLOR.lime);
  doc.setLineWidth(0.7);
  doc.roundedRect(MARGIN, pillY, pillW, 19, 9.5, 9.5, 'FD');
  doc.setTextColor(...COLOR.lime);
  doc.text(pillText, MARGIN + 12, pillY + 12.2);

  // Personalized recipient greeting
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(12);
  doc.setTextColor(...COLOR.mintText);
  const greeting = doc.splitTextToSize(`Yth. ${d.preparedForCompany}`, CONTENT_W)[0];
  doc.text(greeting, MARGIN, 134);

  // Display headline
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(33);
  doc.setTextColor(...COLOR.white);
  doc.text(`${titleMain} ${titleMid}`, MARGIN, 170);
  doc.setTextColor(...COLOR.lime);
  doc.text(titleAccent, MARGIN, 205);

  // Welcoming lede copy
  const defaultLede =
    `Terima kasih telah mempercayakan kebutuhan proteksi Anda kepada SurePath. Berikut kami sampaikan rincian penawaran resmi untuk ${d.objectSummary || d.productName || 'perlindungan Anda'} yang ditempatkan melalui ${d.insurer}.`;
  const lede = stripHtml(d.ledeHtml || '') || defaultLede;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.2);
  doc.setTextColor(...COLOR.mintText);
  const ledeLines = doc.splitTextToSize(lede, CONTENT_W).slice(0, 3);
  doc.text(ledeLines, MARGIN, 224);

  // ─── Showcase Banner + Total Premium Highlight Card ────────────────────
  const bannerY = 264;
  const bannerH = 128;
  const leftBannerW = 304;
  const rightBannerX = MARGIN + leftBannerW + 12;
  const rightBannerW = CONTENT_W - leftBannerW - 12;

  // Left: visual showcase card (cover photo or architectural fallback)
  doc.setFillColor(...COLOR.forestPanel);
  doc.setDrawColor(...COLOR.forestBorder);
  doc.setLineWidth(0.8);
  doc.roundedRect(MARGIN, bannerY, leftBannerW, bannerH, 12, 12, 'FD');

  if (coverPhotoDataUrl) {
    try {
      doc.addImage(coverPhotoDataUrl, 'JPEG', MARGIN + 4, bannerY + 4, leftBannerW - 8, bannerH - 40, undefined, 'FAST');
    } catch { /* fallback strip still renders cleanly */ }
  } else {
    // Executive architectural emerald showcase panel (zero duplicated copy)
    doc.setFillColor(18, 66, 49);
    doc.roundedRect(MARGIN + 4, bannerY + 4, leftBannerW - 8, bannerH - 40, 9, 9, 'F');
    doc.setFillColor(...COLOR.lime);
    doc.rect(MARGIN + 18, bannerY + 20, 38, 3, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.2);
    doc.setTextColor(...COLOR.lime);
    doc.text('PROTEKSI RESMI TERDAFTAR OJK', MARGIN + 18, bannerY + 35);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(...COLOR.white);
    const visualTitle = doc.splitTextToSize(d.productName || 'Asuransi Kendaraan Bermotor', leftBannerW - 38).slice(0, 2);
    doc.text(visualTitle, MARGIN + 18, bannerY + 52);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...COLOR.mintText);
    doc.text(doc.splitTextToSize(`Penanggung: ${d.insurer}`, leftBannerW - 38)[0], MARGIN + 18, bannerY + 76);
  }

  // Bottom caption bar inside showcase card
  doc.setFillColor(11, 41, 31);
  doc.roundedRect(MARGIN + 4, bannerY + bannerH - 34, leftBannerW - 8, 30, 8, 8, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7);
  doc.setTextColor(...COLOR.lime);
  doc.text('OBJEK & PRODUK PENAWARAN', MARGIN + 14, bannerY + bannerH - 21);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.8);
  doc.setTextColor(...COLOR.white);
  const summaryCaption = doc.splitTextToSize(
    d.objectSummary || d.productName || 'Asuransi Kendaraan Bermotor',
    leftBannerW - 28,
  )[0];
  doc.text(summaryCaption, MARGIN + 14, bannerY + bannerH - 10);

  // Right: Executive Total Premium Highlight Card
  doc.setFillColor(...COLOR.forestPanel);
  doc.setDrawColor(...COLOR.lime);
  doc.setLineWidth(0.9);
  doc.roundedRect(rightBannerX, bannerY, rightBannerW, bannerH, 12, 12, 'FD');
  doc.setFillColor(...COLOR.lime);
  doc.rect(rightBannerX, bannerY + 14, 4, bannerH - 28, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.2);
  doc.setTextColor(...COLOR.lime);
  doc.text('ESTIMASI TOTAL PREMI', rightBannerX + 16, bannerY + 24);

  const premText = `${currency} ${totalPremiumClean}`;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(premText.length > 16 ? 15.5 : 18.5);
  doc.setTextColor(...COLOR.white);
  doc.text(premText, rightBannerX + 16, bannerY + 48);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(...COLOR.mintMuted);
  doc.text(`Periode ${periodStartShort} – ${periodEndShort}`, rightBannerX + 16, bannerY + 64);

  doc.setDrawColor(...COLOR.forestBorder);
  doc.setLineWidth(0.5);
  doc.line(rightBannerX + 16, bannerY + 75, rightBannerX + rightBannerW - 14, bannerY + 75);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.5);
  doc.setTextColor(...COLOR.mintMuted);
  doc.text('REKENING RESMI (SETELAH TAGIHAN)', rightBannerX + 16, bannerY + 89);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(...COLOR.lime);
  const payBadgeLine = doc.splitTextToSize(payment.paymentMethodLabel, rightBannerW - 28)[0];
  doc.text(payBadgeLine, rightBannerX + 16, bannerY + 102);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.2);
  doc.setTextColor(...COLOR.mintText);
  const paySub =
    payment.paymentMethod === 'PAYMENT_GATEWAY'
      ? payment.paymentGatewayChannels
      : `${payment.bankNameShort} · ${payment.bankAccount}`;
  doc.text(doc.splitTextToSize(paySub, rightBannerW - 28)[0], rightBannerX + 16, bannerY + 115);

  // ─── Executive Metadata Grid (3 rows × 2 cols) ─────────────────────────
  const boxY = 406;
  const boxH = 158;
  const rowH = boxH / 3;
  const colW = CONTENT_W / 2;

  doc.setFillColor(...COLOR.forestPanel);
  doc.setDrawColor(...COLOR.forestBorder);
  doc.setLineWidth(0.8);
  doc.roundedRect(MARGIN, boxY, CONTENT_W, boxH, 12, 12, 'FD');
  for (let i = 1; i < 3; i++) {
    doc.line(MARGIN + 10, boxY + i * rowH, MARGIN + CONTENT_W - 10, boxY + i * rowH);
  }
  doc.line(MARGIN + colW, boxY + 8, MARGIN + colW, boxY + boxH - 8);

  const productLabel = d.productName || (ctx.productType === 'MOTOR' ? 'Asuransi Kendaraan Bermotor' : 'Produk Asuransi');
  const cells = [
    { label: 'NOMOR PENAWARAN', value: d.quotationNumber, accent: true, mono: true },
    { label: 'TANGGAL PENERBITAN', value: d.issueDate },
    { label: 'DISIAPKAN UNTUK', value: d.preparedForCompany, sub: d.preparedForPerson },
    { label: 'PRODUK & JAMINAN', value: productLabel, accent: true },
    { label: 'PENANGGUNG (ASURANSI)', value: d.insurer },
    { label: 'PERIODE PERTANGGUNGAN', value: `${d.periodStart} — ${d.periodEnd}` },
  ];

  cells.forEach((c, i) => {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const cx = MARGIN + col * colW + 15;
    const cy = boxY + row * rowH + 17;

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.4);
    doc.setTextColor(...COLOR.mintMuted);
    doc.text(c.label, cx, cy);

    doc.setFont(c.mono ? 'courier' : 'helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(...(c.accent ? COLOR.lime : COLOR.white));
    const vLines = doc.splitTextToSize(c.value, colW - 30).slice(0, c.sub ? 1 : 2);
    doc.text(vLines, cx, cy + 13);

    if (c.sub) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.8);
      doc.setTextColor(...COLOR.mintText);
      doc.text(doc.splitTextToSize(String(c.sub), colW - 30)[0], cx, cy + 25);
    }
  });

  // ─── Bottom Concierge Strip: QR E-Quotation (left) + Concierge (right) ─
  const cardY = boxY + boxH + 14;
  const cardH = 122;
  const qrCardW = 152;

  doc.setFillColor(...COLOR.white);
  doc.roundedRect(MARGIN, cardY, qrCardW, cardH, 10, 10, 'F');
  if (qrDataUrl) {
    doc.addImage(qrDataUrl, 'PNG', MARGIN + (qrCardW - 78) / 2, cardY + 8, 78, 78, undefined, 'FAST');
  }
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.8);
  doc.setTextColor(...COLOR.emeraldDeep);
  doc.text('SCAN — E-QUOTATION', MARGIN + qrCardW / 2, cardY + 97, { align: 'center' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6);
  doc.setTextColor(...COLOR.inkMuted);
  doc.text('Lihat dan konfirmasi penawaran', MARGIN + qrCardW / 2, cardY + 106, { align: 'center' });
  doc.setFont('courier', 'bold');
  doc.setFontSize(6);
  doc.setTextColor(...COLOR.emeraldDeep);
  doc.text(humanUrl(eQuoteUrl), MARGIN + qrCardW / 2, cardY + 115, { align: 'center' });

  // Concierge / Agent Card
  const agX = MARGIN + qrCardW + 12;
  const agW = CONTENT_W - qrCardW - 12;
  doc.setFillColor(...COLOR.forestPanel);
  doc.setDrawColor(...COLOR.forestBorder);
  doc.setLineWidth(0.7);
  doc.roundedRect(agX, cardY, agW, cardH, 10, 10, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.8);
  doc.setTextColor(...COLOR.lime);
  doc.text('DISIAPKAN OLEH · CONCIERGE SUREPATH', agX + 16, cardY + 19);

  if (d.agentName) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12.5);
    doc.setTextColor(...COLOR.white);
    doc.text(d.agentName, agX + 16, cardY + 37);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.2);
    doc.setTextColor(...COLOR.mintText);
    doc.text(`Agen Resmi SurePath${d.agentCode ? ` · ${d.agentCode}` : ''}`, agX + 16, cardY + 50);
    if (d.agentPhone) {
      doc.setFont('courier', 'bold');
      doc.setFontSize(9.5);
      doc.setTextColor(...COLOR.lime);
      doc.text(d.agentPhone, agX + 16, cardY + 64);
    }
  } else {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12.5);
    doc.setTextColor(...COLOR.white);
    doc.text('Tim SurePath', agX + 16, cardY + 37);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.2);
    doc.setTextColor(...COLOR.mintText);
    doc.text('PT. Ruang Proteksi Indonesia', agX + 16, cardY + 50);
    doc.setFont('courier', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(...COLOR.lime);
    doc.text('halo@myinsurepath.com', agX + 16, cardY + 64);
  }

  doc.setDrawColor(...COLOR.forestBorder);
  doc.setLineWidth(0.5);
  doc.line(agX + 16, cardY + 75, agX + agW - 16, cardY + 75);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.4);
  doc.setTextColor(...COLOR.mintMuted);
  doc.text('MASA BERLAKU PENAWARAN', agX + 16, cardY + 89);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(...COLOR.white);
  const validityText = d.validUntil
    ? `Berlaku sampai ${displayDate(d.validUntil)} — konfirmasi sebelum tanggal tersebut agar perlindungan tidak terputus.`
    : 'Berlaku 30 (tiga puluh) hari sejak tanggal penerbitan penawaran.';
  doc.text(doc.splitTextToSize(validityText, agW - 32).slice(0, 2), agX + 16, cardY + 101);

  // ─── Disclaimer ─────────────────────────────────────────────────────────
  const discY = cardY + cardH + 14;
  doc.setFont('helvetica', 'italic');
  doc.setFontSize(6.9);
  doc.setTextColor(...COLOR.mintMuted);
  doc.text(doc.splitTextToSize(NOT_CONFIRMATION_ID, CONTENT_W).slice(0, 2), MARGIN, discY);

  // ─── Footer ─────────────────────────────────────────────────────────────
  const footerY = PAGE_H - 42;
  drawDottedFooterLine(doc, footerY, COLOR.forestBorder, COLOR.lime);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(...COLOR.white);
  doc.text('PT. Ruang Proteksi Indonesia', MARGIN, footerY + 13);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.2);
  doc.setTextColor(...COLOR.mintText);
  doc.text('SurePath — Digital Insurance Distribution Platform · ', MARGIN, footerY + 24);
  const subW = doc.getTextWidth('SurePath — Digital Insurance Distribution Platform · ');
  doc.setTextColor(...COLOR.lime);
  doc.text('myinsurepath.com', MARGIN + subW, footerY + 24);

  doc.setFont('courier', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(...COLOR.lime);
  doc.text(`SUREPATH.QS.${yearTag}`, PAGE_W - MARGIN, footerY + 13, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.2);
  doc.setTextColor(...COLOR.mintMuted);
  doc.text(`Hal. 1 dari ${totalPages}`, PAGE_W - MARGIN, footerY + 24, { align: 'right' });
}

// ═══════════════════════════════════════════════════════════════════════════
// PAGE 2 — VEHICLE / INSURED OBJECT DETAILS & COVERAGE SCHEDULE
// ═══════════════════════════════════════════════════════════════════════════
function drawVehicleDetailsPage(doc: any, d: QuotationSlipData, ctx: any) {
  const { currency, logoDataUrl, insurerLogoDataUrl, productType, totalPages } = ctx;

  doc.setFillColor(...COLOR.white);
  doc.rect(0, 0, PAGE_W, PAGE_H, 'F');
  doc.setFillColor(...COLOR.emeraldDeep);
  doc.rect(0, 0, PAGE_W, 4, 'F');
  drawWatermark(doc, logoDataUrl);

  drawLightHeader(doc, logoDataUrl, 'DETAIL KENDARAAN & JAMINAN', 2, totalPages);

  // ─── Section header ───────────────────────────────────────────────────
  let y = 80;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.8);
  doc.setTextColor(...COLOR.emeraldDeep);
  doc.text('// HALAMAN 02 — DATA TERTANGGUNG & DETAIL KENDARAAN', MARGIN, y);

  y += 20;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17.5);
  doc.setTextColor(...COLOR.ink);
  doc.text(
    productType === 'MOTOR' ? 'Data Nasabah & Detail Kendaraan' : 'Data Nasabah & Objek Pertanggungan',
    MARGIN,
    y,
  );
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(...COLOR.inkMuted);
  doc.text(
    productType === 'MOTOR' ? 'Insured Party, Vehicle Specifications & Coverage Schedule' : 'Customer, Insured Object & Coverage Schedule',
    MARGIN,
    y + 12,
  );

  doc.setFont('courier', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(...COLOR.inkMuted);
  doc.text(d.quotationNumber, PAGE_W - MARGIN, y - 18, { align: 'right' });
  if (d.previousPolicyNumber && d.previousPolicyNumber !== '-') {
    doc.setFont('helvetica', 'normal');
    doc.text(`Renewal of Policy No. ${d.previousPolicyNumber}`, PAGE_W - MARGIN, y - 7, { align: 'right' });
  }

  // ─── Two-column data cards ────────────────────────────────────────────
  y += 22;
  const colW = (CONTENT_W - 12) / 2;
  const boxH = 210;

  drawDataBox(doc, MARGIN, y, colW, boxH, '// DATA TERTANGGUNG', [
    { label: 'NAMA TERTANGGUNG', value: d.insuredName },
    { label: 'ALAMAT', value: d.insuredAddress },
    { label: 'PENANGGUNG', value: d.insurer },
    { label: 'PERIODE PERTANGGUNGAN', value: `${d.periodStart} s.d. ${d.periodEnd}` },
    ...(d.agentName ? [{ label: 'AGEN / KONSULTAN', value: `${d.agentName}${d.agentPhone ? ` · ${d.agentPhone}` : ''}` }] : []),
  ]);

  const objTitle = d.objectSectionTitle || OBJECT_SECTION_TITLES[productType as QuotationProductType] || OBJECT_SECTION_TITLES.OTHER;
  drawDataBox(doc, MARGIN + colW + 12, y, colW, boxH, objTitle, resolveObjectDetails(d).slice(0, 7));

  // ─── Insurer brand strip ("Ditempatkan melalui") ──────────────────────
  y += boxH + 14;
  const stripH = 50;
  doc.setFillColor(...COLOR.lightBg);
  doc.setDrawColor(...COLOR.borderLight);
  doc.setLineWidth(0.7);
  doc.roundedRect(MARGIN, y, CONTENT_W, stripH, 10, 10, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.5);
  doc.setTextColor(...COLOR.inkMuted);
  doc.text('DITEMPATKAN MELALUI PERUSAHAAN ASURANSI', MARGIN + 16, y + 15);

  let brandX = MARGIN + 16;
  if (insurerLogoDataUrl) {
    try {
      doc.setFillColor(...COLOR.white);
      doc.roundedRect(brandX, y + 19, 64, 24, 5, 5, 'F');
      drawBrandLogoInBox(doc, brandX + 4, y + 21, 56, 20, insurerLogoDataUrl, 'dark', true);
      brandX += 74;
    } catch { /* fallback to text only */ }
  }
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11.5);
  doc.setTextColor(...COLOR.ink);
  doc.text(doc.splitTextToSize(d.insurer, CONTENT_W - (brandX - MARGIN) - 130)[0], brandX, y + 35);

  // OJK pill badge on right
  const badgeW = 114;
  doc.setFillColor(...COLOR.limeSoft);
  doc.setDrawColor(...COLOR.emeraldMid);
  doc.setLineWidth(0.5);
  doc.roundedRect(PAGE_W - MARGIN - badgeW - 12, y + 16, badgeW, 18, 9, 9, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.2);
  doc.setTextColor(...COLOR.emeraldDeep);
  doc.text('Berizin & Diawasi OJK', PAGE_W - MARGIN - 12 - badgeW / 2, y + 27.5, { align: 'center' });

  // ─── Kondisi & Luas Jaminan ───────────────────────────────────────────
  y += stripH + 16;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.8);
  doc.setTextColor(...COLOR.emeraldDeep);
  doc.text('// KONDISI & LUAS JAMINAN', MARGIN, y);

  y += 8;
  const covRowH = 34;
  drawCoverageList(doc, MARGIN, y, CONTENT_W, covRowH, [
    { label: 'KONDISI PERTANGGUNGAN', value: d.coverageCondition },
    { label: 'JAMINAN TAMBAHAN', value: d.additionalCoverage },
    { label: 'RISIKO SENDIRI', value: d.deductible },
  ]);

  // ─── Klausul chips ────────────────────────────────────────────────────
  y += covRowH * 3 + 12;
  const klausulW = (CONTENT_W - 20) / 3;
  d.klausulList.slice(0, 3).forEach((k, i) => {
    const kx = MARGIN + i * (klausulW + 10);
    doc.setFillColor(...COLOR.limeSoft);
    doc.setDrawColor(...COLOR.emeraldMid);
    doc.setLineWidth(0.6);
    doc.roundedRect(kx, y, klausulW, 32, 8, 8, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.4);
    doc.setTextColor(...COLOR.emeraldDeep);
    const lines = doc.splitTextToSize(k, klausulW - 14).slice(0, 2);
    doc.text(lines, kx + klausulW / 2, y + (lines.length > 1 ? 13 : 19), { align: 'center' });
  });

  // ─── Harga Pertanggungan ──────────────────────────────────────────────
  y += 48;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.8);
  doc.setTextColor(...COLOR.emeraldDeep);
  doc.text('// HARGA PERTANGGUNGAN (SUM INSURED)', MARGIN, y);

  y += 8;
  drawSumInsuredTable(doc, MARGIN, y, CONTENT_W, d.sumInsuredItems.slice(0, 4), d.totalSumInsured, currency);

  drawLightFooter(doc, d.quotationNumber, 2, totalPages);
}

// ═══════════════════════════════════════════════════════════════════════════
// PAGE 3 — PREMIUM DETAILS, SELECTABLE PAYMENT DETAILS & TERMS
// ═══════════════════════════════════════════════════════════════════════════
function drawPremiumAndPaymentPage(doc: any, d: QuotationSlipData, ctx: any) {
  const { currency, totalPremiumClean, payment, logoDataUrl, qrDataUrl, eQuoteUrl, totalPages } = ctx;

  doc.setFillColor(...COLOR.white);
  doc.rect(0, 0, PAGE_W, PAGE_H, 'F');
  doc.setFillColor(...COLOR.emeraldDeep);
  doc.rect(0, 0, PAGE_W, 4, 'F');
  drawWatermark(doc, logoDataUrl);

  drawLightHeader(doc, logoDataUrl, 'PREMI & PEMBAYARAN', 3, totalPages);

  // ─── Section header ───────────────────────────────────────────────────
  let y = 78;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.8);
  doc.setTextColor(...COLOR.emeraldDeep);
  doc.text('// HALAMAN 03 — RINCIAN PREMI & INSTRUKSI PEMBAYARAN', MARGIN, y);

  y += 19;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.setTextColor(...COLOR.ink);
  doc.text('Perhitungan Premi & Detail Pembayaran', MARGIN, y);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(...COLOR.inkMuted);
  doc.text('Premium Breakdown, Settlement Routing & Terms', MARGIN, y + 11);

  doc.setFont('courier', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(...COLOR.inkMuted);
  doc.text(d.quotationNumber, PAGE_W - MARGIN, y - 17, { align: 'right' });

  // ─── Premium calculation table ────────────────────────────────────────
  y += 26;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.8);
  doc.setTextColor(...COLOR.emeraldDeep);
  doc.text('// RINCIAN PERHITUNGAN PREMI', MARGIN, y);

  y += 7;
  const components = d.premiumComponents.slice(0, 5);
  const tableH = drawPremiumTable(doc, MARGIN, y, CONTENT_W, { ...d, premiumComponents: components }, currency);
  y += tableH + 14;

  // ─── Selectable Executive Payment Panel (dark forest) ─────────────────
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.8);
  doc.setTextColor(...COLOR.emeraldDeep);
  doc.text('// DETAIL & TUJUAN PEMBAYARAN', MARGIN, y);
  y += 7;

  const payH = 148;
  const qrBoxW = 144;
  const leftZoneW = CONTENT_W - qrBoxW - 14;

  // Dark forest executive payment card
  doc.setFillColor(...COLOR.forestDeep);
  doc.roundedRect(MARGIN, y, CONTENT_W, payH, 12, 12, 'F');
  doc.setFillColor(...COLOR.lime);
  doc.rect(MARGIN, y + 14, 4, payH - 28, 'F');

  // Active Payment Method pill
  const methodLabel = payment.paymentMethodLabel.toUpperCase();
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.8);
  const mPillW = Math.min(leftZoneW - 24, doc.getTextWidth(methodLabel) + 18);
  doc.setFillColor(...COLOR.lime);
  doc.roundedRect(MARGIN + 16, y + 12, mPillW, 16, 8, 8, 'F');
  doc.setTextColor(...COLOR.forestDeep);
  doc.text(methodLabel, MARGIN + 25, y + 22.5);

  if (payment.paymentMethod === 'PAYMENT_GATEWAY') {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(...COLOR.white);
    doc.text(payment.paymentGatewayLabel, MARGIN + 16, y + 46);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.2);
    doc.setTextColor(...COLOR.lime);
    doc.text(doc.splitTextToSize(payment.paymentGatewayChannels, leftZoneW - 24)[0], MARGIN + 16, y + 60);

    doc.setFont('courier', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(...COLOR.white);
    doc.text(humanUrl(eQuoteUrl), MARGIN + 16, y + 76);

    doc.setDrawColor(...COLOR.forestBorder);
    doc.setLineWidth(0.5);
    doc.line(MARGIN + 16, y + 85, MARGIN + leftZoneW - 6, y + 85);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.4);
    doc.setTextColor(...COLOR.mintMuted);
    doc.text('PETUNJUK PEMBAYARAN', MARGIN + 16, y + 98);
    doc.text('JATUH TEMPO', MARGIN + 190, y + 98);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(...COLOR.lime);
    doc.text('Dikirim tim SurePath', MARGIN + 16, y + 110);
    doc.setTextColor(...COLOR.white);
    doc.text(PAY_WHEN_BILLED, MARGIN + 190, y + 110);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.1);
    doc.setTextColor(...COLOR.mintText);
    doc.text(doc.splitTextToSize(payment.paymentNote, leftZoneW - 24).slice(0, 2), MARGIN + 16, y + 124);
  } else {
    // SUREPATH_BANK or INSURER_BANK
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(...COLOR.white);
    doc.text(payment.bankName, MARGIN + 16, y + 44);

    doc.setFont('courier', 'bold');
    doc.setFontSize(14);
    doc.setTextColor(...COLOR.lime);
    doc.text(doc.splitTextToSize(payment.bankAccount, leftZoneW - 24)[0], MARGIN + 16, y + 62);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(...COLOR.mintText);
    doc.text(doc.splitTextToSize(`a.n. ${payment.bankAccountName}`, leftZoneW - 24)[0], MARGIN + 16, y + 75);

    doc.setDrawColor(...COLOR.forestBorder);
    doc.setLineWidth(0.5);
    doc.line(MARGIN + 16, y + 84, MARGIN + leftZoneW - 6, y + 84);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.4);
    doc.setTextColor(...COLOR.mintMuted);
    doc.text('BERITA TRANSFER', MARGIN + 16, y + 96);
    doc.text('JATUH TEMPO', MARGIN + leftZoneW - 92, y + 96);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.6);
    doc.setTextColor(...COLOR.white);
    doc.text(doc.splitTextToSize(d.transferMemo, leftZoneW - 118)[0], MARGIN + 16, y + 108);
    doc.setTextColor(...COLOR.lime);
    doc.text(PAY_WHEN_BILLED, MARGIN + leftZoneW - 92, y + 108);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7);
    doc.setTextColor(...COLOR.white);
    doc.text(doc.splitTextToSize(payment.paymentNote, leftZoneW - 24).slice(0, 2), MARGIN + 16, y + 122);
  }

  // Right Zone: Crisp white QR & Total Payable box
  const qrX = MARGIN + CONTENT_W - qrBoxW - 10;
  doc.setFillColor(...COLOR.white);
  doc.roundedRect(qrX, y + 10, qrBoxW, payH - 20, 9, 9, 'F');
  if (qrDataUrl) {
    doc.addImage(qrDataUrl, 'PNG', qrX + (qrBoxW - 76) / 2, y + 16, 76, 76, undefined, 'FAST');
  }
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.5);
  doc.setTextColor(...COLOR.emeraldDeep);
  doc.text('LIHAT & KONFIRMASI', qrX + qrBoxW / 2, y + 102, { align: 'center' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(...COLOR.ink);
  doc.text(`${currency} ${totalPremiumClean}`, qrX + qrBoxW / 2, y + 114, { align: 'center' });

  doc.setFont('courier', 'normal');
  doc.setFontSize(5.6);
  doc.setTextColor(...COLOR.inkMuted);
  doc.text(humanUrl(eQuoteUrl), qrX + qrBoxW / 2, y + 123, { align: 'center' });

  y += payH + 10;

  // ─── Regulatory Note (warm amber callout) ─────────────────────────────
  const noteText = `${NOT_CONFIRMATION_ID} Premi di atas bersifat indikatif sesuai ketentuan ${d.insurerShort}; premi final dikonfirmasi sebelum penerbitan polis.`;
  const noteLines = doc.splitTextToSize(noteText, CONTENT_W - 22).slice(0, 3);
  const noteH = 15 + noteLines.length * 8.5;
  doc.setFillColor(...COLOR.amberBg);
  doc.roundedRect(MARGIN, y, CONTENT_W, noteH, 6, 6, 'F');
  doc.setFillColor(...COLOR.amberBorder);
  doc.rect(MARGIN, y + 3, 3, noteH - 6, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.2);
  doc.setTextColor(...COLOR.amberText);
  doc.text('CATATAN PENTING — BUKAN KONFIRMASI PENUTUPAN', MARGIN + 11, y + 11.5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.1);
  doc.text(noteLines, MARGIN + 11, y + 21);
  y += noteH + 12;

  // ─── Two-column Subjectivity & Terms (bounded cleanly above footer) ───
  const maxFooterSafeY = PAGE_H - 44;
  if (y + 30 < maxFooterSafeY) {
    const halfW = (CONTENT_W - 14) / 2;

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.4);
    doc.setTextColor(...COLOR.emeraldDeep);
    doc.text('// SUBJECTIVITY — SYARAT PENUTUPAN', MARGIN, y);
    doc.text('// SYARAT & KETENTUAN', MARGIN + halfW + 14, y);

    const listY = y + 6;
    drawCompactNumberedList(doc, MARGIN, listY, halfW, d.subjectivityList.slice(0, 5), maxFooterSafeY);
    drawCompactNumberedList(doc, MARGIN + halfW + 14, listY, halfW, d.termsList.slice(0, 5), maxFooterSafeY);
  }

  drawLightFooter(doc, d.quotationNumber, 3, totalPages);
}

// Retained export for backwards compatibility with any legacy caller importing drawPaymentPage.
export function drawPaymentPage(doc: any, d: QuotationSlipData, ctx: any) {
  drawPremiumAndPaymentPage(doc, d, ctx);
}

// ═══════════════════════════════════════════════════════════════════════════
// SHARED DRAWING HELPERS
// ═══════════════════════════════════════════════════════════════════════════

function drawWatermark(doc: any, logoDataUrl: string | null) {
  if (!logoDataUrl) return;
  try {
    const wmW = 360;
    const wmH = 108;
    doc.saveGraphicsState();
    doc.setGState(new doc.GState({ opacity: 0.045 }));
    const fmt = logoDataUrl.startsWith('data:image/jpeg') ? 'JPEG' : 'PNG';
    const props = doc.getImageProperties(logoDataUrl);
    const scale = Math.min(wmW / (props.width || wmW), wmH / (props.height || wmH));
    const drawW = (props.width || wmW) * scale;
    const drawH = (props.height || wmH) * scale;
    doc.addImage(logoDataUrl, fmt, (PAGE_W - drawW) / 2, (PAGE_H - drawH) / 2, drawW, drawH, undefined, 'FAST');
    doc.restoreGraphicsState();
  } catch (e) {
    console.warn('QuotationSlip: watermark skipped', e);
  }
}

function drawLightHeader(doc: any, logoDataUrl: string | null, label: string, pageNum: number, totalPages: number) {
  drawBrandLogoInBox(doc, MARGIN, 22, 114, 34, logoDataUrl, 'dark');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7);
  doc.setTextColor(...COLOR.inkMuted);
  doc.text(label, PAGE_W - MARGIN, 33, { align: 'right' });
  doc.setTextColor(...COLOR.emeraldDeep);
  doc.setFontSize(8.5);
  doc.setFont('helvetica', 'bold');
  doc.text(`Hal. ${pageNum} dari ${totalPages}`, PAGE_W - MARGIN, 45, { align: 'right' });

  doc.setDrawColor(...COLOR.dividerLight);
  doc.setLineWidth(0.6);
  doc.line(MARGIN, 60, PAGE_W - MARGIN, 60);
}

function drawDottedFooterLine(doc: any, footerY: number, lineColor: [number, number, number], dotColor: [number, number, number]) {
  doc.setDrawColor(...lineColor);
  doc.setLineDashPattern([2, 3], 0);
  doc.setLineWidth(0.45);
  doc.line(MARGIN, footerY, PAGE_W - MARGIN, footerY);
  doc.setLineDashPattern([], 0);
  doc.setFillColor(...dotColor);
  doc.circle(MARGIN, footerY, 2.1, 'F');
  doc.circle(PAGE_W - MARGIN, footerY, 2.1, 'F');
  doc.circle(PAGE_W / 2, footerY, 2.1, 'F');
}

function computeLogoStageWidth(doc: any, logoDataUrl: string | null | undefined, maxBoxW: number, innerH: number): number {
  if (!logoDataUrl) return 138;
  try {
    const dim = doc.getImageProperties(logoDataUrl);
    if (!dim?.width || !dim?.height) return 110;
    const scaledW = dim.width * (innerH / dim.height);
    return Math.round(Math.max(82, Math.min(maxBoxW, scaledW + 26)));
  } catch {
    return 110;
  }
}

function drawBrandLogoInBox(
  doc: any,
  x: number,
  y: number,
  boxW: number,
  boxH: number,
  logoDataUrl: string | null | undefined,
  mode: 'light' | 'dark',
  centered = false,
) {
  if (logoDataUrl) {
    try {
      const fmt = logoDataUrl.startsWith('data:image/jpeg') ? 'JPEG' : 'PNG';
      const dimensions = doc.getImageProperties(logoDataUrl);
      const scale = Math.min(boxW / dimensions.width, boxH / dimensions.height);
      const drawW = dimensions.width * scale;
      const drawH = dimensions.height * scale;
      const drawX = centered ? x + (boxW - drawW) / 2 : x;
      const drawY = y + (boxH - drawH) / 2;
      doc.addImage(logoDataUrl, fmt, drawX, drawY, drawW, drawH, undefined, 'FAST');
      return;
    } catch (e) {
      console.warn('QuotationSlip: logo asset could not be rendered', e);
      throw new Error('Logo asset could not be rendered. PDF generation stopped to avoid substituting the wrong brand identity.', { cause: e });
    }
  }

  // Fallback drawn SurePath emblem when no bitmap asset is configured
  const sx = x;
  const sy = y + (boxH - 18) / 2;
  const textColor = mode === 'light' ? COLOR.white : COLOR.ink;
  const taglineColor = mode === 'light' ? COLOR.mintMuted : COLOR.inkMuted;

  doc.setFillColor(...COLOR.lime);
  const shieldPoints = [
    [sx + 9, sy + 0],
    [sx + 18, sy + 3],
    [sx + 18, sy + 10],
    [sx + 9, sy + 18],
    [sx + 0, sy + 10],
    [sx + 0, sy + 3],
  ];
  drawPolygon(doc, shieldPoints, true, true);

  doc.setDrawColor(...(mode === 'light' ? COLOR.forestDeep : COLOR.white));
  doc.setLineWidth(1.5);
  doc.line(sx + 9, sy + 5, sx + 9, sy + 13);
  doc.line(sx + 5, sy + 9, sx + 13, sy + 9);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(...textColor);
  doc.text('SurePath', x + 24, sy + 12);

  doc.setFont('helvetica', 'italic');
  doc.setFontSize(6.8);
  doc.setTextColor(...taglineColor);
  doc.text('Your Path to Protection.', x + 24, sy + 20);
}

async function loadLogoAsDataUrl(overrideUrl?: string): Promise<string | null> {
  let url = overrideUrl;
  if (!url && typeof localStorage !== 'undefined') {
    const custom = localStorage.getItem('surepath_custom_logo');
    if (custom) url = custom;
  }
  if (!url) url = '/logo-full.png';
  return loadImageAsDataUrl(url);
}

async function loadImageAsDataUrl(url: string): Promise<string | null> {
  if (typeof fetch === 'undefined') return null;
  try {
    if (url.startsWith('data:')) return url;
    const res = await fetch(url, { cache: 'force-cache' });
    if (!res.ok) return null;
    const blob = await res.blob();

    const rawDataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });

    if (typeof document === 'undefined') return rawDataUrl;
    try {
      const img = await loadImage(rawDataUrl);
      const targetW = Math.min(480, img.width || 480);
      const targetH = Math.round((img.height || 144) * (targetW / (img.width || targetW)));
      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;
      const c2d = canvas.getContext('2d');
      if (!c2d) throw new Error('Canvas 2D context not available');
      c2d.fillStyle = '#FFFFFF';
      c2d.fillRect(0, 0, targetW, targetH);
      c2d.drawImage(img, 0, 0, targetW, targetH);
      return canvas.toDataURL('image/jpeg', 0.92);
    } catch {
      return rawDataUrl;
    }
  } catch {
    return null;
  }
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = (e) => reject(e);
    img.src = src;
  });
}

function drawPolygon(doc: any, points: number[][], fill: boolean, stroke: boolean) {
  if (points.length < 3) return;
  const [x0, y0] = points[0];
  doc.lines(
    points.slice(1).map(([x, y], i) => [x - points[i][0], y - points[i][1]]),
    x0, y0, [1, 1], fill ? (stroke ? 'FD' : 'F') : 'S', true,
  );
}

function drawDataBox(doc: any, x: number, y: number, w: number, h: number, label: string, fields: QuotationObjectField[]) {
  doc.setFillColor(...COLOR.lightBg);
  doc.setDrawColor(...COLOR.borderLight);
  doc.setLineWidth(0.7);
  doc.roundedRect(x, y, w, h, 10, 10, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7);
  doc.setTextColor(...COLOR.emeraldDeep);
  doc.text(label, x + 14, y + 16);

  doc.setDrawColor(...COLOR.dividerLight);
  doc.setLineWidth(0.5);
  doc.line(x + 14, y + 22, x + w - 14, y + 22);

  let fy = y + 34;
  fields.forEach(f => {
    if (fy > y + h - 12) return;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6);
    doc.setTextColor(...COLOR.inkMuted);
    doc.text(f.label, x + 14, fy);
    doc.setFont(f.mono ? 'courier' : 'helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(...COLOR.ink);
    const valLines = doc.splitTextToSize(f.value || '-', w - 28).slice(0, 2);
    doc.text(valLines, x + 14, fy + 10);
    fy += 15 + (valLines.length - 1) * 9.5 + 8;
  });
}

function drawCoverageList(doc: any, x: number, y: number, w: number, rowH: number, rows: { label: string; value: string }[]) {
  doc.setFillColor(...COLOR.white);
  doc.setDrawColor(...COLOR.borderLight);
  doc.setLineWidth(0.7);
  doc.roundedRect(x, y, w, rowH * rows.length, 10, 10, 'FD');

  rows.forEach((r, i) => {
    if (i > 0) {
      doc.setDrawColor(...COLOR.dividerLight);
      doc.setLineWidth(0.45);
      doc.line(x + 12, y + i * rowH, x + w - 12, y + i * rowH);
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7);
    doc.setTextColor(...COLOR.inkMuted);
    doc.text(r.label, x + 14, y + i * rowH + 14);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.8);
    doc.setTextColor(...COLOR.ink);
    const valLines = doc.splitTextToSize(r.value, w - 196).slice(0, 3);
    doc.text(valLines, x + 178, y + i * rowH + (valLines.length >= 3 ? 9 : 13));
  });
}

function drawSumInsuredTable(
  doc: any,
  x: number,
  y: number,
  w: number,
  items: { no: string; desc: string; amount: string }[],
  total: string,
  currency: string,
) {
  const cols = [28, w - 28 - 58 - 116, 58, 116];
  const rowH = 20;
  const headerH = 21;
  const totalH = headerH + items.length * rowH + 22;

  doc.setDrawColor(...COLOR.borderLight);
  doc.setLineWidth(0.7);
  doc.roundedRect(x, y, w, totalH, 8, 8, 'S');

  doc.setFillColor(...COLOR.emeraldDeep);
  doc.roundedRect(x, y, w, headerH, 8, 8, 'F');
  doc.rect(x, y + headerH - 8, w, 8, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7);
  doc.setTextColor(...COLOR.white);
  doc.text('NO', x + 9, y + 13.5);
  doc.text('URAIAN', x + cols[0] + 8, y + 13.5);
  doc.text('MATA UANG', x + cols[0] + cols[1] + 8, y + 13.5);
  doc.text('NILAI PERTANGGUNGAN', x + w - 9, y + 13.5, { align: 'right' });

  let ry = y + headerH;
  items.forEach((item, idx) => {
    if (idx % 2 === 1) {
      doc.setFillColor(...COLOR.zebraBg);
      doc.rect(x + 0.5, ry, w - 1, rowH, 'F');
    }
    doc.setDrawColor(...COLOR.dividerLight);
    doc.setLineWidth(0.35);
    doc.line(x, ry, x + w, ry);

    doc.setFont('courier', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(...COLOR.inkMuted);
    doc.text(item.no, x + 9, ry + 13);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...COLOR.ink);
    doc.text(doc.splitTextToSize(item.desc, cols[1] - 12)[0], x + cols[0] + 8, ry + 13);

    doc.setFont('courier', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(...COLOR.inkMuted);
    doc.text(currency, x + cols[0] + cols[1] + 8, ry + 13);

    doc.setFont('courier', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(...COLOR.ink);
    doc.text(item.amount, x + w - 9, ry + 13, { align: 'right' });

    ry += rowH;
  });

  doc.setFillColor(...COLOR.emeraldDeep);
  doc.roundedRect(x, ry, w, 22, 8, 8, 'F');
  doc.rect(x, ry, w, 8, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(...COLOR.white);
  doc.text('Total Harga Pertanggungan', x + cols[0] + 8, ry + 14);
  doc.setFont('courier', 'bold');
  doc.text(currency, x + cols[0] + cols[1] + 8, ry + 14);
  doc.text(total, x + w - 9, ry + 14, { align: 'right' });
}

function drawPremiumTable(doc: any, x: number, y: number, w: number, d: QuotationSlipData, currency: string): number {
  const cols = [w - 164 - 66 - 126, 164, 66, 126];
  const headerH = 20;
  const rowH = 17.5;
  const summaryRowH = 16.5;
  const footerRowH = 22;

  const summary = [
    { label: 'Subtotal Premi', value: d.subtotalPremium, accent: false },
    { label: d.discountLabel, value: d.discountAmount, accent: true },
    { label: 'Premi Setelah Diskon', value: d.premiumAfterDiscount, accent: false },
    { label: 'Biaya Polis', value: d.policyFee, accent: false },
    { label: 'Biaya Materai', value: d.stampDuty, accent: false },
  ];
  const totalH = headerH + d.premiumComponents.length * rowH + summary.length * summaryRowH + footerRowH;

  doc.setDrawColor(...COLOR.borderLight);
  doc.setLineWidth(0.7);
  doc.roundedRect(x, y, w, totalH, 8, 8, 'S');

  doc.setFillColor(...COLOR.emeraldDeep);
  doc.roundedRect(x, y, w, headerH, 8, 8, 'F');
  doc.rect(x, y + headerH - 8, w, 8, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7);
  doc.setTextColor(...COLOR.white);
  doc.text('KOMPONEN', x + 9, y + 13);
  doc.text('DASAR PERHITUNGAN', x + cols[0] + 8, y + 13);
  doc.text('RATE', x + cols[0] + cols[1] + 8, y + 13);
  doc.text(`PREMI (${currency})`, x + w - 9, y + 13, { align: 'right' });

  let ry = y + headerH;
  d.premiumComponents.forEach((c, idx) => {
    if (idx % 2 === 1) {
      doc.setFillColor(...COLOR.zebraBg);
      doc.rect(x + 0.5, ry, w - 1, rowH, 'F');
    }
    doc.setDrawColor(...COLOR.dividerLight);
    doc.setLineWidth(0.35);
    doc.line(x, ry, x + w, ry);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.8);
    doc.setTextColor(...COLOR.ink);
    doc.text(doc.splitTextToSize(c.component, cols[0] - 14)[0], x + 9, ry + 12);

    doc.setFont('courier', 'normal');
    doc.setFontSize(7.3);
    doc.setTextColor(...COLOR.inkMuted);
    doc.text(doc.splitTextToSize(c.basis, cols[1] - 14)[0], x + cols[0] + 8, ry + 12);
    doc.text(c.rate, x + cols[0] + cols[1] + 8, ry + 12);

    doc.setFont('courier', 'bold');
    doc.setFontSize(7.6);
    doc.setTextColor(...COLOR.ink);
    doc.text(c.premium, x + w - 9, ry + 12, { align: 'right' });

    ry += rowH;
  });

  summary.forEach(s => {
    doc.setDrawColor(...COLOR.dividerLight);
    doc.setLineWidth(0.35);
    doc.line(x, ry, x + w, ry);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.6);
    doc.setTextColor(...(s.accent ? COLOR.emeraldDeep : COLOR.inkMuted));
    doc.text(s.label, x + w - cols[2] - cols[3] - 8, ry + 11.5, { align: 'right' });

    doc.setFont('courier', 'bold');
    doc.setFontSize(7.8);
    doc.setTextColor(...(s.accent ? COLOR.emeraldDeep : COLOR.ink));
    doc.text(s.value, x + w - 9, ry + 11.5, { align: 'right' });

    ry += summaryRowH;
  });

  // High-contrast white-on-deep-emerald Total Payable bar
  doc.setFillColor(...COLOR.emeraldDeep);
  doc.roundedRect(x, ry, w, footerRowH, 8, 8, 'F');
  doc.rect(x, ry, w, 8, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(...COLOR.white);
  doc.text('TOTAL PREMI (INDIKATIF)', x + w - cols[2] - cols[3] - 8, ry + 14.2, { align: 'right' });
  doc.setFont('courier', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(...COLOR.lime);
  doc.text(`${currency} ${d.totalPremium}`, x + w - 9, ry + 14.5, { align: 'right' });

  return totalH;
}

function drawCompactNumberedList(doc: any, x: number, y: number, w: number, items: string[], maxY: number): number {
  let cy = y + 8;
  items.forEach((item, i) => {
    const lines = doc.splitTextToSize(item, w - 16).slice(0, 4);
    const itemH = lines.length * 8.1 + 4.2;
    if (cy + itemH > maxY) return;

    doc.setFont('courier', 'bold');
    doc.setFontSize(6.9);
    doc.setTextColor(...COLOR.emeraldDeep);
    doc.text(`${i + 1}.`, x, cy);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.9);
    doc.setTextColor(...COLOR.ink);
    doc.text(lines, x + 13, cy);
    cy += itemH;
  });
  return cy - y;
}

function drawLightFooter(doc: any, quoteNum: string, pageNum: number, totalPages: number) {
  const footerY = PAGE_H - 34;
  drawDottedFooterLine(doc, footerY, COLOR.borderLight, COLOR.emeraldDeep);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.8);
  doc.setTextColor(...COLOR.ink);
  const brandStr = 'SurePath';
  doc.text(brandStr, MARGIN, footerY + 13);
  const brandW = doc.getTextWidth(brandStr);

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(...COLOR.inkMuted);
  const midStr = ' · PT. Ruang Proteksi Indonesia — ';
  doc.text(midStr, MARGIN + brandW + 1, footerY + 13);
  const midW = doc.getTextWidth(midStr);

  doc.setTextColor(...COLOR.emeraldDeep);
  doc.text('Bukan konfirmasi — akseptasi oleh Penanggung.', MARGIN + brandW + midW + 2, footerY + 13);

  doc.setFont('courier', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(...COLOR.emeraldDeep);
  doc.text(`${quoteNum} · Hal. ${pageNum} dari ${totalPages}`, PAGE_W - MARGIN, footerY + 13, { align: 'right' });
}

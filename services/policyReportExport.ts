// services/policyReportExport.ts
// Unified, formula-injection-safe Policy Report exporter (Excel .xlsx, CSV .csv, PDF .pdf)
// shared across Insurer Portal and B2B Corporate Portal.
//
// Security:
// - Neutralizes spreadsheet formula injection (=, +, -, @, \t, \r) in BOTH CSV and Excel cells.
// - Lazy-loads SheetJS (`xlsx`) and `jspdf` so initial portal bundles stay light.

import { sanitizeCsvCell } from './opsInsurerSecurity';

export interface PolicyReportColumn<T = Record<string, unknown>> {
  header: string;
  /** Column width in characters (used for Excel !cols and proportional PDF width). */
  width?: number;
  /** Extract raw display value from a row. */
  value: (row: T, index: number) => string | number | null | undefined;
  /** Align right for currency/numeric columns in PDF. */
  align?: 'left' | 'right';
}

export interface PolicyReportSummaryItem {
  label: string;
  value: string;
}

export interface PolicyReportSpec<T = Record<string, unknown>> {
  /** Base file name without extension (e.g. "SurePath-Laporan-Polis-Insurer"). */
  filenameBase: string;
  /** Report title shown in Excel summary sheet and PDF header. */
  title: string;
  /** Optional subtitle (e.g. insurer name, company name, active filter). */
  subtitle?: string;
  /** Optional KPI summary items rendered at the top of Excel summary & PDF. */
  summary?: PolicyReportSummaryItem[];
  /** Ordered column definitions. */
  columns: PolicyReportColumn<T>[];
  /** Data rows to export. */
  rows: T[];
  /** Sheet name for Excel (max 31 chars). */
  sheetName?: string;
}

const FORMULA_PREFIX = /^[=+\-@\t\r]/;

/** Neutralize spreadsheet formula payloads for Excel cells while keeping plain numbers numeric. */
export function sanitizeSpreadsheetCell(val: unknown): string | number {
  if (val === null || val === undefined) return '';
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  const s = String(val).replace(/\r\n/g, ' ').replace(/[\r\n]/g, ' ');
  return FORMULA_PREFIX.test(s) ? `'${s}` : s;
}

function isoDateStamp(): string {
  return new Date().toISOString().slice(0, 10);
}

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Build formula-safe UTF-8 CSV string with BOM (exposed for unit tests). */
export function buildPolicyReportCsv<T>(spec: PolicyReportSpec<T>): string {
  const headerLine = spec.columns.map(c => sanitizeCsvCell(c.header)).join(',');
  const bodyLines = spec.rows.map((row, idx) =>
    spec.columns.map(col => sanitizeCsvCell(col.value(row, idx) ?? '')).join(','),
  );
  return `\ufeff${[headerLine, ...bodyLines].join('\r\n')}`;
}

export function exportPolicyReportCsv<T>(spec: PolicyReportSpec<T>): void {
  const csv = buildPolicyReportCsv(spec);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  triggerDownload(blob, `${spec.filenameBase}-${isoDateStamp()}.csv`);
}

export async function exportPolicyReportExcel<T>(spec: PolicyReportSpec<T>): Promise<void> {
  const XLSX = await import('xlsx');
  const wb = XLSX.utils.book_new();

  // Optional Summary sheet when KPIs are supplied
  if (spec.summary && spec.summary.length > 0) {
    const summaryRows: Array<Array<string | number>> = [
      [sanitizeSpreadsheetCell(spec.title)],
      [sanitizeSpreadsheetCell(spec.subtitle ?? 'SurePath Insurance Platform')],
      ['Tanggal Ekspor', new Date().toLocaleString('id-ID')],
      ['Total Baris', spec.rows.length],
      [],
      ['Ringkasan', 'Nilai'],
      ...spec.summary.map(s => [sanitizeSpreadsheetCell(s.label), sanitizeSpreadsheetCell(s.value)]),
    ];
    const wsSummary = XLSX.utils.aoa_to_sheet(summaryRows);
    wsSummary['!cols'] = [{ wch: 28 }, { wch: 36 }];
    XLSX.utils.book_append_sheet(wb, wsSummary, 'Ringkasan');
  }

  // Detail sheet
  const headers = spec.columns.map(c => sanitizeSpreadsheetCell(c.header));
  const dataRows = spec.rows.map((row, idx) =>
    spec.columns.map(col => sanitizeSpreadsheetCell(col.value(row, idx))),
  );
  const ws = XLSX.utils.aoa_to_sheet([headers, ...dataRows]);
  ws['!cols'] = spec.columns.map(c => ({ wch: Math.max(12, c.width ?? 18) }));
  const safeSheetName = (spec.sheetName ?? 'Laporan Polis').replace(/[\\/?*[\]:]/g, '').slice(0, 31) || 'Laporan';
  XLSX.utils.book_append_sheet(wb, ws, safeSheetName);

  const b64 = XLSX.write(wb, { bookType: 'xlsx', type: 'base64' });
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const blob = new Blob([bytes], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  triggerDownload(blob, `${spec.filenameBase}-${isoDateStamp()}.xlsx`);
}

export async function exportPolicyReportPdf<T>(spec: PolicyReportSpec<T>): Promise<void> {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const marginX = 32;
  const usableW = pageW - marginX * 2;

  const EMERALD: [number, number, number] = [24, 112, 56]; // #187038
  const LEAF: [number, number, number] = [141, 198, 63];   // #8DC63F
  const INK: [number, number, number] = [28, 28, 28];
  const MUTED: [number, number, number] = [100, 100, 100];
  const SOFT_BG: [number, number, number] = [245, 248, 245];
  const BORDER: [number, number, number] = [225, 232, 226];

  const drawHeader = (pageNum: number) => {
    doc.setFillColor(...EMERALD);
    doc.rect(0, 0, pageW, 56, 'F');
    doc.setFillColor(...LEAF);
    doc.rect(0, 56, pageW, 3, 'F');

    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(14);
    doc.text(spec.title, marginX, 26);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    const sub = spec.subtitle ? `${spec.subtitle}  ·  ` : '';
    doc.text(`${sub}Dicetak ${new Date().toLocaleString('id-ID')}  ·  Total ${spec.rows.length} data`, marginX, 42);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.text('SurePath', pageW - marginX, 26, { align: 'right' });
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.text(`Halaman ${pageNum}`, pageW - marginX, 42, { align: 'right' });
  };

  let pageNum = 1;
  drawHeader(pageNum);
  let y = 74;

  // KPI summary strip on page 1
  if (spec.summary && spec.summary.length > 0) {
    const items = spec.summary.slice(0, 4);
    const gap = 10;
    const boxW = (usableW - gap * (items.length - 1)) / items.length;
    items.forEach((item, i) => {
      const bx = marginX + i * (boxW + gap);
      doc.setFillColor(...SOFT_BG);
      doc.setDrawColor(...BORDER);
      doc.roundedRect(bx, y, boxW, 38, 6, 6, 'FD');
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(...MUTED);
      doc.text(item.label.slice(0, 34), bx + 10, y + 14);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10.5);
      doc.setTextColor(...INK);
      doc.text(item.value.slice(0, 28), bx + 10, y + 29);
    });
    y += 50;
  }

  // Compute proportional column widths
  const totalWeight = spec.columns.reduce((s, c) => s + (c.width ?? 16), 0);
  const colWidths = spec.columns.map(c => ((c.width ?? 16) / totalWeight) * usableW);

  const drawTableHeader = () => {
    doc.setFillColor(...EMERALD);
    doc.rect(marginX, y, usableW, 22, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(255, 255, 255);
    let cx = marginX;
    spec.columns.forEach((col, i) => {
      const text = col.header.slice(0, 26);
      if (col.align === 'right') {
        doc.text(text, cx + colWidths[i] - 5, y + 14, { align: 'right' });
      } else {
        doc.text(text, cx + 5, y + 14);
      }
      cx += colWidths[i];
    });
    y += 22;
  };

  drawTableHeader();

  const rowH = 20;
  spec.rows.forEach((row, rIdx) => {
    if (y + rowH > pageH - 36) {
      doc.addPage();
      pageNum += 1;
      drawHeader(pageNum);
      y = 74;
      drawTableHeader();
    }
    if (rIdx % 2 === 1) {
      doc.setFillColor(...SOFT_BG);
      doc.rect(marginX, y, usableW, rowH, 'F');
    }
    doc.setDrawColor(...BORDER);
    doc.line(marginX, y + rowH, marginX + usableW, y + rowH);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.8);
    doc.setTextColor(...INK);
    let cx = marginX;
    spec.columns.forEach((col, cIdx) => {
      const raw = col.value(row, rIdx);
      const str = raw === null || raw === undefined ? '—' : String(raw);
      const maxChars = Math.max(6, Math.floor(colWidths[cIdx] / 4.4));
      const clipped = str.length > maxChars ? `${str.slice(0, maxChars - 1)}…` : str;
      if (col.align === 'right') {
        doc.text(clipped, cx + colWidths[cIdx] - 5, y + 13, { align: 'right' });
      } else {
        doc.text(clipped, cx + 5, y + 13);
      }
      cx += colWidths[cIdx];
    });
    y += rowH;
  });

  if (spec.rows.length === 0) {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(9);
    doc.setTextColor(...MUTED);
    doc.text('Belum ada data polis untuk diekspor.', marginX + 6, y + 18);
  }

  doc.save(`${spec.filenameBase}-${isoDateStamp()}.pdf`);
}

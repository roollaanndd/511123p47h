import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildPolicyReportCsv, sanitizeSpreadsheetCell } from '../policyReportExport';

const ROOT = process.cwd();
const read = (rel: string) => readFileSync(join(ROOT, rel), 'utf8');

describe('Insurer, B2B & Admin Ecosystem Polish, FAQ, Reports & Frosted Glossy UI', () => {
  it('neutralizes spreadsheet formula injection in CSV & Excel policy report exports', () => {
    expect(sanitizeSpreadsheetCell('=CMD("calc")')).toBe('\'=CMD("calc")');
    expect(sanitizeSpreadsheetCell('+1+1')).toBe("'+1+1");
    expect(sanitizeSpreadsheetCell('@SUM(A1:A2)')).toBe("'@SUM(A1:A2)");
    expect(sanitizeSpreadsheetCell(1500000)).toBe(1500000);

    const csv = buildPolicyReportCsv({
      filenameBase: 'test',
      title: 'Test Report',
      columns: [
        { header: 'Order', value: (r: { id: string; note: string }) => r.id },
        { header: 'Catatan', value: (r: { id: string; note: string }) => r.note },
      ],
      rows: [{ id: 'ORD-1', note: '=HYPERLINK("http://evil")' }],
    });
    expect(csv.startsWith('\ufeff')).toBe(true);
    expect(csv).toContain("'=HYPERLINK");
  });

  it('Insurer Portal includes FAQ, multi-format policy report export, skeletons, and bug fixes', () => {
    const profile = read('components/insurer/InsurerProfile.tsx');
    expect(profile).toContain('InsurerFaqSection');
    expect(profile).not.toContain('bisa dipakai lagi selama belum kedaluwarsa');

    const dashboard = read('components/insurer/InsurerDashboard.tsx');
    expect(dashboard).toContain('PolicyReportExportMenu');

    const menu = read('components/insurer/meja/MenuAsuransi.tsx');
    expect(menu).toContain('PolicyReportExportMenu');
    expect(read('components/shared/meja/Isian.tsx')).toContain('paling besar 15 MB');
    expect(read('components/insurer/meja/PanelAsuransi.tsx')).toContain('<PilihPdf');

    const payments = read('components/insurer/InsurerPayments.tsx');
    expect(payments).toContain('PolicyReportExportMenu');

    // v2.87.0: semua menu berkas memakai kerangka muat Meja, dan penyegaran
    // berhenti saat tab browser tidak terlihat.
    expect(read('components/shared/meja/Meja.tsx')).toContain('className="mj-skel"');
    expect(read('components/insurer/InsurerPortal.tsx')).toContain("document.visibilityState === 'visible'");
  });

  it('B2B Portal includes FAQ tab, multi-format policy report export, skeletons, and bug fixes', () => {
    const routes = read('components/b2b/b2bRoutes.ts');
    expect(routes).toContain("'faq'");

    const portal = read('components/b2b/B2BPortal.tsx');
    expect(portal).toContain('B2BFaq');
    expect(portal).toContain("id: 'faq'");

    const batches = read('components/b2b/meja/MenuB2B.tsx');
    expect(batches).toContain('PolicyReportExportMenu');

    const dash = read('components/b2b/B2BDashboard.tsx');
    expect(dash).toContain('PolicyReportExportMenu');

    const profile = read('components/b2b/B2BProfile.tsx');
    expect(profile).not.toContain('rgba(67,56,202');

    const payments = read('components/b2b/B2BPayments.tsx');
    expect(payments).toContain('<Kerangka angka');

    const fleet = read('components/b2b/B2BFleetCalendar.tsx');
    expect(fleet).toContain('<Kerangka angka');
  });

  it('Admin Dashboard applies Frosted Glossy UI, collapsible sidebar hierarchy, skeleton coverage & bug fixes', () => {
    const adminCss = read('src/styles/admin-v4.css');
    expect(adminCss).toContain('backdrop-filter: blur(');

    const adminPortal = read('components/admin/AdminPortal.tsx');
    expect(adminPortal).toContain('collapsedGroups');
    // v2.91.0 — nama dan penjelasan tiap menu ada di satu daftar.
    const menuAdmin = read('components/admin/meja/menuAdmin.ts');
    expect(menuAdmin).toContain('contact_leads:');
    expect(menuAdmin).toContain('pathy_ai:');

    const adminDash = read('components/admin/AdminDashboard.tsx');
    expect(adminDash).not.toContain('bg-blue-500/10');
    expect(adminDash).not.toContain('text-emerald-100');

    const adminUi = read('components/admin/dashboard/ui.tsx');
    expect(adminUi).toContain("workshops: 'list'");
    expect(adminUi).toContain("wa_crm: 'list'");
    expect(adminUi).toContain("email_crm: 'list'");
  });
});

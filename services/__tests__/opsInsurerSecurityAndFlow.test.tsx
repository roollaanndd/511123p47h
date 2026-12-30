import { describe, it, expect, vi, beforeEach } from 'vitest';
import { readFileSync } from 'fs';
import { join } from 'path';
import { render, screen, fireEvent } from '@testing-library/react';
import {
  safeExternalUrl,
  safeWhatsAppLink,
  sanitizeCsvCell,
  maskBankAccount,
  maskAmount,
  validatePolicyPdfFile,
  MAX_POLICY_PDF_BYTES,
} from '../opsInsurerSecurity';
import { cleanReason } from '../../supabase/functions/_shared/orderRevision';
import { Language } from '../../types';

// ── 1. Unit tests for services/opsInsurerSecurity.ts ────────────────────────

describe('opsInsurerSecurity helpers', () => {
  it('safeExternalUrl accepts https and localhost http, blocks dangerous schemes', () => {
    expect(safeExternalUrl('https://storage.supabase.co/policy-documents/a.pdf')).toBe(
      'https://storage.supabase.co/policy-documents/a.pdf',
    );
    expect(safeExternalUrl('http://localhost:5173/doc.pdf')).toBe('http://localhost:5173/doc.pdf');

    expect(safeExternalUrl('javascript:alert(1)')).toBeNull();
    expect(safeExternalUrl('data:text/html,<script>1</script>')).toBeNull();
    expect(safeExternalUrl('vbscript:msgbox(1)')).toBeNull();
    expect(safeExternalUrl('//evil.example/doc.pdf')).toBeNull();
    expect(safeExternalUrl('http://evil.example/doc.pdf')).toBeNull();
    expect(safeExternalUrl('')).toBeNull();
    expect(safeExternalUrl(undefined)).toBeNull();
  });

  it('safeWhatsAppLink normalizes Indonesian numbers and rejects invalid strings', () => {
    expect(safeWhatsAppLink('0812-3456-7890')).toBe('https://wa.me/6281234567890');
    expect(safeWhatsAppLink('+62 812 3456 7890', 'Halo')).toBe('https://wa.me/6281234567890?text=Halo');
    expect(safeWhatsAppLink('123')).toBeNull();
    expect(safeWhatsAppLink('')).toBeNull();
  });

  it('sanitizeCsvCell neutralizes CWE-1236 formula triggers including tab and CR', () => {
    expect(sanitizeCsvCell('=CMD("calc")')).toBe(`"'=CMD(""calc"")"`);
    expect(sanitizeCsvCell('+1+2')).toBe(`"'+1+2"`);
    expect(sanitizeCsvCell('-500')).toBe(`"'-500"`);
    expect(sanitizeCsvCell('@SUM(A1)')).toBe(`"'@SUM(A1)"`);
    expect(sanitizeCsvCell('\t=1')).toBe(`"'\t=1"`);
    expect(sanitizeCsvCell('\r=1')).toBe(`"'\r=1"`);
    expect(sanitizeCsvCell('Polis "A", B')).toBe('"Polis ""A"", B"');
  });

  it('maskBankAccount hides prefix digits and maskAmount hides currency when enabled', () => {
    expect(maskBankAccount('1234567890')).toBe('•••• 7890');
    expect(maskBankAccount('123')).toBe('••••');
    expect(maskBankAccount('')).toBe('-');
    expect(maskAmount('Rp 12.000.000', false)).toBe('Rp 12.000.000');
    expect(maskAmount('Rp 12.000.000', true)).toBe('Rp ••••••••');
  });

  it('validatePolicyPdfFile enforces PDF format and 15 MB size limit', () => {
    expect(validatePolicyPdfFile({ name: 'polis.pdf', size: 1024, type: 'application/pdf' })).toEqual({ ok: true });
    const badExt = validatePolicyPdfFile({ name: 'malware.exe', size: 1024, type: 'application/octet-stream' });
    expect(badExt.ok).toBe(false);
    const tooBig = validatePolicyPdfFile({ name: 'big.pdf', size: MAX_POLICY_PDF_BYTES + 1, type: 'application/pdf' });
    expect(tooBig.ok).toBe(false);
    const empty = validatePolicyPdfFile({ name: 'empty.pdf', size: 0, type: 'application/pdf' });
    expect(empty.ok).toBe(false);
  });
});

// ── 2. Server-side data-gateway hardening contracts ─────────────────────────

describe('data-gateway server hardening for Insurer & Operator actions', () => {
  const insurersSrc = readFileSync(
    join(__dirname, '../../supabase/functions/data-gateway/actions/insurers.ts'),
    'utf8',
  );
  const agentsSrc = readFileSync(
    join(__dirname, '../../supabase/functions/data-gateway/actions/agents.ts'),
    'utf8',
  );

  it('insurer_submit_decision_authed uses findInsurerAuthToken, rate limiting, and clamped notes', () => {
    const block = insurersSrc.slice(
      insurersSrc.indexOf("case 'insurer_submit_decision_authed'"),
      insurersSrc.indexOf("case 'insurer_list_b2b_submissions'"),
    );
    expect(block).toMatch(/findInsurerAuthToken/);
    expect(block).toMatch(/checkRateLimit/);
    // Alasan diperiksa dan dipotong di satu tempat untuk semua jalur keputusan.
    expect(block).toMatch(/readDecision\(params\.action, params\.notes\)/);
    expect(cleanReason('x'.repeat(5000))).toHaveLength(2000);
  });

  it('insurer_upload_policy uses findInsurerAuthToken, rate limiting, and clamped policyNumber', () => {
    const block = insurersSrc.slice(
      insurersSrc.indexOf("case 'insurer_upload_policy'"),
    );
    expect(block).toMatch(/findInsurerAuthToken/);
    expect(block).toMatch(/checkRateLimit/);
    expect(block).toMatch(/\.slice\(0,\s*100\)/);
  });

  it('admin_list_pending_agents clamps limit and admin_verify_agent is rate-limited', () => {
    const listBlock = agentsSrc.slice(
      agentsSrc.indexOf("case 'admin_list_pending_agents'"),
      agentsSrc.indexOf("case 'admin_get_agent_detail'"),
    );
    expect(listBlock).toMatch(/Math\.min\(.*500/);

    const verifyBlock = agentsSrc.slice(
      agentsSrc.indexOf("case 'admin_verify_agent'"),
      agentsSrc.indexOf("case 'admin_verify_agent'") + 2500,
    );
    expect(verifyBlock).toMatch(/checkRateLimit/);
  });
});

// ── 3. Client security & Admin-aligned theme contracts ──────────────────────

describe('Operator & Insurer client security and Admin theme alignment contracts', () => {
  const read = (rel: string) => readFileSync(join(__dirname, '../../', rel), 'utf8');

  it('Operator & Insurer views validate external URLs and neutralize CSV exports', () => {
    expect(read('components/operator/OperatorOrders.tsx')).toMatch(/safeExternalUrl/);
    expect(read('components/operator/OperatorContactLeads.tsx')).toMatch(/safeWhatsAppLink/);
    expect(read('components/operator/OperatorWithdrawals.tsx')).toMatch(/maskBankAccount/);

    // v2.87.0: keempat menu insurer memakai isi dan panel berkas yang sama.
    expect(read('components/insurer/meja/IsiAsuransi.tsx')).toMatch(/safeExternalUrl/);
    expect(read('components/insurer/meja/PanelAsuransi.tsx')).toMatch(/safeExternalUrl/);
    expect(read('components/insurer/meja/PanelAsuransi.tsx')).toMatch(/<PilihPdf/);
    expect(read('components/shared/meja/Isian.tsx')).toMatch(/validatePolicyPdfFile/);
    // Laporan pembayaran keluar lewat satu pintu yang menetralkan formula.
    expect(read('components/insurer/InsurerPayments.tsx')).toMatch(/PolicyReportExportMenu/);
    expect(read('services/policyReportExport.ts')).toMatch(/sanitizeCsvCell/);
  });

  it('Operator & Insurer portals align with Admin Dashboard theme tokens, AdminStyles, and smooth AnimatePresence', () => {
    const opPortal = read('components/operator/OperatorPortal.tsx');
    const insPortal = read('components/insurer/InsurerPortal.tsx');
    expect(opPortal).toMatch(/AdminStyles/);
    expect(opPortal).toMatch(/AnimatePresence/);
    expect(insPortal).toMatch(/portal-modernization\.css/);
    expect(insPortal).toMatch(/AdminStyles/);
    expect(insPortal).toMatch(/AnimatePresence/);

    // No legacy #0B1120 or #0F172A navy banners remaining in Operator/Insurer dashboards & profiles
    expect(read('components/insurer/InsurerDashboard.tsx')).not.toMatch(/#0F172A/);
    expect(read('components/insurer/meja/samar.ts')).toMatch(/INSURER_HIDE_AMOUNTS_KEY/);
    expect(read('components/operator/OperatorProfile.tsx')).not.toMatch(/#0B1120/);
    expect(read('components/insurer/InsurerProfile.tsx')).not.toMatch(/#0B1120/);
    expect(read('components/operator/OperatorDashboard.tsx')).toMatch(/--ds-admin-hero/);
  });
});

// ── 4. Behavioral tests for OperatorDashboard & InsurerDashboard ────────────

vi.mock('../operatorService', () => ({
  getQueueSummary: vi.fn().mockResolvedValue({
    pendingOrders: 4,
    pendingClaims: 2,
    pendingWithdrawals: 1,
    pendingAgents: 3,
    unreadNotifications: 5,
    paidPayments: 18,
    pendingPayments: 2,
  }),
  listPendingAgents: vi.fn().mockResolvedValue([]),
}));

vi.mock('../supabaseService', () => ({
  listContactLeads: vi.fn().mockResolvedValue([]),
}));

vi.mock('../insurerService', async (asli) => ({
  ...(await asli<typeof import('../insurerService')>()),
  listInsurerOrderDocuments: vi.fn().mockResolvedValue({ documents: [], policySignedUrl: null }),
  getInsurerDashboard: vi.fn().mockResolvedValue({
    insurer: { id: 'ins-1', name: 'Asuransi Nusantara', code: 'NUS' },
    kpi: { total: 10, pending: 3, approved: 4, request_info: 1, declined: 1, issued: 5 },
    orders: [
      {
        id: 'o-1',
        order_number: 'SP-2026-101',
        client_name: 'PT Maju Bersama',
        product_name: 'Mobil All Risk',
        status: 'SUBMITTED',
        total_premium: 7_500_000,
        insurer_decision: null,
        created_at: new Date().toISOString(),
      },
    ],
  }),
}));

import OperatorDashboard from '../../components/operator/OperatorDashboard';
import InsurerDashboard from '../../components/insurer/InsurerDashboard';
import { ToastProvider } from '../../components/ui/Toast';
import { susunBerkasAsuransi } from '../berkas';
import type { InsurerOrder } from '../insurerService';

describe('OperatorDashboard & InsurerDashboard interactive flows', () => {
  beforeEach(() => {
    sessionStorage.clear();
  });

  it('OperatorDashboard opens notification drawer via onOpenNotifications instead of navigating to home', async () => {
    const onNavigate = vi.fn();
    const onOpenNotifications = vi.fn();

    render(
      <OperatorDashboard
        operator={{ name: 'Dina Operator' }}
        lang={Language.ID}
        onNavigate={onNavigate}
        onOpenNotifications={onOpenNotifications}
        refreshTick={0}
      />,
    );

    const notifCard = await screen.findByRole('button', { name: /notifikasi belum dibaca|lihat semua/i });
    fireEvent.click(notifCard);
    expect(onOpenNotifications).toHaveBeenCalledTimes(1);
    expect(onNavigate).not.toHaveBeenCalledWith('home');
  });

  it('Beranda asuransi menyembunyikan nominal dan angkanya menyaring berkas', async () => {
    const order = {
      id: '00000000-0000-4000-8000-000000000101', order_number: 'SP-2026-101', client_name: 'PT Maju Bersama', product_name: 'Mobil All Risk',
      status: 'SUBMITTED', total_premium: 7_500_000, insurer_decision: null, created_at: new Date().toISOString(),
    } as unknown as InsurerOrder;
    render(
      <ToastProvider>
        <InsurerDashboard
          authToken="tok-test" nama="Asuransi Nusantara" orders={[order]} batches={[]}
          berkas={susunBerkasAsuransi({ orders: [order], tugas: [], batches: [], klaim: [] })}
          buka={null} onBuka={vi.fn()} memuat={false} menyegarkan={false} gagal={null} diperbarui={null} onUlang={vi.fn()}
        />
      </ToastProvider>,
    );

    fireEvent.click(await screen.findByRole('button', { name: /sembunyikan nominal/i }));
    expect(screen.getAllByText(/Rp •+/).length).toBeGreaterThan(0);
    expect(screen.queryByText(/7,5 juta|7\.500\.000/)).toBeNull();

    // Menekan angka memilih saringannya; menekannya lagi melepasnya.
    const angka = screen.getByRole('button', { name: /^Perlu keputusan/ });
    expect(angka.getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(angka);
    expect(angka.getAttribute('aria-pressed')).toBe('true');
  });
});

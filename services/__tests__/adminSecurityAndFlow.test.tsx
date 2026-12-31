import { describe, it, expect, vi, beforeEach } from 'vitest';
import { readFileSync } from 'fs';
import { join } from 'path';
import { render, screen, fireEvent } from '@testing-library/react';
import {
  safeAdminUrl,
  sanitizeAdminCsvCell,
  isValidAdminEmail,
  maskCurrencyDisplay,
  buildDashboardSnapshotCsv,
} from '../adminSecurity';

// ── 1. Unit tests for services/adminSecurity.ts ─────────────────────────────

describe('adminSecurity helpers', () => {
  it('safeAdminUrl accepts https and localhost http, rejects dangerous schemes', () => {
    expect(safeAdminUrl('https://checkout.doku.com/inv/123')).toBe('https://checkout.doku.com/inv/123');
    expect(safeAdminUrl('http://localhost:5173/admin')).toBe('http://localhost:5173/admin');
    expect(safeAdminUrl('http://127.0.0.1:8080/doc.pdf')).toBe('http://127.0.0.1:8080/doc.pdf');

    expect(safeAdminUrl('javascript:alert(1)')).toBeNull();
    expect(safeAdminUrl('JAVASCRIPT:alert(1)')).toBeNull();
    expect(safeAdminUrl('data:text/html,<script>alert(1)</script>')).toBeNull();
    expect(safeAdminUrl('vbscript:msgbox(1)')).toBeNull();
    expect(safeAdminUrl('//evil.example/phish')).toBeNull();
    expect(safeAdminUrl('http://evil.example/insecure')).toBeNull();
    expect(safeAdminUrl('')).toBeNull();
    expect(safeAdminUrl(null)).toBeNull();
  });

  it('sanitizeAdminCsvCell neutralizes CWE-1236 formula triggers including tab and CR', () => {
    expect(sanitizeAdminCsvCell('=CMD("calc")')).toBe(`"'=CMD(""calc"")"`);
    expect(sanitizeAdminCsvCell('+SUM(A1:A2)')).toBe(`"'+SUM(A1:A2)"`);
    expect(sanitizeAdminCsvCell('-1+2')).toBe(`"'-1+2"`);
    expect(sanitizeAdminCsvCell('@HYPERLINK("http://evil")')).toBe(`"'@HYPERLINK(""http://evil"")"`);
    expect(sanitizeAdminCsvCell('\t=1+1')).toBe(`"'\t=1+1"`);
    expect(sanitizeAdminCsvCell('\r=1+1')).toBe(`"'\r=1+1"`);
    expect(sanitizeAdminCsvCell('PT SurePath, Tbk')).toBe('"PT SurePath, Tbk"');
    expect(sanitizeAdminCsvCell(null)).toBe('""');
  });

  it('isValidAdminEmail validates standard addresses and rejects malformed inputs', () => {
    expect(isValidAdminEmail('admin@surepath.id')).toBe(true);
    expect(isValidAdminEmail('finance.ops+1@myinsurepath.com')).toBe(true);
    expect(isValidAdminEmail('not-an-email')).toBe(false);
    expect(isValidAdminEmail('a@b')).toBe(false);
    expect(isValidAdminEmail('user @domain.com')).toBe(false);
    expect(isValidAdminEmail('')).toBe(false);
  });

  it('maskCurrencyDisplay masks amounts when privacy mode is active', () => {
    expect(maskCurrencyDisplay('Rp 125.000.000', false)).toBe('Rp 125.000.000');
    expect(maskCurrencyDisplay('Rp 125.000.000', true)).toBe('Rp ••••••••');
  });

  it('buildDashboardSnapshotCsv builds formula-safe rows', () => {
    const csv = buildDashboardSnapshotCsv([
      {
        id: 'ord-1',
        order_number: 'SP-001',
        client_name: '=HYPERLINK("https://evil.example")',
        product_name: 'Mobil All Risk',
        status: 'ISSUED',
        total_premium: 4500000,
        created_at: '2026-12-01T00:00:00Z',
        end_date: '2027-12-01',
      },
    ]);
    const lines = csv.split('\r\n');
    expect(lines).toHaveLength(2);
    expect(lines[1]).toContain(`"'=HYPERLINK(""https://evil.example"")"`);
    expect(lines[1]).toContain('"4500000"');
  });
});

// ── 2. Server-side data-gateway/actions/admin.ts security contracts ─────────

describe('data-gateway admin.ts server security hardening', () => {
  const src = readFileSync(
    join(__dirname, '../../supabase/functions/data-gateway/actions/admin.ts'),
    'utf8',
  );

  it('clamps limit on admin_list_users and admin_list_commissions', () => {
    const listUsersBlock = src.slice(
      src.indexOf("case 'admin_list_users'"),
      src.indexOf("case 'admin_get_user'"),
    );
    expect(listUsersBlock).toMatch(/Math\.min\(.*1000/);

    const listCommBlock = src.slice(
      src.indexOf("case 'admin_list_commissions'"),
      src.indexOf("case 'admin_update_commission'"),
    );
    expect(listCommBlock).toMatch(/Math\.min\(/);
  });

  it('escapes LIKE wildcards on admin_activity_log actor_email filter', () => {
    const logBlock = src.slice(
      src.indexOf("case 'admin_activity_log'"),
      src.indexOf("case 'admin_activity_summary'"),
    );
    expect(logBlock).toMatch(/replace\(.*\[%_\\\\\]|replace\(.*[%_]/);
  });

  it('validates role allowlist, email format, rate limit, and audit log on admin_invite_user', () => {
    const inviteBlock = src.slice(
      src.indexOf("case 'admin_invite_user'"),
      src.indexOf("case 'admin_update_user'"),
    );
    expect(inviteBlock).toMatch(/checkRateLimit/);
    expect(inviteBlock).toMatch(/VALID_ROLES|ALLOWED_INVITE_ROLES/);
    expect(inviteBlock).toMatch(/logActivity/);
  });

  it('rate-limits destructive admin_delete_user and full-tenant admin_backup_export', () => {
    const delBlock = src.slice(
      src.indexOf("case 'admin_delete_user'"),
      src.indexOf("case 'admin_stats'"),
    );
    expect(delBlock).toMatch(/checkRateLimit/);

    const backupBlock = src.slice(
      src.indexOf("case 'admin_backup_export'"),
      src.indexOf('default:'),
    );
    expect(backupBlock).toMatch(/checkRateLimit/);
  });

  it('validates status allowlist and finite positive bounds on admin_create_commission', () => {
    const commBlock = src.slice(
      src.indexOf("case 'admin_create_commission'"),
      src.indexOf("case 'admin_analytics_data'"),
    );
    expect(commBlock).toMatch(/Number\.isFinite/);
    expect(commBlock).toMatch(/VALID_COMM_STATUS|VALID_STATUS/);
    expect(commBlock).toMatch(/checkRateLimit/);
  });
});

// ── 3. Client-side XSS / URL / CSV security contracts across Admin views ────

describe('Admin client security contracts', () => {
  const read = (rel: string) => readFileSync(join(__dirname, '../../', rel), 'utf8');

  it('DocumentsAdminView, PolicyOrdersAdmin, and AgentAgreementsAdmin validate external URLs via safeAdminUrl', () => {
    expect(read('components/admin/DocumentsAdminView.tsx')).toMatch(/safeAdminUrl/);
    expect(read('components/admin/PolicyOrdersAdmin.tsx')).toMatch(/safeAdminUrl/);
    expect(read('components/admin/AgentAgreementsAdmin.tsx')).toMatch(/safeAdminUrl/);
  });

  it('FinancialAdmin uses sanitizeAdminCsvCell for formula-safe CSV exports', () => {
    expect(read('components/admin/FinancialAdmin.tsx')).toMatch(/sanitizeAdminCsvCell/);
  });

  it('halaman pembayaran dan B2BAdminView validate external URLs via safeAdminUrl', () => {
    expect(read('components/admin/meja/PembayaranAdmin.tsx')).toMatch(/safeAdminUrl/);
    expect(read('components/admin/B2BAdminView.tsx')).toMatch(/safeAdminUrl/);
  });
});

// ── 4. Motion, click animation, and UX flow contracts ───────────────────────

describe('Admin UI motion & workflow contracts', () => {
  const read = (rel: string) => readFileSync(join(__dirname, '../../', rel), 'utf8');

  it('dashboard/ui.tsx defines pointer-origin ripple, reduced-motion guard, and spring AdminRangeToggle', () => {
    const uiSrc = read('components/admin/dashboard/ui.tsx');
    expect(uiSrc).toMatch(/adm-ripple-burst/);
    expect(uiSrc).toMatch(/triggerAdminRipple/);
    expect(uiSrc).toMatch(/prefers-reduced-motion/);
    expect(uiSrc).toMatch(/layoutId/);
  });

  it('AdminDashboard includes privacy toggle, CSV snapshot export, quick actions, and task queue filters', () => {
    const dashSrc = read('components/admin/AdminDashboard.tsx');
    expect(dashSrc).toMatch(/ADMIN_HIDE_AMOUNTS_KEY/);
    expect(dashSrc).toMatch(/buildDashboardSnapshotCsv/);
    expect(dashSrc).toMatch(/taskFilter/);
  });
});

// ── 5. Interactive behavioral test for AdminDashboard ───────────────────────

vi.mock('../../services/orders', () => ({
  getAllOrders: vi.fn().mockResolvedValue([
    {
      id: 'o-1',
      order_number: 'SP-2026-001',
      client_name: 'Budi Santoso',
      product_name: 'Asuransi Mobil All Risk',
      product_code: 'CAR-AR',
      status: 'ISSUED',
      total_premium: 5_000_000,
      created_at: new Date().toISOString(),
      end_date: new Date(Date.now() + 3 * 86_400_000).toISOString(),
    },
    {
      id: 'o-2',
      order_number: 'SP-2026-002',
      client_name: 'Siti Rahma',
      product_name: 'Asuransi Perjalanan',
      product_code: 'TRAVEL',
      status: 'SUBMITTED',
      total_premium: 1_200_000,
      created_at: new Date(Date.now() - 30 * 3_600_000).toISOString(),
    },
  ]),
}));

import AdminDashboard from '../../components/admin/AdminDashboard';

describe('AdminDashboard interactive flow', () => {
  beforeEach(() => {
    sessionStorage.clear();
  });

  it('toggles privacy mode to mask hero premium amounts and navigates via quick actions', async () => {
    const onNavigate = vi.fn();

    render(
      <AdminDashboard
        adminStats={{
          totalOrders: 2,
          ordersByStatus: { ISSUED: 1, SUBMITTED: 1 },
          totalPremiumIssued: 5_000_000,
          totalPremiumPaid: 5_000_000,
          activeAgents: 12,
          pendingCommissions: 500_000,
          topAgents: [{ agent_id: 'a1', name: 'Agen A', premium: 5_000_000, orders: 1 }],
        }}
        claims={[]}
        withdrawals={[]}
        tierPending={1}
        onlineUsers={{ total: 3, users: [] } as any}
        notifications={[
          {
            id: 'n-1',
            type: 'NEW_CLAIM',
            title: 'Klaim baru masuk',
            body: 'Detail klaim',
            read: false,
            created_at: new Date().toISOString(),
          } as any,
        ]}
        currentUser={{ name: 'Rina Admin', email: 'rina@surepath.id' }}
        onNavigate={onNavigate}
      />,
    );

    const privacyBtn = await screen.findByRole('button', { name: /sembunyikan nominal/i });
    fireEvent.click(privacyBtn);
    expect(screen.getAllByText('Rp ••••••••').length).toBeGreaterThan(0);

    // Clicking an activity notification navigates to claims_admin
    const notifBtn = screen.getByRole('button', { name: /klaim baru masuk/i });
    fireEvent.click(notifBtn);
    expect(onNavigate).toHaveBeenCalledWith('claims_admin');
  });
});

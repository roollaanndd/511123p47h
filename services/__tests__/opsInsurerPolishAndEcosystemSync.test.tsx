// Regression & integration tests for Operator & Insurer AVG Polished White UI
// and Cross-Portal Ecosystem Sync (Operator ↔ Admin ↔ Insurer ↔ B2B ↔ WA CRM).
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { readFileSync } from 'fs';
import { join } from 'path';
import { Language } from '../../types';

const ROOT = join(__dirname, '..', '..');
const read = (rel: string) => readFileSync(join(ROOT, rel), 'utf8');

// ── Mock UI toast / confirm / supabase / services for component tests ───────
const mockToast = {
  success: vi.fn(),
  error: vi.fn(),
  info: vi.fn(),
  warning: vi.fn(),
};
const mockConfirm = vi.fn().mockResolvedValue(true);

vi.mock('../../components/ui', async () => {
  const actual = await vi.importActual<any>('../../components/ui');
  return {
    ...actual,
    useToast: () => mockToast,
    useConfirmDialog: () => mockConfirm,
  };
});

vi.mock('../../services/supabaseService', () => ({
  listContactLeads: vi.fn().mockResolvedValue([]),
  supabase: {
    channel: vi.fn().mockReturnValue({
      on: vi.fn().mockReturnThis(),
      subscribe: vi.fn().mockReturnThis(),
    }),
    removeChannel: vi.fn(),
  },
}));

const mockGetQueueSummary = vi.fn();
const mockListPendingAgents = vi.fn();
const mockListOrders = vi.fn();
const mockListOperatorB2BBatches = vi.fn();
const mockAssignB2BBatchInsurer = vi.fn();
const mockListActiveInsurersForOperator = vi.fn();
const mockListNotifications = vi.fn();
const mockMarkNotificationRead = vi.fn();
const mockMarkAllNotificationsRead = vi.fn();

vi.mock('../../services/operatorService', () => ({
  getQueueSummary: (...args: any[]) => mockGetQueueSummary(...args),
  listPendingAgents: (...args: any[]) => mockListPendingAgents(...args),
  listOrders: (...args: any[]) => mockListOrders(...args),
  updateOrderStatus: vi.fn(),
  sendInsurerReviewLink: vi.fn(),
  listOperatorB2BBatches: (...args: any[]) => mockListOperatorB2BBatches(...args),
  assignB2BBatchInsurer: (...args: any[]) => mockAssignB2BBatchInsurer(...args),
  listActiveInsurersForOperator: (...args: any[]) => mockListActiveInsurersForOperator(...args),
  listNotifications: (...args: any[]) => mockListNotifications(...args),
  markNotificationRead: (...args: any[]) => mockMarkNotificationRead(...args),
  markAllNotificationsRead: (...args: any[]) => mockMarkAllNotificationsRead(...args),
}));

const mockGetInsurerDashboard = vi.fn();
vi.mock('../../services/insurerService', () => ({
  getInsurerDashboard: (...args: any[]) => mockGetInsurerDashboard(...args),
}));

import OperatorDashboard from '../../components/operator/OperatorDashboard';
import OperatorOrders from '../../components/operator/OperatorOrders';
import OperatorNotifications from '../../components/operator/OperatorNotifications';
import InsurerDashboard from '../../components/insurer/InsurerDashboard';

describe('Cross-Portal Ecosystem Sync — Gateway & Security Contracts', () => {
  it('orders.ts dispatches INSURER_FOLLOWUP WA and includes B2B counts in admin_queue_summary', () => {
    const src = read('supabase/functions/data-gateway/actions/orders.ts');
    const reviewLinkSlice = src.slice(src.indexOf("case 'admin_send_insurer_review_link'"), src.indexOf("case 'admin_update_order'"));
    expect(reviewLinkSlice).toContain('dispatchAutomatedWhatsApp');
    expect(reviewLinkSlice).toContain("event_type: 'INSURER_FOLLOWUP'");

    const summarySlice = src.slice(src.indexOf("case 'admin_queue_summary'"), src.indexOf("case 'admin_list_orders'"));
    expect(summarySlice).toContain("from('sp_b2b_batches')");
    expect(summarySlice).toContain("from('sp_b2b_submissions')");
    expect(summarySlice).toContain('pendingB2BBatches');
    expect(summarySlice).toContain('pendingB2BSubmissions');
  });

  it('insurers.ts returns live b2b counts, dispatches automated WA, and uses hash-first token auth', () => {
    const src = read('supabase/functions/data-gateway/actions/insurers.ts');

    const dashSlice = src.slice(src.indexOf("case 'get_insurer_dashboard'"), src.indexOf("case 'insurer_logout'"));
    expect(dashSlice).toContain("from('sp_b2b_batches')");
    expect(dashSlice).toContain("from('sp_b2b_submission_insurers')");
    expect(dashSlice).toContain('pendingBatches');
    expect(dashSlice).toContain('pendingSubmissions');

    const paySlice = src.slice(src.indexOf("case 'insurer_list_payments'"), src.indexOf("case 'insurer_list_order_documents'"));
    expect(paySlice).toContain('findInsurerAuthToken(db, token)');
    expect(paySlice).not.toContain(".eq('token', token)");

    const docSlice = src.slice(src.indexOf("case 'insurer_list_order_documents'"), src.indexOf("case 'insurer_upload_policy'"));
    expect(docSlice).toContain('findInsurerAuthToken(db, token)');
    expect(docSlice).not.toContain(".eq('token', token)");

    const uploadSlice = src.slice(src.indexOf("case 'insurer_upload_policy'"));
    expect(uploadSlice).toContain('dispatchAutomatedWhatsApp');
    expect(uploadSlice).toContain("event_type: 'POLICY_ISSUED'");

    const b2bQuoteSlice = src.slice(src.indexOf("case 'insurer_submit_b2b_quote'"), src.indexOf("case 'insurer_list_payments'"));
    expect(b2bQuoteSlice).toContain("event_type: 'B2B_QUOTE_READY'");
  });

  it('b2bBulk.ts uses hash-first insurer token auth and syncs WA & admin notifications', () => {
    const src = read('supabase/functions/data-gateway/actions/b2bBulk.ts');

    const assignSlice = src.slice(src.indexOf("case 'admin_b2b_bulk_assign_insurer'"), src.indexOf("case 'insurer_list_bulk_batches'"));
    expect(assignSlice).toContain("type: 'B2B_INSURER_ASSIGNED'");
    expect(assignSlice).toContain("event_type: 'INSURER_FOLLOWUP'");

    const insurerBulkSlice = src.slice(
      src.indexOf("case 'insurer_list_bulk_batches'"),
      src.indexOf("case 'admin_b2b_bulk_list_batches'"),
    );
    expect(insurerBulkSlice).not.toContain(".eq('token', token)");
    expect((insurerBulkSlice.match(/findInsurerAuthToken\(db, token\)/g) ?? []).length).toBeGreaterThanOrEqual(3);
    expect(insurerBulkSlice).toContain("event_type: 'POLICY_ISSUED'");
  });
});

describe('AVG Polished White Skin & Realtime Subscriptions', () => {
  it('portal-modernization.css provides Polished White canvas + hero tokens with dark twins', () => {
    const css = read('src/styles/portal-modernization.css');
    expect(css).toContain(':root:not(.dark) .sp-modern-app.sp-operator-premium');
    expect(css).toContain(':root:not(.dark) .sp-modern-app.sp-insurer-premium');
    expect(css).toContain('--ds-bg: #F7F9FB');
    expect(css).toContain('--ds-admin-hero: linear-gradient(180deg, #FFFFFF 0%, #F9FCFA 100%)');
    expect(css).toContain('.dark .sp-modern-app.sp-insurer-premium');
  });

  it('OperatorPortal subscribes realtime to B2B tables; InsurerPortal polls the gateway', () => {
    const opPortal = read('components/operator/OperatorPortal.tsx');
    expect(opPortal).toContain("table: 'sp_b2b_batches'");
    expect(opPortal).toContain("table: 'sp_b2b_submissions'");
    expect(opPortal).toContain('initialFilter={ordersFilter}');

    // v2.27.2: insurer has no Supabase session and sp_* tables deny direct
    // access, so realtime never delivered. The portal polls the gateway.
    const insPortal = read('components/insurer/InsurerPortal.tsx');
    expect(insPortal).not.toContain('postgres_changes');
    expect(insPortal).toContain('getInsurerDashboard(authToken)');
    expect(insPortal).toContain('pendingSubmissions');
    expect(insPortal).toContain("visibilitychange");
  });
});

describe('Operator & Insurer Cross-Portal UI Interactions', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('OperatorDashboard shows B2B queue counts and navigates to orders:b2b on click', async () => {
    mockGetQueueSummary.mockResolvedValue({
      pendingOrders: 2,
      pendingClaims: 1,
      pendingWithdrawals: 0,
      pendingAgents: 1,
      unreadNotifications: 4,
      paidPayments: 12,
      pendingPayments: 2,
      pendingB2BBatches: 3,
      pendingB2BSubmissions: 2,
    });
    mockListPendingAgents.mockResolvedValue([]);

    const onNavigate = vi.fn();
    render(
      <OperatorDashboard
        operator={{ name: 'Rina Operator' }}
        lang={Language.ID}
        onNavigate={onNavigate}
        onOpenNotifications={vi.fn()}
        refreshTick={0}
      />,
    );

    const b2bCard = await screen.findByText(/3 batch massal · 2 pengajuan korporat/i);
    fireEvent.click(b2bCard);
    expect(onNavigate).toHaveBeenCalledWith('orders:b2b');
  });

  it('OperatorOrders in Batch B2B mode assigns an insurer to a B2B batch in 1 click', async () => {
    mockListOperatorB2BBatches.mockResolvedValue([
      {
        id: 'batch-1',
        batch_number: 'B2B-2026-009',
        company_name: 'PT Logistik Nusantara',
        product_type: 'FLEET',
        item_count: 25,
        total_premium: 75000000,
        status: 'PAID',
        insurer_id: null,
        insurer_name: null,
        master_policy_number: null,
        created_at: new Date().toISOString(),
        updated_at: null,
      },
    ]);
    mockListActiveInsurersForOperator.mockResolvedValue([
      { id: 'ins-1', name: 'Asuransi Sinar Mas' },
      { id: 'ins-2', name: 'Zurich Indonesia' },
    ]);
    mockAssignB2BBatchInsurer.mockResolvedValue({
      id: 'batch-1',
      insurer_id: 'ins-2',
      insurer_name: 'Zurich Indonesia',
    });

    render(
      <OperatorOrders
        operator={{ name: 'Rina Operator' }}
        lang={Language.ID}
        refreshTick={0}
        initialFilter="b2b"
      />,
    );

    expect(await screen.findByText('PT Logistik Nusantara')).toBeTruthy();
    const select = screen.getByLabelText(/pilih insurer untuk b2b-2026-009/i);
    fireEvent.change(select, { target: { value: 'ins-2' } });
    fireEvent.click(screen.getByRole('button', { name: /tugaskan insurer/i }));

    await waitFor(() => {
      expect(mockAssignB2BBatchInsurer).toHaveBeenCalledWith('batch-1', 'ins-2');
    });
  });

  it('OperatorNotifications routes B2B notifications to orders:b2b and Insurer notifications to orders', async () => {
    mockListNotifications.mockResolvedValue([
      {
        id: 'n-b2b',
        type: 'B2B_BULK_PAID',
        title: 'Batch B2B Lunas',
        body: 'PT Logistik Nusantara melunasi batch',
        order_id: null,
        read: false,
        metadata: null,
        created_at: new Date().toISOString(),
      },
      {
        id: 'n-ins',
        type: 'INSURER_APPROVED',
        title: 'Insurer menyetujui pengajuan',
        body: 'SP-2026-011 disetujui',
        order_id: 'ord-1',
        read: false,
        metadata: null,
        created_at: new Date().toISOString(),
      },
    ]);
    mockMarkNotificationRead.mockResolvedValue(undefined);

    const onNavigate = vi.fn();
    const onClose = vi.fn();
    render(
      <OperatorNotifications
        lang={Language.ID}
        onClose={onClose}
        onNavigate={onNavigate}
      />,
    );

    const b2bNotif = await screen.findByText('Batch B2B Lunas');
    fireEvent.click(b2bNotif);
    await waitFor(() => {
      expect(onNavigate).toHaveBeenCalledWith('orders:b2b');
    });

    const insNotif = screen.getByText('Insurer menyetujui pengajuan');
    fireEvent.click(insNotif);
    await waitFor(() => {
      expect(onNavigate).toHaveBeenCalledWith('orders');
    });
  });

  it('InsurerDashboard renders live B2B pending counts and deep-links to bulk & corporate views', async () => {
    mockGetInsurerDashboard.mockResolvedValue({
      insurer: { id: 'ins-1', name: 'Asuransi Sinar Mas' },
      orders: [
        {
          id: 'o-1',
          order_number: 'SP-001',
          client_name: 'Budi Santoso',
          client_phone: '08123456789',
          product_name: 'Komprehensif',
          product_code: 'COMP',
          coverage_type: 'Comprehensive',
          sum_insured: 300000000,
          total_premium: 4500000,
          net_premium: 4200000,
          status: 'SUBMITTED',
          insurer_decision: null,
          policy_number: null,
          policy_document_url: null,
          vehicle_image_url: null,
          vehicle_details: null,
          created_at: new Date().toISOString(),
          reviewed_at: null,
          issued_at: null,
        },
      ],
      kpi: { total: 4, pending: 1, approved: 1, request_info: 0, declined: 0, issued: 2 },
      b2b: { pendingBatches: 2, pendingSubmissions: 3 },
    });

    const onNavigate = vi.fn();
    render(
      <InsurerDashboard
        authToken="test-token"
        lang={Language.ID}
        onNavigate={onNavigate}
        refreshTick={0}
      />,
    );

    const bulkBridge = await screen.findByText(/2 batch paid menunggu unggahan polis induk/i);
    fireEvent.click(bulkBridge);
    expect(onNavigate).toHaveBeenCalledWith('orders:bulk');

    const corpBridge = screen.getByText(/3 pengajuan risiko b2b menunggu quote/i);
    fireEvent.click(corpBridge);
    expect(onNavigate).toHaveBeenCalledWith('orders:corporate');
  });
});

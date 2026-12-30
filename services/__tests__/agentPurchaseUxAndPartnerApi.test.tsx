import { describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { Language } from '../../types';

vi.mock('../supabaseService', () => ({
  saveQuote: vi.fn().mockResolvedValue({ id: 'q-1' }),
  getMyTierProgress: vi.fn().mockResolvedValue({ currentTier: { code: 'ELITE' } }),
  addClient: vi.fn().mockResolvedValue({ id: 'c-new', name: 'Sari', phone: '081299998888' }),
  listActiveInsurers: vi.fn().mockResolvedValue([
    { id: 'ins-1', code: 'ACX', name: 'Asuransi Prima', logo_url: 'https://example.com/prima.png' },
  ]),
  getActiveInsurerIdsForProduct: vi.fn().mockResolvedValue(['ins-1']),
  listPurchasableInsurerProducts: vi.fn().mockResolvedValue([{
    id: 'prod-1',
    insurer_id: 'ins-1',
    insurer_code: 'ACX',
    insurer_name: 'Asuransi Prima',
    product_type: 'CAR',
    vehicle_coverage: 'COMPREHENSIVE',
    base_commission_rate: 0.15,
    max_discount_rate: 0.1,
    coin_rate: 0.05,
    policy_cost: 50000,
    stamp_duty: 10000,
    uw_rules: null,
  }]),
  getAvailableInsurerProducts: vi.fn().mockResolvedValue({
    products: [{
      id: 'prod-1',
      insurer_id: 'ins-1',
      insurer_code: 'ACX',
      insurer_name: 'Asuransi Prima',
      insurer_logo_url: 'https://example.com/prima.png',
      product_type: 'CAR',
      vehicle_coverage: 'COMPREHENSIVE',
      base_commission_rate: 0.15,
      max_discount_rate: 0.1,
      coin_rate: 0.05,
      policy_cost: 50000,
      stamp_duty: 10000,
    }],
    excludedByAgeCount: 0,
  }),
  getActiveOjkRateSet: vi.fn().mockResolvedValue(null),
  getMyOrders: vi.fn().mockResolvedValue([]),
  getProductConfig: vi.fn().mockResolvedValue(null),
  createPolicyOrder: vi.fn().mockResolvedValue({ id: 'ord-1', order_number: 'ORD-001' }),
  addNotification: vi.fn().mockResolvedValue(null),
}));

vi.mock('../quotationService', () => ({
  publishAndDownloadQuotation: vi.fn().mockResolvedValue(undefined),
}));

vi.mock('../pathyVision', () => ({
  pathyAnalyzeVehiclePhotos: vi.fn().mockResolvedValue({ success: true, score: 92, auditVerdict: 'CLEAN' }),
}));

vi.mock('../geminiService', () => ({
  validateVehiclePhoto: vi.fn().mockResolvedValue({ valid: true }),
}));

vi.mock('../../components/ui', () => ({
  useToast: () => ({ success: vi.fn(), error: vi.fn(), info: vi.fn() }),
}));

import VehicleUnderwritingWizard from '../../components/agent/VehicleUnderwritingWizard';
import AgentQuoteBuilder from '../../components/agent/AgentQuoteBuilder';

const ROOT = process.cwd();
const read = (rel: string) => readFileSync(join(ROOT, rel), 'utf8');

describe('Agent Purchase Flow UX — 5-Step Vehicle-First & Unified Customer Input', () => {
  it('VehicleUnderwritingWizard starts directly on Step 1/5 (Vehicle & Premium), never forcing old/new client split first', () => {
    render(
      <VehicleUnderwritingWizard
        agentId="ag-1"
        agent={{ name: 'Mitra Test' }}
        clients={[{ id: 'c-1', agent_id: 'ag-1', name: 'Budi Santoso', phone: '08123456789' } as any]}
        lang={Language.ID}
        onBack={vi.fn()}
      />,
    );

    expect(screen.getByText(/Langkah 1\/5/i)).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Jual polis mobil' })).toBeTruthy();
    // v2.76.0: jual polis dibuka dengan kartu Foto STNK; formulir satu ketukan di bawahnya.
    expect(screen.getByRole('button', { name: 'Buka kamera untuk memotret STNK' })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Mobil \(Roda 4\)/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Motor \(Roda 2\)/i })).toBeTruthy();
    // Old/new customer split must be completely gone
    expect(screen.queryByText(/Daftar Klien/i)).toBeNull();
    expect(screen.queryByText(/\+ Klien Baru/i)).toBeNull();
  });

  it('VehicleUnderwritingWizard enforces 5-step vehicle-first architecture with 1-tap auto-advance, shimmer skeletons, and tactile motion', () => {
    const src = read('components/agent/VehicleUnderwritingWizard.tsx');
    expect(src).toContain("const visibleSteps = ['Kendaraan', 'Asuransi', 'Foto', 'Nasabah', 'Kirim'];");
    expect(src).toContain('FlowCardSkeleton');
    expect(src).toContain('handleSelectInsurer');
    expect(src).toContain('whileTap=');
    expect(src).not.toContain('useManualClient');
    expect(src).not.toContain('Daftar Klien (');
    // Langkah Bayar: SPPA dikirim ke nasabah untuk disetujui sebelum tagihan dibuat.
    expect(src).toContain('<SppaHandoffPanel');
  });

  it('AgentQuoteBuilder auto-advances on 1-tap insurer card click and uses unified customer input without 3-tab split', async () => {
    render(
      <AgentQuoteBuilder
        agentId="ag-1"
        clients={[{ id: 'c-1', agent_id: 'ag-1', name: 'Budi Santoso', phone: '08123456789' } as any]}
        lang={Language.ID}
        onBack={vi.fn()}
        initialIntent="quote"
      />,
    );

    // Step 1: pick Car
    fireEvent.click(screen.getByRole('button', { name: /Kendaraan Roda 4/i }));

    // Step 2: insurer card appears, 1-tap selects & auto-advances straight to Vehicle inputs
    const insurerBtn = await screen.findByRole('button', { name: /Asuransi Prima/i });
    fireEvent.click(insurerBtn);

    await waitFor(() => {
      expect(screen.getByText(/Data Kendaraan & Harga/i)).toBeTruthy();
    }, { timeout: 1500 });

    const src = read('components/agent/AgentQuoteBuilder.tsx');
    expect(src).toContain('FlowCardSkeleton');
    expect(src).toContain('handleSelectInsurerQuickQuote');
    expect(src).not.toContain("type ClientMode = 'select' | 'new' | 'onetime'");
    expect(src).not.toContain("setClientMode('onetime')");
  });
});

describe('SurePath Insurer Partner API & Operations Orchestrator Phase 1', () => {
  it('insurer-partner-api enforces SHA-256 Bearer key auth, strict insurer_id tenant isolation, anti-SSRF, OpenAPI 3.1, and rate limiting', () => {
    const api = read('supabase/functions/insurer-partner-api/index.ts');
    expect(api).toContain('sp_ins_live_');
    expect(api).toContain('partner_key_hash');
    expect(api).toContain(".eq('insurer_id', insurerId)");
    expect(api).toContain("openapi: '3.1.0'");
    expect(api).toContain('checkRateLimit');
    expect(api).toContain('isSafeHttpsDocUrl');
    expect(api).toContain('dispatchAutomatedWhatsApp');

    const config = read('supabase/config.toml');
    expect(config).toContain('[functions.insurer-partner-api]');
    const guard = read('scripts/check-edge-functions.mjs');
    expect(guard).toContain("'insurer-partner-api'");
  });

  it('data-gateway admin_rotate_insurer_partner_key requires core admin RBAC and admin_get_insurer_api_config never returns secrets or hashes', () => {
    const insurers = read('supabase/functions/data-gateway/actions/insurers.ts');
    const getIdx = insurers.indexOf("case 'admin_get_insurer_api_config':");
    const rotateIdx = insurers.indexOf("case 'admin_rotate_insurer_partner_key':");
    expect(getIdx).toBeGreaterThan(-1);
    expect(rotateIdx).toBeGreaterThan(getIdx);
    const getBlock = insurers.slice(getIdx, rotateIdx);
    expect(getBlock).toContain('partner_key_prefix');
    expect(getBlock).not.toContain('partner_key_hash');
    expect(getBlock).not.toContain('webhook_secret');
    expect(insurers).toContain('partner_key_hash');
    expect(insurers).toMatch(/admin_rotate_insurer_partner_key[\s\S]*?caller\.isCoreAdmin/);

    const ui = read('components/admin/InsurerApiConfig.tsx');
    expect(ui).toContain('admin_rotate_insurer_partner_key');
    expect(ui).toContain('insurer-partner-api');
    expect(ui).toContain('openapi.json');
  });

  it('insurer-reminder-cron dispatches automated WhatsApp SLA follow-ups to insurer PICs and customers', () => {
    const cron = read('supabase/functions/insurer-reminder-cron/index.ts');
    expect(cron).toContain('dispatchAutomatedWhatsApp');
    // Alamat dan nomor asuransi dibaca di satu tempat untuk semua kabar order.
    expect(cron).toContain('insurerContact(db, id)');
    const parties = read('supabase/functions/_shared/orderParties.ts');
    expect(parties).toContain('contact_whatsapp');
    expect(parties).toContain('pic_phone');
    expect(cron).toContain("event_type: 'INSURER_FOLLOWUP'");
    expect(cron).toContain('wa_followups_sent');
  });
});

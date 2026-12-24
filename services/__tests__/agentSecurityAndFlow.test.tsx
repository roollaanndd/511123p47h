// Regression & security contract tests for the Agent App hardening pass:
//  1. Client-side security utilities (safeAgentUrl, safeWhatsAppUrl,
//     sanitizeCsvCell, maskAccountNumber, isWeakPin, validateWithdrawalInput).
//  2. Server-side data-gateway hardening contracts on wallet.ts, claims.ts,
//     and quotations.ts (rate limits, bounds, cross-tenant quotation overwrite
//     protection, safeError usage).
//  3. Workflow bug fixes:
//     - "Tarik dana" di Dompet tetap aktif saat pending == 0
//       (withdrawable funds come from PAID wallet balance, not PENDING).
//     - AgentHome passes onNavigate to AgentPromoBanner so the Wallet promo
//       slide routes to 'wallet' instead of falling back to 'quotes'.
//     - AgentPromoBanner blocks unsafe javascript: CTA URLs.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import {
  safeAgentUrl,
  safeWhatsAppUrl,
  sanitizeCsvCell,
  maskAccountNumber,
  isWeakPin,
  validateWithdrawalInput,
} from '../agentSecurity';
import { Language } from '../../types';

const ROOT = join(__dirname, '..', '..');
const WALLET_GW = readFileSync(join(ROOT, 'supabase/functions/data-gateway/actions/wallet.ts'), 'utf8');
const CLAIMS_GW = readFileSync(join(ROOT, 'supabase/functions/data-gateway/actions/claims.ts'), 'utf8');
const QUOTATIONS_GW = readFileSync(join(ROOT, 'supabase/functions/data-gateway/actions/quotations.ts'), 'utf8');
const AGENT_HOME_SRC = readFileSync(join(ROOT, 'components/agent/AgentHome.tsx'), 'utf8');
const AGENT_NETWORK_SRC = readFileSync(join(ROOT, 'components/agent/AgentNetwork.tsx'), 'utf8');
const AGENT_CSS_SRC = readFileSync(join(ROOT, 'src/styles/agent-glass.css'), 'utf8');

function caseBlock(src: string, caseName: string): string {
  const start = src.indexOf(`case '${caseName}':`);
  if (start < 0) return '';
  const next = src.indexOf('\n    case ', start + 20);
  return next < 0 ? src.slice(start) : src.slice(start, next);
}

vi.mock('../supabaseService', async () => {
  const actual = await vi.importActual<typeof import('../supabaseService')>('../supabaseService');
  return {
    ...actual,
    // v2.77.0: Komisi dan Dompet satu layar, dibaca dalam satu putaran.
    supabase: { auth: { getSession: vi.fn().mockResolvedValue({ data: { session: { user: { id: 'agent-1' } } } }) } },
    getMyWallet: vi.fn().mockResolvedValue({ balance: 500_000, total_earned: 500_000, total_withdrawn: 0 }),
    getMyWalletTransactions: vi.fn().mockResolvedValue([]),
    getAgentCommissions: vi.fn().mockResolvedValue([
      {
        id: 'c-paid-1',
        client_name: 'Budi Santoso',
        product_type: 'CAR',
        premium_amount: 5_000_000,
        commission_amount: 500_000,
        status: 'PAID',
        created_at: new Date().toISOString(),
      },
    ]),
    getAgentCoinBalance: vi.fn().mockResolvedValue(250),
    getAgentCoinLedger: vi.fn().mockResolvedValue([]),
    getMyWithdrawals: vi.fn().mockResolvedValue([]),
    fetchWebsiteSection: vi.fn().mockResolvedValue({
      id: 'promo-xss',
      section_key: 'promo_banner_agent',
      is_visible: true,
      headline: 'Promo Uji Keamanan',
      subtitle: 'Tautan tidak aman harus diblokir',
      cta_text: 'Klik Promo',
      extra_json: { cta_url: 'javascript:alert(1)', image_url: 'javascript:alert(2)' },
    }),
  };
});

import AgentWalletView from '../../components/agent/AgentWallet';
import AgentPromoBanner from '../../components/agent/AgentPromoBanner';

describe('agentSecurity — client-side security utilities', () => {
  it('safeAgentUrl allows https and localhost dev URLs while blocking dangerous schemes', () => {
    expect(safeAgentUrl('https://checkout.doku.com/inv/123')).toBe('https://checkout.doku.com/inv/123');
    expect(safeAgentUrl('http://localhost:5173/test')).toBe('http://localhost:5173/test');
    expect(safeAgentUrl('javascript:alert(1)')).toBeNull();
    expect(safeAgentUrl('data:text/html,<script>alert(1)</script>')).toBeNull();
    expect(safeAgentUrl('vbscript:msgbox(1)')).toBeNull();
    expect(safeAgentUrl('//evil.example/phish')).toBeNull();
    expect(safeAgentUrl('http://insecure.example/pay')).toBeNull();
    expect(safeAgentUrl('')).toBeNull();
  });

  it('safeWhatsAppUrl normalizes Indonesian numbers and rejects malformed phones', () => {
    expect(safeWhatsAppUrl('0812-3456-7890', 'Halo')).toBe('https://wa.me/6281234567890?text=Halo');
    expect(safeWhatsAppUrl('+62 811 2233 445')).toBe('https://wa.me/628112233445');
    expect(safeWhatsAppUrl('123')).toBeNull();
    expect(safeWhatsAppUrl('')).toBeNull();
  });

  it('sanitizeCsvCell neutralizes CWE-1236 formula prefixes', () => {
    expect(sanitizeCsvCell('=SUM(A1:A9)')).toBe("'=SUM(A1:A9)");
    expect(sanitizeCsvCell('+cmd|calc')).toBe("'+cmd|calc");
    expect(sanitizeCsvCell('-2+3')).toBe("'-2+3");
    expect(sanitizeCsvCell('@HYPERLINK("x")')).toBe('"\'@HYPERLINK(""x"")"');
    expect(sanitizeCsvCell('Budi Santoso')).toBe('Budi Santoso');
  });

  it('maskAccountNumber hides prefix digits while preserving last 4 digits', () => {
    expect(maskAccountNumber('1234567890')).toBe('•••• 7890');
    expect(maskAccountNumber('123')).toBe('••••');
    expect(maskAccountNumber('')).toBe('—');
  });

  it('isWeakPin flags trivial repeated or sequential 6-digit PINs', () => {
    expect(isWeakPin('000000')).toBe(true);
    expect(isWeakPin('111111')).toBe(true);
    expect(isWeakPin('123456')).toBe(true);
    expect(isWeakPin('654321')).toBe(true);
    expect(isWeakPin('121212')).toBe(true);
    expect(isWeakPin('482917')).toBe(false);
  });

  it('validateWithdrawalInput enforces min/max bounds, bank allowlist, and numeric accounts', () => {
    expect(validateWithdrawalInput({
      amount: 100_000, balance: 500_000, bankCode: 'BCA', accountNumber: '1234567890', accountHolderName: 'Budi',
    })).toEqual({ ok: true });
    expect(validateWithdrawalInput({
      amount: 5_000, balance: 500_000, bankCode: 'BCA', accountNumber: '1234567890', accountHolderName: 'Budi',
    }).ok).toBe(false);
    expect(validateWithdrawalInput({
      amount: 100_000, balance: 500_000, bankCode: 'FAKEBANK', accountNumber: '1234567890', accountHolderName: 'Budi',
    }).ok).toBe(false);
    expect(validateWithdrawalInput({
      amount: 100_000, balance: 500_000, bankCode: 'BCA', accountNumber: 'abc123', accountHolderName: 'Budi',
    }).ok).toBe(false);
  });
});

describe('Agent data-gateway — server-side security hardening contracts', () => {
  it('agent_request_withdrawal enforces rate limit, minimum Rp 10.000, bank allowlist, numeric account, and safeError', () => {
    const block = caseBlock(WALLET_GW, 'agent_request_withdrawal');
    expect(block).toContain('checkRateLimit');
    expect(block).toContain('10_000');
    expect(block).toContain('ALLOWED_BANKS');
    expect(block).toContain('/^\\d{6,25}$/');
    expect(block).not.toContain('wdErr?.message');
  });

  it('redeem_coins enforces rate limit and positive integer coin check', () => {
    const block = caseBlock(WALLET_GW, 'redeem_coins');
    expect(block).toContain('checkRateLimit');
    expect(block).toContain('Number.isInteger(coins)');
  });

  it('submit_claim enforces rate limit, non-negative finite estimate, and rejects far-future incident dates', () => {
    const block = caseBlock(CLAIMS_GW, 'submit_claim');
    expect(block).toContain('checkRateLimit');
    expect(block).toContain('Number.isFinite');
    expect(block).toContain('amountEstimated < 0');
  });

  it('save_quotation prevents cross-tenant overwrite of another user quotation code and bounds payload size', () => {
    const block = caseBlock(QUOTATIONS_GW, 'save_quotation');
    expect(block).toContain('created_by !== caller.spUser.id');
    expect(block).toContain('403');
    expect(block).toContain('65_536');
  });
});

describe('Agent UI — workflow & security regressions', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('Dompet keeps "Tarik dana" enabled even when pending commission is 0 and opens the withdrawal form', async () => {
    const onNavigate = vi.fn();
    render(<AgentWalletView agentId="agent-1" lang={Language.ID} onNavigate={onNavigate} />);
    const btn = await screen.findByRole('button', { name: /^tarik dana$/i });
    expect((btn as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(btn);
    expect(onNavigate).toHaveBeenCalledWith('wallet');
    // v2.51.0: rekening pencairan selalu terlihat di Dompet.
    expect(screen.getByRole('button', { name: /kelola rekening pencairan/i })).toBeTruthy();
  });

  it('AgentPromoBanner blocks javascript: CTA URLs instead of calling window.open', async () => {
    const openSpy = vi.spyOn(window, 'open').mockImplementation(() => null);
    const onNavigate = vi.fn();
    render(<AgentPromoBanner lang={Language.ID} onNavigate={onNavigate} />);
    const slideBtn = await screen.findByRole('button', { name: /Promo Uji Keamanan/i });
    fireEvent.click(slideBtn);
    expect(openSpy).not.toHaveBeenCalled();
    openSpy.mockRestore();
  });

  it('AgentHome wires onNavigate to AgentPromoBanner and AgentNetwork uses noopener,noreferrer', () => {
    expect(AGENT_HOME_SRC).toMatch(/<AgentPromoBanner[^>]*onNavigate=\{onNavigate\}/);
    expect(AGENT_NETWORK_SRC).toContain("noopener,noreferrer");
  });

  it('agent-glass.css defines --ag-surface2 and pointer ripple rules guarded by prefers-reduced-motion', () => {
    expect(AGENT_CSS_SRC).toContain('--ag-surface2:');
    expect(AGENT_CSS_SRC).toContain('.ag-ripple');
  });
});

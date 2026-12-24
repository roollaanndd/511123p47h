// v2.77.0 (Tahap 3): Dompet satu layar, klaim dengan giliran siapa, dan layar
// kosong atau gagal muat yang jujur di seluruh Apps Mitra.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import React from 'react';
import { Language } from '../../types';

const api = vi.hoisted(() => ({
  getSession: vi.fn(), getMyWallet: vi.fn(), getMyWalletTransactions: vi.fn(), getMyWithdrawals: vi.fn(),
  getAgentCoinBalance: vi.fn(), getAgentCommissions: vi.fn(), getAgentCoinLedger: vi.fn(),
  getAgentClients: vi.fn(), getAgentPolicies: vi.fn(), getNotifications: vi.fn(),
  getAgentClaims: vi.fn(), fetchMyHandler: vi.fn(),
}));
vi.mock('../supabaseService', () => ({
  supabase: { auth: { getSession: api.getSession } },
  getMyWallet: api.getMyWallet, getMyWalletTransactions: api.getMyWalletTransactions, getMyWithdrawals: api.getMyWithdrawals,
  getAgentCoinBalance: api.getAgentCoinBalance, getAgentCommissions: api.getAgentCommissions, getAgentCoinLedger: api.getAgentCoinLedger,
  getAgentClients: api.getAgentClients, getAgentPolicies: api.getAgentPolicies,
  addClient: vi.fn(), updateClient: vi.fn(), deleteClient: vi.fn(), requestWithdrawal: vi.fn(),
  getNotifications: api.getNotifications, markNotificationRead: vi.fn(), markAllNotificationsRead: vi.fn(),
}));
vi.mock('../agentKyc', () => ({ getAgentKycStatus: vi.fn().mockResolvedValue(null) }));
vi.mock('../../components/agent/AgentKycSheet', () => ({ default: () => null }));
vi.mock('../claims', () => ({ getAgentClaims: api.getAgentClaims, submitClaim: vi.fn(), analyzeClaimPhotos: vi.fn() }));
vi.mock('../marketing', () => ({ fetchMyHandler: api.fetchMyHandler }));

import AgentWalletView, { AgentWithdraw } from '../../components/agent/AgentWallet';
import { forgetDompet } from '../../components/agent/dompet/useDompet';
import AgentClaims from '../../components/agent/AgentClaims';
import AgentCRM from '../../components/agent/AgentCRM';
import { AgentNotifications } from '../../components/agent/AgentNotifications';
import {
  clockLabel, commissionByProduct, groupByDay, isWithdrawalOpen, ledgerNote, ledgerTitle, withdrawalReturned, withdrawalStage,
} from '../../lib/dompet';
import { CLAIM_DOCUMENTS, claimClientMessage, claimGroupOf, claimJourney, claimNote, claimTurn } from '../../lib/agentClaimFlow';
import type { SpClaim, SpCommission, WalletTransaction } from '../dbTypes';

const ROOT = join(__dirname, '..', '..');
const read = (rel: string) => readFileSync(join(ROOT, rel), 'utf8');
const ago = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString();

const offline = () => Promise.reject(new Error('offline'));
const online = () => {
  api.getSession.mockResolvedValue({ data: { session: { user: { id: 'a-1' } } } });
  api.getMyWallet.mockResolvedValue({ balance: 2_752_300, total_earned: 9_100_000, total_withdrawn: 6_000_000 });
  api.getMyWalletTransactions.mockResolvedValue([
    { id: 't1', type: 'COMMISSION_CREDIT', amount: 412_500, balance_after: 2_752_300, description: 'Komisi order SP-1001 telah dikreditkan', created_at: ago(0) },
    { id: 't2', type: 'WITHDRAWAL_DEBIT', amount: -500_000, balance_after: 2_339_800, description: 'Withdrawal', created_at: ago(1) },
  ]);
  api.getMyWithdrawals.mockResolvedValue([
    { id: 'w1', amount: 500_000, net_amount: 495_000, xendit_fee: 5_000, bank_code: 'BCA', account_number: '1234567890', account_holder_name: 'Rina', status: 'PENDING_L1', created_at: ago(1) },
  ]);
  api.getAgentCoinBalance.mockResolvedValue(1200);
  api.getAgentCommissions.mockResolvedValue([
    { id: 'c1', client_name: 'Sari', product_type: 'CAR', premium_amount: 4_000_000, commission_amount: 400_000, status: 'PENDING', created_at: ago(1) },
    { id: 'c2', client_name: 'Budi', product_type: 'CAR', premium_amount: 4_125_000, commission_amount: 412_500, status: 'PAID', created_at: ago(2) },
  ]);
};

beforeEach(() => {
  localStorage.clear(); sessionStorage.clear(); forgetDompet();
  Object.values(api).forEach(f => f.mockReset());
  api.getAgentCoinLedger.mockResolvedValue([]); api.fetchMyHandler.mockResolvedValue(null);
  api.getAgentPolicies.mockResolvedValue([]);
  online();
});
afterEach(cleanup);

/* ── Aturan Dompet ─────────────────────────────────────────────────────── */
describe('Dompet: kata dan hitungannya', () => {
  const tx = (o: Partial<WalletTransaction>) => ({ type: 'COMMISSION_CREDIT', amount: 1, description: '', ...o }) as WalletTransaction;

  it('writes every entry in everyday words, never the server code', () => {
    expect(ledgerTitle(tx({}))).toBe('Komisi masuk');
    expect(ledgerTitle(tx({ type: 'WITHDRAWAL_REVERSAL' as WalletTransaction['type'] }))).toBe('Dana penarikan kembali');
    expect(ledgerTitle(tx({ type: 'SESUATU_BARU' as WalletTransaction['type'], amount: -5 }))).toBe('Dana keluar');
    expect(ledgerNote(tx({ description: 'Komisi order SP-1001 telah dikreditkan' }))).toBe('Order SP-1001');
    expect(ledgerNote(tx({ description: null as unknown as string }))).toBe('');
  });

  it('groups by day in the order the server gave', () => {
    const now = new Date(2026, 11, 25, 10);
    const rows = [
      { id: 1, created_at: new Date(2026, 11, 25, 8).toISOString() }, { id: 2, created_at: new Date(2026, 11, 25, 7).toISOString() },
      { id: 3, created_at: new Date(2026, 11, 24, 9).toISOString() }, { id: 4, created_at: new Date(2025, 4, 2, 9).toISOString() }, { id: 5, created_at: null },
    ];
    expect(groupByDay(rows, false, now).map(g => [g.label, g.items.length])).toEqual([
      ['Hari ini', 2], ['Kemarin', 1], ['2 Mei 2025', 1], ['Tanpa tanggal', 1],
    ]);
  });

  it('knows how far a withdrawal is, and says money is back only when the ledger does', () => {
    expect(['PENDING_L2', 'APPROVED', 'PROCESSING', 'DISBURSED', 'FAILED'].map(withdrawalStage)).toEqual([1, 2, 2, 4, -1]);
    expect(isWithdrawalOpen({ status: 'PROCESSING' })).toBe(true);
    expect(isWithdrawalOpen({ status: 'DISBURSED' })).toBe(false);
    expect(withdrawalReturned('w9', [])).toBe(false);
    expect(withdrawalReturned('w9', [{ type: 'WITHDRAWAL_REVERSAL', reference_id: 'w9' }] as WalletTransaction[])).toBe(true);
  });

  it('splits paid and waiting per product, and leaves cancelled out', () => {
    const c = (product_type: string, status: string, commission_amount: number) => ({ product_type, status, commission_amount }) as SpCommission;
    expect(commissionByProduct([c('CAR', 'PAID', 10), c('CAR', 'PENDING', 5), c('CAR', 'CANCELLED', 99), c('TRAVEL', 'PAID', 20)])).toEqual([
      { type: 'TRAVEL', count: 1, paid: 20, pending: 0 }, { type: 'CAR', count: 2, paid: 10, pending: 5 },
    ]);
  });

  it('gives the clock for today and the date otherwise', () => {
    const now = new Date(2026, 11, 25, 15);
    expect(clockLabel(new Date(2026, 11, 25, 14, 5).getTime(), false, now)).toBe('14.05');
    expect(clockLabel(new Date(2026, 11, 23, 14, 5).getTime(), false, now)).toMatch(/^23 Des, 14\.05$/);
  });
});

/* ── Layar Dompet ──────────────────────────────────────────────────────── */
describe('Dompet: satu layar', () => {
  const wallet = () => { const onNavigate = vi.fn(); return { onNavigate, ...render(<AgentWalletView agentId="a-1" lang={Language.ID} onNavigate={onNavigate} />) }; };

  it('leads with what can be withdrawn, and a layer opens its own list', async () => {
    const { onNavigate } = wallet();
    expect((await screen.findByRole('region', { name: 'Saldo dompet' })).textContent).toContain('2.752.300');
    expect(screen.getByText('Komisi masuk')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Lihat komisi yang menunggu' }));
    expect(await screen.findByText('Sari')).toBeTruthy();
    expect(screen.queryByText('Budi')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Lihat penarikan' }));
    expect(await screen.findByText(/•••• 7890/)).toBeTruthy();
    expect(document.body.textContent).not.toContain('1234567890');
    fireEvent.click(screen.getByRole('button', { name: 'Tarik dana' }));
    expect(onNavigate).toHaveBeenCalledWith('wallet');
  });

  it('keeps the last numbers with their time when the signal drops, and closes withdrawals', async () => {
    wallet();
    await screen.findByText('Komisi masuk');
    cleanup();
    api.getMyWallet.mockImplementation(offline);
    wallet();
    expect(await screen.findByText('Sinyal terputus')).toBeTruthy();
    expect(screen.getByRole('region', { name: 'Saldo dompet' }).textContent).toMatch(/Siap ditarik, per \d\d\.\d\d/);
    expect((screen.getByRole('button', { name: 'Tarik dana' }) as HTMLButtonElement).disabled).toBe(true);
    // Tersambung lagi: dibaca ulang sendiri.
    online();
    window.dispatchEvent(new Event('online'));
    await waitFor(() => expect(screen.queryByText('Sinyal terputus')).toBeNull());
    expect((screen.getByRole('button', { name: 'Tarik dana' }) as HTMLButtonElement).disabled).toBe(false);
  });

  it('never shows another account its cached balance, and never stores a balance on the phone', async () => {
    wallet();
    await screen.findByText('Komisi masuk');
    cleanup();
    api.getMyWallet.mockImplementation(offline);
    render(<AgentWalletView agentId="a-2" lang={Language.ID} onNavigate={vi.fn()} />);
    expect(await screen.findByText('Dompet belum bisa dimuat')).toBeTruthy();
    expect(document.body.textContent).not.toContain('2.752.300');
    expect(JSON.stringify({ ...localStorage, ...sessionStorage })).not.toContain('2752300');
  });

  it('treats a missing session as a failed read, not as a balance of zero', async () => {
    api.getSession.mockResolvedValue({ data: { session: null } });
    wallet();
    expect(await screen.findByText('Dompet belum bisa dimuat')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Tarik dana' })).toBeNull();
  });

  it('still shows the balance when only the commission list fails', async () => {
    api.getAgentCommissions.mockImplementation(offline);
    wallet();
    expect((await screen.findByRole('region', { name: 'Saldo dompet' })).textContent).toContain('2.752.300');
    fireEvent.click(screen.getByRole('button', { name: 'Lihat komisi yang menunggu' }));
    expect(await screen.findByText('Daftar komisi belum bisa dimuat')).toBeTruthy();
  });
});

describe('Tarik dana', () => {
  const form = () => { const onNavigate = vi.fn(); return { onNavigate, ...render(<AgentWithdraw agentId="a-1" onNavigate={onNavigate} onBack={vi.fn()} />) }; };

  it('opens the form only from a balance that was just read', async () => {
    api.getMyWallet.mockImplementation(offline);
    form();
    expect(await screen.findByText('Saldo belum bisa dipastikan')).toBeTruthy();
    online();
    fireEvent.click(screen.getByRole('button', { name: 'Coba lagi' }));
    expect(await screen.findByText('Rekening tujuan')).toBeTruthy();
  });

  it('points back to the wallet when the balance is below the minimum', async () => {
    api.getMyWallet.mockResolvedValue({ balance: 4_000, total_earned: 4_000, total_withdrawn: 0 });
    const { onNavigate } = form();
    expect(await screen.findByText('Saldo belum cukup untuk ditarik')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Buka Dompet' }));
    expect(onNavigate).toHaveBeenCalledWith('commission');
  });
});

/* ── Klaim ─────────────────────────────────────────────────────────────── */
const claim = (o: Partial<SpClaim>): SpClaim => ({
  id: 'k1', agent_id: 'a-1', client_name: 'Sari Dewi', claim_number: 'CLM-7', policy_number: 'POL-7', product_type: 'MOTOR_VEHICLE',
  claim_type: 'ACCIDENT', status: 'SUBMITTED', amount_estimated: 6_500_000, created_at: ago(3), updated_at: ago(1), ...o,
} as unknown as SpClaim);

describe('Klaim: giliran siapa', () => {
  it('reads the turn from what is already stored', () => {
    const who = (o: Partial<SpClaim>) => claimTurn(claim(o)).who;
    expect(who({})).toBe('team');
    expect(who({ status: 'UNDER_REVIEW' })).toBe('insurer');
    expect(who({ status: 'UNDER_REVIEW', adjuster_notes: 'Mohon kirim foto pelat.' })).toBe('agent');
    expect(who({ status: 'APPROVED' })).toBe('insurer');
    expect(who({ status: 'PAID' })).toBe('done');
    expect(who({ status: 'REJECTED' })).toBe('agent');
    expect(who({ status: 'REJECTED', updated_at: ago(30) })).toBe('done');
  });

  it('shows the examiner note, but not a machine note', () => {
    expect(claimNote(claim({ adjuster_notes: '  Foto buram.  ', admin_notes: 'lama' }))).toBe('Foto buram.');
    expect(claimNote(claim({ admin_notes: 'lama' }))).toBe('lama');
    expect(claimNote(claim({ adjuster_notes: 'AI Admin auto-approved (fraud: 12/100, amount: Rp 1)' }))).toBeNull();
  });

  it('draws the journey, and stops it at a rejection', () => {
    expect(claimJourney(claim({ status: 'UNDER_REVIEW' })).map(s => s.state)).toEqual(['done', 'now', 'todo', 'todo']);
    expect(claimJourney(claim({ status: 'APPROVED' })).map(s => s.state)).toEqual(['done', 'done', 'done', 'now']);
    expect(claimJourney(claim({ status: 'REJECTED' })).map(s => s.title)).toEqual(['Dilaporkan', 'Diperiksa', 'Ditolak']);
  });

  it('knows the documents per product and writes the message for the client', () => {
    expect(claimGroupOf(claim({}))).toBe('VEHICLE');
    expect(CLAIM_DOCUMENTS.VEHICLE.join(' ')).toContain('STNK');
    const message = claimClientMessage(claim({ status: 'REJECTED' }));
    expect(message).toContain('Halo Sari Dewi');
    expect(message).toContain('CLM-7');
    expect(message).not.toMatch(/REJECTED|undefined|null/);
  });

  it('puts the claim that waits on the partner on top, with the way to reach the team', async () => {
    api.fetchMyHandler.mockResolvedValue({ name: 'Dimas Putra', phone: '081200000000' });
    api.getAgentClaims.mockResolvedValue([
      claim({ id: 'k0', client_name: 'Budi', claim_number: 'CLM-6' }),
      claim({ status: 'UNDER_REVIEW', adjuster_notes: 'Mohon kirim foto pelat.' }),
    ]);
    render(<AgentClaims agentId="a-1" lang={Language.ID} />);
    const top = await screen.findByRole('region', { name: 'Perlu Anda tindak lanjuti' });
    expect(top.textContent).toContain('Mohon kirim foto pelat.');
    fireEvent.click(within(top).getByRole('button', { name: 'Buka klaim ini' }));
    const contact = await screen.findByRole('link', { name: /Hubungi Dimas/ });
    expect(contact.getAttribute('href')).toMatch(/^https:\/\/wa\.me\/6281200000000\?text=/);
    expect(contact.getAttribute('rel')).toContain('noopener');
  });

  it('says so when the list cannot be read, instead of "no claims yet"', async () => {
    api.getAgentClaims.mockImplementation(offline);
    render(<AgentClaims agentId="a-1" lang={Language.ID} />);
    expect(await screen.findByText('Daftar klaim belum bisa dimuat')).toBeTruthy();
    expect(screen.queryByText('Belum ada klaim')).toBeNull();
    expect(api.getAgentClaims).toHaveBeenCalledWith('a-1', true);
  });
});

/* ── Kosong, gagal muat ────────────────────────────────────────────────── */
describe('Layar kosong dan gagal muat', () => {
  it('Klien: empty offers the first client, a failed read offers a retry', async () => {
    api.getAgentClients.mockResolvedValue([]);
    render(<AgentCRM agentId="a-1" lang={Language.ID} />);
    expect(await screen.findByText('Belum ada klien')).toBeTruthy();
    expect(screen.getAllByRole('button', { name: 'Tambah klien' }).length).toBe(1);
    cleanup();
    api.getAgentClients.mockImplementation(offline);
    render(<AgentCRM agentId="a-1" lang={Language.ID} />);
    expect(await screen.findByText('Daftar klien belum bisa dimuat')).toBeTruthy();
    expect(screen.queryByText('Belum ada klien')).toBeNull();
  });

  it('Notifikasi: a failed read is not "all caught up"', async () => {
    api.getNotifications.mockImplementation(offline);
    render(<AgentNotifications agentId="a-1" lang={Language.ID} onClose={vi.fn()} onNavigate={vi.fn()} />);
    expect(await screen.findByText('Notifikasi belum bisa dimuat')).toBeTruthy();
    api.getNotifications.mockResolvedValue([]);
    fireEvent.click(screen.getByRole('button', { name: 'Coba lagi' }));
    expect(await screen.findByText('Semua sudah terbaca')).toBeTruthy();
  });

  it('every partner list asks the server strictly, so an error can never look empty', () => {
    const uses: Array<[string, string]> = [
      ['AgentClaims', 'getAgentClaims(agentId, true)'], ['AgentOrderStatus', 'getAgentOrders(agentId, true)'],
      ['AgentEndorsements', 'getAgentEndorsements(agentId, true)'], ['AgentCRM', 'getAgentClients(agentId, true)'],
      ['RenewalManager', 'getExpiringOrders(agentId, 30, true)'], ['AgentLeaderboard', 'getLeaderboard(true)'],
      ['AgentNetwork', 'getAgentDownlineTree(agentId, true)'],
    ];
    for (const [file, call] of uses) {
      const src = read(`components/agent/${file}.tsx`);
      expect(src, file).toContain(call);
      expect(src, file).toContain('<AgLoadError');
      expect(src, file).not.toContain('<AgentEmpty');
    }
  });

  it('ships every paper scene in both sizes', () => {
    const names = [...read('components/agent/ui/PaperScene.tsx').matchAll(/'([a-z]+)'/g)].map(m => m[1]).filter(n => !['react'].includes(n));
    expect(names).toEqual(expect.arrayContaining(['klaim', 'klien', 'peringkat', 'komisi']));
    for (const n of ['klaim', 'klien', 'peringkat']) for (const w of [840, 1680]) expect(existsSync(join(ROOT, `public/art/kertas/${n}-${w}.webp`)), `${n}-${w}`).toBe(true);
  });
});

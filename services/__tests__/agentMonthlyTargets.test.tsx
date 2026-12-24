// v2.72.0 — target bulanan mitra diatur Admin (per tier atau per mitra).
// Menguji aturan murni, kontrak migrasi (akses dan bawaan), Papan peringkat,
// dan layar Admin › Tier & Promo › Target Bulanan dengan rpc tiruan.
import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';

const { rpcMock } = vi.hoisted(() => ({ rpcMock: vi.fn() }));

vi.mock('../db', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../db')>();
  return { ...actual, supabase: { ...actual.supabase, rpc: rpcMock } };
});

import {
  DEFAULT_MONTHLY_TARGET,
  DEFAULT_TARGET,
  resolveMonthlyTarget,
  parseMonthlyTargetResponse,
  targetProgress,
  parseTargetInput,
  targetSourceLabel,
  targetErrorMessage,
} from '../agentTargetRules';
import {
  getMyMonthlyTarget,
  setTierMonthlyTarget,
  setAgentMonthlyTarget,
  searchAgentsForTarget,
} from '../agentTargets';
import AgentTargetsTab from '../../components/admin/AgentTargetsTab';

const root = path.resolve(__dirname, '../..');
const read = (rel: string) => fs.readFileSync(path.join(root, rel), 'utf8');
const MIGRATION = 'supabase/migrations/20261224_agent_monthly_targets.sql';

beforeEach(() => { rpcMock.mockReset(); });

describe('aturan target (cermin get_my_monthly_target)', () => {
  it('target mitra menang atas tier, tier menang atas bawaan', () => {
    expect(resolveMonthlyTarget({ agentAmount: 50_000_000, tierAmount: 20_000_000, tierCode: 'ELITE' }))
      .toEqual({ amount: 50_000_000, source: 'AGENT', tierCode: 'ELITE', defaultAmount: 10_000_000 });
    expect(resolveMonthlyTarget({ agentAmount: null, tierAmount: 20_000_000, tierCode: 'STAR' }).source).toBe('TIER');
    expect(resolveMonthlyTarget({ tierCode: 'STANDARD' })).toEqual({
      amount: 10_000_000, source: 'DEFAULT', tierCode: 'STANDARD', defaultAmount: 10_000_000,
    });
  });

  it('angka di luar batas atau rusak diabaikan', () => {
    expect(resolveMonthlyTarget({ agentAmount: 0, tierAmount: Number.NaN }).source).toBe('DEFAULT');
    expect(resolveMonthlyTarget({ agentAmount: 999 }).source).toBe('DEFAULT');
  });

  it('bawaan tetap Rp10 juta, sama dengan perilaku sebelumnya', () => {
    expect(DEFAULT_MONTHLY_TARGET).toBe(10_000_000);
    expect(DEFAULT_TARGET.amount).toBe(10_000_000);
  });

  it('jawaban server dibaca dengan hati-hati', () => {
    expect(parseMonthlyTargetResponse({ amount: 25_000_000, source: 'TIER', tier_code: 'STAR', default_amount: 10_000_000 }))
      .toEqual({ amount: 25_000_000, source: 'TIER', tierCode: 'STAR', defaultAmount: 10_000_000 });
    expect(parseMonthlyTargetResponse({ amount: '25000000', source: 'AGENT' })?.amount).toBe(25_000_000);
    expect(parseMonthlyTargetResponse(null)).toBeNull();
    expect(parseMonthlyTargetResponse([])).toBeNull();
    expect(parseMonthlyTargetResponse({ amount: 25_000_000, source: 'HACK' })).toBeNull();
    expect(parseMonthlyTargetResponse({ amount: -1, source: 'TIER' })).toBeNull();
  });

  it('persen tercapai dibatasi 0–100 dan aman untuk target 0', () => {
    expect(targetProgress(5_000_000, 10_000_000)).toBe(50);
    expect(targetProgress(30_000_000, 10_000_000)).toBe(100);
    expect(targetProgress(5, 0)).toBe(0);
    expect(targetProgress(-5, 10)).toBe(0);
  });

  it('isian admin menerima format rupiah biasa', () => {
    expect(parseTargetInput('15.000.000')).toEqual({ ok: true, amount: 15_000_000 });
    expect(parseTargetInput('Rp 15.000.000')).toEqual({ ok: true, amount: 15_000_000 });
    expect(parseTargetInput('15000000')).toEqual({ ok: true, amount: 15_000_000 });
    expect(parseTargetInput('1.5').ok).toBe(false);
    expect(parseTargetInput('15,5').ok).toBe(false);
    expect(parseTargetInput('').ok).toBe(false);
    expect(parseTargetInput('999').ok).toBe(false);
    expect(parseTargetInput('100.000.000.001').ok).toBe(false);
    expect(parseTargetInput('-10000').ok).toBe(false);
  });

  it('kalimat sumber target dan pesan galat dalam bahasa Indonesia', () => {
    expect(targetSourceLabel({ ...DEFAULT_TARGET, source: 'AGENT' }, null)).toBe('Diatur khusus untuk Anda');
    expect(targetSourceLabel({ ...DEFAULT_TARGET, source: 'TIER', tierCode: 'STAR' }, 'Mitra Bintang')).toBe('Target tier Mitra Bintang');
    expect(targetSourceLabel(DEFAULT_TARGET, null)).toBe('Target standar');
    expect(targetErrorMessage({ code: '42501' })).toMatch(/Peran Anda/);
    expect(targetErrorMessage({ code: 'PGRST202' })).toMatch(/Migrasi database/);
  });
});

describe('layanan rpc', () => {
  it('getMyMonthlyTarget memakai bawaan bila fungsi belum ada di server', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    rpcMock.mockResolvedValueOnce({ data: null, error: { code: 'PGRST202', message: 'not found' } });
    await expect(getMyMonthlyTarget()).resolves.toEqual(DEFAULT_TARGET);
    expect(rpcMock).toHaveBeenCalledWith('get_my_monthly_target');
  });

  it('getMyMonthlyTarget tidak mengirim id apa pun (identitas dari sesi)', async () => {
    rpcMock.mockResolvedValueOnce({ data: { amount: 40_000_000, source: 'AGENT', tier_code: 'ELITE' }, error: null });
    const t = await getMyMonthlyTarget();
    expect(t.amount).toBe(40_000_000);
    expect(rpcMock.mock.calls[0]).toHaveLength(1);
  });

  it('penulisan admin memakai nama parameter fungsi SQL', async () => {
    rpcMock.mockResolvedValue({ data: {}, error: null });
    await setTierMonthlyTarget('STAR', 20_000_000);
    await setAgentMonthlyTarget('agent-1', null);
    expect(rpcMock).toHaveBeenNthCalledWith(1, 'admin_set_tier_monthly_target', { p_tier_code: 'STAR', p_amount: 20_000_000 });
    expect(rpcMock).toHaveBeenNthCalledWith(2, 'admin_set_agent_monthly_target', { p_agent_id: 'agent-1', p_amount: null, p_note: null });
  });

  it('pencarian mitra tidak memanggil server untuk kurang dari 2 huruf', async () => {
    await expect(searchAgentsForTarget(' a ')).resolves.toEqual({ data: [], error: null });
    expect(rpcMock).not.toHaveBeenCalled();
  });
});

describe('kontrak migrasi', () => {
  const sql = read(MIGRATION);

  it('tabel deny-all untuk klien, tanpa policy authenticated', () => {
    for (const t of ['sp_agent_tier_targets', 'sp_agent_target_overrides', 'sp_agent_target_changes']) {
      expect(sql).toContain(`ALTER TABLE public.${t}`);
      expect(sql).toMatch(new RegExp(`REVOKE ALL ON public\\.${t}\\s+FROM anon, authenticated;`));
    }
    expect(sql).not.toMatch(/CREATE POLICY/i);
  });

  it('setiap fungsi SECURITY DEFINER dengan search_path tetap dan tidak terbuka untuk anon', () => {
    const fns = sql.match(/CREATE OR REPLACE FUNCTION public\.(\w+)/g) ?? [];
    expect(fns.length).toBe(6);
    const blocks = sql.split('CREATE OR REPLACE FUNCTION').slice(1);
    for (const b of blocks) {
      expect(b).toContain('SECURITY DEFINER');
      expect(b).toContain('SET search_path = public, pg_temp');
    }
    expect(sql).not.toMatch(/GRANT EXECUTE[^;]*TO anon/);
    // Penentu identitas hanya untuk fungsi lain, tidak bisa dipanggil klien.
    expect(sql).toContain('REVOKE ALL ON FUNCTION public.sp_target_caller() FROM anon, authenticated;');
    expect(sql).not.toMatch(/GRANT EXECUTE ON FUNCTION public\.sp_target_caller/);
  });

  it('peran sesuai aturan tier yang sudah ada', () => {
    const setTier = sql.slice(sql.indexOf('FUNCTION public.admin_set_tier_monthly_target'));
    expect(setTier.slice(0, 900)).toContain("NOT IN ('MASTER_ADMIN', 'ADMIN')");
    const setAgent = sql.slice(sql.indexOf('FUNCTION public.admin_set_agent_monthly_target'));
    expect(setAgent.slice(0, 900)).toContain("NOT IN ('MASTER_ADMIN', 'ADMIN', 'FINANCE_MANAGER')");
    expect(setAgent).toContain("u.role = 'AGENT'");
  });

  it('identitas akun lama hanya lewat email yang sudah dikonfirmasi, akun yang dihapus ditolak', () => {
    expect(sql).toContain('a.email_confirmed_at');
    expect(sql).toContain('v_conf IS NULL');
    expect(sql).toContain('deletion_requested_at IS NULL');
  });

  it('bawaan SQL sama dengan bawaan klien', () => {
    const defaults = sql.match(/c_default constant bigint := (\d+);/g) ?? [];
    expect(defaults.length).toBeGreaterThan(0);
    for (const d of defaults) expect(d).toContain(String(DEFAULT_MONTHLY_TARGET));
  });

  it('pencarian meng-escape wildcard LIKE dan tidak mengembalikan email', () => {
    expect(sql).toContain("ESCAPE '\\'");
    const search = sql.slice(sql.indexOf('FUNCTION public.admin_search_agents_for_target'));
    expect(search).toMatch(/RETURNS TABLE \(agent_id uuid, name text, agent_code text, tier text\)/);
  });
});

describe('Papan peringkat', () => {
  const src = read('components/agent/AgentLeaderboard.tsx');
  it('tidak lagi memakai target tetap di kode', () => {
    expect(src).not.toContain('MONTHLY_TARGET');
    expect(src).not.toContain('10000000');
    expect(src).toContain('getMyMonthlyTarget()');
    expect(src).toContain('targetProgress(');
  });
});

describe('Admin › Tier & Promo › Target Bulanan', () => {
  const listResponse = (canEditTiers: boolean) => ({
    data: {
      default_amount: 10_000_000,
      can_edit_tiers: canEditTiers,
      can_edit_agents: true,
      tiers: [
        { code: 'STANDARD', name: 'Standard', rank: 0, color: 'var(--ds-ink3)', is_default: true, monthly_target_amount: null, updated_at: null, agent_count: 2 },
        { code: 'STAR', name: 'Mitra Bintang', rank: 1, color: 'var(--ds-amber)', is_default: false, monthly_target_amount: 20_000_000, updated_at: '2026-12-24T00:00:00Z', agent_count: 3 },
      ],
      overrides: [
        { agent_id: 'a-1', name: 'Budi Santoso', agent_code: 'SP-001', tier: 'STAR', monthly_target_amount: 50_000_000, note: 'Kuartal 1', updated_at: '2026-12-24T00:00:00Z' },
      ],
    },
    error: null,
  });

  it('menampilkan tier dengan bawaan dan target khusus mitra', async () => {
    rpcMock.mockResolvedValueOnce(listResponse(true));
    render(<AgentTargetsTab />);
    expect(await screen.findByText('Target per tier')).toBeTruthy();
    expect(screen.getByText('Bawaan')).toBeTruthy();
    expect(screen.getByText('Diatur admin')).toBeTruthy();
    expect(screen.getByText('Budi Santoso')).toBeTruthy();
    expect(screen.getByText(/SP-001 · Mitra Bintang · Kuartal 1/)).toBeTruthy();
  });

  it('menyimpan target tier dari isian rupiah', async () => {
    rpcMock.mockResolvedValueOnce(listResponse(true));
    render(<AgentTargetsTab />);
    const input = await screen.findByLabelText('Target per bulan (Rp)', { selector: '#tier-target-STANDARD' });
    fireEvent.change(input, { target: { value: '12.500.000' } });
    rpcMock.mockResolvedValueOnce({ data: {}, error: null });
    rpcMock.mockResolvedValueOnce(listResponse(true));
    fireEvent.click(screen.getAllByRole('button', { name: 'Simpan' })[0]);
    await waitFor(() => expect(rpcMock).toHaveBeenCalledWith('admin_set_tier_monthly_target', { p_tier_code: 'STANDARD', p_amount: 12_500_000 }));
  });

  it('isian salah ditolak di layar tanpa memanggil server', async () => {
    rpcMock.mockResolvedValueOnce(listResponse(true));
    render(<AgentTargetsTab />);
    const input = await screen.findByLabelText('Target per bulan (Rp)', { selector: '#tier-target-STANDARD' });
    fireEvent.change(input, { target: { value: '12,5 juta' } });
    fireEvent.click(screen.getAllByRole('button', { name: 'Simpan' })[0]);
    expect(await screen.findByText(/Tulis angka rupiah saja/)).toBeTruthy();
    expect(rpcMock).toHaveBeenCalledTimes(1);
  });

  it('peran tanpa hak ubah tier hanya melihat angkanya', async () => {
    rpcMock.mockResolvedValueOnce(listResponse(false));
    render(<AgentTargetsTab />);
    expect(await screen.findByText(/Hanya Master Admin dan Admin/)).toBeTruthy();
    expect(screen.queryByLabelText('Target per bulan (Rp)')).toBeNull();
  });

  it('galat server tampil sebagai keadaan kosong dengan tombol coba lagi', async () => {
    rpcMock.mockResolvedValueOnce({ data: null, error: { code: '42501', message: 'Tidak diizinkan' } });
    render(<AgentTargetsTab />);
    expect(await screen.findByText('Target belum bisa dimuat')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Coba lagi' })).toBeTruthy();
  });
});

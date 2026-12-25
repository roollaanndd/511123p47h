// v2.79.0: satu aturan hitung untuk Agent App, admin, dan server, dan papan
// peringkat yang tidak membuka nama atau pencapaian mitra lain.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  buildBoard, closenessOf, jakartaMonthStart, maskBoard, paidSince, sumPaidSince,
} from '../../supabase/functions/_shared/agentFigures';

const read = (rel: string) => readFileSync(join(__dirname, '..', '..', rel), 'utf8');

describe('Bulan ini', () => {
  it('starts at midnight in Jakarta, not in UTC', () => {
    expect(jakartaMonthStart(new Date('2026-12-24T21:00:00Z')).toISOString()).toBe('2026-11-30T17:00:00.000Z');
    // 1 Januari 00.30 WIB: di UTC masih 31 Desember.
    expect(jakartaMonthStart(new Date('2026-12-31T17:30:00Z')).toISOString()).toBe('2026-12-31T17:00:00.000Z');
  });
  it('counts a commission in the month it was paid, even when the policy is older', () => {
    const start = jakartaMonthStart(new Date('2026-12-24T00:00:00Z'));
    const rows = [
      { status: 'PAID', commission_amount: 100, created_at: '2026-11-20T00:00:00Z', paid_at: '2026-12-02T00:00:00Z' },
      { status: 'PAID', commission_amount: 10, created_at: '2026-12-05T00:00:00Z', paid_at: null },
      { status: 'PAID', commission_amount: 1000, created_at: '2026-11-01T00:00:00Z', paid_at: '2026-11-03T00:00:00Z' },
      { status: 'PENDING', commission_amount: 5000, created_at: '2026-12-06T00:00:00Z' },
      { status: 'CANCELLED', commission_amount: 5000, created_at: '2026-12-06T00:00:00Z' },
    ];
    expect(sumPaidSince(rows, start)).toBe(110);
    expect(paidSince({ status: 'PAID', paid_at: 'bukan tanggal' }, start)).toBe(false);
  });
});

describe('Papan peringkat', () => {
  const totals = { a: 9_000_000, b: 8_500_000, c: 1_000_000 };
  const users = [
    { id: 'a', name: 'Dewi Lestari', agent_code: 'SP-1', tier: 'ELITE' },
    { id: 'b', name: 'Bagus Pratama', agent_code: 'SP-2', tier: 'STAR' },
    { id: 'c', name: 'Siti Rahmawati', agent_code: 'SP-3', tier: null },
  ];

  it('sends a partner nothing about the others: no id, name, code, tier, or amount', () => {
    const rows = buildBoard(totals, users, ['b'], false);
    expect(rows).toHaveLength(3);
    expect(rows[0]).toEqual({ agent_id: '', agent_name: '', agent_code: '', tier: null, total_commission: null });
    expect(rows[1]).toMatchObject({ agent_id: 'b', total_commission: 8_500_000, closeness: 'NEAR' });
    expect(JSON.stringify(rows)).not.toMatch(/Dewi|Siti|SP-1|SP-3|9000000|1000000/);
  });
  it('keeps the full board for admins', () => {
    expect(buildBoard(totals, users, [], true).map(r => [r.agent_name, r.total_commission])).toEqual([
      ['Dewi Lestari', 9_000_000], ['Bagus Pratama', 8_500_000], ['Siti Rahmawati', 1_000_000],
    ]);
  });
  it('drops the names and amounts an older server still sends', () => {
    const old = Object.entries(totals).map(([id, total], i) => ({ agent_id: id, agent_name: users[i].name, agent_code: users[i].agent_code, tier: users[i].tier, total_commission: total }));
    const board = maskBoard(old, 'c');
    expect(board).toEqual({ size: 3, mine: { place: 3, amount: 1_000_000, closeness: 'FAR' } });
    expect(JSON.stringify(board)).not.toMatch(/Dewi|Bagus|SP-|8500000|9000000/);
  });
  it('gives the same board from the new server', () => {
    expect(maskBoard(buildBoard(totals, users, ['b'], false), 'b')).toEqual({ size: 3, mine: { place: 2, amount: 8_500_000, closeness: 'NEAR' } });
    expect(maskBoard(buildBoard(totals, users, ['x'], false), 'x')).toEqual({ size: 3, mine: null });
    expect(maskBoard(null, 'x')).toEqual({ size: 0, mine: null });
    // Baris tersamar ber-id kosong tidak pernah dianggap milik siapa pun.
    expect(maskBoard(buildBoard(totals, users, ['b'], false), '').mine).toBeNull();
  });
  it('is coarse on purpose', () => {
    expect([closenessOf(10, 10), closenessOf(90, 100), closenessOf(50, 100), closenessOf(49, 100)]).toEqual(['TIE', 'NEAR', 'HALF', 'FAR']);
  });
  it('is masked on the server too, and nowhere shown from raw rows', () => {
    const wallet = read('supabase/functions/data-gateway/actions/wallet.ts');
    expect(wallet).toContain('buildBoard(totals, (users ?? []) as any[], caller.ownerIds, caller.isAdmin)');
    for (const f of ['components/agent/AgentLeaderboard.tsx', 'components/shared/pathy/PathyInsights.tsx']) {
      expect(read(f), f).not.toMatch(/agent_name|total_commission|get_leaderboard/);
    }
  });
});

describe('Penjualan di dashboard admin', () => {
  it('counts issued policies only, and no cancelled commission', () => {
    expect(read('supabase/functions/data-gateway/actions/admin.ts')).toContain("if (o.agent_id && o.status === 'ISSUED') {");
    expect(read('supabase/functions/data-gateway/actions/tiers.ts')).toMatch(/select\('premium_amount'\)\.eq\('agent_id', agentId\)\.neq\('status', 'CANCELLED'\)/);
    expect(read('supabase/functions/data-gateway/actions/orders.ts')).toContain("select('commission_amount').neq('status', 'CANCELLED')");
  });
});

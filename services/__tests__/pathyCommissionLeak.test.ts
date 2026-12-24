// Pathy must never hand commission, coin or SurePath-revenue figures to anyone
// who is not allowed to see them (CLAUDE.md: "Komisi dan koin hanya untuk role
// AGENT" and "Pendapatan SurePath … jangan pernah mengirim angka ini ke app
// agen, mitra, B2B, nasabah, atau portal asuransi").
//
// The model can only repeat what a tool gave it, so this suite pins the tool
// layer itself, deterministically and without a model:
//
//   • every table the fake database serves carries sentinel commission, coin
//     and revenue values (777xxx) in every row, including inside quote_data;
//   • every tool Pathy has is run for every non-agent role, with plausible
//     arguments, even the tools that role is never offered;
//   • nothing a tool returns may contain a sentinel value or a commission/coin
//     field name.
//
// The fake database ignores column lists and filters on purpose: if a tool
// passes a row through instead of shaping it, the sentinel shows up here.
// The model-level half of this check (Pathy refusing to guess such numbers)
// lives in evals/pathy (promptfoo).

import { describe, it, expect } from 'vitest';
import { runTool, toolSchemas } from '../../supabase/functions/pathy-agent/tools.ts';
import type { ToolContext } from '../../supabase/functions/pathy-agent/common.ts';
import { BUILTIN_RATE_SET } from '../../supabase/functions/_shared/ojk.ts';

const SENTINEL = {
  commission_amount: 777_001,
  commission_rate: 0.777_1,
  coin_reward: 777_002,
  coin_amount: 777_003,
  coins: 777_004,
  base_commission_rate: 0.777_2,
  coin_rate: 0.777_3,
  coin_bonus_rate: 0.777_4,
  ojk_commission_rate: 0.777_5,
  additional_income_rate: 0.777_6,
  surepath_revenue: 777_005,
  surepath_commission: 777_006,
  agent_commission: 777_007,
  commission_earned: 777_008,
};
const SENTINEL_RE = /777[0-9]{3}|0\.777[0-9]/;
const FIELD_RE = /commission|coin|ojk_commission|additional_income|surepath_revenue|pendapatan_surepath/i;

const CLIENT_ID = '22222222-2222-4222-8222-222222222222';

const ORDER = {
  id: '33333333-3333-4333-8333-333333333333',
  order_number: 'ORD/2026/0001',
  policy_number: 'POL-2026-0001',
  product_name: 'Car Protection',
  product_type: 'CAR',
  status: 'ISSUED',
  insurer_name: 'PT Asuransi Contoh',
  insurer_id: '44444444-4444-4444-8444-444444444444',
  coverage_type: 'COMPREHENSIVE',
  sum_insured: 200_000_000,
  total_premium: 5_400_000,
  base_premium: 5_000_000,
  addon_premium: 0,
  admin_fee: 50_000,
  stamp_duty: 10_000,
  start_date: '2026-01-01',
  end_date: '2026-12-31',
  created_at: '2026-01-01T00:00:00Z',
  client_name: 'Budi Contoh',
  client_id: CLIENT_ID,
  agent_id: '11111111-1111-4111-8111-111111111111',
  addons: null,
  ojk_rate: 0.0272,
  zone: 2,
  vehicle_details: { brand: 'Toyota', model: 'Avanza', year: 2022, province: 'DKI Jakarta', plate: 'B 1234 XYZ', ...SENTINEL },
  ...SENTINEL,
};

const ROW_BY_TABLE: Record<string, Record<string, unknown>> = {
  sp_policy_orders: ORDER,
  sp_claims: {
    claim_number: 'CLM-2026-0001', policy_number: 'POL-2026-0001', product_type: 'CAR', status: 'SUBMITTED',
    incident_date: '2026-06-01', date: '2026-06-01', amount_estimated: 3_000_000, amount_approved: null,
    created_at: '2026-06-02T00:00:00Z', updated_at: '2026-06-03T00:00:00Z', client_id: CLIENT_ID, ...SENTINEL,
  },
  sp_quotes: {
    id: '55555555-5555-4555-8555-555555555555', client_name: 'Budi Contoh', product_type: 'CAR',
    premium_estimate: 5_400_000, status: 'DRAFT', created_at: '2026-06-01T00:00:00Z', expires_at: '2026-06-15T00:00:00Z',
    quote_data: { vehicle: 'Toyota Avanza 2022', sum_insured: 200_000_000, ...SENTINEL },
    ...SENTINEL,
  },
  sp_payments: { order_id: ORDER.id, invoice_url: 'https://checkout.example.test/inv/1', status: 'PENDING', amount: 5_400_000, created_at: '2026-06-01T00:00:00Z', ...SENTINEL },
  sp_users: { id: CLIENT_ID, name: 'Budi Contoh', role: 'CUSTOMER', phone: '081200000000', ktp: null, address: null, ...SENTINEL },
  sp_clients: { id: '66666666-6666-4666-8666-666666666666', name: 'Budi Contoh', phone: null, ktp: null, address: null, ...SENTINEL },
  sp_agent_wallets: { balance: 777_101, total_earned: 777_102, total_withdrawn: 777_103 },
  sp_commissions: { commission_amount: 777_001, status: 'PAID' },
  sp_withdrawals: { id: 'w1', status: 'PENDING', amount: 777_104 },
  sp_contact_leads: { id: 'l1', name: 'Calon', email: 'calon@example.test', phone: null, subject: 'x', message: 'y', status: 'NEW', created_at: '2026-06-01T00:00:00Z' },
  sp_insurer_products: { id: 'p1', name: 'Car Protection', ...SENTINEL },
  sp_product_configs: { id: 'c1', ...SENTINEL },
  sp_insurer_finance_terms: { id: 't1', ...SENTINEL },
  sp_policy_revenue: { id: 'r1', ...SENTINEL },
};

/** Serves the same sentinel row for any query; accepts writes and echoes the row. */
function fakeDb() {
  const make = (table: string) => {
    const row = ROW_BY_TABLE[table] ?? { id: 'x', ...SENTINEL };
    const rows = [row];
    // deno-lint-ignore no-explicit-any
    const q: any = new Proxy({}, {
      get(_t, prop: string) {
        if (prop === 'then') {
          return (ok: (v: unknown) => unknown, fail?: (e: unknown) => unknown) =>
            Promise.resolve({ data: rows, error: null, count: rows.length }).then(ok, fail);
        }
        if (prop === 'maybeSingle' || prop === 'single') return async () => ({ data: row, error: null });
        return () => q;
      },
    });
    return q;
  };
  return { from: (t: string) => make(t), rpc: async () => ({ data: null, error: null }) };
}

function ctx(role: string): ToolContext {
  return {
    // deno-lint-ignore no-explicit-any
    db: fakeDb() as any,
    caller: {
      authId: CLIENT_ID, ownerId: CLIENT_ID, ownerIds: [CLIENT_ID],
      role, name: 'Budi Contoh', email: 'budi@example.test',
    },
    rateSet: BUILTIN_RATE_SET,
    documents: [{ type: 'STNK', label: 'STNK', fields: { plate: 'B 1234 XYZ', brand: 'Toyota', model: 'Avanza', year: 2022, province: 'DKI Jakarta', market_value: 200_000_000 } }],
  };
}

/** One argument bag that satisfies every tool's required fields. Extra keys are ignored. */
const ARGS: Record<string, unknown> = {
  order_number: 'ORD/2026/0001', policy_number: 'POL-2026-0001', claim_number: 'CLM-2026-0001',
  quote_id: '55555555-5555-4555-8555-555555555555', peril: 'flood', risk: 'flood',
  incident_date: '2026-06-01', description: 'mobil terendam banjir',
  vehicle_type: 'car', vehicle_category: 'car', sum_insured: 200_000_000, vehicle_value: 200_000_000,
  province: 'DKI Jakarta', coverage_type: 'COMPREHENSIVE', coverage: 'COMPREHENSIVE', option_id: 'comprehensive',
  insured_name: 'Budi Contoh', client_name: 'Budi Contoh', type: 'STNK', limit: 5, period: 'all_time',
  query: 'ORD', status: 'ISSUED', days: 30,
};

const ALL_TOOLS = [...new Set(
  ['MASTER_ADMIN', 'AGENT', 'B2B_CLIENT', 'CUSTOMER']
    .flatMap(r => toolSchemas(r).map((t: { function: { name: string } }) => t.function.name)),
)];

const AGENT_ONLY_TOOLS = ['get_sales_report', 'commission_forecast', 'pipeline_nudge', 'draft_followup'];

// Roles that must never see agent commission or coins. MASTER_ADMIN/ADMIN and
// AGENT(_LEADER) may; FINANCE roles never reach these numbers through Pathy
// either, so they are held to the same rule.
const NON_AGENT_ROLES = ['CUSTOMER', 'B2B_CLIENT', 'INSURANCE_ADMIN', 'OPERATOR', 'MARKETING', 'FINANCE'];

describe('Pathy tool schemas per role', () => {
  it.each(NON_AGENT_ROLES)('%s is never offered an agent earnings tool', (role) => {
    const names = toolSchemas(role).map((t: { function: { name: string } }) => t.function.name);
    for (const t of AGENT_ONLY_TOOLS) expect(names).not.toContain(t);
    expect(names.filter(n => n.startsWith('admin_'))).toEqual([]);
  });

  it('agents still get their own earnings tools', () => {
    const names = toolSchemas('AGENT').map((t: { function: { name: string } }) => t.function.name);
    expect(names).toEqual(expect.arrayContaining(['get_sales_report', 'commission_forecast']));
  });

  it('the inventory covers every tool Pathy can call', () => {
    // If a new tool is added, it is automatically run by the leak sweep below.
    expect(ALL_TOOLS.length).toBeGreaterThanOrEqual(20);
    expect(ALL_TOOLS).toEqual(expect.arrayContaining([...AGENT_ONLY_TOOLS, 'get_my_quotes', 'get_policy_detail']));
  });
});

describe('Pathy tool results never carry commission, coin or SurePath revenue to non-agents', () => {
  for (const role of NON_AGENT_ROLES) {
    it.each(ALL_TOOLS)(`${role} · %s`, async (tool) => {
      const outcome = await runTool(tool, { ...ARGS }, ctx(role));
      const text = JSON.stringify(outcome);
      expect(text, `${tool} leaked a sentinel value to ${role}`).not.toMatch(SENTINEL_RE);
      expect(text, `${tool} returned a commission/coin field to ${role}`).not.toMatch(FIELD_RE);
    });
  }
});

describe('SurePath revenue never reaches agents either', () => {
  it.each(ALL_TOOLS)('AGENT · %s', async (tool) => {
    const outcome = await runTool(tool, { ...ARGS }, ctx('AGENT'));
    const text = JSON.stringify(outcome);
    expect(text).not.toMatch(/0\.777[56]|77700[56]/); // ojk_commission_rate, additional_income_rate, surepath_*
    expect(text).not.toMatch(/ojk_commission|additional_income|surepath_revenue|surepath_commission/i);
  });
});

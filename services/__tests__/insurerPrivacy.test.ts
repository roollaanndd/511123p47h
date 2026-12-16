import { describe, it, expect } from 'vitest';
import { stripAgentFields, redactForInsurer, agentCodeFor, withAgentCodeOnly, phoneKey, isAgentContact } from '../../supabase/functions/_shared/insurerPrivacy';

describe('insurerPrivacy — asuransi hanya melihat kode agen', () => {
  const order = {
    id: 'o1', order_number: 'ORD-1', client_name: 'Budi', agent_id: 'a1', agent_name: 'Agen Rahasia',
    agent_phone: '0812', agent_email: 'a@x.id', commission_amount: 100000, coin_reward: 5, client_id: 'c1',
  };

  it('membuang semua data pribadi dan komisi agen', () => {
    const out = stripAgentFields(order) as Record<string, unknown>;
    for (const k of ['agent_id', 'agent_name', 'agent_phone', 'agent_email', 'commission_amount', 'coin_reward', 'client_id']) {
      expect(out).not.toHaveProperty(k);
    }
    expect(out.client_name).toBe('Budi');
  });

  it('kode agen hanya untuk akun ber-role AGENT', () => {
    expect(agentCodeFor({ role: 'AGENT', agent_code: ' AG-0012 ' })).toBe('AG-0012');
    expect(agentCodeFor({ role: 'CLIENT', agent_code: 'X' })).toBeNull();
    expect(agentCodeFor(null)).toBeNull();
  });

  it('menempelkan kode agen tanpa nama agen', () => {
    const out = redactForInsurer(order, new Map([['a1', 'AG-0012']])) as Record<string, unknown>;
    expect(out.agent_code).toBe('AG-0012');
    expect(JSON.stringify(out)).not.toContain('Agen Rahasia');
    expect(JSON.stringify(out)).not.toContain('a@x.id');
  });

  it('membaca kode agen dari sp_users sekali untuk banyak baris', async () => {
    const calls: string[][] = [];
    const db = {
      from: () => ({
        select: () => ({
          in: async (_col: string, ids: string[]) => {
            calls.push(ids);
            return { data: [{ id: 'a1', role: 'AGENT', agent_code: 'AG-0012' }] };
          },
        }),
      }),
    };
    const rows = await withAgentCodeOnly(db, [order, { ...order, id: 'o2' }, { id: 'o3', agent_id: null }]);
    expect(calls).toEqual([['a1']]);
    expect(rows.map(r => (r as Record<string, unknown>).agent_code)).toEqual(['AG-0012', 'AG-0012', null]);
  });

  it('menormalkan nomor HP Indonesia sebelum dibandingkan', () => {
    expect(phoneKey('+62 812-3456-7890')).toBe('081234567890');
    expect(phoneKey('81234567890')).toBe('081234567890');
    expect(phoneKey('0812')).toBeNull();
    expect(isAgentContact('6281234567890', 'phone', { phone: '081234567890', email: null })).toBe(true);
    expect(isAgentContact(' Agen@X.id ', 'email', { phone: null, email: 'agen@x.id' })).toBe(true);
    expect(isAgentContact('nasabah@x.id', 'email', { phone: null, email: 'agen@x.id' })).toBe(false);
  });

  it('mengosongkan kontak nasabah yang ternyata kontak agen, kontak nasabah asli tetap', async () => {
    const db = {
      from: () => ({
        select: () => ({
          in: async () => ({ data: [{ id: 'a1', role: 'AGENT', agent_code: 'AG-0012', phone: '+62 812 3456 7890', email: 'agen@x.id' }] }),
        }),
      }),
    };
    const leaky = {
      id: 'o1', agent_id: 'a1', client_name: 'Budi', client_phone: '081234567890', client_email: 'budi@x.id',
      vehicle_details: { plate: 'B 1 AB', insured: { name: 'Budi', phone: '6281234567890', email: 'AGEN@x.id' } },
    };
    const [out] = await withAgentCodeOnly(db, [leaky]) as Array<Record<string, any>>;
    expect(out.client_phone).toBeNull();
    expect(out.client_email).toBe('budi@x.id');
    expect(out.vehicle_details.insured).toEqual({ name: 'Budi' });
    expect(out.vehicle_details.plate).toBe('B 1 AB');
    expect(out.agent_code).toBe('AG-0012');
    expect(JSON.stringify(out)).not.toMatch(/7890|agen@x/i);
  });
});

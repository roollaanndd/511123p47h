// v2.62.0 — direktori Mitra di Admin: tabel yang bisa dicari dan disaring.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  agentStatus, countAgentStatuses, filterAgents, matchesAgentQuery,
} from '../../components/admin/agentDirectory';

const A = [
  { id: '1', name: 'Andi Pratama', email: 'andi@gmail.com', phone: '0812-3456-7890', agent_code: 'SP-AG-0412', verified: true, tier: 'GOLD' },
  { id: '2', name: 'Sari Wulandari', email: 'sari@yahoo.com', phone: '+62 813 1111 2222', agent_code: 'SP-AG-1290', verified: false, ktp: '3273011234567890' },
  { id: '3', name: 'Rudi Hartono', email: 'rudi@mail.com', phone: '0821 9999 0000', agent_code: 'SP-AG-0877', verified: true, is_suspended: true },
];

describe('direktori Mitra (v2.62.0)', () => {
  it('status: ditangguhkan menang atas aktif', () => {
    expect(A.map(agentStatus)).toEqual(['active', 'pending', 'suspended']);
  });

  it('mencari nama, email dan kode agen tanpa peduli huruf besar', () => {
    expect(filterAgents(A, { query: 'sari' }).map(a => a.id)).toEqual(['2']);
    expect(filterAgents(A, { query: 'sp-ag-0412' }).map(a => a.id)).toEqual(['1']);
    expect(filterAgents(A, { query: 'RUDI@MAIL' }).map(a => a.id)).toEqual(['3']);
  });

  it('mencari nomor HP dengan format apa pun dan NIK', () => {
    expect(matchesAgentQuery(A[0], '+62 812 3456')).toBe(true);
    expect(matchesAgentQuery(A[1], '0813-1111')).toBe(true);
    expect(matchesAgentQuery(A[1], '32730112')).toBe(true);
    expect(matchesAgentQuery(A[0], '123')).toBe(false);
  });

  it('saring status dan tier, lalu hitung per status', () => {
    expect(filterAgents(A, { status: 'pending' }).map(a => a.id)).toEqual(['2']);
    expect(filterAgents(A, { status: 'active' }).map(a => a.id)).toEqual(['1']);
    expect(filterAgents(A, { tier: 'GOLD' }).map(a => a.id)).toEqual(['1']);
    expect(countAgentStatuses(A)).toEqual({ all: 3, pending: 1, active: 1, suspended: 1 });
  });

  it('layar Mitra memakai tabel dan panel detail, bukan kartu per mitra', () => {
    const src = readFileSync('components/admin/AdminViews.tsx', 'utf8');
    const view = src.slice(src.indexOf('export const AgentManagementView'), src.indexOf('// ── Claims Admin View'));
    expect(view).toMatch(/<DataTable/);
    expect(view).toMatch(/<DetailDrawer/);
    expect(view).toMatch(/<FilterBar/);
    expect(view).not.toMatch(/const AgentRow/);
  });
});

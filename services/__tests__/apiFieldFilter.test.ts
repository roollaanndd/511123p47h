/**
 * apiFieldFilter.test.ts — aturan API #2 (field filtering) & #5 (misconfig).
 *
 * Mengunci perbaikan audit API 2026-12-12:
 *  - get_my_orders/cancel_my_order: komisi & koin agen tidak bocor ke nasabah.
 *  - admin_get_agent_detail: hash/salt PIN tidak ikut profil agen (OPERATOR
 *    pun memanggil aksi ini).
 *  - admin_backup_export: hash PIN + kredensial API insurer disensor.
 *  - quotations-gateway: tidak ada pesan DB mentah ke klien, fallback email
 *    hanya untuk alamat terkonfirmasi, payload dibatasi 64 KB.
 *  - Telegram (parse_mode HTML): nama/telepon publik di-escape.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  stripAgentEarnings,
  redactBackupRows,
  escapeTelegramHtml,
  ORDER_AGENT_EARNING_FIELDS,
} from '../../supabase/functions/_shared/fieldFilter.ts';
import { handleQuotationsAction } from '../../supabase/functions/data-gateway/actions/quotations.ts';

const FN = join(process.cwd(), 'supabase/functions');
const read = (rel: string) => readFileSync(join(FN, rel), 'utf8');

function caseBlock(source: string, action: string): string {
  const start = source.indexOf(`case '${action}'`);
  expect(start, `case ${action} tidak ditemukan`).toBeGreaterThanOrEqual(0);
  const rest = source.slice(start + 1);
  const next = rest.indexOf("case '");
  return next === -1 ? rest : rest.slice(0, next);
}

describe('stripAgentEarnings', () => {
  const order = (agent_id: string) => ({
    id: `o-${agent_id}`, agent_id, client_id: 'cust-1',
    total_premium: 1_000_000, commission_amount: 100_000, commission_rate: 0.1, coin_reward: 50,
  });

  it('nasabah tidak melihat komisi/koin agen pada order yang dijual agen', () => {
    const [row] = stripAgentEarnings([order('agent-9')], ['cust-1', 'auth-cust']);
    for (const k of ORDER_AGENT_EARNING_FIELDS) expect(row).not.toHaveProperty(k);
    expect(row.total_premium).toBe(1_000_000);
    expect(row.id).toBe('o-agent-9');
  });

  it('agen pemilik order tetap melihat komisinya (termasuk id legacy)', () => {
    const rows = stripAgentEarnings([order('agent-1'), order('auth-1')], ['agent-1', 'auth-1']);
    expect(rows[0].commission_amount).toBe(100_000);
    expect(rows[1].coin_reward).toBe(50);
  });

  it('tidak memutasi baris asli dan aman untuk null', () => {
    const src = [order('agent-9')];
    stripAgentEarnings(src, ['cust-1']);
    expect(src[0].commission_amount).toBe(100_000);
    expect(stripAgentEarnings(null, ['x'])).toEqual([]);
  });

  it('alasan penolakan dan jejak perbaikan order mitra hanya untuk mitranya', () => {
    const src = {
      ...order('agent-9'), insurer_decision: 'DECLINED', insurer_decision_notes: 'KTP tidak cocok', reviewer_notes: 'Insurer DECLINED: KTP tidak cocok',
      vehicle_details: { make: 'Toyota', revisions: [{ no: 1 }], insurer_request: { kind: 'NOTE' }, sppa_consent_history: [{}] },
    };
    const [nasabah] = stripAgentEarnings([src], ['cust-1']);
    expect(JSON.stringify(nasabah)).not.toContain('KTP tidak cocok');
    expect(nasabah.vehicle_details).toEqual({ make: 'Toyota' });
    expect(nasabah.insurer_decision).toBe('DECLINED');
    const [mitra] = stripAgentEarnings([src], ['agent-9']);
    expect(mitra).toBe(src);
  });

  it('agent_id kosong tidak cocok dengan id kosong pemanggil', () => {
    const [row] = stripAgentEarnings([{ ...order(''), agent_id: null }], ['']);
    expect(row).not.toHaveProperty('commission_amount');
  });
});

describe('redactBackupRows', () => {
  it('membuang hash/salt PIN dari sp_users', () => {
    const [u] = redactBackupRows('sp_users', [{ id: 'u1', email: 'a@b.co', pin_hash: 'h', pin_salt: 's' }]);
    expect(u).toEqual({ id: 'u1', email: 'a@b.co' });
  });

  it('membuang kredensial API insurer', () => {
    const [c] = redactBackupRows('sp_insurer_api_configs', [{
      id: 'c1', insurer_id: 'i1', endpoint_url: 'https://x', api_key: 'k', webhook_secret: 'w', partner_key_hash: 'p', partner_key_prefix: 'sp_ins_live_ab…',
    }]);
    expect(c).not.toHaveProperty('api_key');
    expect(c).not.toHaveProperty('webhook_secret');
    expect(c).not.toHaveProperty('partner_key_hash');
    expect(c.partner_key_prefix).toBe('sp_ins_live_ab…');
  });

  it('tabel lain tidak diubah', () => {
    const rows = [{ id: 'o1', total_premium: 1 }];
    expect(redactBackupRows('sp_policy_orders', rows)).toBe(rows);
  });
});

describe('escapeTelegramHtml', () => {
  it('menetralkan tag HTML', () => {
    expect(escapeTelegramHtml('<a href="https://evil">klik</a> & co'))
      .toBe('&lt;a href="https://evil"&gt;klik&lt;/a&gt; &amp; co');
    expect(escapeTelegramHtml(null)).toBe('');
  });
});

describe('confirm_public_quotation — notifikasi Telegram', () => {
  it('nama & telepon dari publik di-escape sebelum dikirim', async () => {
    const sent: string[] = [];
    const q = { id: 'q1', code: 'ABCDEFGH12', quotation_number: 'QS-1', status: 'SENT', agent_name: 'Agen', total_premium: 1, valid_until: null, link_expires_at: null };
    const db = {
      from: () => ({
        select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: q, error: null }) }) }),
        update: () => ({ eq: async () => ({ error: null }) }),
      }),
    };
    const res = await handleQuotationsAction('confirm_public_quotation', {
      db,
      params: { code: 'ABCDEFGH12', name: '<a href="https://evil">Budi</a>', phone: '<b>0812</b>' },
      caller: { authId: '', email: '', spUser: null, role: null, isAdmin: false, ownerId: '', ownerIds: [] },
      sendTelegram: (t: string) => { sent.push(t); },
      logActivity: () => {},
      checkRateLimit: async () => true,
      RESEND_KEY: '',
    } as never);
    expect(res?.status).toBe(200);
    expect(sent).toHaveLength(1);
    expect(sent[0]).not.toContain('<a href');
    expect(sent[0]).not.toContain('<b>0812');
    expect(sent[0]).toContain('&lt;a href="https://evil"&gt;Budi&lt;/a&gt;');
  });
});

describe('wiring di data-gateway (bentuk guard di sumber)', () => {
  it('get_my_orders & cancel_my_order menyaring penghasilan agen', () => {
    const src = read('data-gateway/actions/orders.ts');
    expect(caseBlock(src, 'get_my_orders')).toContain('stripAgentEarnings(data, caller.ownerIds)');
    expect(caseBlock(src, 'cancel_my_order')).toContain('stripAgentEarnings([data], caller.ownerIds)');
  });

  it('admin_get_agent_detail tidak mengembalikan baris sp_users mentah', () => {
    const block = caseBlock(read('data-gateway/actions/agents.ts'), 'admin_get_agent_detail');
    expect(block).toContain('stripUserSecrets(agent)');
    expect(block).not.toMatch(/data:\s*\{\s*agent,/);
  });

  it('admin_backup_export menyensor rahasia per tabel', () => {
    const block = caseBlock(read('data-gateway/actions/admin.ts'), 'admin_backup_export');
    expect(block).toContain('redactBackupRows(t, data)');
  });

  it('documents_signed_url tidak meneruskan pesan storage mentah', () => {
    const block = caseBlock(read('data-gateway/actions/documents.ts'), 'documents_signed_url');
    expect(block).not.toContain('error?.message');
    expect(block).toContain('safeError(');
  });
});

describe('quotations-gateway (misconfig & identitas)', () => {
  const src = read('quotations-gateway/index.ts');

  it('tidak ada error.message / e.message mentah dalam respons', () => {
    expect(src).not.toMatch(/json\(\{\s*error:\s*[a-zA-Z]+\.message/);
    expect(src).not.toMatch(/String\(\(e as Error\)\?\.message/);
    expect(src).toContain('safeError(');
  });

  it('fallback email hanya untuk alamat terkonfirmasi', () => {
    expect(src).toMatch(/!spUser && email && canUseEmailIdentity\(/);
  });

  it('payload kuotasi dibatasi 64 KB dan harus objek', () => {
    expect(src).toContain('65_536');
    expect(src).toContain('Invalid quotation payload');
  });

  it('Telegram memakai escape untuk input publik', () => {
    expect(src).toContain('escapeTelegramHtml(name)');
  });
});

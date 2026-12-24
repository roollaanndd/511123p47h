// actionAccess.test.ts: matriks peran untuk SETIAP action data-gateway (SEC-02).
//
// Dispatcher hanya meneruskan action yang punya keputusan akses di
// _shared/actionAccess.ts. Tes ini membaca sumber semua modul action, jadi
// action baru tanpa keputusan membuat tes gagal sebelum sampai ke produksi.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  ACTION_ACCESS, INSURER_ACCOUNT_ACTIONS, STAFF_ROLES, FINANCE_ROLES, CORE_ADMIN_ROLES,
  decideActionAccess, rolesFor,
} from '../../supabase/functions/_shared/actionAccess';

const GATEWAY = join(process.cwd(), 'supabase/functions/data-gateway');
const ACTIONS = join(GATEWAY, 'actions');
const index = readFileSync(join(GATEWAY, 'index.ts'), 'utf8');

/** `case '...'` di actions/ yang bukan nama action (switch atas nama kolom). */
const NOT_ACTIONS = new Set([
  'name', 'company_name', 'phone', 'company_reg_no', 'company_industry',
  'company_address', 'company_npwp', 'pic_ktp',
]);

function routedActions(): Set<string> {
  const found = new Set<string>();
  for (const file of readdirSync(ACTIONS).filter((f) => f.endsWith('.ts'))) {
    const src = readFileSync(join(ACTIONS, file), 'utf8');
    for (const re of [
      /^\s*case '([a-z0-9_]+)'/gm,
      /\baction\s*[!=]==\s*'([a-z0-9_]+)'/g,
      /^(?:export )?const [A-Z_]*ACTION(?:_KEY)?\s*=\s*'([a-z0-9_]+)'/gm,
    ]) for (const m of src.matchAll(re)) if (!NOT_ACTIONS.has(m[1])) found.add(m[1]);
  }
  return found;
}

const EVERY_ROLE = [
  'MASTER_ADMIN', 'ADMIN', 'FINANCE', 'FINANCE_MANAGER', 'FINANCE_DIRECTOR',
  'OPERATOR', 'MARKETING', 'INSURANCE_ADMIN', 'AGENT', 'CUSTOMER', 'B2B_CLIENT',
];

describe('kelengkapan tabel akses', () => {
  const routed = routedActions();

  it('pemindai menemukan action dari semua bentuk penulisan', () => {
    expect(routed.size).toBeGreaterThan(200);
    for (const a of ['admin_list_users', 'request_password_reset', 'send_welcome_email', 'list_workshop_partners']) {
      expect(routed.has(a), a).toBe(true);
    }
  });

  it('setiap action yang dirutekan punya keputusan akses', () => {
    const missing = [...routed].filter((a) => !(a in ACTION_ACCESS)).sort();
    expect(missing, 'Tambahkan ke ACTION_ACCESS di _shared/actionAccess.ts').toEqual([]);
  });

  it('tidak ada keputusan untuk action yang sudah tidak ada', () => {
    expect(Object.keys(ACTION_ACCESS).filter((a) => !routed.has(a)).sort()).toEqual([]);
  });

  it('daftar publik dan internal di dispatcher sama dengan tabel', () => {
    const setOf = (name: string) => {
      const body = index.match(new RegExp(`const ${name} = new Set\\(\\[([\\s\\S]*?)\\]\\)`))![1];
      return [...body.replace(/\/\/.*$/gm, '').matchAll(/'([a-z0-9_]+)'/g)].map((m) => m[1]).sort();
    };
    const level = (l: string) => Object.keys(ACTION_ACCESS).filter((a) => ACTION_ACCESS[a] === l).sort();
    expect(setOf('PUBLIC_ACTIONS')).toEqual(level('public'));
    expect(setOf('INTERNAL_SERVICE_ACTIONS')).toEqual(level('internal'));
  });
});

describe('matriks peran', () => {
  const guarded = Object.keys(ACTION_ACCESS).filter((a) => !['public', 'internal'].includes(ACTION_ACCESS[a] as string));

  it.each(guarded)('%s', (action) => {
    const allowed = rolesFor(action);
    for (const role of EVERY_ROLE) {
      const d = decideActionAccess(action, role);
      const expected = role === 'INSURANCE_ADMIN'
        ? INSURER_ACCOUNT_ACTIONS.has(action)
        : allowed === null || allowed.includes(role);
      expect(d.allowed, `${role} → ${action}`).toBe(expected);
      if (!d.allowed) expect(d).toMatchObject({ status: 403 });
    }
  });

  it('INSURANCE_ADMIN tidak pernah bisa memanggil action staf', () => {
    for (const a of guarded.filter((x) => rolesFor(x) !== null)) {
      const d = decideActionAccess(a, 'INSURANCE_ADMIN');
      expect(d.allowed, a).toBe(false);
      expect(d).toMatchObject({ code: 'USE_INSURER_APP' });
    }
    expect([...INSURER_ACCOUNT_ACTIONS].sort()).toEqual(['ensure_profile', 'get_my_profile']);
  });

  it('nama action staf selalu dibatasi peran', () => {
    for (const a of guarded.filter((x) => /^(admin|master|finance|staff)_/.test(x))) {
      // admin_list_clients dipakai agen untuk nasabahnya sendiri (disaring agent_id).
      if (a === 'admin_list_clients') continue;
      expect(rolesFor(a), a).not.toBeNull();
      for (const role of ['AGENT', 'CUSTOMER', 'B2B_CLIENT']) {
        expect(decideActionAccess(a, role).allowed, `${role} → ${a}`).toBe(false);
      }
    }
  });

  it('angka pendapatan SurePath hanya untuk finance dan admin, bukan OPERATOR', () => {
    for (const a of ['admin_stats', 'admin_analytics_data', 'admin_transaksi_overview', 'admin_list_payments',
      'admin_policy_revenue_report', 'admin_financial_detail', 'admin_list_commissions']) {
      expect(decideActionAccess(a, 'OPERATOR').allowed, a).toBe(false);
      for (const r of FINANCE_ROLES) expect(decideActionAccess(a, r).allowed, `${r} ${a}`).toBe(true);
    }
  });

  it('rate OJK hanya ADMIN dan MASTER_ADMIN', () => {
    for (const a of ['admin_save_ojk_rate_set', 'admin_activate_ojk_rate_set', 'admin_delete_ojk_rate_set']) {
      expect(EVERY_ROLE.filter((r) => decideActionAccess(a, r).allowed)).toEqual([...CORE_ADMIN_ROLES]);
    }
  });

  it('semua action yang dipakai portal operator tetap terbuka untuk OPERATOR', () => {
    const src = readFileSync(join(process.cwd(), 'services/operatorService.ts'), 'utf8');
    const used = [...src.matchAll(/callGateway\('([a-z0-9_]+)'/g)].map((m) => m[1]);
    expect(used.length).toBeGreaterThan(10);
    for (const a of used) expect(decideActionAccess(a, 'OPERATOR').allowed, a).toBe(true);
  });

  it('action yang tidak dikenal ditolak, juga nama bawaan objek', () => {
    for (const a of ['admin_drop_everything', 'constructor', '__proto__', 'toString']) {
      expect(decideActionAccess(a, 'MASTER_ADMIN'), a).toMatchObject({ allowed: false, status: 400 });
    }
  });

  it('pemanggil tanpa profil hanya bisa action pengguna biasa', () => {
    expect(decideActionAccess('ensure_profile', null).allowed).toBe(true);
    expect(decideActionAccess('admin_list_users', null).allowed).toBe(false);
  });
});

describe('dispatcher memakai tabel ini', () => {
  it('INSURANCE_ADMIN bukan staf di gateway maupun di _shared/auth.ts', () => {
    expect(STAFF_ROLES).not.toContain('INSURANCE_ADMIN');
    expect(index).toContain('isAdmin: STAFF_ROLES.includes');
    const auth = readFileSync(join(process.cwd(), 'supabase/functions/_shared/auth.ts'), 'utf8');
    expect(auth.match(/const ADMIN_ROLES = \[([^\]]+)\]/)![1]).not.toContain('INSURANCE_ADMIN');
  });

  it('gerbang akses berjalan sebelum action diteruskan ke modul', () => {
    const gate = index.indexOf('decideActionAccess(action');
    expect(gate).toBeGreaterThan(0);
    expect(gate).toBeLessThan(index.indexOf('await handleUsersAction(action'));
  });

  it.each(['submit-policy-insurer', 'send-insurer-email', 'ai-policy-review'])('%s memakai adminOnly', (fn) => {
    const src = readFileSync(join(process.cwd(), `supabase/functions/${fn}/index.ts`), 'utf8');
    expect(src).toContain('adminOnly(caller!');
  });
});

// Hapus akun mandiri (v2.28.0) — kontrak yang menentukan apakah fitur ini aman
// dan memenuhi kebijakan toko:
//
//   1. Hanya CUSTOMER dan AGENT yang bisa meminta untuk dirinya sendiri, dan
//      wajib mengetik HAPUS. Akun internal/korporat ditolak.
//   2. Permintaan langsung menonaktifkan akun (deletion_requested_at + blokir
//      login) dan idempoten.
//   3. Hanya admin inti (isCoreAdmin) yang bisa melihat dan memproses antrean.
//   4. Persetujuan menganonimkan sp_users (tidak menghapus barisnya, karena
//      dompet/penarikan CASCADE dan polis mengacu ke id-nya) lalu menghapus
//      akun auth. Mitra dengan saldo atau penarikan terbuka ditolak.
//   5. Penolakan wajib beralasan dan mengaktifkan akun kembali.
import { describe, it, expect, vi } from 'vitest';
import {
  handleAccountDeletionAction,
  anonymisedProfilePatch,
} from '../../supabase/functions/data-gateway/actions/accountDeletion.ts';
import { purgeUserFiles } from '../../supabase/functions/data-gateway/actions/accountFilePurge.ts';
import { approveBlockReason, deletionDueDate } from '../../components/admin/AccountDeletionQueue';
import { nativeRouteDecision } from '../../src/app/routes/native';

type Row = Record<string, any>;
type Write = { table: string; op: string; row?: Row; filters: Row };

function makeDb(tables: Record<string, Row[]> = {}, files: Record<string, string[]> = {}, storageFail = false) {
  const writes: Write[] = [];
  const authCalls: Array<{ fn: string; args: unknown[] }> = [];
  const removed: Record<string, string[]> = {};

  // Storage tiruan: `files[bucket]` berisi path objek lengkap. list(prefix)
  // mengembalikan anak langsung; folder ditandai id null seperti Supabase.
  const storage = {
    from(bucket: string) {
      return {
        async list(prefix: string) {
          if (storageFail) return { data: null, error: { message: 'boom' } };
          const kids = new Map<string, string | null>();
          for (const path of files[bucket] ?? []) {
            if (!path.startsWith(`${prefix}/`)) continue;
            const rest = path.slice(prefix.length + 1).split('/');
            kids.set(rest[0], rest.length === 1 ? `obj-${path}` : null);
          }
          return { data: [...kids].map(([name, id]) => ({ name, id })), error: null };
        },
        async remove(paths: string[]) {
          (removed[bucket] ??= []).push(...paths);
          return { data: null, error: null };
        },
      };
    },
  };

  function from(table: string) {
    const state: { mode: string; eq: Row; inFilters: Array<[string, unknown[]]>; row?: Row; single: boolean; done: boolean; result?: any } = {
      mode: 'select', eq: {}, inFilters: [], single: false, done: false,
    };
    const matches = (r: Row) =>
      Object.entries(state.eq).every(([k, v]) => r[k] === v)
      && state.inFilters.every(([k, vals]) => vals.includes(r[k]));

    const finish = () => {
      if (state.done) return state.result;
      state.done = true;
      const filters = { ...state.eq };
      let data: any = null;
      if (state.mode === 'insert') {
        writes.push({ table, op: 'insert', row: state.row, filters });
        data = { id: 'req-new', ...state.row };
      } else if (state.mode === 'update') {
        writes.push({ table, op: 'update', row: state.row, filters });
        data = null;
      } else if (state.mode === 'delete') {
        writes.push({ table, op: 'delete', filters: { ...filters, in: state.inFilters } });
        data = null;
      } else {
        const rows = (tables[table] ?? []).filter(matches);
        data = state.single ? (rows[0] ?? null) : rows;
      }
      state.result = { data, error: null };
      return state.result;
    };

    const chain: any = {
      select() { return chain; },
      eq(k: string, v: unknown) { state.eq[k] = v; return chain; },
      in(k: string, vals: unknown[]) { state.inFilters.push([k, vals]); return chain; },
      order() { return chain; },
      limit() { return chain; },
      maybeSingle() { state.single = true; return Promise.resolve(finish()); },
      single() { state.single = true; return Promise.resolve(finish()); },
      insert(row: Row) { state.mode = 'insert'; state.row = row; return chain; },
      update(row: Row) { state.mode = 'update'; state.row = row; return chain; },
      delete() { state.mode = 'delete'; return chain; },
      then(resolve: (v: any) => void, reject?: (e: unknown) => void) {
        try { resolve(finish()); } catch (e) { reject?.(e); }
      },
    };
    return chain;
  }

  return {
    writes,
    authCalls,
    removed,
    storage,
    from,
    auth: {
      admin: {
        updateUserById: async (...args: unknown[]) => { authCalls.push({ fn: 'updateUserById', args }); return { data: null, error: null }; },
        deleteUser: async (...args: unknown[]) => { authCalls.push({ fn: 'deleteUser', args }); return { data: null, error: null }; },
      },
    },
  };
}

function makeCtx(opts: { role: string; isCoreAdmin?: boolean; params?: Row; tables?: Record<string, Row[]>; files?: Record<string, string[]>; storageFail?: boolean; rateOk?: boolean }) {
  const db = makeDb(opts.tables, opts.files, opts.storageFail);
  const ctx = {
    db,
    params: opts.params ?? {},
    caller: {
      authId: 'auth-1',
      email: 'u@example.com',
      spUser: { id: 'user-1', role: opts.role },
      role: opts.role,
      isAdmin: true,
      isCoreAdmin: opts.isCoreAdmin ?? false,
      isRateAdmin: false,
      isFinanceAdmin: false,
      userMetadata: null,
      ownerId: 'user-1',
      ownerIds: ['user-1'],
      emailConfirmedAt: null,
    },
    reqIp: '203.0.113.10',
    reqUserAgent: 'vitest',
    sendTelegram: vi.fn(),
    logActivity: vi.fn(),
    checkRateLimit: vi.fn(async () => opts.rateOk ?? true),
    RESEND_KEY: '',
  };
  return { db, ctx: ctx as never };
}

const run = (action: string, ctx: never) => handleAccountDeletionAction(action, ctx) as Promise<{ status: number; body: any }>;

describe('request_account_deletion', () => {
  it('mengabaikan aksi lain', async () => {
    const { ctx } = makeCtx({ role: 'CUSTOMER' });
    expect(await handleAccountDeletionAction('get_policies', ctx)).toBeNull();
  });

  for (const role of ['ADMIN', 'MASTER_ADMIN', 'OPERATOR', 'B2B_CLIENT', 'INSURANCE_ADMIN', 'MARKETING']) {
    it(`menolak peran ${role}`, async () => {
      const { ctx, db } = makeCtx({ role, params: { confirm: 'HAPUS' } });
      const res = await run('request_account_deletion', ctx);
      expect(res.status).toBe(403);
      expect(res.body.code).toBe('ACCOUNT_DELETION_NOT_SELF_SERVICE');
      expect(db.writes).toHaveLength(0);
    });
  }

  it('wajib mengetik HAPUS', async () => {
    const { ctx, db } = makeCtx({ role: 'CUSTOMER', params: { confirm: 'ya' } });
    const res = await run('request_account_deletion', ctx);
    expect(res.status).toBe(400);
    expect(db.writes).toHaveLength(0);
  });

  it('menghormati rate limit', async () => {
    const { ctx } = makeCtx({ role: 'AGENT', params: { confirm: 'HAPUS' }, rateOk: false });
    expect((await run('request_account_deletion', ctx)).status).toBe(429);
  });

  it('membuat permintaan, menonaktifkan akun dan memblokir login', async () => {
    const { ctx, db } = makeCtx({ role: 'AGENT', params: { confirm: 'hapus', reason: '  pindah app  ', source: 'WEB' } });
    const res = await run('request_account_deletion', ctx);
    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('PENDING');

    const insert = db.writes.find(w => w.table === 'sp_account_deletion_requests' && w.op === 'insert');
    expect(insert?.row).toMatchObject({ user_id: 'user-1', auth_id: 'auth-1', role: 'AGENT', source: 'WEB', reason: 'pindah app', status: 'PENDING' });
    // Tidak menyalin nama/email ke tabel antrean.
    expect(Object.keys(insert?.row ?? {})).not.toContain('email');

    const deactivate = db.writes.find(w => w.table === 'sp_users' && w.op === 'update');
    expect(deactivate?.filters).toEqual({ id: 'user-1' });
    expect(deactivate?.row?.deletion_requested_at).toBeTruthy();

    expect(db.authCalls).toEqual([{ fn: 'updateUserById', args: ['auth-1', { ban_duration: '876000h' }] }]);
  });

  it('idempoten: permintaan terbuka dipakai ulang', async () => {
    const { ctx, db } = makeCtx({
      role: 'CUSTOMER',
      params: { confirm: 'HAPUS' },
      tables: { sp_account_deletion_requests: [{ id: 'req-old', user_id: 'user-1', status: 'PENDING', requested_at: '2026-12-01T00:00:00Z' }] },
    });
    const res = await run('request_account_deletion', ctx);
    expect(res.body.data.id).toBe('req-old');
    expect(db.writes.some(w => w.op === 'insert')).toBe(false);
  });
});

describe('antrean admin', () => {
  it('menolak non-admin inti', async () => {
    for (const action of ['admin_list_deletion_requests', 'admin_process_deletion_request']) {
      const { ctx } = makeCtx({ role: 'FINANCE', isCoreAdmin: false, params: { request_id: 'r', decision: 'APPROVE' } });
      expect((await run(action, ctx)).status).toBe(403);
    }
  });

  it('daftar memuat saldo dan penarikan terbuka mitra', async () => {
    const { ctx } = makeCtx({
      role: 'ADMIN', isCoreAdmin: true, params: { status: 'PENDING' },
      tables: {
        sp_account_deletion_requests: [{ id: 'r1', user_id: 'agent-1', role: 'AGENT', status: 'PENDING', requested_at: '2026-12-01T00:00:00Z' }],
        sp_users: [{ id: 'agent-1', name: 'Sari', email: 's@example.com', phone: '0812' }],
        sp_agent_wallets: [{ agent_id: 'agent-1', balance: 150000 }],
        sp_withdrawals: [{ agent_id: 'agent-1', status: 'PENDING_L1' }, { agent_id: 'agent-1', status: 'PAID' }],
      },
    });
    const res = await run('admin_list_deletion_requests', ctx);
    expect(res.body.data[0]).toMatchObject({ id: 'r1', user: { name: 'Sari' }, wallet_balance: 150000, open_withdrawals: 1 });
  });

  const pendingReq = (role: string) => ({ id: 'r1', user_id: 'u-9', auth_id: 'auth-9', role, status: 'PENDING' });

  it('menolak tanpa alasan', async () => {
    const { ctx } = makeCtx({ role: 'ADMIN', isCoreAdmin: true, params: { request_id: 'r1', decision: 'REJECT' }, tables: { sp_account_deletion_requests: [pendingReq('CUSTOMER')] } });
    expect((await run('admin_process_deletion_request', ctx)).status).toBe(400);
  });

  it('penolakan mengaktifkan akun kembali', async () => {
    const { ctx, db } = makeCtx({ role: 'ADMIN', isCoreAdmin: true, params: { request_id: 'r1', decision: 'REJECT', note: 'salah tekan' }, tables: { sp_account_deletion_requests: [pendingReq('CUSTOMER')] } });
    const res = await run('admin_process_deletion_request', ctx);
    expect(res.body.data.status).toBe('REJECTED');
    expect(db.writes.find(w => w.table === 'sp_users')?.row).toMatchObject({ deletion_requested_at: null });
    expect(db.authCalls).toEqual([{ fn: 'updateUserById', args: ['auth-9', { ban_duration: 'none' }] }]);
  });

  it('permintaan yang sudah diproses tidak bisa diproses lagi', async () => {
    const { ctx } = makeCtx({ role: 'ADMIN', isCoreAdmin: true, params: { request_id: 'r1', decision: 'APPROVE' }, tables: { sp_account_deletion_requests: [{ ...pendingReq('CUSTOMER'), status: 'COMPLETED' }] } });
    expect((await run('admin_process_deletion_request', ctx)).status).toBe(409);
  });

  it('mitra dengan saldo komisi tidak bisa disetujui', async () => {
    const { ctx, db } = makeCtx({
      role: 'ADMIN', isCoreAdmin: true, params: { request_id: 'r1', decision: 'APPROVE' },
      tables: { sp_account_deletion_requests: [pendingReq('AGENT')], sp_agent_wallets: [{ agent_id: 'u-9', balance: 1 }] },
    });
    const res = await run('admin_process_deletion_request', ctx);
    expect(res.status).toBe(409);
    expect(res.body.code).toBe('ACCOUNT_DELETION_WALLET_BALANCE');
    expect(db.writes).toHaveLength(0);
    expect(db.authCalls).toHaveLength(0);
  });

  it('mitra dengan penarikan terbuka tidak bisa disetujui', async () => {
    const { ctx } = makeCtx({
      role: 'ADMIN', isCoreAdmin: true, params: { request_id: 'r1', decision: 'APPROVE' },
      tables: { sp_account_deletion_requests: [pendingReq('AGENT')], sp_withdrawals: [{ id: 'w1', agent_id: 'u-9', status: 'APPROVED' }] },
    });
    expect((await run('admin_process_deletion_request', ctx)).body.code).toBe('ACCOUNT_DELETION_OPEN_WITHDRAWAL');
  });

  it('persetujuan menganonimkan profil dan menghapus akun login, bukan baris sp_users', async () => {
    const { ctx, db } = makeCtx({ role: 'MASTER_ADMIN', isCoreAdmin: true, params: { request_id: 'r1', decision: 'APPROVE' }, tables: { sp_account_deletion_requests: [pendingReq('CUSTOMER')] } });
    const res = await run('admin_process_deletion_request', ctx);
    expect(res.body.data.status).toBe('COMPLETED');
    const anon = db.writes.find(w => w.table === 'sp_users');
    expect(anon?.op).toBe('update');
    expect(anon?.row).toMatchObject({ name: 'Akun dihapus', phone: null, ktp: null, address: null, email: 'deleted-u-9@deleted.invalid' });
    expect(db.writes.some(w => w.op === 'delete')).toBe(false);
    expect(db.authCalls).toEqual([{ fn: 'deleteUser', args: ['auth-9'] }]);
  });

  it('persetujuan menghapus foto profil, KTP dan dokumen KYC milik pengguna saja', async () => {
    const { ctx, db } = makeCtx({
      role: 'ADMIN', isCoreAdmin: true, params: { request_id: 'r1', decision: 'APPROVE' },
      tables: { sp_account_deletion_requests: [pendingReq('AGENT')] },
      files: {
        'agent-profiles': ['u-9/avatar.jpg', 'u-10/avatar.jpg'],
        'agent-docs': ['u-9/ktp.png'],
        'kyc-documents': ['u-9/ktp/a.jpg', 'u-9/selfie_ktp/b.jpg', 'u-90/ktp/c.jpg'],
      },
    });
    const res = await run('admin_process_deletion_request', ctx);
    expect(res.body.data.status).toBe('COMPLETED');
    expect(db.removed).toEqual({
      'agent-profiles': ['u-9/avatar.jpg'],
      'agent-docs': ['u-9/ktp.png'],
      'kyc-documents': ['u-9/ktp/a.jpg', 'u-9/selfie_ktp/b.jpg'],
    });
  });

  it('gagal menghapus berkas: akun tidak dianonimkan dan permintaan tetap PENDING', async () => {
    const { ctx, db } = makeCtx({
      role: 'ADMIN', isCoreAdmin: true, params: { request_id: 'r1', decision: 'APPROVE' },
      tables: { sp_account_deletion_requests: [pendingReq('CUSTOMER')] },
      storageFail: true,
    });
    const res = await run('admin_process_deletion_request', ctx);
    expect(res.status).toBe(502);
    expect(res.body.code).toBe('ACCOUNT_DELETION_FILES_FAILED');
    expect(db.writes).toHaveLength(0);
    expect(db.authCalls).toHaveLength(0);
  });
});

describe('purgeUserFiles — R2', () => {
  const cfg = { accountId: 'acc', accessKeyId: 'AK', secretAccessKey: 'SK', bucket: 'b' };

  it('menghapus objek R2 milik mitra dan baris registrinya', async () => {
    const db = makeDb({ sp_documents: [
      { id: 'd1', entity_type: 'agent', entity_id: 'u-9', bucket: 'r2', path: 'agent/u-9/KTP/x.jpg' },
      { id: 'd2', entity_type: 'agent', entity_id: 'u-8', bucket: 'r2', path: 'agent/u-8/KTP/y.jpg' },
    ] });
    const calls: Array<{ url: string; method?: string }> = [];
    const fetchImpl = (async (url: string, init?: RequestInit) => {
      calls.push({ url, method: init?.method });
      return new Response(null, { status: 204 });
    }) as unknown as typeof fetch;
    const out = await purgeUserFiles(db, 'u-9', cfg, fetchImpl);
    expect(out.r2).toBe(1);
    expect(out.registryRows).toBe(1);
    expect(calls).toHaveLength(1);
    expect(calls[0].method).toBe('DELETE');
    expect(calls[0].url).toContain('/agent/u-9/KTP/x.jpg?');
    expect(db.writes).toEqual([{ table: 'sp_documents', op: 'delete', filters: { in: [['id', ['d1']]] } }]);
  });

  it('menolak kunci R2 di luar folder pengguna', async () => {
    const db = makeDb({ sp_documents: [
      { id: 'd1', entity_type: 'agent', entity_id: 'u-9', bucket: 'r2', path: 'policy_order/ORD-1/STNK/x.jpg' },
    ] });
    await expect(purgeUserFiles(db, 'u-9', cfg, (async () => new Response(null, { status: 204 })) as unknown as typeof fetch))
      .rejects.toThrow(/di luar folder/);
    expect(db.writes).toHaveLength(0);
  });

  it('gagal bila R2 belum dikonfigurasi padahal ada dokumen R2', async () => {
    const db = makeDb({ sp_documents: [
      { id: 'd1', entity_type: 'agent', entity_id: 'u-9', bucket: 'r2', path: 'agent/u-9/KTP/x.jpg' },
    ] });
    await expect(purgeUserFiles(db, 'u-9', null)).rejects.toThrow(/R2/);
  });

  it('menolak id pengguna yang bisa melebarkan folder', async () => {
    await expect(purgeUserFiles(makeDb(), '', null)).rejects.toThrow();
    await expect(purgeUserFiles(makeDb(), 'a/b', null)).rejects.toThrow();
  });
});

describe('anonymisedProfilePatch', () => {
  it('mengosongkan semua kolom pengenal', () => {
    const p = anonymisedProfilePatch('id-1', '2026-12-13T00:00:00Z');
    for (const k of ['phone', 'ktp', 'address', 'profile_photo_url', 'ktp_document_url', 'fcm_token', 'pin_hash', 'pin_salt', 'pic_ktp', 'company_npwp']) {
      expect(p[k], k).toBeNull();
    }
    expect(p.kyc_docs).toEqual({});
    expect(p.is_suspended).toBe(true);
  });
});

describe('antrean admin — helper UI', () => {
  it('tenggat 30 hari', () => {
    expect(deletionDueDate('2026-12-01T00:00:00Z').toISOString().slice(0, 10)).toBe('2026-12-31');
  });
  it('tombol setujui mati untuk mitra dengan uang yang belum selesai', () => {
    expect(approveBlockReason({ role: 'CUSTOMER', wallet_balance: 999, open_withdrawals: 3 })).toBeNull();
    expect(approveBlockReason({ role: 'AGENT', wallet_balance: 0, open_withdrawals: 0 })).toBeNull();
    expect(approveBlockReason({ role: 'AGENT', wallet_balance: 5000, open_withdrawals: 0 })).toMatch(/Saldo/);
    expect(approveBlockReason({ role: 'AGENT', wallet_balance: 0, open_withdrawals: 1 })).toMatch(/penarikan/);
  });
});

describe('nativeRouteDecision — app toko hanya Nasabah dan Mitra', () => {
  it('halaman legal selalu terbuka', () => {
    for (const p of ['/privacy', '/terms', '/hapus-akun']) {
      expect(nativeRouteDecision(p, null, '/choose-app')).toEqual({ kind: 'pass' });
      expect(nativeRouteDecision(p, { role: 'ADMIN' }, '/admin')).toEqual({ kind: 'pass' });
    }
  });

  it('belum masuk: halaman login nasabah/mitra terbuka, sisanya ke pemilih app', () => {
    expect(nativeRouteDecision('/custapp', null, '')).toEqual({ kind: 'pass' });
    expect(nativeRouteDecision('/agapps', null, '')).toEqual({ kind: 'pass' });
    expect(nativeRouteDecision('/login', null, '')).toEqual({ kind: 'chooser' });
    expect(nativeRouteDecision('/choose-app', null, '')).toEqual({ kind: 'chooser' });
    for (const p of ['/', '/admin', '/operatorapp', '/b2bapps', '/insurerapp', '/financing', '/products', '/marketingapp']) {
      expect(nativeRouteDecision(p, null, ''), p).toEqual({ kind: 'redirect', to: '/choose-app' });
    }
  });

  it('nasabah dan mitra tetap di portalnya', () => {
    expect(nativeRouteDecision('/custapp', { role: 'CUSTOMER' }, '/custapp')).toEqual({ kind: 'pass' });
    expect(nativeRouteDecision('/agapps', { role: 'AGENT' }, '/agapps')).toEqual({ kind: 'pass' });
    expect(nativeRouteDecision('/', { role: 'AGENT' }, '/agapps')).toEqual({ kind: 'pass' });
    expect(nativeRouteDecision('/financing', { role: 'CUSTOMER' }, '/custapp')).toEqual({ kind: 'redirect', to: '/custapp' });
    expect(nativeRouteDecision('/admin', { role: 'AGENT' }, '/agapps')).toEqual({ kind: 'redirect', to: '/agapps' });
  });

  it('akun tim, korporat dan asuransi diarahkan ke versi web', () => {
    for (const role of ['ADMIN', 'MASTER_ADMIN', 'OPERATOR', 'MARKETING', 'B2B_CLIENT', 'INSURANCE_ADMIN', 'FINANCE']) {
      expect(nativeRouteDecision('/custapp', { role }, '/admin'), role).toEqual({ kind: 'webOnly' });
    }
  });
});

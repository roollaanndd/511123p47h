// fakeDb.ts: tiruan kecil supabase-js di memori untuk menguji modul gateway.
// Hanya operator yang dipakai modul yang diuji; operator lain melempar galat
// supaya tes tidak lulus karena filter yang diam-diam diabaikan.
import { join } from 'node:path';
type Row = Record<string, any>;
export interface FakeDb {
  tables: Record<string, Row[]>;
  rpcCalls: Array<{ fn: string; args: Row }>;
  /** Paksa galat: kunci `tabel` atau `rpc:nama`. */
  errors: Record<string, { message: string; code?: string }>;
  from: (t: string) => any;
  rpc: (fn: string, args: Row) => Promise<{ data: any; error: any }>;
}

const get = (r: Row, col: string) => {
  const [base, key] = col.split('->>');
  return key ? r[base]?.[key] : r[base];
};

export function fakeDb(tables: Record<string, Row[]> = {}, rpcs: Record<string, (a: Row) => any> = {}): FakeDb {
  let seq = 0;
  const db: FakeDb = {
    tables, rpcCalls: [], errors: {},
    rpc: async (fn, args) => {
      if (db.errors[`rpc:${fn}`]) return { data: null, error: db.errors[`rpc:${fn}`] };
      db.rpcCalls.push({ fn, args });
      return { data: rpcs[fn] ? rpcs[fn](args) : null, error: null };
    },
    from: (t) => {
      const filters: Array<(r: Row) => boolean> = [];
      let op: 'select' | 'insert' | 'update' | 'delete' = 'select';
      let payload: Row | Row[] = {};
      let max = Infinity;
      const add = (f: (r: Row) => boolean) => { filters.push(f); return q; };
      const run = () => {
        if (db.errors[t]) return { data: null, error: db.errors[t] };
        const rows = (tables[t] ??= []);
        if (op === 'insert') {
          const added = (Array.isArray(payload) ? payload : [payload]).map((r) => ({ id: `new-${++seq}`, ...r }));
          rows.push(...added);
          return { data: added.map((r) => ({ ...r })), error: null };
        }
        const hit = rows.filter((r) => filters.every((f) => f(r))).slice(0, max);
        if (op === 'update') hit.forEach((r) => Object.assign(r, payload));
        if (op === 'delete') tables[t] = rows.filter((r) => !hit.includes(r));
        return { data: hit.map((r) => ({ ...r })), error: null };
      };
      const one = async (strict: boolean) => {
        const r = run();
        if (r.error) return r;
        const row = (r.data as Row[])[0] ?? null;
        return !row && strict ? { data: null, error: { message: 'no rows', code: 'PGRST116' } } : { data: row, error: null };
      };
      const q: any = {
        select: () => q,
        insert: (p: Row) => { op = 'insert'; payload = p; return q; },
        update: (p: Row) => { op = 'update'; payload = p; return q; },
        delete: () => { op = 'delete'; return q; },
        eq: (c: string, v: any) => add((r) => String(get(r, c)) === String(v)),
        neq: (c: string, v: any) => add((r) => String(get(r, c)) !== String(v)),
        in: (c: string, v: any[]) => add((r) => v.map(String).includes(String(get(r, c)))),
        is: (c: string, v: any) => add((r) => (get(r, c) ?? null) === v),
        like: (c: string, v: string) => add((r) => String(get(r, c) ?? '').includes(v.replace(/%/g, ''))),
        ilike: (c: string, v: string) => add((r) => String(get(r, c) ?? '').toLowerCase() === v.replace(/\\/g, '').toLowerCase()),
        upsert: (p: Row) => { op = 'insert'; payload = p; return q; },
        order: () => q,
        limit: (n: number) => { max = n; return q; },
        single: () => one(true),
        maybeSingle: () => one(false),
        then: (ok: any, bad: any) => Promise.resolve(run()).then(ok, bad),
      };
      return q;
    },
  };
  return db;
}

/** GatewayContext secukupnya untuk memanggil modul action. */
export function fakeCtx(db: FakeDb, caller: Row, params: Row = {}, over: Row = {}): any {
  const FINANCE = ['MASTER_ADMIN', 'ADMIN', 'FINANCE', 'FINANCE_MANAGER', 'FINANCE_DIRECTOR'];
  const role = caller.role as string;
  return {
    db, params, reqIp: null, reqUserAgent: null, RESEND_KEY: '',
    sendTelegram: () => {}, logActivity: () => {}, checkRateLimit: async () => true,
    caller: {
      authId: caller.id, email: caller.email ?? 'x@contoh.id', spUser: caller, role,
      isAdmin: [...FINANCE, 'OPERATOR'].includes(role), isFinanceAdmin: FINANCE.includes(role),
      isCoreAdmin: FINANCE.slice(0, 2).includes(role), isRateAdmin: FINANCE.slice(0, 2).includes(role),
      ownerId: caller.id, ownerIds: [caller.id], userMetadata: null, emailConfirmedAt: null,
    },
    ...over,
  };
}

/**
 * Muat modul action gateway lewat jalur yang dihitung, supaya tsc tidak ikut
 * memeriksa berkas khusus Deno (`npm:`, `Deno.env`) yang diimpornya.
 */
export function loadAction(file: string): Promise<any> {
  return import(/* @vite-ignore */ join(process.cwd(), 'supabase/functions/data-gateway/actions', file));
}

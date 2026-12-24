// fakeDb.ts: tiruan kecil supabase-js di memori untuk menguji modul gateway.
// Hanya operator yang dipakai modul yang diuji; operator lain melempar galat
// supaya tes tidak lulus karena filter yang diam-diam diabaikan.
//
// Kolom dicocokkan dengan snapshot produksi (supabase/schema): nama yang tidak
// ada ditolak dengan kode yang sama dengan PostgREST. Tanpa ini, tes hijau untuk
// tulisan yang selalu gagal di produksi (Des 2026).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { selectedColumns } from '../../../scripts/check-db-columns.mjs';
type Row = Record<string, any>;
const readSchema = (file: string) => JSON.parse(readFileSync(join(process.cwd(), 'supabase/schema', file), 'utf8'));
const PRODUCTION: Record<string, string[]> = readSchema('production-columns.json');
const PENDING: Array<{ column: string; migration?: string }> = readSchema('pending-columns.json');
type Schema = Record<string, string[] | null>;
/** Skema setelah migrasi yang masih menunggu diterapkan (`null`: tabel baru, kolom tidak diperiksa). */
export const AFTER_MIGRATION: Schema = structuredClone(PRODUCTION);
for (const { column, migration } of PENDING) {
  const [table, name] = column.split('.');
  if (!migration) continue;
  if (name === '*') AFTER_MIGRATION[table] = null; else AFTER_MIGRATION[table]?.push(name);
}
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

export function fakeDb(
  tables: Record<string, Row[]> = {}, rpcs: Record<string, (a: Row) => any> = {}, schema: Schema = PRODUCTION,
): FakeDb {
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
      let schemaError: { message: string; code: string } | null = !(t in schema)
        ? { code: 'PGRST205', message: `Could not find the table 'public.${t}' in the schema cache` } : null;
      const known = (col: string, code: 'PGRST204' | '42703', table = t) => {
        if (schemaError || !schema[table] || schema[table]?.includes(col)) return;
        schemaError = { code, message: code === 'PGRST204'
          ? `Could not find the '${col}' column of '${table}' in the schema cache` : `column ${table}.${col} does not exist` };
      };
      const written = (p: Row | Row[]) => (Array.isArray(p) ? p : [p]).forEach((r) => Object.keys(r).forEach((k) => known(k, 'PGRST204')));
      const add = (f: (r: Row) => boolean, col: string) => { known(col.split('->')[0], '42703'); filters.push(f); return q; };
      const run = () => {
        if (db.errors[t]) return { data: null, error: db.errors[t] };
        if (schemaError) return { data: null, error: schemaError };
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
        select: (cols?: string) => { selectedColumns(t, cols ?? '').forEach(([table, c]: string[]) => known(c, '42703', table)); return q; },
        insert: (p: Row) => { op = 'insert'; payload = p; written(p); return q; },
        update: (p: Row) => { op = 'update'; payload = p; written(p); return q; },
        delete: () => { op = 'delete'; return q; },
        eq: (c: string, v: any) => add((r) => String(get(r, c)) === String(v), c),
        neq: (c: string, v: any) => add((r) => String(get(r, c)) !== String(v), c),
        in: (c: string, v: any[]) => add((r) => v.map(String).includes(String(get(r, c))), c),
        is: (c: string, v: any) => add((r) => (get(r, c) ?? null) === v, c),
        not: (c: string, op: string, v: any) => {
          if (op !== 'is' || v !== null) throw new Error(`fakeDb: not(${op}) belum didukung`);
          return add((r) => (get(r, c) ?? null) !== null, c);
        },
        gte: (c: string, v: any) => add((r) => get(r, c) >= v, c),
        lte: (c: string, v: any) => add((r) => get(r, c) <= v, c),
        lt: (c: string, v: any) => add((r) => get(r, c) < v, c),
        like: (c: string, v: string) => add((r) => String(get(r, c) ?? '').includes(v.replace(/%/g, '')), c),
        ilike: (c: string, v: string) => add((r) => String(get(r, c) ?? '').toLowerCase() === v.replace(/\\/g, '').toLowerCase(), c),
        upsert: (p: Row) => { op = 'insert'; payload = p; written(p); return q; },
        order: () => q,
        limit: (n: number) => { max = n; return q; },
        range: (from: number, to: number) => { max = to - from + 1; return q; },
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

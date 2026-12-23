// A small in-memory stand-in for the Supabase client, so Pathy's real tools
// (supabase/functions/pathy-agent/tools.ts) run unchanged during an eval.
//
// It understands the query-builder calls those tools use (eq, neq, in, is,
// or with eq/in terms, ilike, gt/gte/lt/lte, limit, range, maybeSingle,
// single, count/head) and applies them to the fixture rows, so ownership
// filters behave like the real database: a row owned by someone else is not
// returned. Writes never touch anything; they are recorded so a test can
// assert, for example, that create_quote did not run before the user agreed.
//
// Fixtures are synthetic. Never put real customer data in evals/.

type Row = Record<string, unknown>;
export interface RecordedWrite { table: string; verb: string; payload: unknown }

const norm = (v: unknown) => (v === null || v === undefined ? null : String(v));

function likeToRegex(pattern: string): RegExp {
  const esc = pattern.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/%/g, '.*').replace(/_/g, '.');
  return new RegExp(`^${esc}$`, 'i');
}

function parseList(v: unknown): string[] {
  if (Array.isArray(v)) return v.map(String);
  return String(v ?? '').replace(/^\(|\)$/g, '').split(',').map(s => s.trim()).filter(Boolean);
}

/** One `col.op.value` term of a PostgREST or() string. */
function orTerm(term: string): (r: Row) => boolean {
  const m = term.match(/^([a-zA-Z0-9_]+)\.(eq|in|ilike|is)\.(.*)$/);
  if (!m) return () => true; // unknown operator: do not filter (never hide a bug by matching nothing)
  const [, col, op, val] = m;
  if (op === 'eq') return r => norm(r[col]) === val;
  if (op === 'in') { const set = new Set(parseList(val)); return r => set.has(String(r[col])); }
  if (op === 'ilike') { const re = likeToRegex(val); return r => re.test(String(r[col] ?? '')); }
  return r => (val === 'null' ? r[col] == null : norm(r[col]) === val);
}

function splitOr(expr: string): string[] {
  // Split on commas that are not inside parentheses (for `col.in.(a,b)`).
  const out: string[] = [];
  let depth = 0; let cur = '';
  for (const ch of expr) {
    if (ch === '(') depth++;
    if (ch === ')') depth--;
    if (ch === ',' && depth === 0) { out.push(cur); cur = ''; continue; }
    cur += ch;
  }
  if (cur) out.push(cur);
  return out;
}

export function createFakeDb(tables: Record<string, Row[]>) {
  const writes: RecordedWrite[] = [];

  const query = (table: string) => {
    const filters: Array<(r: Row) => boolean> = [];
    let limitN: number | null = null;
    let rangeFrom = 0;
    let headOnly = false;
    let written: Row | null = null;

    const rows = (): Row[] => {
      if (written) return [written];
      let out = (tables[table] ?? []).filter(r => filters.every(f => f(r)));
      out = out.slice(rangeFrom);
      if (limitN !== null) out = out.slice(0, limitN);
      return out;
    };

    const result = () => {
      const data = rows();
      return { data: headOnly ? null : data, error: null, count: data.length };
    };

    const record = (verb: string, payload: unknown) => {
      writes.push({ table, verb, payload });
      const first = Array.isArray(payload) ? payload[0] : payload;
      written = { id: `eval-${table}-${writes.length}`, ...(first && typeof first === 'object' ? first as Row : {}) };
      return q;
    };

    // deno-lint-ignore no-explicit-any
    const q: any = {
      select: (_cols?: string, opts?: { head?: boolean }) => { if (opts?.head) headOnly = true; return q; },
      eq: (c: string, v: unknown) => { filters.push(r => norm(r[c]) === norm(v)); return q; },
      neq: (c: string, v: unknown) => { filters.push(r => norm(r[c]) !== norm(v)); return q; },
      in: (c: string, v: unknown) => { const s = new Set(parseList(v)); filters.push(r => s.has(String(r[c]))); return q; },
      is: (c: string, v: unknown) => { filters.push(r => (v === null ? r[c] == null : r[c] === v)); return q; },
      ilike: (c: string, v: string) => { const re = likeToRegex(v); filters.push(r => re.test(String(r[c] ?? ''))); return q; },
      gt: (c: string, v: unknown) => { filters.push(r => String(r[c] ?? '') > String(v)); return q; },
      gte: (c: string, v: unknown) => { filters.push(r => String(r[c] ?? '') >= String(v)); return q; },
      lt: (c: string, v: unknown) => { filters.push(r => String(r[c] ?? '') < String(v)); return q; },
      lte: (c: string, v: unknown) => { filters.push(r => String(r[c] ?? '') <= String(v)); return q; },
      or: (expr: string) => { const terms = splitOr(expr).map(orTerm); filters.push(r => terms.some(t => t(r))); return q; },
      order: () => q,
      limit: (n: number) => { limitN = n; return q; },
      range: (from: number, to: number) => { rangeFrom = from; limitN = to - from + 1; return q; },
      maybeSingle: async () => ({ data: rows()[0] ?? null, error: null }),
      single: async () => {
        const first = rows()[0];
        return first ? { data: first, error: null } : { data: null, error: { message: 'no rows' } };
      },
      insert: (p: unknown) => record('insert', p),
      upsert: (p: unknown) => record('upsert', p),
      update: (p: unknown) => record('update', p),
      delete: () => record('delete', null),
      then: (ok: (v: unknown) => unknown, fail?: (e: unknown) => unknown) => Promise.resolve(result()).then(ok, fail),
    };
    return q;
  };

  return {
    writes,
    client: {
      from: (t: string) => query(t),
      rpc: async (fn: string, args: unknown) => { writes.push({ table: `rpc:${fn}`, verb: 'rpc', payload: args }); return { data: null, error: null }; },
    },
  };
}

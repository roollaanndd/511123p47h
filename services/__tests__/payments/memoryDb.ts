// Database tiruan untuk uji pembayaran: cukup bagian PostgREST yang dipakai
// _shared/payments, indeks unik dari migrasi 20261224120000, dan trigger
// sp_orders_payment_lifecycle produksi (versi ringkas: cair sekali saat order
// ISSUED dan payment_status='PAID').

export type Row = Record<string, any>;
type Filter = (r: Row) => boolean;

export interface MemoryDbOptions {
  /** false = trigger pencairan tidak ada di database. */
  settlementTrigger?: boolean;
  /** false = migrasi 20261224120000 belum diterapkan. */
  readinessRpc?: boolean;
  secrets?: Record<string, string>;
}

const LIVE = ['PENDING', 'INVOICED'];
const isGateway = (p: unknown) => Boolean(p) && p !== 'manual_transfer';

export class MemoryDb {
  tables: Record<string, Row[]> = {};
  /** Setiap pencairan oleh trigger: harus tepat satu per order. */
  walletCredits: Array<{ agent_id: string; order_id: string; amount: number }> = [];
  /** Setiap RPC selain setelan. Kode aplikasi tidak boleh mengkredit dompet. */
  rpcCalls: string[] = [];
  /** Lempar galat sekali pada operasi ini, mis. "update:sp_policy_orders". */
  failOnce = new Set<string>();
  private seq = 0;

  constructor(readonly opts: MemoryDbOptions = {}) {}

  rows(table: string): Row[] { return (this.tables[table] ??= []); }

  seed(table: string, row: Row): Row {
    const full = { id: `${table}-${++this.seq}`, created_at: new Date().toISOString(), deleted_at: null, ...row };
    this.rows(table).push(full);
    return full;
  }

  from(table: string) { return new Query(this, table); }

  async rpc(name: string, args?: Row) {
    if (name === 'get_app_secret') return { data: this.opts.secrets?.[args!.secret_name] ?? null, error: null };
    if (name === 'sp_payment_readiness') {
      return this.opts.readinessRpc === false
        ? { data: null, error: { code: 'PGRST202' } }
        : { data: { settlement_trigger: this.opts.settlementTrigger !== false }, error: null };
    }
    this.rpcCalls.push(name);
    return { data: null, error: null };
  }

  uniqueViolation(table: string, next: Row): boolean {
    const others = this.rows(table).filter((r) => r.id !== next.id);
    if (table === 'sp_payments') {
      return others.some((r) => r.external_id === next.external_id
        || (['order_id', 'batch_id'] as const).some((k) => next[k] && r[k] === next[k] && (
          (LIVE.includes(next.status) && LIVE.includes(r.status) && isGateway(next.provider) && isGateway(r.provider))
          || (next.applied_at && r.applied_at))));
    }
    if (table === 'sp_refund_tasks') {
      return others.some((r) => r.reason_code === next.reason_code && (
        (next.payment_id && r.payment_id === next.payment_id)
        || (next.reason_code === 'ORDER_CANCELLED' && r.order_id === next.order_id && r.status === 'OPEN')));
    }
    if (table === 'sp_manual_transfers') {
      return others.some((r) => (r.status !== 'REJECTED' && r.bank_reference?.toUpperCase() === next.bank_reference?.toUpperCase())
        || (r.status === 'WAITING' && next.status === 'WAITING' && r.order_id === next.order_id));
    }
    return false;
  }

  beforeUpdate(table: string, next: Row): void {
    if (table !== 'sp_policy_orders' || this.opts.settlementTrigger === false) return;
    if (next.status === 'ISSUED' && next.payment_status === 'PAID' && !next.commission_credited_at) {
      if (next.agent_id && next.commission_amount > 0) {
        this.walletCredits.push({ agent_id: next.agent_id, order_id: next.id, amount: next.commission_amount });
      }
      next.commission_credited_at = new Date().toISOString();
    }
  }
}

class Query implements PromiseLike<{ data: any; error: { code: string } | null }> {
  private filters: Filter[] = [];
  private op: 'select' | 'insert' | 'update' = 'select';
  private values: Row[] = [];
  private one: 'maybe' | 'must' | null = null;
  private sort: { col: string; asc: boolean } | null = null;
  private max = Infinity;

  constructor(private db: MemoryDb, private table: string) {}

  select(_cols?: string) { return this; }
  insert(v: Row | Row[]) { this.op = 'insert'; this.values = Array.isArray(v) ? v : [v]; return this; }
  update(v: Row) { this.op = 'update'; this.values = [v]; return this; }
  private where(f: Filter) { this.filters.push(f); return this; }
  eq(c: string, v: unknown) {
    const [base, key] = c.split('->>');
    return this.where((r) => (key ? r[base]?.[key] : r[c]) === v);
  }
  // Sama dengan SQL: baris NULL tidak lolos "neq".
  neq(c: string, v: unknown) { return this.where((r) => r[c] != null && r[c] !== v); }
  in(c: string, v: unknown[]) { return this.where((r) => v.includes(r[c])); }
  is(c: string, v: null) { return this.where((r) => (r[c] ?? null) === v); }
  gt(c: string, v: any) { return this.where((r) => r[c] > v); }
  or(expr: string) {
    const terms = expr.split(',').map((t) => t.split('.'));
    return this.where((r) => terms.some(([c, , ...v]) => String(r[c]) === v.join('.')));
  }
  order(col: string, o?: { ascending?: boolean }) { this.sort ??= { col, asc: o?.ascending !== false }; return this; }
  limit(n: number) { this.max = n; return this; }
  maybeSingle() { this.one = 'maybe'; return this; }
  single() { this.one = 'must'; return this; }

  then<A, B>(ok?: ((v: { data: any; error: { code: string } | null }) => A | PromiseLike<A>) | null, bad?: ((e: unknown) => B | PromiseLike<B>) | null) {
    // Tunda satu putaran supaya panggilan bersamaan benar-benar berselang-seling.
    return Promise.resolve().then(() => this.run()).then(ok, bad);
  }

  private run() {
    const { db, table } = this;
    if (db.failOnce.delete(`${this.op}:${table}`)) return { data: null, error: { code: '08006' } };
    let out: Row[];
    if (this.op === 'insert') {
      out = [];
      for (const v of this.values) {
        if (db.uniqueViolation(table, { ...v, id: null })) return { data: null, error: { code: '23505' } };
        out.push(db.seed(table, v));
      }
    } else {
      out = db.rows(table).filter((r) => this.filters.every((f) => f(r)));
      if (this.op === 'update') {
        for (const r of out) {
          const next = { ...r, ...this.values[0] };
          if (db.uniqueViolation(table, next)) return { data: null, error: { code: '23505' } };
          db.beforeUpdate(table, next);
          Object.assign(r, next);
        }
      }
    }
    const { sort } = this;
    if (sort) out = [...out].sort((a, b) => (a[sort.col] < b[sort.col] ? -1 : 1) * (sort.asc ? 1 : -1));
    const rows = out.slice(0, this.max).map((r) => ({ ...r }));
    if (this.one === 'must' && rows.length !== 1) return { data: null, error: { code: 'PGRST116' } };
    return { data: this.one ? rows[0] ?? null : rows, error: null };
  }
}

// @vitest-environment node
// Penghapusan berkas R2 saat hapus akun (v2.29.1). Lingkungan node karena
// presign memakai SubtleCrypto, yang menolak buffer jsdom.
import { describe, it, expect } from 'vitest';
import { purgeUserFiles } from '../../supabase/functions/data-gateway/actions/accountFilePurge.ts';

type Row = Record<string, any>;

function makeDb(tables: Record<string, Row[]> = {}) {
  const writes: Array<{ table: string; op: string; filters: Row }> = [];
  function from(table: string) {
    const eq: Row = {};
    const inFilters: Array<[string, unknown[]]> = [];
    let mode = 'select';
    const finish = () => {
      if (mode === 'delete') {
        writes.push({ table, op: 'delete', filters: { in: inFilters } });
        return { data: null, error: null };
      }
      const rows = (tables[table] ?? []).filter((r) => Object.entries(eq).every(([k, v]) => r[k] === v));
      return { data: rows, error: null };
    };
    const chain: any = {
      select() { return chain; },
      eq(k: string, v: unknown) { eq[k] = v; return chain; },
      in(k: string, vals: unknown[]) { inFilters.push([k, vals]); return chain; },
      delete() { mode = 'delete'; return chain; },
      then(resolve: (v: any) => void) { resolve(finish()); },
    };
    return chain;
  }
  const storage = {
    from() {
      return {
        async list() { return { data: [], error: null }; },
        async remove() { return { data: null, error: null }; },
      };
    },
  };
  return { writes, from, storage };
}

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


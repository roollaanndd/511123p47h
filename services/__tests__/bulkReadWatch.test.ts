import { describe, it, expect, vi } from 'vitest';
import {
  countResultRows,
  classifyBulkRead,
  watchBulkRead,
  BULK_SINGLE_ROWS,
  BULK_SINGLE_ROWS_HIGH,
  BULK_HOUR_REQUESTS,
  type BulkWatchCtx,
} from '../../supabase/functions/_shared/bulkReadWatch';

describe('countResultRows', () => {
  it('menghitung panjang array pada data', () => {
    expect(countResultRows({ data: [1, 2, 3] })).toBe(3);
    expect(countResultRows({ data: [] })).toBe(0);
  });

  it('menjumlah properti array pada data berbentuk objek (laporan)', () => {
    expect(countResultRows({ data: { orders: [1, 2], claims: [1], payments: [], note: 'x' } })).toBe(3);
  });

  it('mengembalikan 0 untuk skalar, null, dan bentuk tak dikenal', () => {
    expect(countResultRows({ data: 42 })).toBe(0);
    expect(countResultRows({ data: null })).toBe(0);
    expect(countResultRows({})).toBe(0);
    expect(countResultRows(null)).toBe(0);
    expect(countResultRows('nope')).toBe(0);
  });
});

describe('classifyBulkRead', () => {
  it('mengabaikan aksi yang tidak diawasi', () => {
    expect(classifyBulkRead('list_products', 99999, 99999)).toBeNull();
  });

  it('tidak memperingatkan di bawah semua ambang', () => {
    expect(classifyBulkRead('admin_list_clients', BULK_SINGLE_ROWS - 1, BULK_HOUR_REQUESTS - 1)).toBeNull();
  });

  it('memberi notice tepat di ambang baris sekali tarik', () => {
    const v = classifyBulkRead('admin_list_clients', BULK_SINGLE_ROWS, 1);
    expect(v?.alert).toBe(true);
    expect(v?.severity).toBe('notice');
  });

  it('naik ke high untuk tarikan sangat besar', () => {
    const v = classifyBulkRead('admin_list_orders', BULK_SINGLE_ROWS_HIGH, 1);
    expect(v?.severity).toBe('high');
  });

  it('naik ke high untuk pola scraping (banyak aksi per jam)', () => {
    const v = classifyBulkRead('list_my_clients', 5, BULK_HOUR_REQUESTS);
    expect(v?.alert).toBe(true);
    expect(v?.severity).toBe('high');
  });

  it('selalu memperingatkan ekspor cadangan penuh, berapa pun barisnya', () => {
    const v = classifyBulkRead('admin_backup_export', 0, 1);
    expect(v?.alert).toBe(true);
    expect(v?.severity).toBe('high');
  });
});

// Fake Supabase: rekam insert, balas sukses untuk insert pertama tiap
// (identifier,action,bucket) dan error "duplikat" untuk yang berikutnya,
// sehingga dedup dan penghitung bisa diuji tanpa database.
function makeFakeDb() {
  const seen = new Set<string>();
  const inserts: Array<{ table: string; row: Record<string, unknown> }> = [];
  let rpcCount = 1;
  const db = {
    inserts,
    from(table: string) {
      return {
        insert(row: Record<string, unknown>) {
          inserts.push({ table, row });
          const key = `${table}:${row.identifier}:${row.action}:${row.hour_bucket}`;
          if (table === 'sp_rate_limits') {
            if (seen.has(key)) return Promise.resolve({ error: { code: '23505' } });
            seen.add(key);
          }
          return Promise.resolve({ error: null });
        },
      };
    },
    rpc(_fn: string, _args: Record<string, unknown>) {
      rpcCount += 1;
      return Promise.resolve({ data: rpcCount });
    },
  };
  return db;
}

describe('watchBulkRead (efek samping)', () => {
  const baseCtx = (db: ReturnType<typeof makeFakeDb>, send: (t: string) => void): BulkWatchCtx => ({
    db,
    sendTelegram: send,
    actorId: 'user-1',
    actorEmail: 'admin@surepath.id',
    actorRole: 'ADMIN',
    ip: '1.2.3.4',
  });

  it('tidak melakukan apa pun untuk aksi yang tidak diawasi', async () => {
    const db = makeFakeDb();
    const send = vi.fn();
    await watchBulkRead(baseCtx(db, send), 'list_products', { data: new Array(5000).fill(0) });
    expect(send).not.toHaveBeenCalled();
    expect(db.inserts.length).toBe(0);
  });

  it('tidak memperingatkan pembacaan kecil yang wajar', async () => {
    const db = makeFakeDb();
    const send = vi.fn();
    await watchBulkRead(baseCtx(db, send), 'admin_list_clients', { data: [1, 2, 3] });
    expect(send).not.toHaveBeenCalled();
    // hanya menaikkan penghitung per-jam, tak menulis alert
    expect(db.inserts.some((i) => i.row.action === 'bulk_read_alert')).toBe(false);
  });

  it('mencatat alert dan mengirim satu Telegram untuk tarikan besar', async () => {
    const db = makeFakeDb();
    const send = vi.fn();
    await watchBulkRead(baseCtx(db, send), 'admin_list_clients', { data: new Array(BULK_SINGLE_ROWS).fill(0) });
    expect(send).toHaveBeenCalledTimes(1);
    expect(db.inserts.some((i) => i.table === 'sp_activity_log' && i.row.action === 'bulk_read_alert')).toBe(true);
  });

  it('melakukan dedup: hanya satu Telegram per pemanggil per jam', async () => {
    const db = makeFakeDb();
    const send = vi.fn();
    const big = { data: new Array(BULK_SINGLE_ROWS).fill(0) };
    await watchBulkRead(baseCtx(db, send), 'admin_list_clients', big);
    await watchBulkRead(baseCtx(db, send), 'admin_list_orders', big);
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('tidak menyalin data pribadi ke detail log (hanya metrik)', async () => {
    const db = makeFakeDb();
    const send = vi.fn();
    await watchBulkRead(baseCtx(db, send), 'admin_list_clients', { data: new Array(BULK_SINGLE_ROWS).fill({ nik: '3200...', nama: 'Budi' }) });
    const alert = db.inserts.find((i) => i.table === 'sp_activity_log');
    expect(String(alert?.row.detail)).not.toContain('Budi');
    expect(String(alert?.row.detail)).toContain('rows=');
  });

  it('tidak pernah melempar meski db gagal', async () => {
    const send = vi.fn();
    const brokenDb = { from() { throw new Error('db down'); }, rpc() { throw new Error('db down'); } };
    await expect(
      watchBulkRead({ db: brokenDb, sendTelegram: send, actorId: null, actorEmail: null, actorRole: null, ip: null }, 'admin_backup_export', { data: [] }),
    ).resolves.toBeUndefined();
  });
});

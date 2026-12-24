// @vitest-environment node
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Project } from 'ts-morph';
import { describe, expect, it } from 'vitest';
import { applyAllowList, findUnknownColumns, loadProject } from '../../scripts/check-db-columns.mjs';

// Penjaga ini ada karena impor B2B, komisi manual, tarif OJK dan notifikasi agen
// selalu gagal di produksi (kolom tidak ada) sementara semua uji hijau.
const ROOT = process.cwd();
const json = (f: string) => JSON.parse(readFileSync(join(ROOT, 'supabase/schema', f), 'utf8'));
const SCHEMA = { sp_a: ['id', 'nama', 'detail', 'b_id'], sp_b: ['id', 'judul'] };

const scan = (code: string, extra: Record<string, string> = {}) => {
  const project = new Project({ useInMemoryFileSystem: true, compilerOptions: { noLib: true, allowImportingTsExtensions: true, noEmit: true, module: 99, moduleResolution: 100 } });
  for (const [f, c] of Object.entries(extra)) project.createSourceFile(f, c);
  const file = project.createSourceFile('kode.ts', `declare const db: any; declare const params: any;\n${code}`);
  return findUnknownColumns([file], SCHEMA).map((f) => `${f.kind} ${f.table}.${f.column}`);
};

describe('check-db-columns: yang ditemukan', () => {
  it.each([
    ['insert langsung', `db.from('sp_a').insert({ nama: 1, salah: 2 });`, 'tulis sp_a.salah'],
    ['insert lewat map', `const rows = params.items.map((r: any) => ({ nama: r.n, salah: 1 })); db.from('sp_a').insert(rows);`, 'tulis sp_a.salah'],
    ['spread dan syarat', `const base = { salah: 1 }; db.from('sp_a').update({ nama: 1, ...(params.x ? base : {}) }).eq('id', 1);`, 'tulis sp_a.salah'],
    ['patch.kolom = ...', `const patch: any = { nama: 1 }; patch.salah = 2; db.from('sp_a').update(patch);`, 'tulis sp_a.salah'],
    ['daftar kolom yang diizinkan', `const OK = ['nama', 'salah']; const patch: any = {}; for (const k of OK) { if (k in params) patch[k] = params[k]; } db.from('sp_a').update(patch);`, 'tulis sp_a.salah'],
    ['rows.push', `const rows: any[] = []; rows.push({ salah: 1 }); db.from('sp_a').insert(rows);`, 'tulis sp_a.salah'],
    ['select', `db.from('sp_a').select('id, alias:nama, salah, detail->>x');`, 'baca sp_a.salah'],
    ['select dari konstanta', `const COLS = 'id,nama'; const MORE = \`\${COLS},salah\`; db.from('sp_a').select(MORE);`, 'baca sp_a.salah'],
    ['relasi yang disisipkan', `db.from('sp_a').select('id, sp_b!b_id(judul, salah)');`, 'baca sp_b.salah'],
    ['saringan', `db.from('sp_a').select('id').eq('salah', 1);`, 'saring sp_a.salah'],
    ['saringan lewat variabel', `let q = db.from('sp_a').select('id'); if (params.x) q = q.gte('salah', 1);`, 'saring sp_a.salah'],
    ['or()', `const s = params.s; db.from('sp_a').select('id').or(\`nama.ilike.%\${s}%,salah.eq.\${s}\`);`, 'saring sp_a.salah'],
    ['onConflict', `db.from('sp_a').upsert({ nama: 1 }, { onConflict: 'nama,salah' });`, 'saring sp_a.salah'],
    ['tabel yang tidak ada', `db.from('sp_hilang').select('id');`, 'tabel sp_hilang.null'],
  ])('%s', (_n, code, expected) => { expect(scan(code)).toEqual([expected]); });

  it('pembuat baris di berkas lain', () => {
    expect(scan(`import { row } from './row.ts'; db.from('sp_a').insert(row(1));`, { 'row.ts': 'export function row(x: any) { return { nama: x, salah: x }; }' }))
      .toEqual(['tulis sp_a.salah']);
  });

  it('kode yang benar, tabel aplikasi lain dan storage tidak dilaporkan', () => {
    expect(scan(`
      db.from('sp_a').select('*, b:sp_b!b_id(judul)').eq('detail->>x', 1).or('nama.eq.x,detail->>y.eq.z').order('nama');
      db.from('profiles').select('apa_saja');
      db.storage.from('sp_a').upload('x', 1);
    `)).toEqual([]);
  });
});

describe('check-db-columns: daftar izin', () => {
  const finding = { table: 'sp_a', column: 'baru', kind: 'tulis', file: 'x.ts', line: 1 };
  const read = (f: string) => (f === 'm.sql' ? 'ALTER TABLE sp_a ADD COLUMN IF NOT EXISTS baru text;' : null);
  const apply = (entry: object) => applyAllowList([finding], [entry], SCHEMA, read);

  it('mengizinkan kolom yang ditambahkan migrasi yang disebut', () => {
    expect(apply({ column: 'sp_a.baru', migration: 'm.sql', reason: 'fitur X' })).toEqual({ unknown: [], problems: [], warnings: [] });
  });

  it.each([
    ['tanpa alasan', { column: 'sp_a.baru', migration: 'm.sql' }, /reason/],
    ['tanpa migrasi atau berkas', { column: 'sp_a.baru', reason: 'x' }, /migration/],
    ['migrasi tidak ada', { column: 'sp_a.baru', migration: 'z.sql', reason: 'x' }, /tidak ada/],
    ['migrasi tidak menambah kolom itu', { column: 'sp_a.lain', migration: 'm.sql', reason: 'x' }, /tidak menambahkannya/],
  ])('menolak izin %s', (_n, entry, message) => { expect(apply(entry).problems.join()).toMatch(message); });

  it('izin per berkas tidak berlaku di berkas lain', () => {
    expect(apply({ column: 'sp_a.baru', files: ['y.ts'], reason: 'x' }).unknown).toEqual([finding]);
  });

  it('mengingatkan bila kolomnya sudah ada di produksi', () => {
    expect(applyAllowList([], [{ column: 'sp_a.nama', files: ['x.ts'], reason: 'x' }], SCHEMA, read).warnings.join()).toMatch(/sudah ada di produksi/);
  });
});

describe('repo', () => {
  it('snapshot hanya berisi nama tabel dan kolom', () => {
    const snapshot = json('production-columns.json');
    expect(Object.keys(snapshot).length).toBeGreaterThan(70);
    for (const [table, columns] of Object.entries(snapshot)) {
      expect(table).toMatch(/^sp_\w+$/);
      expect((columns as string[]).every((c) => /^\w+$/.test(c))).toBe(true);
    }
  });

  it('kode sekarang lulus', () => {
    const schema = json('production-columns.json');
    const readMigration = (f: string) => { const p = join(ROOT, 'supabase/migrations', f); return existsSync(p) ? readFileSync(p, 'utf8') : null; };
    const { unknown, problems } = applyAllowList(findUnknownColumns(loadProject(ROOT).getSourceFiles(), schema, ROOT), json('pending-columns.json'), schema, readMigration);
    expect(problems).toEqual([]);
    expect(unknown).toEqual([]);
  }, 60_000);
});

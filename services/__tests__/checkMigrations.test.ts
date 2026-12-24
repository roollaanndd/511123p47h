// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { findMigrationProblems, LEGACY } from '../../scripts/check-migrations.mjs';

// PLT-03: 14 versi dipakai lebih dari satu berkas, sehingga riwayat migrasi
// tidak bisa dicocokkan. Yang lama dibiarkan; yang baru tidak boleh menambah.
const files = readdirSync(resolve(__dirname, '../../supabase/migrations'));

describe('check-migrations', () => {
  it('isi repo sekarang lulus', () => {
    expect(findMigrationProblems(files)).toEqual([]);
  });

  it('menolak berkas baru yang versinya bukan 14 digit', () => {
    expect(findMigrationProblems([...files, '20261225_kolom_baru.sql'])[0]).toMatch(/14 digit/);
    expect(findMigrationProblems([...files, 'kolom_baru.sql'])[0]).toMatch(/14 digit/);
  });

  it('menolak versi yang bukan tanggal dan jam sungguhan', () => {
    expect(findMigrationProblems([...files, '20261345996199_x.sql'])[0]).toMatch(/tanggal/);
  });

  it('menolak versi baru yang sama dengan yang sudah ada, termasuk dua berkas baru', () => {
    const used = files.find(f => /^\d{14}_/.test(f) && !LEGACY.has(f))!.slice(0, 14);
    expect(findMigrationProblems([...files, `${used}_lagi.sql`]).join()).toMatch(/sudah dipakai/);
    expect(findMigrationProblems([...files, '20270101120000_a.sql', '20270101120000_b.sql'])).toHaveLength(1);
  });

  it('menerima versi 14 digit yang unik', () => {
    expect(findMigrationProblems([...files, '20270101120000_a.sql'])).toEqual([]);
  });
});

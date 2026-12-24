#!/usr/bin/env node
// Penjaga: migrasi BARU wajib bernama `<14 digit YYYYMMDDHHMMSS>_<nama>.sql`
// dengan versi yang belum dipakai.
//
// Kenapa ada: Supabase memakai angka di depan nama sebagai kunci unik riwayat
// migrasi. Berkas lama memakai 8 digit, dan 14 versi dipakai lebih dari satu
// berkas, sehingga riwayat repo dan produksi tidak bisa dicocokkan. Berkas lama
// itu dibekukan di migrations-legacy.json: jangan diganti nama atau dipindah
// (lihat "Menyamakan riwayat migrasi" di docs/DATABASE_STATE.md), dan jangan
// menambah isi daftarnya untuk meloloskan berkas baru.
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
export const LEGACY = new Set(JSON.parse(readFileSync(join(HERE, 'migrations-legacy.json'), 'utf8')));

function isRealTimestamp(version) {
  const iso = version.replace(/^(\d{4})(\d\d)(\d\d)(\d\d)(\d\d)(\d\d)$/, '$1-$2-$3T$4:$5:$6.000Z');
  const time = Date.parse(iso);
  return !Number.isNaN(time) && new Date(time).toISOString() === iso;
}

export function findMigrationProblems(files) {
  const problems = [];
  const seen = new Map();
  for (const file of [...files].filter(f => f.endsWith('.sql')).sort()) {
    const version = file.split('_')[0];
    if (LEGACY.has(file)) continue;
    if (!/^\d{14}_[a-z0-9_]+\.sql$/i.test(file)) {
      problems.push(`${file}: versi harus 14 digit (YYYYMMDDHHMMSS) lalu garis bawah dan nama, contoh 20270101093000_tambah_kolom.sql`);
    } else if (!isRealTimestamp(version)) {
      problems.push(`${file}: ${version} bukan tanggal dan jam yang sah`);
    } else if (seen.has(version)) {
      problems.push(`${file}: versi ${version} sudah dipakai ${seen.get(version)}`);
    } else {
      seen.set(version, file);
    }
  }
  return problems;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const files = readdirSync(resolve(HERE, '../supabase/migrations'));
  const problems = findMigrationProblems(files);
  if (problems.length) {
    console.error(`✗ Nama migrasi tidak sah:\n${problems.map(p => `  ${p}`).join('\n')}`);
    process.exit(1);
  }
  console.log(`✓ Migrasi: ${files.length} berkas, yang baru memakai versi 14 digit yang unik.`);
}

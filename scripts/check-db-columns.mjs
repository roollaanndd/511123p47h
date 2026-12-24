#!/usr/bin/env node
// Penjaga: kode tidak boleh membaca, menulis atau menyaring kolom yang tidak
// ada di produksi.
//
// Kenapa ada: PostgREST menolak SELURUH permintaan bila satu nama kolom salah,
// sedangkan uji memakai basis data tiruan yang menerima nama apa pun. Akibatnya
// impor massal B2B, komisi manual, versi tarif OJK dan notifikasi ke agen selalu
// gagal di produksi sementara semua uji hijau (Des 2026).
//
// Acuan : supabase/schema/production-columns.json (nama tabel + kolom saja).
//         Cara memperbarui: docs/DATABASE_STATE.md, "Snapshot kolom produksi".
// Izin  : supabase/schema/pending-columns.json (`tabel.kolom`, `tabel.*`, atau `awalan_*.*`). Setiap izin wajib punya alasan,
//         dan salah satu dari `migration` (berkas yang menambah kolom itu) atau
//         `files` (berkas yang sedang diperbaiki di tempat lain).
//
// Yang diperiksa: rantai `.from('sp_x')` dengan select (termasuk relasi yang
// disisipkan), insert/update/upsert, saringan, order, or() dan onConflict,
// lewat variabel, spread, map() dan fungsi pembuat baris. Yang TIDAK terlihat:
// nama tabel dinamis, objek dari input, argumen RPC, dan SQL di dalam fungsi
// basis data.
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Node, Project, SyntaxKind } from 'ts-morph';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SOURCES = [
  'supabase/functions/**/*.ts', 'services/**/*.ts', 'services/**/*.tsx',
  'components/**/*.ts', 'components/**/*.tsx', 'src/**/*.ts', 'src/**/*.tsx', 'App.tsx',
];
const FILTERS = new Set(['eq', 'neq', 'gt', 'gte', 'lt', 'lte', 'like', 'ilike', 'is', 'in', 'order',
  'contains', 'containedBy', 'overlaps', 'not', 'filter', 'textSearch']);
const WRITES = new Set(['insert', 'update', 'upsert']);
const PASS_THROUGH = new Set(['filter', 'slice', 'concat', 'reverse', 'sort']);
const LOOP_LIMIT = 12;

const unwrap = (n) => {
  while (n && (Node.isAsExpression(n) || Node.isParenthesizedExpression(n)
    || Node.isSatisfiesExpression(n) || Node.isNonNullExpression(n) || Node.isAwaitExpression(n))) n = n.getExpression();
  return n;
};
const isName = (s) => /^[a-z_]\w*$/i.test(s);

/** Deklarasi sebuah nama; mengikuti import antar berkas di dalam proyek. */
function declarationOf(id) {
  let symbol = id.getSymbol();
  if (symbol?.isAlias()) symbol = symbol.getAliasedSymbol() ?? symbol;
  return symbol?.getValueDeclaration();
}

function returnedExpressions(fn) {
  if (!fn) return [];
  if (Node.isVariableDeclaration(fn)) return returnedExpressions(unwrap(fn.getInitializer()));
  if (!Node.isArrowFunction(fn) && !Node.isFunctionExpression(fn) && !Node.isFunctionDeclaration(fn)) return [];
  const body = fn.getBody();
  if (!body) return [];
  if (!Node.isBlock(body)) return [body];
  return body.getDescendantsOfKind(SyntaxKind.ReturnStatement)
    .filter((r) => r.getFirstAncestor((a) => Node.isArrowFunction(a) || Node.isFunctionExpression(a) || Node.isFunctionDeclaration(a)) === fn)
    .map((r) => r.getExpression()).filter(Boolean);
}

/** Nama kunci yang akan dikirim bila `node` dipakai sebagai baris data. */
function rowKeys(node, depth = 0) {
  const n = unwrap(node);
  if (!n || depth > LOOP_LIMIT) return [];
  const next = (x) => rowKeys(x, depth + 1);
  if (Node.isArrayLiteralExpression(n)) return n.getElements().flatMap(next);
  if (Node.isSpreadElement(n)) return next(n.getExpression());
  if (Node.isConditionalExpression(n)) return [...next(n.getWhenTrue()), ...next(n.getWhenFalse())];
  if (Node.isBinaryExpression(n)) return [...next(n.getLeft()), ...next(n.getRight())];
  if (Node.isObjectLiteralExpression(n)) {
    return n.getProperties().flatMap((p) => {
      if (Node.isSpreadAssignment(p)) return next(p.getExpression());
      const nameNode = p.getNameNode?.();
      if (!nameNode || Node.isComputedPropertyName(nameNode)) return [];
      return [p.getName().replace(/^['"]|['"]$/g, '')];
    });
  }
  if (Node.isCallExpression(n)) {
    const callee = n.getExpression();
    if (Node.isPropertyAccessExpression(callee)) {
      if (callee.getName() === 'map') return returnedExpressions(unwrap(n.getArguments()[0])).flatMap(next);
      if (PASS_THROUGH.has(callee.getName())) return next(callee.getExpression());
      return [];
    }
    if (Node.isIdentifier(callee)) return returnedExpressions(declarationOf(callee)).flatMap(next);
    return [];
  }
  if (Node.isIdentifier(n)) {
    const decl = declarationOf(n);
    if (!decl || !Node.isVariableDeclaration(decl)) return [];
    const init = unwrap(decl.getInitializer());
    const keys = next(init);
    // patch.kolom = ... dan rows.push({...}) setelah deklarasi.
    if (init && (Node.isObjectLiteralExpression(init) || Node.isArrayLiteralExpression(init))) {
      for (const use of usesOf(decl)) {
        const parent = use.getParent();
        const outer = parent.getParent();
        if (Node.isElementAccessExpression(parent) && parent.getExpression() === use && isAssignmentTo(outer, parent)) {
          keys.push(...stringValues(parent.getArgumentExpression()));
        }
        if (!Node.isPropertyAccessExpression(parent) || parent.getExpression() !== use) continue;
        if (isAssignmentTo(outer, parent)) keys.push(parent.getName());
        else if (Node.isCallExpression(outer) && parent.getName() === 'push') keys.push(...outer.getArguments().flatMap(next));
      }
    }
    return keys;
  }
  return [];
}

const isAssignmentTo = (n, left) => Node.isBinaryExpression(n) && n.getLeft() === left && n.getOperatorToken().getText() === '=';

/** Nilai `k` pada `patch[k] = ...`: teks langsung, atau isi daftar pada `for (const k of DAFTAR)`. */
function stringValues(node) {
  const direct = textOf(node);
  if (direct !== null) return [direct];
  const decl = Node.isIdentifier(node) ? declarationOf(node) : null;
  const loop = decl?.getFirstAncestorByKind(SyntaxKind.ForOfStatement);
  if (!loop || !Node.isVariableDeclarationList(loop.getInitializer()) || !loop.getInitializer().getDeclarations().includes(decl)) return [];
  let list = unwrap(loop.getExpression());
  if (Node.isIdentifier(list)) list = unwrap(declarationOf(list)?.getInitializer?.());
  if (!list || !Node.isArrayLiteralExpression(list)) return [];
  return list.getElements().map((e) => textOf(e)).filter((t) => t !== null);
}

function usesOf(decl) {
  const nameNode = decl.getNameNode();
  if (!Node.isIdentifier(nameNode)) return [];
  const scope = decl.getFirstAncestor((a) => Node.isBlock(a) || Node.isCaseClause(a) || Node.isDefaultClause(a) || Node.isSourceFile(a));
  const name = nameNode.getText();
  return scope.getDescendantsOfKind(SyntaxKind.Identifier)
    .filter((i) => i !== nameNode && i.getText() === name && declarationOf(i) === decl);
}

/** Teks dari argumen string. Bagian `${...}` diganti spasi kosong bernama ''. */
function textOf(node, depth = 0) {
  const n = unwrap(node);
  if (!n || depth > LOOP_LIMIT) return null;
  if (Node.isStringLiteral(n) || Node.isNoSubstitutionTemplateLiteral(n)) return n.getLiteralValue();
  if (Node.isTemplateExpression(n)) {
    return n.getHead().getLiteralText() + n.getTemplateSpans()
      .map((s) => (textOf(s.getExpression(), depth + 1) ?? '\u0000') + s.getLiteral().getLiteralText()).join('');
  }
  if (Node.isBinaryExpression(n) && n.getOperatorToken().getText() === '+') {
    const [a, b] = [textOf(n.getLeft(), depth + 1), textOf(n.getRight(), depth + 1)];
    return a === null || b === null ? null : a + b;
  }
  if (Node.isIdentifier(n)) {
    const decl = declarationOf(n);
    if (decl && Node.isVariableDeclaration(decl)) return textOf(decl.getInitializer(), depth + 1);
  }
  if (Node.isCallExpression(n) && Node.isPropertyAccessExpression(n.getExpression()) && n.getExpression().getName() === 'join') {
    const list = unwrap(n.getExpression().getExpression());
    const arr = Node.isIdentifier(list) ? unwrap(declarationOf(list)?.getInitializer?.()) : list;
    if (arr && Node.isArrayLiteralExpression(arr)) {
      const parts = arr.getElements().map((e) => textOf(e, depth + 1));
      return parts.includes(null) ? null : parts.join(',');
    }
  }
  return null;
}

/** Pecah pada koma di tingkat teratas. */
function splitTop(text) {
  const out = [];
  let depth = 0, cur = '';
  for (const ch of text) {
    if (ch === '(') depth++;
    if (ch === ')') depth--;
    if (ch === ',' && depth === 0) { out.push(cur); cur = ''; } else cur += ch;
  }
  return [...out, cur].map((s) => s.trim()).filter(Boolean);
}

/** [tabel, kolom] yang diminta sebuah teks select PostgREST. */
export function selectedColumns(table, text) {
  return splitTop(text).flatMap((part) => {
    const embed = part.match(/^(?:\.\.\.)?(?:\w+\s*:\s*)?(\w+)((?:!\w+)*)\s*\(([\s\S]*)\)$/);
    if (embed) return selectedColumns(embed[1], embed[3]);
    const column = part.replace(/^\w+\s*:(?!:)\s*/, '').split('::')[0].split('->')[0].trim();
    return isName(column) ? [[table, column]] : [];
  });
}

const orColumns = (text) => [...text.matchAll(/(?:^|[,(])\s*(\w+)(?:->>?\w+)*\.(?:not\.)?(?:eq|neq|gt|gte|lt|lte|like|ilike|is|in|cs|cd|ov|fts)\./g)].map((m) => m[1]);

/** Semua pemanggilan metode pada rantai, termasuk yang lewat variabel `q = q.eq(...)`. */
function chainCalls(start, depth = 0, seen = new Set()) {
  const calls = [];
  let cur = start;
  for (;;) {
    const access = cur.getParent();
    if (!Node.isPropertyAccessExpression(access) || access.getExpression() !== cur) break;
    const call = access.getParent();
    if (!Node.isCallExpression(call) || call.getExpression() !== access) break;
    calls.push([access.getName(), call]);
    cur = call;
  }
  const holder = cur.getParent();
  let decl = null;
  if (Node.isVariableDeclaration(holder)) decl = holder;
  else if (Node.isBinaryExpression(holder) && holder.getOperatorToken().getText() === '=' && Node.isIdentifier(holder.getLeft())) {
    decl = declarationOf(holder.getLeft());
  }
  if (decl && Node.isVariableDeclaration(decl) && !seen.has(decl) && depth < LOOP_LIMIT) {
    seen.add(decl);
    for (const use of usesOf(decl)) calls.push(...chainCalls(use, depth + 1, seen));
  }
  return calls;
}

/**
 * @returns {{table:string,column:string|null,kind:string,file:string,line:number}[]}
 * `column: null` berarti tabelnya sendiri tidak ada.
 */
export function findUnknownColumns(sourceFiles, schema, root = '') {
  const found = new Map();
  for (const sf of sourceFiles) {
    const file = sf.getFilePath().replace(`${root}/`, '').replace(/^\//, '');
    const add = (table, column, kind, line) => {
      const row = { table, column, kind, file, line };
      found.set(JSON.stringify(row), row);
    };
    const check = (table, column, kind, line) => {
      const columns = Object.hasOwn(schema, table) ? schema[table] : null;
      if (columns && !columns.includes(column)) add(table, column, kind, line);
    };
    for (const call of sf.getDescendantsOfKind(SyntaxKind.CallExpression)) {
      const callee = call.getExpression();
      if (!Node.isPropertyAccessExpression(callee) || callee.getName() !== 'from') continue;
      if (/storage$/.test(callee.getExpression().getText())) continue;
      const table = textOf(call.getArguments()[0]);
      if (!table || !/^sp_\w+$/.test(table)) continue;
      if (!Object.hasOwn(schema, table)) { add(table, null, 'tabel', call.getStartLineNumber()); continue; }
      for (const [method, use] of chainCalls(call)) {
        const [first, second] = use.getArguments();
        const line = use.getExpression().getNameNode().getStartLineNumber();
        if (method === 'select' && first) {
          for (const [t, c] of selectedColumns(table, textOf(first) ?? '')) check(t, c, 'baca', line);
        } else if (WRITES.has(method)) {
          for (const c of rowKeys(first)) if (isName(c)) check(table, c, 'tulis', line);
          const options = unwrap(second);
          const conflict = options && Node.isObjectLiteralExpression(options) ? options.getProperty('onConflict') : null;
          if (conflict && Node.isPropertyAssignment(conflict)) {
            for (const c of (textOf(conflict.getInitializer()) ?? '').split(',').map((s) => s.trim())) if (isName(c)) check(table, c, 'saring', line);
          }
        } else if (method === 'match') {
          for (const c of rowKeys(first)) if (isName(c)) check(table, c, 'saring', line);
        } else if (method === 'or' && !second) {
          for (const c of orColumns(textOf(first) ?? '')) check(table, c, 'saring', line);
        } else if (FILTERS.has(method)) {
          const c = (textOf(first) ?? '').split('->')[0];
          // `relasi.kolom` menyaring tabel yang disisipkan, bukan tabel ini.
          if (isName(c)) check(table, c, 'saring', line);
        }
      }
    }
  }
  return [...found.values()];
}

/** Cocokkan temuan dengan daftar izin, dan periksa daftar izinnya sendiri. */
export function applyAllowList(findings, pending, schema, readMigration) {
  const problems = [];
  const warnings = [];
  const used = new Set();
  for (const entry of pending) {
    const [table, column] = String(entry.column ?? '').split('.');
    if (!table || !String(entry.reason ?? '').trim()) { problems.push(`Izin ${entry.column}: \`reason\` wajib diisi`); continue; }
    if (!entry.migration && !entry.files?.length) problems.push(`Izin ${entry.column}: sebutkan \`migration\` atau \`files\``);
    if (entry.migration) {
      const sql = readMigration(entry.migration);
      if (sql === null) problems.push(`Izin ${entry.column}: migrasi ${entry.migration} tidak ada`);
      else if (!sql.includes(table) || (column !== '*' && !new RegExp(`\\b${column}\\b`).test(sql))) {
        problems.push(`Izin ${entry.column}: ${entry.migration} tidak menambahkannya`);
      }
    }
    if (table.endsWith('*') && !entry.files?.length) problems.push(`Izin ${entry.column}: awalan wajib menyebut \`files\``);
    if (Object.hasOwn(schema, table) && (column === '*' || schema[table].includes(column))) warnings.push(`Izin ${entry.column} sudah ada di produksi; hapus dari daftar`);
  }
  const unknown = findings.filter((f) => {
    const allows = (e) => (f.column === null
      ? e.column === `${f.table}.*` || (e.column.endsWith('_*.*') && f.table.startsWith(e.column.slice(0, -3)))
      : e.column === `${f.table}.${f.column}`);
    const hit = pending.find((e) => allows(e)
      && (!e.files?.length || e.files.includes(f.file)));
    if (hit) used.add(hit);
    return !hit;
  });
  for (const entry of pending) if (!used.has(entry)) warnings.push(`Izin ${entry.column} tidak dipakai lagi; hapus dari daftar`);
  return { unknown, problems, warnings: [...new Set(warnings)] };
}

export function loadProject(root = ROOT) {
  const project = new Project({
    skipAddingFilesFromTsConfig: true, skipFileDependencyResolution: true,
    compilerOptions: { allowJs: true, allowImportingTsExtensions: true, noEmit: true, jsx: 4, module: 99, moduleResolution: 100, noLib: true, types: [], baseUrl: root, paths: { '@/*': ['./*'] } },
  });
  project.addSourceFilesAtPaths([...SOURCES.map((p) => join(root, p)), `!${root}/**/__tests__/**`, `!${root}/**/node_modules/**`]);
  return project;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const read = (p) => JSON.parse(readFileSync(join(ROOT, 'supabase/schema', p), 'utf8'));
  const schema = read('production-columns.json');
  const project = loadProject();
  const { unknown, problems, warnings } = applyAllowList(
    findUnknownColumns(project.getSourceFiles(), schema, ROOT), read('pending-columns.json'), schema,
    (file) => { const p = join(ROOT, 'supabase/migrations', file); return existsSync(p) ? readFileSync(p, 'utf8') : null; },
  );
  for (const w of warnings) console.warn(`  peringatan: ${w}`);
  if (unknown.length || problems.length) {
    console.error('✗ Kode memakai kolom atau tabel yang tidak ada di produksi:');
    for (const f of unknown) console.error(`  ${f.file}:${f.line}  ${f.kind}  ${f.column === null ? `tabel ${f.table} tidak ada` : `${f.table}.${f.column}`}`);
    for (const p of problems) console.error(`  ${p}`);
    console.error('  Perbaiki namanya. Bila kolomnya memang baru, tulis migrasinya dan daftarkan di supabase/schema/pending-columns.json.');
    process.exit(1);
  }
  console.log(`✓ Kolom basis data: ${project.getSourceFiles().length} berkas cocok dengan ${Object.keys(schema).length} tabel produksi.`);
}

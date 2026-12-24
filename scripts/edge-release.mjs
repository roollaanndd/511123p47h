#!/usr/bin/env node
// Rilis edge function: memilih apa yang di-deploy, memberi cap versi, menguji
// hasilnya, dan mendeteksi selisih antara produksi dan main.
//
//   node scripts/edge-release.mjs plan [nama ...|all]   daftar fungsi untuk di-deploy
//   node scripts/edge-release.mjs stamp                 tulis _shared/release.ts
//   node scripts/edge-release.mjs smoke                 uji asap sesudah deploy
//   node scripts/edge-release.mjs drift [--grace-minutes N]   alarm selisih versi
//
// Aturan yang dijaga:
//   - Cap versi = hash isi semua fungsi yang dideklarasikan. Tidak ada nomor
//     yang harus diingat untuk dinaikkan.
//   - data-gateway di-deploy TERAKHIR dan membawa cap itu, jadi cap yang cocok
//     berarti semua fungsi lain sudah berhasil lebih dulu.
//   - Pembanding perubahan adalah commit yang sedang HIDUP (dibaca dari health
//     GET), bukan commit sebelum push. Deploy yang gagal atau terlewat antrean
//     otomatis disusulkan oleh deploy berikutnya.
//
// Tanpa secret: hanya membaca git dan URL health publik.
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const FN_DIR = 'supabase/functions/';
const CONFIG = 'supabase/config.toml';
const STAMP_FILE = 'supabase/functions/_shared/release.ts';
const GATEWAY = 'data-gateway';

/** Fungsi yang dideklarasikan di config.toml → setelannya (tanpa komentar). */
export function parseDeclaredFunctions(toml) {
  const out = new Map();
  let current = null;
  for (const raw of toml.split(/\r?\n/)) {
    const line = raw.replace(/#.*$/, '').trim();
    const section = line.match(/^\[(.+)\]$/);
    if (section) {
      current = section[1].match(/^functions\.([A-Za-z0-9_-]+)$/)?.[1] ?? null;
      if (current) out.set(current, []);
    } else if (current && line) {
      out.get(current).push(line.replace(/\s*=\s*/, '='));
    }
  }
  return new Map([...out].map(([name, lines]) => [name, lines.sort().join(';')]));
}

/** `supabase/functions/<x>/...` → `<x>`; berkas langsung di akar → '' (berlaku untuk semua). */
function ownerOf(path) {
  const rest = path.slice(FN_DIR.length);
  return rest.includes('/') ? rest.split('/')[0] : '';
}

/**
 * Fungsi yang harus di-deploy, data-gateway selalu terakhir.
 * `changed` null berarti versi live tidak diketahui → semua.
 */
export function selectFunctions({ changed, base, head, imports = new Map(), extra = [] }) {
  const unknown = extra.filter(name => name !== 'all' && !head.has(name));
  if (unknown.length) {
    throw new Error(`Tidak dideklarasikan di ${CONFIG}, jadi tidak boleh di-deploy: ${unknown.join(', ')}`);
  }
  const all = changed === null || extra.includes('all')
    || changed.some(p => p.startsWith(FN_DIR) && ['', '_shared'].includes(ownerOf(p)));
  const picked = new Set(all ? head.keys() : extra);
  if (!all) {
    for (const p of changed) if (p.startsWith(FN_DIR)) picked.add(ownerOf(p));
    // Fungsi yang mengimpor berkas milik fungsi lain ikut basi bila berkas itu berubah.
    for (let grew = true; grew;) {
      grew = false;
      for (const [name, deps] of imports) {
        if (!picked.has(name) && [...deps].some(d => picked.has(d))) { picked.add(name); grew = true; }
      }
    }
    // Setelan (verify_jwt) hanya berlaku untuk fungsinya sendiri.
    for (const [name, settings] of head) if (base && base.get(name) !== settings) picked.add(name);
  }
  const list = [...picked].filter(name => head.has(name) && name !== GATEWAY).sort();
  if (!list.length && !picked.has(GATEWAY)) return [];
  return [...list, GATEWAY];
}

/** Hash isi semua sumber yang ikut ter-deploy, tanpa berkas cap itu sendiri. */
export function computeReleaseId(files, declared) {
  const hash = createHash('sha256');
  const included = files
    .filter(f => f.path !== STAMP_FILE && (['', '_shared'].includes(ownerOf(f.path)) || declared.has(ownerOf(f.path))))
    .sort((a, b) => (a.path < b.path ? -1 : 1));
  for (const f of included) hash.update(`${f.path}\0`).update(f.content).update('\0');
  for (const [name, settings] of [...declared].sort(([a], [b]) => (a < b ? -1 : 1))) hash.update(`${name}\0${settings}\0`);
  return hash.digest('hex').slice(0, 16);
}

/** Bandingkan jawaban health GET dengan cap yang diharapkan. */
export function compareRelease(health, expected) {
  if (health.status !== 200) {
    return { state: 'down', message: `Gateway produksi tidak sehat: GET menjawab ${health.status || health.error || 'tanpa jawaban'}, seharusnya 200.` };
  }
  const live = health.body?.release;
  if (!live || live === 'dev') {
    return { state: 'unstamped', message: 'Gateway produksi hidup tetapi tidak membawa cap rilis. Artinya kode lama, atau di-deploy manual di luar workflow.' };
  }
  if (live !== expected) {
    return { state: 'stale', message: `Produksi menjalankan rilis ${live} (commit ${String(health.body.commit).slice(0, 8)}), sedangkan main adalah ${expected}.` };
  }
  return { state: 'same', message: `Produksi sama dengan main (rilis ${expected}).` };
}

// ── Bagian yang menyentuh git, jaringan dan GitHub Actions ───────────────────

const git = (...args) => execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'ignore'] });
const lines = text => text.split('\n').filter(Boolean);

function loadHead() {
  const toml = readFileSync(join(ROOT, CONFIG), 'utf8');
  const declared = parseDeclaredFunctions(toml);
  const files = lines(git('ls-files', '--', FN_DIR)).map(path => ({ path, content: readFileSync(join(ROOT, path)) }));
  const imports = new Map([...declared.keys()].map(name => [name, new Set()]));
  for (const f of files) {
    const own = imports.get(ownerOf(f.path));
    if (!own) continue;
    for (const [, dep] of String(f.content).matchAll(/['"](?:\.\.\/)+([a-z0-9-]+)\/[^'"]+\.ts['"]/g)) {
      if (dep !== ownerOf(f.path) && declared.has(dep)) own.add(dep);
    }
  }
  const ref = toml.match(/^project_id\s*=\s*"([a-z0-9]+)"/m)?.[1];
  const url = process.env.EDGE_HEALTH_URL || `https://${ref}.supabase.co/functions/v1/${GATEWAY}`;
  return { declared, imports, url, id: computeReleaseId(files, declared) };
}

async function request(url, init = {}) {
  try {
    const res = await fetch(url, { ...init, signal: AbortSignal.timeout(15_000) });
    return { status: res.status, body: await res.json().catch(() => null) };
  } catch (error) {
    return { status: 0, body: null, error: error.name === 'TimeoutError' ? 'tidak menjawab 15 detik' : 'koneksi gagal' };
  }
}

const sleep = ms => new Promise(done => setTimeout(done, ms));

/** Ulangi sampai `done(result)` benar atau percobaan habis. */
async function poll(read, done, tries, waitMs) {
  let result = await read();
  for (let i = 1; i < tries && !done(result); i += 1) {
    await sleep(waitMs);
    result = await read();
  }
  return result;
}

const readHealth = (url, tries = 3) => poll(() => request(url), h => h.status === 200, tries, Number(process.env.EDGE_RETRY_MS ?? 10_000));

/** Yang belum hidup, dihitung dari commit yang dilaporkan produksi. */
function pending(head, health, extra = []) {
  const commit = health.body?.commit;
  let changed = null;
  let base = null;
  if (health.status === 200 && health.body?.release === head.id) {
    changed = [];
    base = head.declared;
  } else if (/^[0-9a-f]{40}$/.test(commit ?? '')) {
    try {
      changed = lines(git('diff', '--name-only', '--no-renames', commit, 'HEAD', '--', FN_DIR, CONFIG));
      base = parseDeclaredFunctions(git('show', `${commit}:${CONFIG}`));
    } catch { changed = null; }
  }
  return { functions: selectFunctions({ changed, base, head: head.declared, imports: head.imports, extra }), known: changed !== null };
}

const summary = text => { if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${text}\n`); };
const annotate = (level, text) => console.log(process.env.GITHUB_ACTIONS ? `::${level}::${text}` : text);

async function plan(extra) {
  const head = loadHead();
  const health = await readHealth(head.url);
  const { functions, known } = pending(head, health, extra);
  console.log(compareRelease(health, head.id).message);
  if (!known) annotate('warning', 'Commit yang hidup di produksi tidak diketahui, jadi semua fungsi yang dideklarasikan di-deploy.');
  console.log(functions.length ? `Akan di-deploy: ${functions.join(' ')}` : 'Tidak ada yang perlu di-deploy.');
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `functions=${functions.join(' ')}\n`);
}

function stamp() {
  const { id } = loadHead();
  const commit = git('rev-parse', 'HEAD').trim();
  const path = join(ROOT, STAMP_FILE);
  const next = readFileSync(path, 'utf8').replace(/export const RELEASE = .*;/, `export const RELEASE = { id: '${id}', commit: '${commit}' };`);
  if (!next.includes(id)) throw new Error(`Baris RELEASE tidak ditemukan di ${STAMP_FILE}`);
  writeFileSync(path, next);
  console.log(`Cap rilis ${id} (commit ${commit.slice(0, 8)}) ditulis ke ${STAMP_FILE}`);
}

async function smoke() {
  const head = loadHead();
  const health = await poll(() => request(head.url), h => h.body?.release === head.id, 10, Number(process.env.EDGE_RETRY_MS ?? 10_000));
  const result = compareRelease(health, head.id);
  const anon = await request(head.url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'get_my_profile' }) });
  const problems = [];
  if (result.state !== 'same') problems.push(result.message);
  if (anon.status !== 401) problems.push(`POST tanpa token menjawab ${anon.status || anon.error}, seharusnya 401.`);
  summary(problems.length
    ? `## Uji asap GAGAL\n\n${problems.map(p => `- ${p}`).join('\n')}\n\nLihat bagian Rollback di docs/DEPLOYMENT.md.`
    : `## Uji asap lulus\n\n- GET 200, rilis ${head.id}\n- POST tanpa token 401`);
  for (const p of problems) annotate('error', p);
  if (problems.length) process.exit(1);
  console.log(`Uji asap lulus: GET 200 (rilis ${head.id}), POST tanpa token 401.`);
}

async function drift(graceMinutes) {
  const head = loadHead();
  const health = await readHealth(head.url);
  const result = compareRelease(health, head.id);
  if (result.state === 'same') { console.log(result.message); summary(`## Server sama dengan main\n\n${result.message}`); return; }

  const lastChange = Number(git('log', '-1', '--format=%ct', '--', FN_DIR, CONFIG).trim()) * 1000;
  const age = Math.round((Date.now() - lastChange) / 60_000);
  if (result.state === 'stale' && age < graceMinutes) {
    annotate('warning', `${result.message} Perubahan terakhir baru ${age} menit lalu; deploy mungkin masih berjalan.`);
    return;
  }
  const { functions } = pending(head, health);
  annotate('error', `Server produksi berbeda dari main. ${result.message}`);
  summary([
    '## Server produksi berbeda dari main', '', result.message, '',
    `Fungsi yang perlu di-deploy: ${functions.map(f => `\`${f}\``).join(', ')}`, '',
    'Akibatnya layar baru bisa memanggil server lama. Yang perlu dilakukan:', '',
    '1. Buka Actions, pilih "Deploy Edge Functions", dan lihat sebab run terakhir gagal.',
    '2. Bila tertulis token tidak sah, buat token Supabase baru dan perbarui secret `SUPABASE_ACCESS_TOKEN`.',
    '3. Jalankan ulang "Deploy Edge Functions" dari cabang main. Biarkan isian kosong; yang tertinggal disusulkan sendiri.', '',
    'Panduan: `docs/DEPLOYMENT.md`.',
  ].join('\n'));
  process.exit(1);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [command, ...args] = process.argv.slice(2);
  const grace = args.indexOf('--grace-minutes');
  try {
    if (command === 'plan') await plan(args.flatMap(a => a.split(/[\s,]+/)).filter(Boolean));
    else if (command === 'stamp') stamp();
    else if (command === 'smoke') await smoke();
    else if (command === 'drift') await drift(grace === -1 ? 0 : Number(args[grace + 1]) || 0);
    else throw new Error('Pemakaian: edge-release.mjs plan [nama ...|all] | stamp | smoke | drift [--grace-minutes N]');
  } catch (error) {
    annotate('error', error.message);
    process.exit(1);
  }
}

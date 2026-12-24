#!/usr/bin/env node
// Release gate for the generated SurePath PWA. This catches a successful web
// build that accidentally omits the service worker, manifest, or install icons.
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const dist = 'dist';
const fail = message => {
  console.error(`✗ PWA release check failed: ${message}`);
  process.exitCode = 1;
};

for (const file of ['index.html', 'manifest.webmanifest', 'sw.js']) {
  const path = join(dist, file);
  if (!existsSync(path) || statSync(path).size === 0) fail(`missing or empty dist/${file}`);
}

if (process.exitCode) process.exit(1);

const html = readFileSync(join(dist, 'index.html'), 'utf8');
const manifest = JSON.parse(readFileSync(join(dist, 'manifest.webmanifest'), 'utf8'));
const vercel = JSON.parse(readFileSync('vercel.json', 'utf8'));

if (!/manifest\.webmanifest/i.test(html)) fail('built HTML does not link the web app manifest');
// SurePath registers through virtual:pwa-register in index.tsx, so the call is
// bundled into the hashed application entry instead of necessarily being a
// separate script tag in dist/index.html.
function listJsFiles(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return listJsFiles(path);
    return entry.isFile() && path.endsWith('.js') ? [path] : [];
  });
}
const bundles = listJsFiles(join(dist, 'assets'));
const bundleSource = bundles.map(path => readFileSync(path, 'utf8')).join('\\n');
if (!bundles.length || !/(serviceWorker|registerSW|pwaRegistration)/i.test(bundleSource)) {
  fail('built JavaScript does not contain the PWA service-worker registration code');
}

// ─── Isi pra-cache ───────────────────────────────────────────────────────────
// Bila index.html tidak ada di daftar, sw.js gagal dipasang dan seluruh mode
// offline mati tanpa galat build (terjadi sampai v2.72.0: glob Workbox cocok
// dengan nol berkas). Bila terlalu besar, setiap pengunjung situs mengunduh
// berkas yang tidak ia pakai.
const PRECACHE_BUDGET = { min: 600 * 1024, max: 2 * 1024 * 1024 };
const precached = [...readFileSync(join(dist, 'sw.js'), 'utf8').matchAll(/\{url:"([^"]+)",revision:/g)].map(m => m[1]);
if (!precached.includes('index.html')) fail(`sw.js does not precache index.html (${precached.length} entries): the service worker cannot install`);
const needed = [...html.matchAll(/(?:src|href)="\/(assets\/[^"]+\.(?:js|css))"/g)].map(m => m[1]);
for (const file of needed) if (!precached.includes(file)) fail(`sw.js does not precache ${file}, which index.html loads`);
const unwanted = precached.filter(file => /xlsx|FinancingPage|Portal-|Admin(?!istr)|c2pa|jspdf/i.test(file) && !/manifest/.test(file));
if (unwanted.length) fail(`sw.js precaches files the site home does not need: ${unwanted.join(', ')}`);
const precacheBytes = precached.reduce((sum, file) => sum + (existsSync(join(dist, file)) ? statSync(join(dist, file)).size : 0), 0);
if (precacheBytes < PRECACHE_BUDGET.min || precacheBytes > PRECACHE_BUDGET.max) {
  fail(`precache is ${Math.round(precacheBytes / 1024)} KiB, outside ${PRECACHE_BUDGET.min / 1024}-${PRECACHE_BUDGET.max / 1024} KiB`);
}

const roleEntries = [
  ['customer.html', 'manifest-customer.webmanifest', '/pwa/customer', '/custapp'],
  ['agent.html', 'manifest-agent.webmanifest', '/pwa/agent', '/agapps'],
  ['operator.html', 'manifest-operator.webmanifest', '/pwa/operator', '/operatorapp'],
  ['admin.html', 'manifest-admin.webmanifest', '/pwa/admin', '/admin'],
];

for (const entry of ['index.html', ...roleEntries.map(([html]) => html)]) {
  const entryPath = join(dist, entry);
  if (!existsSync(entryPath)) {
    fail(`missing built entry ${entry}`);
    continue;
  }
  const source = readFileSync(entryPath, 'utf8');
  if (!/manifest(?:-[a-z]+)?\.webmanifest/i.test(source)) fail(`${entry} does not link the web app manifest`);
}

for (const [html, manifestFile, expectedId, expectedStartUrl] of roleEntries) {
  const entrySource = readFileSync(join(dist, html), 'utf8');
  if (!entrySource.includes(`/` + manifestFile)) fail(`${html} does not link ${manifestFile}`);
  const manifestPath = join(dist, manifestFile);
  if (!existsSync(manifestPath)) {
    fail(`missing ${manifestFile}`);
    continue;
  }
  const roleManifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  if (roleManifest.id !== expectedId || roleManifest.start_url !== expectedStartUrl || roleManifest.scope !== expectedStartUrl) {
    fail(`${manifestFile} must pin id, start_url, and scope to ${expectedStartUrl}`);
  }
  if (roleManifest.display !== 'standalone') fail(`${manifestFile} must use standalone display mode`);
}
if (manifest.start_url !== '/' || manifest.scope !== '/' || manifest.id !== '/') {
  fail('manifest app identity/start_url/scope must remain pinned to the root');
}
if (manifest.display !== 'standalone') fail('manifest must retain standalone display mode');

const icons = Array.isArray(manifest.icons) ? manifest.icons : [];
for (const requiredSize of ['192x192', '512x512']) {
  if (!icons.some(icon => icon.sizes === requiredSize)) fail(`manifest is missing required ${requiredSize} icon`);
}
if (!icons.some(icon => icon.purpose === 'maskable')) fail('manifest is missing a maskable icon');

for (const icon of icons) {
  const localPath = String(icon.src || '').replace(/^\//, '');
  if (!localPath || /^https?:\/\//i.test(localPath)) continue;
  if (!existsSync(join(dist, localPath))) fail(`manifest icon file not found: ${localPath}`);
}

const headers = Array.isArray(vercel.headers) ? vercel.headers : [];
const hasNoCache = source => headers.some(entry =>
  entry.source === source &&
  (entry.headers || []).some(header =>
    header.key.toLowerCase() === 'cache-control' &&
    /no-cache/.test(header.value) &&
    /must-revalidate|no-store/.test(header.value)
  )
);
if (!hasNoCache('/sw.js')) fail('Vercel must not immutably cache /sw.js');
if (!headers.some(entry => entry.source === '/manifest.webmanifest' &&
  (entry.headers || []).some(header => header.key.toLowerCase() === 'cache-control' && /no-cache/.test(header.value)))) {
  fail('Vercel must revalidate /manifest.webmanifest');
}

if (process.exitCode) process.exit(1);
console.log(`✓ PWA release check passed: service worker, registration, manifest, ${icons.length} icons, precache (${precached.length} files, ${Math.round(precacheBytes / 1024)} KiB), and update cache headers verified.`);

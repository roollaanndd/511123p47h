// Isi pra-cache service worker: daftar IZIN, bukan daftar larangan.
//
// Daftar larangan lama harus ditambah setiap ada layar baru; yang terlupa
// (xlsx, FinancingPage, layar admin) akan diunduh oleh setiap pengunjung situs.
// Di sini isinya dihitung dari hasil build: berkas yang memang dimuat halaman
// beranda, ditambah berkas statis kecil. Portal dan halaman lain di-cache saat
// dibuka (lihat runtimeCaching di vite.config.ts).
// Batas ukurannya dijaga scripts/check-pwa-build.mjs.

export const PRECACHE_STATIC = [
  'index.html',
  'manifest.webmanifest', 'manifest-customer.webmanifest', 'manifest-agent.webmanifest',
  'manifest-operator.webmanifest', 'manifest-admin.webmanifest',
  'apple-touch-icon.png', 'pwa-192x192.png', 'pwa-512x512.png', 'pwa-maskable-512.png',
];

// Dimuat dinamis oleh beranda: halamannya sendiri, dan pendaftar service worker
// (bila yang ini hilang saat offline, impor gagal di setiap kunjungan).
const HOME_LAZY = ['/src/pages/HomePage.tsx', '/workbox-window.prod.es5.mjs'];

/** Berkas yang dibutuhkan beranda: entri `index`, HOME_LAZY, dan semua impor statisnya. */
export function collectHomeFiles(bundle) {
  const chunks = Object.values(bundle).filter(item => item.type === 'chunk');
  const queue = [
    chunks.find(c => c.isEntry && c.name === 'index'),
    ...HOME_LAZY.map(id => chunks.find(c => c.facadeModuleId?.endsWith(id))),
  ];
  if (queue.includes(undefined)) throw new Error(`pwa-precache: entri index atau ${HOME_LAZY.join(', ')} tidak ada di hasil build`);
  const files = new Set();
  while (queue.length) {
    const chunk = queue.pop();
    if (files.has(chunk.fileName)) continue;
    files.add(chunk.fileName);
    for (const css of chunk.viteMetadata?.importedCss ?? []) files.add(css);
    for (const name of chunk.imports) if (bundle[name]) queue.push(bundle[name]);
  }
  return files;
}

/**
 * Plugin Vite yang mencatat berkas beranda, dan penyaring manifest untuk Workbox.
 * @returns {{ plugin: import('vite').Plugin, transform: import('workbox-build').ManifestTransform }}
 */
export function createPrecacheAllowlist() {
  const allowed = new Set(PRECACHE_STATIC);
  return {
    plugin: {
      name: 'surepath-precache-allowlist',
      apply: 'build',
      generateBundle: {
        order: 'post',
        handler(_options, bundle) { for (const file of collectHomeFiles(bundle)) allowed.add(file); },
      },
    },
    transform: entries => ({ manifest: entries.filter(entry => allowed.has(entry.url)), warnings: [] }),
  };
}

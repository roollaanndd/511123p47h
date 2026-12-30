// ─── Navigasi service worker per portal (v2.70.0) ────────────────────────────
//
// Kenapa modul ini ada: vite-plugin-pwa memasang NavigationRoute bawaan yang
// menjawab SETIAP navigasi dengan `index.html` dari precache. Begitu service
// worker aktif (kunjungan kedua dan seterusnya), membuka /agapps tidak lagi
// mendapat `agent.html` dari Vercel, melainkan `index.html` situs utama, yang
// menautkan `manifest.webmanifest` (id "/", nama "SurePath", start_url "/").
//
// Akibatnya Chrome menilai aplikasi yang salah:
//   • bila SurePath situs utama sudah pernah dipasang di HP itu, Chrome tidak
//     menembakkan `beforeinstallprompt` sama sekali, jadi tombol "Pasang"
//     Apps Mitra tidak pernah muncul;
//   • bila belum, yang terpasang adalah "SurePath" yang membuka beranda situs,
//     bukan "SurePath Mitra" yang membuka /agapps.
//
// Perbaikannya: navigasi ke cangkang portal dikeluarkan dari fallback
// index.html, lalu dilayani NetworkFirst dari Vercel (yang menulis ulang
// /agapps → agent.html, dst.), dengan salinan cache untuk saat offline.
// vite.config.ts membaca daftar ini, dan uji pwaNavigation.test.ts menjaganya.

/** Awalan alamat yang punya cangkang HTML dan manifest sendiri (lihat vercel.json `rewrites`). */
export const PORTAL_SHELLS: ReadonlyArray<{ prefix: string; html: string }> = [
  { prefix: '/agapps', html: 'agent.html' },
  { prefix: '/agentapp', html: 'agent.html' },
  { prefix: '/custapp', html: 'customer.html' },
  { prefix: '/operatorapp', html: 'operator.html' },
  { prefix: '/admin', html: 'admin.html' },
];

/** Satu pola per awalan: alamat itu sendiri atau sub-alamatnya, bukan /administrasi. */
export const PORTAL_SHELL_PATTERNS: RegExp[] = PORTAL_SHELLS.map(
  ({ prefix }) => new RegExp(`^${prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?:/|$|\\?)`),
);

/** Nama berkas cangkang untuk sebuah pathname, atau null bila halaman situs biasa. */
export function portalShellFor(pathname: string): string | null {
  for (let i = 0; i < PORTAL_SHELLS.length; i += 1) {
    if (PORTAL_SHELL_PATTERNS[i].test(pathname)) return PORTAL_SHELLS[i].html;
  }
  return null;
}

// ─── Manifest di cangkang situs (v2.101.0) ───────────────────────────────────
//
// index.html melayani website, portal B2B dan asuransi, dan tautan klien
// sekaligus. Hanya di website tombol "Pasang" berarti SurePath Mitra. Skrip kecil
// di index.html memilihnya saat halaman dimuat; App.tsx memanggil
// selaraskanManifest() saat berpindah halaman tanpa muat ulang.

export const SITUS_RE = /^\/(?:$|(?:products|ai|how-it-works|about|contact|careers|agents|partnership|privacy|terms|security|cookie|refund|kalkulator|blog|product|pasang)(?:\/|$))/;

export function manifestSitus(pathname: string): string {
  return SITUS_RE.test(pathname) || portalShellFor(pathname) === 'agent.html'
    ? '/manifest-agent.webmanifest'
    : '/manifest.webmanifest';
}

export function selaraskanManifest(pathname: string): void {
  const link = document.getElementById('sp-manifest'); // hanya ada di index.html
  const href = manifestSitus(pathname);
  if (link && link.getAttribute('href') !== href) link.setAttribute('href', href);
}

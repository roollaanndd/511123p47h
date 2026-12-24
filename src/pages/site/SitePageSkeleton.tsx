import React from 'react';
import { Language } from '../../../types';

// ─── Skeleton halaman situs (v2.68.0) ────────────────────────────────────────
//
// Halaman situs dimuat terpisah (lazy). Sebelum versi ini, setiap pindah halaman
// menampilkan layar pemuat portal penuh ("Menyiapkan ruang kamu") selama potongan
// kode diunduh: layar putih dengan Pathy menutupi navbar, lalu halaman muncul
// mendadak. Skeleton ini mengikuti bentuk halaman situs (navbar, judul hero,
// paragraf, dua tombol, tiga kartu) sehingga perpindahan terasa menyambung.
//
// Sengaja ringan dan tanpa impor dari SiteLayout (yang ada di potongan lazy):
// berkas ini ikut bundel utama karena dipakai sebagai fallback Suspense.
// Kilau di styles.css (.sp-skel), berhenti dengan prefers-reduced-motion.

interface Props {
  lang?: Language;
  darkMode?: boolean;
  /** 'home' menambah blok gambar di samping hero; 'article' untuk blog/info. */
  variant?: 'page' | 'home' | 'article';
}

const Bar: React.FC<{ className?: string; style?: React.CSSProperties }> = ({ className = '', style }) => (
  <div className={`sp-skel ${className}`} style={style} />
);

export const SitePageSkeleton: React.FC<Props> = ({ lang = Language.ID, darkMode = false, variant = 'page' }) => {
  const label = lang === Language.EN ? 'Loading page…' : 'Memuat halaman…';
  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      className={`relative min-h-screen font-sora ${darkMode ? 'sp-skel-dark' : ''}`}
      style={{ background: darkMode ? 'hsl(222 47% 11%)' : '#faf8f5' }}
    >
      <span className="sr-only">{label}</span>

      <div aria-hidden="true">
        {/* Navbar: logo asli (sudah di cache) + tautan sebagai garis. */}
        <div
          className="fixed top-0 left-0 right-0 z-50 flex items-center justify-between px-6 lg:px-14 py-4"
          style={{ viewTransitionName: 'sp-site-nav' } as React.CSSProperties}
        >
          <div className="flex items-center gap-2.5">
            <img src="/logo-sm.png" alt="" className="h-9 w-auto object-contain opacity-90" />
            <Bar className="h-4 w-24 rounded-full" />
          </div>
          <div className="hidden lg:flex items-center gap-6">
            {[64, 92, 80, 72].map(w => <Bar key={w} className="h-3 rounded-full" style={{ width: w }} />)}
          </div>
          <Bar className="h-10 w-28 rounded-full" />
        </div>

        {/* Hero */}
        <div className="mx-auto max-w-6xl px-6 lg:px-14 pt-32 pb-14">
          <div className={`grid gap-10 ${variant === 'home' ? 'lg:grid-cols-2 lg:items-center' : ''}`}>
            <div className={variant === 'article' ? 'mx-auto w-full max-w-3xl' : ''}>
              <Bar className="h-6 w-40 rounded-full" />
              <Bar className="mt-6 h-10 w-[92%] lg:h-12" />
              <Bar className="mt-3 h-10 w-[70%] lg:h-12" />
              <Bar className="mt-6 h-4 w-full" />
              <Bar className="mt-2.5 h-4 w-[88%]" />
              <Bar className="mt-2.5 h-4 w-[64%]" />
              {variant !== 'article' && (
                <div className="mt-8 flex gap-3">
                  <Bar className="h-12 w-40 rounded-2xl" />
                  <Bar className="h-12 w-32 rounded-2xl" />
                </div>
              )}
            </div>
            {variant === 'home' && <Bar className="hidden lg:block aspect-[4/3] w-full rounded-[2rem]" />}
          </div>
        </div>

        {/* Isi: tiga kartu, atau paragraf panjang untuk artikel. */}
        <div className="mx-auto max-w-6xl px-6 lg:px-14 pb-24">
          {variant === 'article' ? (
            <div className="mx-auto max-w-3xl space-y-3">
              {[100, 96, 90, 98, 72, 100, 94, 60].map((w, i) => <Bar key={i} className="h-4" style={{ width: `${w}%` }} />)}
            </div>
          ) : (
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {[0, 1, 2].map(i => (
                <div
                  key={i}
                  className="rounded-[1.6rem] p-6"
                  style={{
                    background: darkMode ? 'rgb(255 255 255 / 0.04)' : '#FFFFFF',
                    border: `1px solid ${darkMode ? 'rgb(255 255 255 / 0.08)' : '#EFEFEF'}`,
                  }}
                >
                  <Bar className="h-12 w-12 rounded-2xl" />
                  <Bar className="mt-5 h-5 w-2/3" />
                  <Bar className="mt-3 h-3.5 w-full" />
                  <Bar className="mt-2 h-3.5 w-5/6" />
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default SitePageSkeleton;

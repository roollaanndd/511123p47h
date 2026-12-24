import path from 'path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { PORTAL_SHELLS, PORTAL_SHELL_PATTERNS } from './services/pwaNavigation';
import { createPrecacheAllowlist, PRECACHE_STATIC } from './scripts/pwa-precache.mjs';

// Navigasi ke /agapps, /custapp, /operatorapp, /admin dilayani dari jaringan
// (Vercel menulis ulang ke cangkang HTML-nya sendiri), bukan dari index.html.
// Lihat services/pwaNavigation.ts untuk alasannya.
const PORTAL_NAV_RE = new RegExp(
  `^https?://[^/]+(?:${PORTAL_SHELLS.map(s => s.prefix).join('|')})(?:/|$|\\?)`,
);

export default defineConfig(() => {
    const precache = createPrecacheAllowlist();
    return {
      server: {
        port: 3000,
        host: '0.0.0.0',
      },
      plugins: [
        react(),
        precache.plugin,
        VitePWA({
          injectRegister: null,
          registerType: 'autoUpdate',
          manifest: false,
          includeAssets: PRECACHE_STATIC.filter(file => file !== 'index.html'),
          workbox: {
            maximumFileSizeToCacheInBytes: 10 * 1024 * 1024,
            skipWaiting: true,
            clientsClaim: true,
            cleanupOutdatedCaches: true,
            // v2.70.0: index.html hanya untuk situs. Cangkang portal punya
            // manifest sendiri; tanpa denylist ini Chrome membaca manifest situs
            // di /agapps dan tidak pernah menawarkan pasang Apps Mitra.
            navigateFallbackDenylist: PORTAL_SHELL_PATTERNS,
            // Alamat berkas (/sitemap.xml, /llms.txt) tetap dilayani apa adanya.
            navigateFallbackAllowlist: [/^(?!.*\.[a-z0-9]{2,12}(?:\?|$))/i],
            // Hanya cangkang situs dan beranda yang diunduh di awal; lihat
            // scripts/pwa-precache.mjs. Yang lain di-cache saat dibuka.
            manifestTransforms: [precache.transform],
            runtimeCaching: [
              {
                urlPattern: PORTAL_NAV_RE,
                handler: 'NetworkFirst',
                options: {
                  cacheName: 'sp-portal-shells',
                  networkTimeoutSeconds: 4,
                  expiration: { maxEntries: 12, maxAgeSeconds: 60 * 60 * 24 * 7 },
                },
              },
              {
                urlPattern: /\/assets\/.*\.(?:js|css)$/,
                handler: 'CacheFirst',
                options: {
                  cacheName: 'sp-assets',
                  expiration: { maxEntries: 200, maxAgeSeconds: 60 * 60 * 24 * 365 },
                },
              },
              {
                urlPattern: /\.(?:png|jpg|jpeg|svg|webp|ico)$/,
                handler: 'StaleWhileRevalidate',
                options: {
                  cacheName: 'sp-images',
                  expiration: { maxEntries: 80, maxAgeSeconds: 60 * 60 * 24 * 30 },
                },
              },
              {
                urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/,
                handler: 'StaleWhileRevalidate',
                options: { cacheName: 'google-fonts-css', expiration: { maxEntries: 8, maxAgeSeconds: 60 * 60 * 24 * 365 } },
              },
              {
                urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/,
                handler: 'CacheFirst',
                options: { cacheName: 'google-fonts-woff', expiration: { maxEntries: 24, maxAgeSeconds: 60 * 60 * 24 * 365 } },
              },
            ],
          },
        })
      ],
      build: {
        sourcemap: false,
        minify: 'terser' as const,
        terserOptions: {
          compress: {
            drop_console: ['log', 'debug', 'info'] as (keyof Console)[],
            drop_debugger: true,
            passes: 2,
          },
          mangle: { toplevel: true, safari10: true },
        },
        rollupOptions: {
          input: {
            index: path.resolve(__dirname, 'index.html'),
            customer: path.resolve(__dirname, 'customer.html'),
            agent: path.resolve(__dirname, 'agent.html'),
            operator: path.resolve(__dirname, 'operator.html'),
            admin: path.resolve(__dirname, 'admin.html'),
          },
          output: {
            manualChunks: {
              'react-vendor': ['react', 'react-dom'],
              'supabase': ['@supabase/supabase-js'],
              'lucide': ['lucide-react'],
            },
          },
        },
        chunkSizeWarningLimit: 1000,
      },
      resolve: {
        alias: {
          '@': path.resolve(__dirname, '.'),
        }
      }
    };
});

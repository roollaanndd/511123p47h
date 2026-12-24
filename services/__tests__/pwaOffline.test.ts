import { describe, it, expect, vi, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { urlsToWarm, keepWorkerWhenOffline } from '../pwaOffline';

const origin = 'https://myinsurepath.com';

describe('urlsToWarm', () => {
  const loaded = [
    `${origin}/assets/AgentPortal-abc.js`, `${origin}/assets/AgentPortal-abc.css`,
    `${origin}/assets/AgentPortal-abc.js`, `${origin}/promo.mp4`,
    'https://x.supabase.co/functions/v1/data-gateway', 'https://fonts.gstatic.com/a.woff2',
  ];

  it('portal: cangkang tanpa query atau hash, dan berkas /assets yang sudah dimuat', () => {
    expect(urlsToWarm({ origin, pathname: '/agapps' }, loaded)).toEqual([
      `${origin}/agapps`, `${origin}/assets/AgentPortal-abc.js`, `${origin}/assets/AgentPortal-abc.css`,
    ]);
  });

  it('halaman situs tidak menyimpan alamatnya: index.html sudah dipra-cache, dan alamat bisa memuat token', () => {
    expect(urlsToWarm({ origin, pathname: '/polis/rahasia' }, loaded)).not.toContain(`${origin}/polis/rahasia`);
  });
});

describe('keepWorkerWhenOffline', () => {
  afterEach(() => vi.restoreAllMocks());
  const fire = () => {
    const recovery = vi.fn();
    keepWorkerWhenOffline();
    window.addEventListener('vite:preloadError', recovery);
    window.dispatchEvent(new Event('vite:preloadError', { cancelable: true }));
    window.removeEventListener('vite:preloadError', recovery);
    return recovery;
  };

  it('offline: pemulihan yang menghapus cache dan service worker tidak dijalankan', () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    expect(fire()).not.toHaveBeenCalled();
  });
  it('online: pemulihan aset basi tetap berjalan', () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true);
    expect(fire()).toHaveBeenCalledTimes(1);
  });
});

describe('pwaRegistration', () => {
  const src = readFileSync(resolve(__dirname, '../pwaRegistration.ts'), 'utf8');
  it('app toko tetap tanpa service worker, dan rilis baru tidak memuat ulang halaman yang sedang diisi', () => {
    expect(src.indexOf('if (isNativeShell()) return;')).toBeLessThan(src.indexOf('registerSW({'));
    expect(src.indexOf('if (isNativeShell()) return;')).toBeLessThan(src.indexOf('keepWorkerWhenOffline()'));
    expect(src).toMatch(/onNeedReload\(\) \{/);
    expect(src).toMatch(/onOfflineReady\(\) \{/);
  });
});

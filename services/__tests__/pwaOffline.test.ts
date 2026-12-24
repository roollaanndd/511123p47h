import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { urlsToWarm, installMissingChunkRecovery, recoverFromMissingChunk } from '../pwaOffline';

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

describe('recoverFromMissingChunk', () => {
  const ENTRY = '/assets/agent-lama1234.js';
  const page = (entry: string) => `<script type="module" crossorigin src="${entry}"></script>`;
  const worker = (state: string) => Object.assign(new EventTarget(), { state });
  const unregister = vi.fn();
  const update = vi.fn();
  const reload = vi.fn();
  const dropCache = vi.fn(async () => true);
  let registration: Record<string, unknown> | undefined;

  beforeEach(() => {
    vi.clearAllMocks();
    sessionStorage.clear();
    document.head.innerHTML = page(ENTRY);
    update.mockResolvedValue(undefined);
    registration = { installing: null, waiting: null, update, unregister };
    vi.stubGlobal('caches', { delete: dropCache });
    vi.stubGlobal('location', { ...window.location, pathname: '/agapps', reload });
    Object.defineProperty(navigator, 'serviceWorker', {
      configurable: true, value: { getRegistration: async () => registration, getRegistrations: async () => [registration] },
    });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
    document.head.innerHTML = '';
    delete (navigator as unknown as { serviceWorker?: unknown }).serviceWorker;
  });

  const server = (reply: () => Promise<Response>) => {
    const spy = vi.fn(reply);
    vi.stubGlobal('fetch', spy);
    return spy;
  };
  const untouched = () => {
    expect(unregister).not.toHaveBeenCalled();
    expect(dropCache).not.toHaveBeenCalled();
    expect(reload).not.toHaveBeenCalled();
  };

  it('server tidak menjawab walau navigator.onLine true: tidak ada yang disentuh', async () => {
    expect(navigator.onLine).toBe(true);
    server(() => Promise.reject(new TypeError('Failed to fetch')));
    await recoverFromMissingChunk();
    expect(update).not.toHaveBeenCalled();
    untouched();
  });
  it('server menjawab dengan galat, atau cangkangnya masih rilis yang sama: tidak ada yang disentuh', async () => {
    server(async () => new Response('rusak', { status: 503 }));
    await recoverFromMissingChunk();
    server(async () => new Response(page(ENTRY)));
    await recoverFromMissingChunk();
    untouched();
  });
  it('rilis baru: pasang service worker baru, buang aset lama, muat ulang; tanpa mencabut apa pun', async () => {
    const fetched = server(async () => new Response(page('/assets/agent-baru5678.js')));
    const next = worker('installing');
    update.mockImplementation(async () => { registration!.installing = next; });
    const done = recoverFromMissingChunk();
    await vi.waitFor(() => expect(update).toHaveBeenCalled());
    await new Promise(r => setTimeout(r, 0));
    expect(reload).not.toHaveBeenCalled();
    next.state = 'activated';
    next.dispatchEvent(new Event('statechange'));
    await done;
    expect(String(fetched.mock.calls[0])).toMatch(/^\/agent\.html\?rilis=/);
    expect(dropCache).toHaveBeenCalledWith('sp-assets');
    expect(reload).toHaveBeenCalledTimes(1);
    expect(unregister).not.toHaveBeenCalled();
    // Gagal lagi sesudah muat ulang: jangan berputar.
    await recoverFromMissingChunk();
    expect(reload).toHaveBeenCalledTimes(1);
  });
  it('rilis baru, tetapi jaringan putus saat mengunduhnya: yang lama tetap bertugas', async () => {
    server(async () => new Response(page('/assets/agent-baru5678.js')));
    update.mockRejectedValue(new TypeError('Failed to update a ServiceWorker'));
    await recoverFromMissingChunk();
    update.mockImplementation(async () => { registration!.installing = worker('redundant'); });
    await recoverFromMissingChunk();
    untouched();
  });
  it('tanpa service worker, rilis baru tetap dimuat', async () => {
    registration = undefined;
    server(async () => new Response(page('/assets/agent-baru5678.js')));
    await recoverFromMissingChunk();
    expect(reload).toHaveBeenCalledTimes(1);
  });
  it('dipicu oleh vite:preloadError, dan galat aslinya tetap sampai ke layar', async () => {
    const fetched = server(() => Promise.reject(new TypeError('Failed to fetch')));
    installMissingChunkRecovery();
    const event = new Event('vite:preloadError', { cancelable: true });
    window.dispatchEvent(event);
    await vi.waitFor(() => expect(fetched).toHaveBeenCalled());
    expect(event.defaultPrevented).toBe(false);
  });
  it('tidak ada kode app yang mencabut service worker; nama entri sama dengan nama cangkangnya', () => {
    const read = (p: string) => readFileSync(resolve(__dirname, '../..', p), 'utf8');
    for (const p of ['index.tsx', 'src/entries/boot.tsx', 'services/pwaOffline.ts', 'services/pwaRegistration.ts']) {
      expect(read(p), p).not.toContain('unregister(');
    }
    for (const p of ['index.tsx', 'src/entries/boot.tsx']) expect(read(p), p).toContain('installMissingChunkRecovery();');
    const inputs = [...read('vite.config.ts').matchAll(/^\s+(\w+): path\.resolve\(__dirname, '(\w+)\.html'\)/gm)];
    expect(inputs.length).toBeGreaterThanOrEqual(5);
    for (const [, name, html] of inputs) expect(html).toBe(name);
  });
});

describe('pwaRegistration', () => {
  const src = readFileSync(resolve(__dirname, '../pwaRegistration.ts'), 'utf8');
  it('app toko tetap tanpa service worker, dan rilis baru tidak memuat ulang halaman yang sedang diisi', () => {
    expect(src.indexOf('if (isNativeShell()) return;')).toBeLessThan(src.indexOf('registerSW({'));
    expect(src).toMatch(/onNeedReload\(\) \{/);
    expect(src).toMatch(/onOfflineReady\(\) \{/);
  });
});

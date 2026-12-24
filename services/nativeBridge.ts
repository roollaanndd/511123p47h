// ─── Native bridge for the store app (Capacitor) — v2.67.0 ──────────────────
//
// The Android/iOS app is the same React build as the web, running in a
// WebView. A few browser habits do not work there, and Apple rejects apps that
// feel like a wrapped website (guideline 4.2). This module wires the native
// pieces in ONE place so no screen has to know it runs inside the app:
//
//   - Files: every "download" in the code base (CSV exports, PDF quotations,
//     agreements, the referral QR) ends in an <a download> click or a
//     window.open(blob:). A WebView silently ignores both. Here they are caught
//     and handed to the system share sheet (save to Files, WhatsApp, email…).
//   - External links: window.open and <a> clicks to another site open in the
//     in-app browser (SFSafariViewController / Chrome Custom Tabs), so payment
//     pages and documents never throw the user out of the app. WhatsApp, phone
//     and mail links go to the system so the right app opens.
//   - Android back button: goes back in the app's history, and puts the app
//     in the background on the first screen instead of killing it.
//   - Deep links: com.myinsurepath.os://… and https://myinsurepath.com/…
//     opened by the system are routed inside the app.
//   - Splash screen: hidden once React has painted, so there is no white flash.
//   - Returning to the app (from the background or the in-app browser) fires
//     `sp:native-resume` so a screen can refresh, e.g. a payment status.
//
// On the web every export here is a no-op: initNativeBridge() returns at once
// unless Capacitor reports a native platform. The decision helpers are pure
// functions and tested without a WebView.

import { isNativeShell } from './appViewport';

export const NATIVE_RESUME_EVENT = 'sp:native-resume';

/** Hosts whose https links are this app's own pages (deep links). */
export const APP_WEB_HOSTS = ['myinsurepath.com', 'www.myinsurepath.com'];

/** Custom URL scheme registered in Info.plist and AndroidManifest.xml. */
export const APP_URL_SCHEME = 'com.myinsurepath.os';

/** Hosts that belong to another app (WhatsApp) and must leave the WebView. */
const SYSTEM_HOSTS = ['wa.me', 'api.whatsapp.com', 'chat.whatsapp.com', 'whatsapp.com', 'www.whatsapp.com'];

export type OpenTarget =
  /** blob: or data: URL — a file to save or share. */
  | 'file'
  /** A page of the app itself — navigate inside the app. */
  | 'internal'
  /** tel:, mailto:, WhatsApp… — let the OS pick the app. */
  | 'system'
  /** Another website — open in the in-app browser. */
  | 'browser'
  /** Unusable (javascript:, empty) — do nothing. */
  | 'ignore';

function isSameAppOrigin(url: URL, origin: string): boolean {
  try {
    const base = new URL(origin);
    return url.protocol.toLowerCase() === base.protocol.toLowerCase() && url.host.toLowerCase() === base.host.toLowerCase();
  } catch {
    return false;
  }
}

export function classifyOpenTarget(rawUrl: string | URL | null | undefined, origin: string): OpenTarget {
  const raw = rawUrl == null ? '' : String(rawUrl).trim();
  if (!raw || raw === 'about:blank') return 'ignore';
  let url: URL;
  try {
    url = new URL(raw, origin);
  } catch {
    return 'ignore';
  }
  const protocol = url.protocol.toLowerCase();
  if (protocol === 'blob:' || protocol === 'data:') return 'file';
  if (protocol === 'javascript:' || protocol === 'vbscript:' || protocol === 'file:') return 'ignore';
  // Compare scheme + host, not URL.origin: for capacitor://localhost (iOS)
  // the WHATWG origin of a non-special scheme is the string "null".
  if (isSameAppOrigin(url, origin)) return 'internal';
  if (protocol !== 'http:' && protocol !== 'https:') {
    // Our own scheme coming back in is a deep link, not an outside app.
    if (protocol === `${APP_URL_SCHEME}:`) return 'internal';
    return 'system';
  }
  if (SYSTEM_HOSTS.includes(url.hostname.toLowerCase())) return 'system';
  return 'browser';
}

/**
 * Turns a URL the OS opened the app with into an in-app path, or null when it
 * is not ours. `com.myinsurepath.os://payment/success?id=1` and
 * `https://myinsurepath.com/payment/success?id=1` both become
 * `/payment/success?id=1`.
 */
export function deepLinkToPath(rawUrl: string): string | null {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    return null;
  }
  const protocol = url.protocol.toLowerCase();
  let path: string;
  if (protocol === `${APP_URL_SCHEME}:`) {
    // com.myinsurepath.os://auth/callback → host "auth", pathname "/callback"
    const host = url.hostname ? `/${url.hostname}` : '';
    path = `${host}${url.pathname === '/' && host ? '' : url.pathname}` || '/';
  } else if (protocol === 'https:' && APP_WEB_HOSTS.includes(url.hostname.toLowerCase())) {
    path = url.pathname || '/';
  } else {
    return null;
  }
  // Backslashes count as slashes in URL parsing ("/\\evil.com"); normalise
  // them, then collapse "//evil.com" so pushState can never leave the origin.
  path = path.replace(/\\/g, '/');
  if (!path.startsWith('/')) path = `/${path}`;
  path = path.replace(/^\/{2,}/, '/');
  return `${path}${url.search}${url.hash}`;
}

/** What the Android back button should do. */
export function backButtonAction(canGoBack: boolean): 'back' | 'minimize' {
  return canGoBack ? 'back' : 'minimize';
}

const MIME_BY_EXT: Record<string, string> = {
  pdf: 'application/pdf',
  csv: 'text/csv',
  json: 'application/json',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  xls: 'application/vnd.ms-excel',
  txt: 'text/plain',
  ics: 'text/calendar',
};

const EXT_BY_MIME: Record<string, string> = Object.fromEntries(
  Object.entries(MIME_BY_EXT).map(([ext, mime]) => [mime, ext]),
);

/**
 * A file name that is safe on every file system and always has an extension,
 * so the share sheet and the Files app know what it is.
 */
export function safeFileName(name: string | null | undefined, mime?: string | null): string {
  const cleaned = String(name ?? '')
    .split(/[\\/]/)
    .pop()!
    .replace(/[^\p{L}\p{N}._ -]+/gu, '_')
    .replace(/\s+/g, ' ')
    .replace(/^[.\s]+/, '')
    .trim()
    .slice(0, 120);
  const base = cleaned || 'SurePath-dokumen';
  if (/\.[A-Za-z0-9]{2,5}$/.test(base)) return base;
  const ext = mime ? EXT_BY_MIME[mime.split(';')[0].trim().toLowerCase()] : undefined;
  return ext ? `${base}.${ext}` : base;
}

export function mimeForFileName(name: string): string {
  const ext = name.split('.').pop()?.toLowerCase() ?? '';
  return MIME_BY_EXT[ext] ?? 'application/octet-stream';
}

/** Decodes a data: URL without fetch (fetch of data: is blocked by some CSPs). */
export function blobFromDataUrl(dataUrl: string): Blob | null {
  const m = /^data:([^,]*),(.*)$/s.exec(dataUrl);
  if (!m) return null;
  const meta = m[1];
  const isBase64 = /;base64$/i.test(meta);
  const mime = meta.split(';')[0].trim() || 'application/octet-stream';
  try {
    if (isBase64) {
      const bin = atob(m[2]);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      return new Blob([bytes], { type: mime });
    }
    return new Blob([decodeURIComponent(m[2])], { type: mime });
  } catch {
    return null;
  }
}

export async function blobToBase64(blob: Blob): Promise<string> {
  const buffer = await blob.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  let bin = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(bin);
}

// ─── Blob registry ──────────────────────────────────────────────────────────
// Code usually revokes a blob URL right after clicking it. Reading it back
// asynchronously would then fail, so blobs are remembered when their URL is
// made and looked up synchronously when the click is caught.

const BLOB_TTL_MS = 5 * 60_000;
const blobRegistry = new Map<string, Blob>();

export function rememberBlob(url: string, blob: Blob): void {
  blobRegistry.set(url, blob);
  setTimeout(() => blobRegistry.delete(url), BLOB_TTL_MS);
}

export function lookupFile(url: string): Blob | null {
  if (url.startsWith('data:')) return blobFromDataUrl(url);
  return blobRegistry.get(url) ?? null;
}

// ─── Runtime (native only) ──────────────────────────────────────────────────

let started = false;
let retryScheduled = false;

/** Saves a file to the app cache and opens the share sheet. */
export async function shareFile(blob: Blob, fileName: string): Promise<boolean> {
  const name = safeFileName(fileName, blob.type);
  if (!isNativeShell()) return false;
  try {
    const [{ Filesystem, Directory }, { Share }] = await Promise.all([
      import('@capacitor/filesystem'),
      import('@capacitor/share'),
    ]);
    const data = await blobToBase64(blob);
    const written = await Filesystem.writeFile({
      path: `berkas/${Date.now()}-${name}`,
      data,
      directory: Directory.Cache,
      recursive: true,
    });
    await Share.share({ title: name, files: [written.uri], dialogTitle: 'Simpan atau bagikan' });
    return true;
  } catch (err) {
    const message = String((err as { message?: string })?.message ?? err);
    // The user closing the share sheet is not an error.
    if (/cancel/i.test(message)) return true;
    console.warn('[nativeBridge] share file failed', message);
    try {
      window.alert('Berkas belum bisa disimpan. Coba lagi sebentar lagi.');
    } catch {
      // no dialog available
    }
    return false;
  }
}

async function openInAppBrowser(url: string): Promise<void> {
  try {
    const { Browser } = await import('@capacitor/browser');
    await Browser.open({ url, presentationStyle: 'fullscreen' });
  } catch {
    window.location.href = url;
  }
}

function navigateInApp(path: string): void {
  if (`${window.location.pathname}${window.location.search}${window.location.hash}` === path) return;
  window.history.pushState({}, '', path);
  window.dispatchEvent(new PopStateEvent('popstate'));
}

function fileNameFromAnchor(a: HTMLAnchorElement, blob: Blob): string {
  const attr = a.getAttribute('download');
  return safeFileName(attr && attr.trim() ? attr : 'SurePath-dokumen', blob.type);
}

/** Handles a download-style anchor. True when the app took care of it. */
function handleDownloadAnchor(a: HTMLAnchorElement): boolean {
  const href = a.href || a.getAttribute('href') || '';
  if (!href) return false;
  const target = classifyOpenTarget(href, window.location.origin);
  if (target === 'file') {
    const blob = lookupFile(href);
    if (!blob) return false;
    void shareFile(blob, fileNameFromAnchor(a, blob));
    return true;
  }
  if (a.hasAttribute('download') && target === 'browser') {
    // A remote file with a download attribute (signed storage link):
    // the in-app browser can preview it and offers its own share button.
    void openInAppBrowser(href);
    return true;
  }
  return false;
}

/** Routes a URL the way window.open would on the web. True when handled. */
function routeUrl(url: string): boolean {
  const origin = window.location.origin;
  switch (classifyOpenTarget(url, origin)) {
    case 'file': {
      const blob = lookupFile(url);
      if (!blob) return false;
      void shareFile(blob, safeFileName('SurePath-dokumen', blob.type));
      return true;
    }
    case 'internal': {
      const path = url.startsWith(`${APP_URL_SCHEME}:`)
        ? deepLinkToPath(url)
        : (() => {
            const u = new URL(url, origin);
            return `${u.pathname}${u.search}${u.hash}`;
          })();
      if (path) navigateInApp(path);
      return true;
    }
    case 'system':
      window.location.href = url;
      return true;
    case 'browser':
      void openInAppBrowser(new URL(url, origin).toString());
      return true;
    default:
      return true;
  }
}

function fakeWindow(): Window {
  // Callers check the return value to detect a blocked pop-up and fall back
  // to navigating the whole app away. Return something truthy instead.
  const stub = {
    closed: false,
    close: () => {
      void import('@capacitor/browser').then(({ Browser }) => Browser.close()).catch(() => undefined);
    },
    focus: () => undefined,
    blur: () => undefined,
    postMessage: () => undefined,
    location: { href: '' },
    document: null,
  };
  return stub as unknown as Window;
}

function installFileAndLinkHandlers(): void {
  const originalCreateObjectURL = URL.createObjectURL.bind(URL);
  URL.createObjectURL = ((obj: Blob | MediaSource) => {
    const url = originalCreateObjectURL(obj);
    if (obj instanceof Blob) rememberBlob(url, obj);
    return url;
  }) as typeof URL.createObjectURL;

  const anchorProto = HTMLAnchorElement.prototype;
  const originalClick = anchorProto.click;
  anchorProto.click = function patchedClick(this: HTMLAnchorElement) {
    if (handleDownloadAnchor(this)) return;
    return originalClick.call(this);
  };

  // FileSaver (used by jsPDF's doc.save) clicks with dispatchEvent, not click().
  const originalDispatch = anchorProto.dispatchEvent;
  anchorProto.dispatchEvent = function patchedDispatch(this: HTMLAnchorElement, event: Event) {
    if (event.type === 'click' && !this.isConnected && handleDownloadAnchor(this)) return true;
    return originalDispatch.call(this, event);
  };

  // Real taps on links in the page.
  document.addEventListener(
    'click',
    (event) => {
      if (event.defaultPrevented) return;
      const el = (event.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null;
      if (!el) return;
      if (handleDownloadAnchor(el)) {
        event.preventDefault();
        return;
      }
      const href = el.getAttribute('href') || '';
      if (href.startsWith('#')) return;
      const kind = classifyOpenTarget(el.href, window.location.origin);
      if (kind === 'browser') {
        event.preventDefault();
        void openInAppBrowser(el.href);
      }
    },
    true,
  );

  const originalOpen = window.open.bind(window);
  window.open = ((url?: string | URL, target?: string, features?: string) => {
    if (url == null || String(url) === '') return originalOpen(url as string, target, features);
    return routeUrl(String(url)) ? fakeWindow() : originalOpen(String(url), target, features);
  }) as typeof window.open;
}

async function installAppListeners(): Promise<void> {
  const [{ App }, { Browser }] = await Promise.all([import('@capacitor/app'), import('@capacitor/browser')]);
  const fireResume = () => window.dispatchEvent(new CustomEvent(NATIVE_RESUME_EVENT));

  await App.addListener('backButton', ({ canGoBack }) => {
    if (backButtonAction(canGoBack) === 'back') window.history.back();
    else void App.minimizeApp();
  });
  await App.addListener('appUrlOpen', ({ url }) => {
    const path = deepLinkToPath(url);
    if (path) navigateInApp(path);
    void Browser.close().catch(() => undefined);
  });
  await App.addListener('resume', fireResume);
  await Browser.addListener('browserFinished', fireResume);

  // Cold start from a link: the listener above was not attached yet.
  try {
    const launch = await App.getLaunchUrl();
    const path = launch?.url ? deepLinkToPath(launch.url) : null;
    if (path) navigateInApp(path);
  } catch {
    // no launch URL
  }
}

function hideSplashAfterPaint(): void {
  const hide = () => {
    void import('@capacitor/splash-screen')
      .then(({ SplashScreen }) => SplashScreen.hide({ fadeOutDuration: 200 }))
      .catch(() => undefined);
  };
  // Two frames: React has committed and the browser has painted it.
  requestAnimationFrame(() => requestAnimationFrame(hide));
}

/** Call once at start-up. Does nothing outside the Android/iOS app. */
export function initNativeBridge(): void {
  if (started || typeof window === 'undefined') return;
  if (!isNativeShell()) {
    // Some WebViews expose the Capacitor global only after module evaluation
    // (see services/appViewport.ts). Look once more when the page settles.
    if (!retryScheduled) {
      retryScheduled = true;
      window.addEventListener('load', () => initNativeBridge(), { once: true });
      window.setTimeout(() => initNativeBridge(), 300);
    }
    return;
  }
  started = true;
  try {
    installFileAndLinkHandlers();
  } catch (err) {
    console.warn('[nativeBridge] file/link handlers not installed', err);
  }
  void installAppListeners().catch((err) => console.warn('[nativeBridge] app listeners not installed', err));
  hideSplashAfterPaint();
}

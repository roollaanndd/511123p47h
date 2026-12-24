import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  backButtonAction,
  blobFromDataUrl,
  blobToBase64,
  classifyOpenTarget,
  deepLinkToPath,
  initNativeBridge,
  lookupFile,
  mimeForFileName,
  rememberBlob,
  safeFileName,
} from '../nativeBridge';

const IOS_ORIGIN = 'capacitor://localhost';
const ANDROID_ORIGIN = 'https://localhost';

describe('classifyOpenTarget', () => {
  it('treats blob and data URLs as files to share', () => {
    expect(classifyOpenTarget('blob:https://localhost/abc', ANDROID_ORIGIN)).toBe('file');
    expect(classifyOpenTarget('data:application/pdf;base64,AAAA', IOS_ORIGIN)).toBe('file');
  });

  it('keeps app pages inside the app on both platforms', () => {
    expect(classifyOpenTarget('/custapp/polis', ANDROID_ORIGIN)).toBe('internal');
    expect(classifyOpenTarget('https://localhost/agapps', ANDROID_ORIGIN)).toBe('internal');
    expect(classifyOpenTarget('capacitor://localhost/privacy', IOS_ORIGIN)).toBe('internal');
    expect(classifyOpenTarget('com.myinsurepath.os://payment/success', IOS_ORIGIN)).toBe('internal');
  });

  it('sends WhatsApp, phone and mail to the system', () => {
    expect(classifyOpenTarget('https://wa.me/6281?text=hi', IOS_ORIGIN)).toBe('system');
    expect(classifyOpenTarget('https://api.whatsapp.com/send?phone=1', ANDROID_ORIGIN)).toBe('system');
    expect(classifyOpenTarget('tel:+62211234', IOS_ORIGIN)).toBe('system');
    expect(classifyOpenTarget('mailto:halo@myinsurepath.com', ANDROID_ORIGIN)).toBe('system');
  });

  it('opens other websites, including payment pages, in the in-app browser', () => {
    expect(classifyOpenTarget('https://checkout.xendit.co/web/123', IOS_ORIGIN)).toBe('browser');
    expect(classifyOpenTarget('https://myinsurepath.com/privacy', ANDROID_ORIGIN)).toBe('browser');
  });

  it('ignores empty and script URLs', () => {
    expect(classifyOpenTarget('', IOS_ORIGIN)).toBe('ignore');
    expect(classifyOpenTarget(null, IOS_ORIGIN)).toBe('ignore');
    expect(classifyOpenTarget('about:blank', IOS_ORIGIN)).toBe('ignore');
    expect(classifyOpenTarget('javascript:alert(1)', IOS_ORIGIN)).toBe('ignore');
  });
});

describe('deepLinkToPath', () => {
  it('maps the custom scheme to an app path', () => {
    expect(deepLinkToPath('com.myinsurepath.os://payment/success?id=1')).toBe('/payment/success?id=1');
    expect(deepLinkToPath('com.myinsurepath.os://auth/callback#access_token=x')).toBe('/auth/callback#access_token=x');
    expect(deepLinkToPath('com.myinsurepath.os://custapp')).toBe('/custapp');
  });

  it('maps our own website links', () => {
    expect(deepLinkToPath('https://myinsurepath.com/payment/finish?order=ORD-1')).toBe('/payment/finish?order=ORD-1');
    expect(deepLinkToPath('https://www.myinsurepath.com/')).toBe('/');
  });

  it('refuses links from anywhere else', () => {
    expect(deepLinkToPath('https://evil.example/payment')).toBeNull();
    expect(deepLinkToPath('http://myinsurepath.com/x')).toBeNull();
    expect(deepLinkToPath('not a url')).toBeNull();
  });

  it('never produces a protocol-relative path', () => {
    const path = deepLinkToPath('https://myinsurepath.com//evil.example/x');
    expect(path?.startsWith('//')).toBe(false);
  });
});

describe('backButtonAction', () => {
  it('goes back when there is history, otherwise backgrounds the app', () => {
    expect(backButtonAction(true)).toBe('back');
    expect(backButtonAction(false)).toBe('minimize');
  });
});

describe('file helpers', () => {
  it('builds safe file names with an extension', () => {
    expect(safeFileName('SurePath-Komisi-2026-12-24.csv')).toBe('SurePath-Komisi-2026-12-24.csv');
    expect(safeFileName('../../etc/passwd')).toBe('passwd');
    expect(safeFileName('Penawaran: PT A/B', 'application/pdf')).toBe('B.pdf');
    expect(safeFileName('', 'text/csv')).toBe('SurePath-dokumen.csv');
    expect(safeFileName(null)).toBe('SurePath-dokumen');
  });

  it('knows common MIME types', () => {
    expect(mimeForFileName('a.pdf')).toBe('application/pdf');
    expect(mimeForFileName('a.CSV')).toBe('text/csv');
    expect(mimeForFileName('a.unknown')).toBe('application/octet-stream');
  });

  it('decodes data URLs without fetch', async () => {
    const blob = blobFromDataUrl('data:text/plain;base64,SGFsbw==');
    expect(blob?.type).toBe('text/plain');
    expect(await blob?.text()).toBe('Halo');
    const plain = blobFromDataUrl('data:text/csv,a%2Cb');
    expect(await plain?.text()).toBe('a,b');
    const withCharset = blobFromDataUrl('data:text/csv;charset=utf-8,Nama%2CNIK');
    expect(withCharset?.type).toBe('text/csv');
    expect(await withCharset?.text()).toBe('Nama,NIK');
    expect(blobFromDataUrl('nope')).toBeNull();
  });

  it('encodes blobs to base64', async () => {
    expect(await blobToBase64(new Blob(['Halo']))).toBe('SGFsbw==');
  });

  it('remembers blobs so a revoked URL can still be shared', () => {
    const blob = new Blob(['x'], { type: 'text/csv' });
    rememberBlob('blob:test/1', blob);
    expect(lookupFile('blob:test/1')).toBe(blob);
    expect(lookupFile('blob:test/unknown')).toBeNull();
  });
});

describe('initNativeBridge on the web', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('leaves window.open and anchors alone in a browser', () => {
    const open = window.open;
    const click = HTMLAnchorElement.prototype.click;
    initNativeBridge();
    expect(window.open).toBe(open);
    expect(HTMLAnchorElement.prototype.click).toBe(click);
  });
});

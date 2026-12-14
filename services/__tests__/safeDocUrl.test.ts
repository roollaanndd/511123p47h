import { describe, it, expect } from 'vitest';
import { safeDocumentHref, safeDocumentImageSrc } from '../safeDocUrl';

const ORIGIN = 'https://www.myinsurepath.com';

describe('safeDocumentHref', () => {
  it('menerima https dan signed URL storage', () => {
    const u = 'https://abc.supabase.co/storage/v1/object/sign/agent-docs/a.pdf?token=x';
    expect(safeDocumentHref(u, ORIGIN)).toBe(u);
  });

  it('menerima path relatif di asal yang sama', () => {
    expect(safeDocumentHref('/assets/ktp.png', ORIGIN)).toBe(`${ORIGIN}/assets/ktp.png`);
  });

  it('menolak skema berbahaya', () => {
    expect(safeDocumentHref('javascript:alert(1)', ORIGIN)).toBeNull();
    expect(safeDocumentHref(' JaVaScRiPt:alert(1)', ORIGIN)).toBeNull();
    expect(safeDocumentHref('data:text/html,<script>alert(1)</script>', ORIGIN)).toBeNull();
    expect(safeDocumentHref('vbscript:x', ORIGIN)).toBeNull();
  });

  it('menolak URL tanpa skema, http luar dan blob dari asal lain', () => {
    expect(safeDocumentHref('//evil.example/x.png', ORIGIN)).toBeNull();
    expect(safeDocumentHref('http://evil.example/x.png', ORIGIN)).toBeNull();
    expect(safeDocumentHref('blob:https://evil.example/123', ORIGIN)).toBeNull();
    expect(safeDocumentHref(`blob:${ORIGIN}/123`, ORIGIN)).toBe(`blob:${ORIGIN}/123`);
  });

  it('menerima http lokal untuk pengembangan', () => {
    expect(safeDocumentHref('http://localhost:54321/x.png', ORIGIN)).toBe('http://localhost:54321/x.png');
  });

  it('menolak nilai kosong', () => {
    expect(safeDocumentHref(null, ORIGIN)).toBeNull();
    expect(safeDocumentHref('   ', ORIGIN)).toBeNull();
  });
});

describe('safeDocumentImageSrc', () => {
  it('menerima data URI gambar raster', () => {
    const d = 'data:image/png;base64,iVBORw0KGgo=';
    expect(safeDocumentImageSrc(d, ORIGIN)).toBe(d);
  });

  it('menolak data URI svg dan html', () => {
    expect(safeDocumentImageSrc('data:image/svg+xml;base64,PHN2Zz4=', ORIGIN)).toBeNull();
    expect(safeDocumentImageSrc('data:text/html;base64,PHNjcmlwdD4=', ORIGIN)).toBeNull();
  });
});

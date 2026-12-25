import { describe, expect, it } from 'vitest';
import { ADMIN_NAV, LEGACY_LEAF_IDS } from '../../components/admin/navigation';
import {
  ADMIN_BASE,
  SECTION_SLUGS,
  adminDocumentTitle,
  isAdminPath,
  isPlainLeftClick,
  pathForLeaf,
  resolveAdminPath,
} from '../../components/admin/adminRoutes';

// v2.23.0 — setiap menu Admin CMS punya alamat halaman sendiri di domain
// yang sama (bukan subdomain), bisa di-bookmark, dan back/forward jalan.

describe('alamat halaman Admin CMS', () => {
  it('setiap view punya alamat unik di bawah /admin', () => {
    const paths = LEGACY_LEAF_IDS.map(id => pathForLeaf(id));
    expect(new Set(paths).size).toBe(paths.length);
    for (const path of paths) {
      expect(path === ADMIN_BASE || path.startsWith(`${ADMIN_BASE}/`), path).toBe(true);
      expect(path, 'huruf kecil, tanpa garis bawah').toMatch(/^\/admin(\/[a-z0-9-]+){0,2}$/);
    }
  });

  it('setiap section punya slug sendiri', () => {
    for (const group of ADMIN_NAV) {
      for (const section of group.sections) {
        expect(SECTION_SLUGS[section.id], section.id).toBeTruthy();
      }
    }
    const slugs = Object.values(SECTION_SLUGS);
    expect(new Set(slugs).size).toBe(slugs.length);
  });

  it('alamat bolak-balik: pathForLeaf → resolveAdminPath kembali ke view yang sama', () => {
    for (const id of LEGACY_LEAF_IDS) {
      const resolved = resolveAdminPath(pathForLeaf(id));
      expect(resolved.leafId, id).toBe(id);
      expect(resolved.canonicalPath).toBe(pathForLeaf(id));
    }
  });

  it('memakai alamat yang mudah dibaca', () => {
    expect(pathForLeaf('dashboard')).toBe('/admin');
    expect(pathForLeaf('financial')).toBe('/admin/keuangan');
    expect(pathForLeaf('commission_ledger')).toBe('/admin/komisi');
    expect(pathForLeaf('manual_credit')).toBe('/admin/komisi/kredit-manual');
    expect(pathForLeaf('withdrawals')).toBe('/admin/pembayaran/penarikan');
    expect(pathForLeaf('insurers')).toBe('/admin/asuransi');
    expect(pathForLeaf('ojk_rates')).toBe('/admin/asuransi/rate-ojk');
    expect(pathForLeaf('claims_admin')).toBe('/admin/klaim');
    expect(pathForLeaf('wa_crm')).toBe('/admin/komunikasi');
    expect(pathForLeaf('settings')).toBe('/admin/pengaturan');
  });

  it('alamat section membuka tab pertamanya', () => {
    expect(resolveAdminPath('/admin/antrean').leafId).toBe('approvals');
    expect(resolveAdminPath('/admin/ringkasan')).toEqual({ leafId: 'dashboard', canonicalPath: '/admin' });
  });

  it('mengalihkan alamat lama dan variannya ke bentuk kanonik', () => {
    expect(resolveAdminPath('/admin/policy_orders')).toEqual({ leafId: 'policy_orders', canonicalPath: '/admin/antrean/polis' });
    expect(resolveAdminPath('/admin/manual-credit').canonicalPath).toBe('/admin/komisi/kredit-manual');
    expect(resolveAdminPath('/admin/settings').canonicalPath).toBe('/admin/pengaturan');
    expect(resolveAdminPath('/admin/keuangan/').canonicalPath).toBe('/admin/keuangan');
    expect(resolveAdminPath('/Admin/Keuangan').canonicalPath).toBe('/admin/keuangan');
    expect(resolveAdminPath('/admin/').canonicalPath).toBe('/admin');
  });

  it('v2.62.0 — bookmark sebelum Antrean Kerja tetap membuka layar yang sama', () => {
    expect(resolveAdminPath('/admin/review')).toEqual({ leafId: 'approvals', canonicalPath: '/admin/antrean' });
    expect(resolveAdminPath('/admin/polis')).toEqual({ leafId: 'policy_orders', canonicalPath: '/admin/antrean/polis' });
    expect(resolveAdminPath('/admin/polis/dokumen').canonicalPath).toBe('/admin/antrean/dokumen');
    expect(resolveAdminPath('/admin/polis/endorsement').canonicalPath).toBe('/admin/antrean/endorsement');
  });

  it('alamat tak dikenal tidak menebak view', () => {
    expect(resolveAdminPath('/admin/tidak-ada')).toEqual({ leafId: null, canonicalPath: null });
    expect(resolveAdminPath('/admin/komisi/tidak-ada').leafId).toBeNull();
    expect(resolveAdminPath('/admin/policy_orders/extra').leafId).toBeNull();
    expect(resolveAdminPath('/%E0%A4%A').leafId).toBeNull();
  });

  it('hanya wilayah /admin yang dikenali', () => {
    expect(isAdminPath('/admin')).toBe(true);
    expect(isAdminPath('/admin/komisi')).toBe(true);
    expect(isAdminPath('/adminabc')).toBe(false);
    expect(resolveAdminPath('/agapps').leafId).toBeNull();
    expect(resolveAdminPath('/adminabc').leafId).toBeNull();
  });

  it('klik dengan tombol pengubah diserahkan ke browser (buka di tab baru)', () => {
    const base = { button: 0, metaKey: false, ctrlKey: false, shiftKey: false, altKey: false };
    expect(isPlainLeftClick(base)).toBe(true);
    expect(isPlainLeftClick({ ...base, ctrlKey: true })).toBe(false);
    expect(isPlainLeftClick({ ...base, metaKey: true })).toBe(false);
    expect(isPlainLeftClick({ ...base, button: 1 })).toBe(false);
    expect(isPlainLeftClick({ ...base, defaultPrevented: true })).toBe(false);
  });

  it('judul tab browser menyebut menu yang dibuka', () => {
    expect(adminDocumentTitle('dashboard')).toBe('Dashboard · Admin SurePath');
    expect(adminDocumentTitle('financial', 'Laporan Keuangan')).toBe('Laporan Keuangan · Admin SurePath');
  });
});

describe('server mengarahkan alamat menu admin ke shell admin', () => {
  it('vercel.json menulis ulang /admin/* ke admin.html, bukan ke shell situs publik', async () => {
    const { readFileSync } = await import('node:fs');
    const { resolve } = await import('node:path');
    const vercel = JSON.parse(readFileSync(resolve(__dirname, '../../vercel.json'), 'utf8'));
    const rewrites: Array<{ source: string; destination: string }> = vercel.rewrites;
    const adminDeep = rewrites.findIndex(r => r.source === '/admin/:path*');
    const catchAll = rewrites.findIndex(r => r.destination === '/_fallback.html');
    expect(adminDeep).toBeGreaterThan(-1);
    expect(rewrites[adminDeep].destination).toBe('/admin.html');
    expect(adminDeep).toBeLessThan(catchAll);
    expect(JSON.stringify(vercel)).not.toMatch(/admin\.myinsurepath|\*\.myinsurepath/);
  });
});

describe('AdminPortal memakai alamat halaman (guard sumber)', () => {
  it('membaca view dari alamat, menulis alamat saat pindah menu, dan mengikuti back/forward', async () => {
    const { readFileSync } = await import('node:fs');
    const { resolve } = await import('node:path');
    const src = readFileSync(resolve(__dirname, '../../components/admin/AdminPortal.tsx'), 'utf8');
    expect(src).toContain('resolveAdminPath(window.location.pathname).leafId');
    expect(src).toContain("window.history.pushState({ spAdminTab: tab }, '', target)");
    expect(src).toMatch(/addEventListener\('popstate', onPopState\)/);
    // Rel menu dan menu serumpun di HP adalah tautan sungguhan (href), jadi bisa
    // dibuka di tab baru dan disalin alamatnya.
    const frame = readFileSync(resolve(__dirname, '../../components/shared/meja/PortalFrame.tsx'), 'utf8');
    expect(src).toContain('alamatMenu={pathForLeaf}');
    expect(frame).toMatch(/className="mj-rel__item" href=\{alamatMenu\(id\)\}/);
    expect(frame).toContain('if (!isPlainLeftClick(e)) return;');
    expect(src).toMatch(/<a key=\{id\} \{\.\.\.menuLink\(id\)\}/);
    // Tidak ada subdomain per menu.
    expect(src).not.toMatch(/https?:\/\/[a-z]+\.myinsurepath\.com/);
  });

  it('login dari alamat menu admin tetap di menu itu', async () => {
    const { readFileSync } = await import('node:fs');
    const { resolve } = await import('node:path');
    const routes = readFileSync(resolve(__dirname, '../../src/app/routes/admin.tsx'), 'utf8');
    const app = readFileSync(resolve(__dirname, '../../App.tsx'), 'utf8');
    expect(routes).toContain("if (!here.startsWith('/admin/')) navigate('/admin');");
    expect(app).toContain("ADMIN_ROLES.includes(userWithVersion.role) && entryPath.startsWith('/admin/')");
  });
});

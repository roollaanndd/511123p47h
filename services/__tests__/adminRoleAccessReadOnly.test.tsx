// DSK-07 dan DSK-20: layar akses peran hanya untuk dibaca, dan tidak ada lagi
// pengaturan admin yang diam-diam hanya berlaku di browser pembuka.
import { describe, it, expect, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { cleanup, render } from '@testing-library/react';
import { RolePermissionsView } from '../../components/admin/AdminViews';
import { MENU_LEAF_ITEMS } from '../../components/admin/navigation';

const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf8');
afterEach(cleanup);

describe('akses menu per peran', () => {
  it('tanpa centang, tanpa tombol simpan, dan nilai lama di browser diabaikan', () => {
    localStorage.setItem('SP_ROLE_PERMISSIONS', JSON.stringify({ FINANCE: MENU_LEAF_ITEMS.map(m => m.id) }));
    const { container } = render(<RolePermissionsView currentUserRole="MASTER_ADMIN" />);
    expect(container.querySelectorAll('input, button')).toHaveLength(0);
    expect(container.textContent).toContain('hanya untuk dibaca');
    expect(container.textContent).not.toContain('Tersimpan');
    const financeAllowed = MENU_LEAF_ITEMS.filter(m => m.roles.includes('FINANCE' as never)).length;
    const col = [...container.querySelectorAll('thead th')].findIndex(th => th.textContent === 'FINANCE');
    const shown = [...container.querySelectorAll('tbody tr')].filter(tr => tr.children[col].querySelector('[aria-label="Boleh"]')).length;
    expect(shown).toBe(financeAllowed);
  });

  it('menu admin hanya mengikuti peran, bukan localStorage', () => {
    const portal = read('components/admin/AdminPortal.tsx');
    expect(portal).not.toMatch(/SP_ROLE_PERMISSIONS|sp-admin-perms-changed/);
    expect(portal).toContain('MENU_ITEMS.filter(m => m.roles.includes(userRole))');
  });

  it('blok "Tambah Produk Baru" yang hanya tersimpan di browser sudah tidak ada', () => {
    expect(read('components/admin/AdminViews.tsx')).not.toMatch(/Tambah Produk Baru|customProducts|SIMPAN PRODUK/);
  });
});

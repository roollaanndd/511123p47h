import { describe, expect, it } from 'vitest';
import {
  ADMIN_NAV,
  bottomNavFor,
  ADMIN_MENU_ITEMS,
  ALL_CHILD_IDS,
  LEGACY_LEAF_IDS,
  MENU_LEAF_ITEMS,
  PERMISSION_MENU_IDS,
  buildVisibleNav,
  defaultPermissionsFor,
  groupForSection,
  sectionForLeaf,
} from '../../components/admin/navigation';

describe('Pembukuan', () => {
  const buku = ADMIN_MENU_ITEMS.filter((m) => m.id.startsWith('acc_'));
  it('hanya untuk admin dan tim keuangan: OPERATOR tidak menyentuh uang', () => {
    expect(buku).toHaveLength(7);
    for (const m of buku) expect([...m.roles].map(String).sort(), m.id).toEqual(['ADMIN', 'FINANCE', 'FINANCE_DIRECTOR', 'FINANCE_MANAGER', 'MASTER_ADMIN']);
    expect(defaultPermissionsFor('OPERATOR' as never).filter((id: string) => id.startsWith('acc_'))).toEqual([]);
  });
});

describe('navigasi Admin CMS', () => {
  it('6 grup, 19 section — konsolidasi dari 29 item lama (+2 sejak v2.7.51: tnc_admin, b2b_fleet_rates; +2 sejak v2.7.58: manual_credit, credit_approvals; +1 sejak v2.9.19: workshops; +1 sejak v2.23.0: Komunikasi)', () => {
    expect(ADMIN_NAV).toHaveLength(6);
    // v2.62.0: Antrean Review + Pesanan Polis digabung jadi Antrean Kerja → 18. Pembukuan → 19.
    expect(ADMIN_NAV.flatMap(g => g.sections)).toHaveLength(19);
  });

  it('v2.23.0 — grup diurutkan dari yang paling sering dibuka', () => {
    expect(ADMIN_NAV.map(g => g.id)).toEqual(['today', 'policies', 'money', 'partners', 'catalog', 'platform']);
  });

  it('v2.23.0 — WA & Email CRM ada di Komunikasi, bukan di AI & Pathy', () => {
    expect(sectionForLeaf('wa_crm')?.id).toBe('comms');
    expect(sectionForLeaf('email_crm')?.id).toBe('comms');
    expect(sectionForLeaf('pathy_ai')?.id).toBe('ai');
    expect(groupForSection('comms')?.id).toBe('platform');
  });

  it('tidak ada view lama yang hilang atau terdaftar dua kali', () => {
    expect(new Set(ALL_CHILD_IDS).size).toBe(ALL_CHILD_IDS.length);
    expect([...ALL_CHILD_IDS].sort()).toEqual([...LEGACY_LEAF_IDS].sort());

    expect(ALL_CHILD_IDS).toHaveLength(48); // +7 pembukuan, +signup_log (v2.99.0), +account_deletions (v2.28.0), +email_crm (v2.11.0), +b2b_plans (v2.9.1), +workshops (v2.9.19), +wa_crm (v2.9.30)
  });

  it('setiap section punya minimal satu view', () => {
    for (const group of ADMIN_NAV) {
      for (const section of group.sections) {
        expect(section.childIds.length, `${group.id}/${section.id}`).toBeGreaterThan(0);
      }
    }
  });

  it('memetakan view ke section yang benar', () => {
    expect(sectionForLeaf('withdrawals')?.id).toBe('cash');
    expect(sectionForLeaf('tier_promo')?.id).toBe('products');
    expect(sectionForLeaf('ojk_rates')?.id).toBe('insurers');
    expect(sectionForLeaf('workshops')?.id).toBe('workshops');
    expect(sectionForLeaf('settings')?.id).toBe('settings');
    expect(sectionForLeaf('tidak_ada')).toBeUndefined();
  });

  it('menemukan grup dari section', () => {
    expect(groupForSection('cash')?.id).toBe('money');
    expect(groupForSection('overview')?.id).toBe('today');
    expect(groupForSection('tidak_ada')).toBeUndefined();
  });

  it('menyembunyikan section kosong saat peran hanya boleh melihat sebagian menu', () => {
    const nav = buildVisibleNav(['payments', 'withdrawals']);
    expect(nav).toHaveLength(1);
    expect(nav[0].group.id).toBe('money');
    expect(nav[0].sections).toHaveLength(1);
    expect(nav[0].sections[0].children).toEqual(['payments', 'withdrawals']);
  });

  it('urutan tab mengikuti konfigurasi, bukan urutan izin', () => {
    const nav = buildVisibleNav(['documents', 'policy_orders']);
    const orders = nav[0].sections.find(s => s.id === 'queue');
    expect(orders?.children).toEqual(['policy_orders', 'documents']);
  });

  it('izin yang tidak dikenal menghasilkan navigasi kosong, bukan crash', () => {
    expect(buildVisibleNav([])).toEqual([]);
    expect(buildVisibleNav(['bukan_menu'])).toEqual([]);
  });

  // ── Anti-drift: matriks izin Pengaturan vs menu nyata ────────────────────
  // Bug lama: matriks manual memuat 4 menu mati dan kehilangan 11 menu nyata,
  // sehingga "Simpan" di Pengaturan diam-diam mencabut akses menu tak terdaftar.

  it('matriks izin identik dengan leaf menu nyata (anti-drift)', () => {
    const matrixIds = PERMISSION_MENU_IDS.map(m => m.id).sort();
    expect(matrixIds).toEqual([...LEGACY_LEAF_IDS].sort());
  });

  it('setiap leaf menu terdaftar di matriks persis sekali', () => {
    expect(PERMISSION_MENU_IDS).toHaveLength(MENU_LEAF_ITEMS.length);
    expect(new Set(PERMISSION_MENU_IDS.map(m => m.id)).size).toBe(MENU_LEAF_ITEMS.length);
  });

  it('menu tanpa separator tidak punya id yang bentrok dengan section', () => {
    const leafIds = new Set(MENU_LEAF_ITEMS.map(m => m.id));
    expect(ADMIN_MENU_ITEMS.filter(m => !m.isSeparator)).toHaveLength(leafIds.size);
  });

  it('default izin tiap role adalah subset id yang sah dan mencakup dashboard', () => {
    const valid = new Set<string>(LEGACY_LEAF_IDS);
    for (const role of ['ADMIN', 'FINANCE', 'FINANCE_MANAGER', 'FINANCE_DIRECTOR']) {
      const perms = defaultPermissionsFor(role);
      expect(perms.length, role).toBeGreaterThan(0);
      for (const id of perms) expect(valid.has(id), `${role}#${id}`).toBe(true);
    }
    expect(defaultPermissionsFor('ADMIN')).toContain('dashboard');
    expect(defaultPermissionsFor('MASTER_ADMIN')).toHaveLength(LEGACY_LEAF_IDS.length);
  });

  // ── v2.62.0: Fase 2 usulan admin ─────────────────────────────────────────
  it('Antrean Kerja menyatukan review, pesanan polis, dokumen dan endorsemen di Hari Ini', () => {
    for (const id of ['approvals', 'policy_orders', 'documents', 'endorsements']) {
      expect(sectionForLeaf(id)?.id, id).toBe('queue');
    }
    expect(groupForSection('queue')?.id).toBe('today');
    expect(sectionForLeaf('claims_admin')?.id).toBe('claims');
    expect(ADMIN_NAV.flatMap(g => g.sections).find(s => s.id === 'ai')?.label).toBe('Pathy & AI');
  });

  it('bar bawah Keuangan berisi tujuan Keuangan, bukan hanya Ringkasan', () => {
    const allowed = new Set(defaultPermissionsFor('FINANCE'));
    const ids = bottomNavFor('FINANCE', allowed).map(i => i.id);
    expect(ids).toEqual(['dashboard', 'withdrawals', 'payments', 'commission_ledger']);
  });

  it('bar bawah hanya memuat menu yang boleh dibuka, maksimal empat', () => {
    for (const role of ['MASTER_ADMIN', 'ADMIN', 'FINANCE', 'FINANCE_MANAGER']) {
      const allowed = new Set(defaultPermissionsFor(role));
      const items = bottomNavFor(role, allowed);
      expect(items.length, role).toBeLessThanOrEqual(4);
      expect(items.length, role).toBeGreaterThan(0);
      for (const it of items) expect(allowed.has(it.id), `${role}#${it.id}`).toBe(true);
      expect(new Set(items.map(i => i.id)).size).toBe(items.length);
    }
  });

  it('Admin Asuransi tidak punya menu CMS sama sekali (SEC-02)', () => {
    expect(defaultPermissionsFor('INSURANCE_ADMIN')).toEqual([]);
    expect(ADMIN_MENU_ITEMS.filter(m => m.roles.includes('INSURANCE_ADMIN'))).toEqual([]);
  });
});

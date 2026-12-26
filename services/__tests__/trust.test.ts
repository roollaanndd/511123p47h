// Uji gerbang kepercayaan akun (v2.5.6).
//
// Yang dikunci di sini, berurutan dari yang paling mahal kalau salah:
//
//  1. **Akun lama tidak boleh terdampak.** Menyalakan gerbang ini tidak boleh
//     mengubah pengalaman satu pun dari 35 pengguna yang sudah ada. Kalau uji
//     ini merah, kita baru saja mengunci nasabah sungguhan di luar aplikasinya.
//  2. **Domain sampah tidak lolos meski `verified: true`.** Pendaftar CUSTOMER
//     selalu ditulis verified:true, jadi tanpa aturan domain akun
//     `@example.com` akan punya akses penuh — persis kejadian 11 Sep 2026.
//  3. **Gerbang tetap sempit.** Aksi baca, simulasi, penawaran draf, dan Pathy
//     harus tetap terbuka untuk pengguna baru. Menggerbang terlalu banyak sama
//     buruknya dengan tidak menggerbang sama sekali.

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  deriveTier, evaluateTrust, requiredTier, isUntrustedEmail,
  agentKycDataComplete, canCreatePolicyOrder,
  ENFORCEMENT_FROM, ACTION_MIN_TIER,
  TIER_UNTRUSTED, TIER_EMAIL_OK, TIER_VERIFIED,
} from '../../supabase/functions/_shared/trust.ts';

const LAMA = '2026-06-01T00:00:00Z';                       // sebelum ENFORCEMENT_FROM
const BARU = new Date(ENFORCEMENT_FROM + 86_400_000).toISOString(); // sesudahnya

const subjek = (o: Partial<{
  email: string; emailConfirmedAt: string | null;
  role: string; verified: boolean | null; identity_status: string | null; created_at: string;
}> = {}) => ({
  email: o.email ?? 'budi@gmail.com',
  emailConfirmedAt: o.emailConfirmedAt === undefined ? '2026-09-01T00:00:00Z' : o.emailConfirmedAt,
  spUser: {
    role: o.role ?? 'CUSTOMER',
    verified: o.verified === undefined ? true : o.verified,
    identity_status: o.identity_status ?? 'UNSUBMITTED',
    created_at: o.created_at ?? BARU,
  },
});

// ─── 1. Akun lama tidak boleh terdampak ──────────────────────────────────────

describe('akun lama (grandfathering)', () => {
  it('akun sebelum tanggal penegakan selalu tier penuh', () => {
    const v = deriveTier(subjek({ created_at: LAMA, verified: false, identity_status: 'UNSUBMITTED' }));
    expect(v.tier).toBe(TIER_VERIFIED);
    expect(v.grandfathered).toBe(true);
  });

  it('akun lama lolos bahkan dengan domain sampah', () => {
    // Ada 6 akun domain mencurigakan di produksi. Mereka tidak boleh
    // tiba-tiba terkunci oleh rilis ini.
    const v = deriveTier(subjek({ created_at: LAMA, email: 'x@example.com' }));
    expect(v.tier).toBe(TIER_VERIFIED);
  });

  it('akun lama boleh membuat order', () => {
    const d = evaluateTrust('create_policy_order', subjek({ created_at: LAMA, verified: false }));
    expect(d.allowed).toBe(true);
  });
});

// ─── 2. Domain sampah tidak boleh lolos ──────────────────────────────────────

describe('domain email tidak tepercaya', () => {
  it('mengenali domain dokumentasi RFC 2606 dan sekali-pakai', () => {
    for (const e of ['a@example.com', 'a@test.com', 'a@mailinator.com', 'a@yopmail.com', 'a@apa.test']) {
      expect(isUntrustedEmail(e)).toBe(true);
    }
  });

  it('membiarkan domain wajar', () => {
    for (const e of ['budi@gmail.com', 'a@myinsurepath.com', 'a@perusahaan.co.id']) {
      expect(isUntrustedEmail(e)).toBe(false);
    }
  });

  it('menolak string tanpa @', () => {
    expect(isUntrustedEmail('bukan-email')).toBe(true);
    expect(isUntrustedEmail('')).toBe(true);
  });

  it('mengunci di tier 0 MESKIPUN verified:true — kasus 11 Sep 2026', () => {
    const v = deriveTier(subjek({ email: 'edotbotak@example.com', verified: true }));
    expect(v.tier).toBe(TIER_UNTRUSTED);
  });

  it('akun domain sampah tidak bisa membuat order maupun klaim', () => {
    for (const aksi of ['create_policy_order', 'submit_claim']) {
      const d = evaluateTrust(aksi, subjek({ email: 'x@example.com', verified: true }));
      expect(d.allowed).toBe(false);
      expect(d.code).toBe('VERIFICATION_REQUIRED');
      expect(d.message).toMatch(/verifikasi/i);
    }
  });
});

// ─── 3. Gerbang harus tetap sempit ───────────────────────────────────────────

describe('cakupan gerbang', () => {
  it('hanya tujuh aksi yang digerbang', () => {
    expect(Object.keys(ACTION_MIN_TIER).sort()).toEqual([
      'accept_agreement', 'agent_request_withdrawal', 'apply_referral',
      'b2b_bulk_create_batch', 'create_policy_order', 'redeem_coins', 'submit_claim',
    ]);
  });

  it('aksi baca, simulasi dan Pathy tetap terbuka untuk akun tier 0', () => {
    const terbuka = [
      'get_my_orders', 'get_my_claims', 'get_my_profile', 'get_my_notifications',
      'save_quote', 'save_quotation', 'pathy_chat', 'list_my_clients',
      'get_tier_definitions', 'update_my_profile', 'ensure_profile',
    ];
    for (const aksi of terbuka) {
      expect(requiredTier(aksi)).toBe(TIER_UNTRUSTED);
      expect(evaluateTrust(aksi, subjek({ email: 'x@example.com' })).allowed).toBe(true);
    }
  });

  it('peran admin selalu lolos', () => {
    const d = evaluateTrust('create_policy_order',
      subjek({ email: 'x@example.com', role: 'MASTER_ADMIN' }), { isAdmin: true });
    expect(d.allowed).toBe(true);
  });
});

// ─── Penurunan tier ──────────────────────────────────────────────────────────

describe('penurunan tier', () => {
  it('tanpa profil sp_users → tier 0', () => {
    expect(deriveTier({ email: 'a@gmail.com', emailConfirmedAt: null, spUser: null }).tier).toBe(TIER_UNTRUSTED);
  });

  it('email belum dikonfirmasi → tier 0 (bermakna setelah auto-confirm dimatikan)', () => {
    expect(deriveTier(subjek({ emailConfirmedAt: null })).tier).toBe(TIER_UNTRUSTED);
  });

  it('CUSTOMER baru dengan identitas disetujui → tier penuh', () => {
    expect(deriveTier(subjek({ identity_status: 'APPROVED' })).tier).toBe(TIER_VERIFIED);
  });

  it('AGENT baru belum diverifikasi operator → tier 1, tidak bisa tarik dana', () => {
    const s = subjek({ role: 'AGENT', verified: false, identity_status: 'APPROVED' });
    expect(deriveTier(s).tier).toBe(TIER_EMAIL_OK);
    expect(evaluateTrust('agent_request_withdrawal', s).allowed).toBe(false);
  });

  // Regresi 30 Okt 2026 — kebuntuan pendaftaran mitra. `accept_agreement`
  // pernah menuntut TIER_VERIFIED, dan karena AGENT hanya mencapai tier itu
  // lewat `verified = true` dari operator, mitra baru terjebak di gerbang
  // perjanjian layar penuh: tanda tangan ditolak dengan "belum diverifikasi",
  // padahal tanda tangan itulah prasyarat verifikasinya.
  it('AGENT belum diverifikasi TETAP boleh menandatangani perjanjian', () => {
    const s = subjek({ role: 'AGENT', verified: false });
    expect(deriveTier(s).tier).toBe(TIER_EMAIL_OK);
    expect(evaluateTrust('accept_agreement', s).allowed).toBe(true);
  });

  it('AGENT belum diverifikasi tetap terkunci dari order, klaim dan tarik dana', () => {
    const s = subjek({ role: 'AGENT', verified: false });
    for (const aksi of ['create_policy_order', 'submit_claim', 'agent_request_withdrawal']) {
      expect(evaluateTrust(aksi, s).allowed).toBe(false);
    }
  });

  it('perjanjian tetap tertutup untuk domain sampah dan email belum dikonfirmasi', () => {
    // Gerbang perjanjian dilonggarkan ke tier 1, bukan dibuka: tier 0 tetap tertahan.
    expect(evaluateTrust('accept_agreement',
      subjek({ role: 'AGENT', verified: false, email: 'x@example.com' })).allowed).toBe(false);
    expect(evaluateTrust('accept_agreement',
      subjek({ role: 'AGENT', verified: false, emailConfirmedAt: null })).allowed).toBe(false);
  });

  it('AGENT yang sudah diverifikasi operator → tier penuh', () => {
    const s = subjek({ role: 'AGENT', verified: true });
    expect(deriveTier(s).tier).toBe(TIER_VERIFIED);
    expect(evaluateTrust('agent_request_withdrawal', s).allowed).toBe(true);
  });

  it('CUSTOMER verified-otomatis tetap lolos, tapi alasannya dicatat jujur', () => {
    const v = deriveTier(subjek({ verified: true, identity_status: 'UNSUBMITTED' }));
    expect(v.tier).toBe(TIER_VERIFIED);
    expect(v.alasan.join(' ')).toMatch(/identitas belum ditinjau/i);
  });
});

// ─── v2.60.0: Mitra dengan data KYC lengkap boleh membuat order ──────────────
//
// Keputusan pemilik 24 Des 2026. Yang dikunci di sini: order terbuka begitu
// data KYC lengkap, tetapi uang keluar (tarik dana, tukar koin), klaim dan
// referral TETAP menunggu operator, dan domain sampah tetap tertahan.

describe('Mitra dengan data KYC lengkap (v2.60.0)', () => {
  const mitra = (o: Record<string, unknown> = {}) => ({
    email: 'sari@gmail.com',
    emailConfirmedAt: '2026-12-20T00:00:00Z',
    spUser: {
      role: 'AGENT', verified: false, identity_status: 'UNSUBMITTED', created_at: BARU,
      ktp: '3174012345678901', phone: '081234567890', tc_accepted: true,
      ...o,
    },
  });

  it('data lengkap → boleh membuat order walau belum disetujui operator', () => {
    const s = mitra();
    expect(deriveTier(s).tier).toBe(TIER_EMAIL_OK);
    expect(agentKycDataComplete(s.spUser)).toBe(true);
    expect(canCreatePolicyOrder(s)).toBe(true);
    expect(evaluateTrust('create_policy_order', s).allowed).toBe(true);
  });

  it('tarik dana, tukar koin, klaim dan referral tetap menunggu operator', () => {
    const s = mitra();
    for (const aksi of ['agent_request_withdrawal', 'redeem_coins', 'submit_claim', 'apply_referral']) {
      expect(evaluateTrust(aksi, s).allowed).toBe(false);
    }
  });

  it.each([
    ['perjanjian belum ditandatangani', { tc_accepted: false }],
    ['NIK kosong', { ktp: null }],
    ['NIK bukan 16 digit', { ktp: '31740123' }],
    ['nomor HP kosong', { phone: '' }],
    ['identitas ditolak operator', { identity_status: 'REJECTED' }],
  ])('%s → order tetap terkunci dengan pesan yang menyebut data KYC', (_label, patch) => {
    const s = mitra(patch);
    expect(canCreatePolicyOrder(s)).toBe(false);
    const d = evaluateTrust('create_policy_order', s);
    expect(d.allowed).toBe(false);
    expect(d.code).toBe('VERIFICATION_REQUIRED');
    expect(d.message).toMatch(/data KYC/);
  });

  it('domain sampah dan email belum dikonfirmasi tetap tertahan meski data lengkap', () => {
    expect(evaluateTrust('create_policy_order', { ...mitra(), email: 'x@example.com' }).allowed).toBe(false);
    expect(evaluateTrust('create_policy_order', { ...mitra(), emailConfirmedAt: null }).allowed).toBe(false);
  });

  it('pengecualian hanya untuk peran AGENT', () => {
    const nasabah = mitra({ role: 'CUSTOMER', verified: false, identity_status: 'UNSUBMITTED' });
    expect(deriveTier(nasabah).tier).toBe(TIER_EMAIL_OK);
    expect(evaluateTrust('create_policy_order', nasabah).allowed).toBe(false);
  });

  it('Mitra yang sudah disetujui operator tetap boleh order tanpa data tambahan', () => {
    const s = mitra({ verified: true, ktp: null, phone: null, tc_accepted: null });
    expect(canCreatePolicyOrder(s)).toBe(true);
  });

  it('create_policy_order di server memakai aturan data KYC yang sama', () => {
    const src = readFileSync('supabase/functions/data-gateway/actions/orders.ts', 'utf8');
    expect(src).toMatch(/verified === false\s*\n?\s*&& !agentKycDataComplete\(caller\.spUser\)/);
    expect(readFileSync('supabase/functions/data-gateway/actions/users.ts', 'utf8')).toMatch(/trust_can_order: canCreatePolicyOrder/);
  });

  it('Apps Mitra menahan order dari trust_can_order, Dompet tetap terkunci', () => {
    const portal = readFileSync('components/agent/AgentPortal.tsx', 'utf8');
    // v2.93.0: layar Jual terbuka untuk menghitung; ordernya ditahan ready/PartnerReadyProvider.
    expect(portal).toMatch(/LOCKED_WHILE_PENDING: Record<string, string> = \{ commission: 'Dompet', wallet: 'Dompet' \}/);
    expect(portal).toMatch(/trust=\{\{ pending: pendingVerification, canOrder, profile: trustProfile \}\}/);
    for (const f of ['quick/AgentQuickQuote.tsx', 'AgentQuoteBuilder.tsx', 'VehicleUnderwritingWizard.tsx', 'RenewalModal.tsx']) {
      expect(readFileSync(`components/agent/${f}`, 'utf8')).toMatch(/beforeOrder\(/);
    }
    expect(readFileSync('services/users.ts', 'utf8')).toMatch(/trust_can_order/);
  });
});

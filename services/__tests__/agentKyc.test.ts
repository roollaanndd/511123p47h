// Foto verifikasi Mitra (v2.44.0) — kontrak yang dijaga:
//
//   1. Status foto dihitung dari sp_users.kyc_docs; foto yang ditolak dihitung
//      kurang, dan foto KTP lama dari Profil (ktp_document_url) tetap dihitung.
//   2. Unggahan diperiksa jenis, ukuran dan byte awalnya; berkas yang mengaku
//      JPEG tetapi bukan JPEG ditolak.
//   3. Hanya AGENT yang bisa mengunggah untuk dirinya sendiri; staf yang
//      meninjau tidak termasuk INSURANCE_ADMIN (asuransi tidak boleh melihat
//      data pribadi agen).
//   4. Penolakan wajib beralasan dan memberi tahu Mitra.
//   5. Pencairan komisi ditahan dengan kode KYC_PHOTOS_REQUIRED sampai lengkap.
import { describe, it, expect, vi } from 'vitest';
vi.mock('../../supabase/functions/_shared/fileUploadSecurity.ts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../supabase/functions/_shared/fileUploadSecurity.ts')>();
  return {
    ...actual,
    normalizeRasterImage: vi.fn(async (bytes: Uint8Array, mime: string) => {
      if (actual.detectRasterMime(bytes) !== mime) return null;
      return { bytes: new Uint8Array([0xff, 0xd8, 0xff, 0xd9]), mime: 'image/jpeg' as const, ext: 'jpg' as const, width: 1, height: 1 };
    }),
  };
});
import {
  agentKycState, checkAgentKycUpload, kycWithdrawalMessage,
} from '../../supabase/functions/_shared/agentKyc.ts';
import { handleAgentKycAction } from '../../supabase/functions/data-gateway/actions/agentKyc.ts';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

type Row = Record<string, any>;

const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
const b64 = (u: Uint8Array) => btoa(String.fromCharCode(...u));

function makeDb(users: Row[], orders: Row[] = []) {
  const updates: Array<{ table: string; patch: Row; id: unknown }> = [];
  const inserts: Array<{ table: string; row: Row }> = [];
  const uploads: string[] = [];
  const removed: string[] = [];
  const db = {
    storage: {
      from() {
        return {
          async upload(path: string) { uploads.push(path); return { error: null }; },
          async remove(paths: string[]) { removed.push(...paths); return { error: null }; },
          async createSignedUrl(path: string) { return { data: { signedUrl: `signed:${path}` } }; },
        };
      },
    },
    from(table: string) {
      const q: any = { filters: {} as Row };
      const rows = () => (table === 'sp_users' ? users : table === 'sp_policy_orders' ? orders : []);
      q.select = () => q;
      q.eq = (k: string, v: unknown) => { q.filters[k] = v; return q; };
      q.in = (k: string, v: unknown[]) => { q.inK = k; q.inV = v; return q; };
      q.or = () => q;
      q.limit = () => q;
      q.maybeSingle = async () => ({ data: rows().find(r => Object.entries(q.filters).every(([k, v]) => r[k] === v)) ?? null, error: null });
      q.then = (res: any) => res({ data: rows().filter(r => !q.inK || q.inV.includes(r[q.inK])), error: null });
      q.update = (patch: Row) => ({
        eq: async (_k: string, id: unknown) => {
          updates.push({ table, patch, id });
          const u = users.find(r => r.id === id);
          if (u) Object.assign(u, patch);
          return { error: null };
        },
      });
      q.insert = (row: Row) => { inserts.push({ table, row }); return Promise.resolve({ error: null }); };
      return q;
    },
  };
  return { db, updates, inserts, uploads, removed };
}

function ctx(db: any, caller: Row, params: Row = {}) {
  return {
    db, params,
    caller: { authId: caller.id, email: 'x', isAdmin: false, isCoreAdmin: false, isRateAdmin: false, isFinanceAdmin: false,
      userMetadata: null, ownerId: caller.id, ownerIds: [caller.id], emailConfirmedAt: null, ...caller },
    reqIp: null, reqUserAgent: null, sendTelegram: () => {}, logActivity: () => {},
    checkRateLimit: async () => true, RESEND_KEY: '',
  } as any;
}

describe('agentKycState', () => {
  it('starts with all three photos missing', () => {
    const s = agentKycState(null);
    expect(s.complete).toBe(false);
    expect(s.missing).toEqual(['ktp', 'selfie_ktp', 'buku_tabungan']);
  });

  it('counts a legacy profile KTP photo and treats admin uploads without status as submitted', () => {
    const s = agentKycState({ selfie_ktp: { path: 'a/selfie_ktp/1.jpg' } }, 'old/ktp.jpg');
    expect(s.missing).toEqual(['buku_tabungan']);
    expect(s.docs[1].status).toBe('SUBMITTED');
  });

  it('counts a rejected photo as missing and keeps the reason', () => {
    const s = agentKycState({
      ktp: { path: 'k', status: 'APPROVED' },
      selfie_ktp: { path: 's', status: 'REJECTED', reject_reason: 'Buram' },
      buku_tabungan: { path: 'b', status: 'SUBMITTED' },
    });
    expect(s.missing).toEqual(['selfie_ktp']);
    expect(s.docs[1].reject_reason).toBe('Buram');
  });
});

describe('checkAgentKycUpload', () => {
  it('accepts a real JPEG', () => {
    expect(checkAgentKycUpload({ docType: 'ktp', mime: 'image/jpeg', size: JPEG.length, bytes: JPEG })).toEqual({ ok: true, ext: 'jpg' });
  });
  it('rejects a file that only claims to be a JPEG', () => {
    const fake = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0, 0, 0, 0, 0, 0]);
    expect(checkAgentKycUpload({ docType: 'ktp', mime: 'image/jpeg', size: fake.length, bytes: fake }).ok).toBe(false);
  });
  it('rejects unknown document types, PDFs and oversized files', () => {
    expect(checkAgentKycUpload({ docType: 'npwp', mime: 'image/jpeg', size: 4, bytes: JPEG }).ok).toBe(false);
    expect(checkAgentKycUpload({ docType: 'ktp', mime: 'application/pdf', size: 4, bytes: JPEG }).ok).toBe(false);
    expect(checkAgentKycUpload({ docType: 'ktp', mime: 'image/jpeg', size: 4 * 1024 * 1024, bytes: JPEG }).ok).toBe(false);
  });
});

describe('kycWithdrawalMessage', () => {
  it('names what is missing in plain Indonesian', () => {
    expect(kycWithdrawalMessage(['ktp', 'selfie_ktp', 'buku_tabungan']))
      .toBe('Sebelum komisi dicairkan, lengkapi dulu foto KTP, selfie dengan KTP dan foto buku tabungan.');
    expect(kycWithdrawalMessage(['buku_tabungan'])).toBe('Sebelum komisi dicairkan, lengkapi dulu foto buku tabungan.');
  });
});

describe('handleAgentKycAction', () => {
  it('ignores actions it does not own', async () => {
    const { db } = makeDb([]);
    expect(await handleAgentKycAction('get_my_profile', ctx(db, { id: 'a1', role: 'AGENT', spUser: {} }))).toBeNull();
  });

  it('lets an agent upload their own photo and replaces the previous one', async () => {
    const agent = { id: 'a1', role: 'AGENT', kyc_docs: { ktp: { path: 'a1/ktp/old.jpg', status: 'REJECTED' } } };
    const m = makeDb([agent]);
    const res: any = await handleAgentKycAction('agent_upload_kyc_file', ctx(m.db, { id: 'a1', role: 'AGENT', spUser: agent },
      { doc_type: 'ktp', mime: 'image/jpeg', size: JPEG.length, file_b64: b64(JPEG) }));
    expect(res.status).toBe(200);
    expect(m.uploads[0]).toMatch(/^a1\/ktp\/.+\.jpg$/);
    expect(agent.kyc_docs.ktp.status).toBe('SUBMITTED');
    expect(m.removed).toEqual(['a1/ktp/old.jpg']);
    expect(res.body.data.missing).toEqual(['selfie_ktp', 'buku_tabungan']);
  });

  it('refuses uploads from anyone but an agent', async () => {
    const m = makeDb([{ id: 'c1', role: 'CUSTOMER' }]);
    const res: any = await handleAgentKycAction('agent_upload_kyc_file', ctx(m.db, { id: 'c1', role: 'CUSTOMER', spUser: { id: 'c1', role: 'CUSTOMER' } },
      { doc_type: 'ktp', mime: 'image/jpeg', size: JPEG.length, file_b64: b64(JPEG) }));
    expect(res.status).toBe(403);
    expect(m.uploads).toEqual([]);
  });

  it('does not show agent photos to insurer staff', async () => {
    const m = makeDb([{ id: 'a1', role: 'AGENT', kyc_docs: { ktp: { path: 'a1/ktp/x.jpg' } } }]);
    const res: any = await handleAgentKycAction('staff_get_agent_kyc', ctx(m.db, { id: 'i1', role: 'INSURANCE_ADMIN', spUser: {} }, { agent_id: 'a1' }));
    expect(res.status).toBe(403);
  });

  it('gives operators short-lived links and lets them reject with a reason', async () => {
    const agent = { id: 'a1', role: 'AGENT', kyc_docs: { selfie_ktp: { path: 'a1/selfie_ktp/x.jpg', status: 'SUBMITTED' } } };
    const m = makeDb([agent]);
    const op = { id: 'o1', role: 'OPERATOR', spUser: {} };
    const view: any = await handleAgentKycAction('staff_get_agent_kyc', ctx(m.db, op, { agent_id: 'a1' }));
    expect(view.body.data.urls.selfie_ktp).toBe('signed:a1/selfie_ktp/x.jpg');
    expect(view.body.data.can_review).toBe(true);

    const noReason: any = await handleAgentKycAction('staff_review_agent_kyc', ctx(m.db, op, { agent_id: 'a1', doc_type: 'selfie_ktp', decision: 'REJECTED' }));
    expect(noReason.status).toBe(400);

    const ok: any = await handleAgentKycAction('staff_review_agent_kyc', ctx(m.db, op, { agent_id: 'a1', doc_type: 'selfie_ktp', decision: 'REJECTED', reason: 'Wajah tidak terlihat' }));
    expect(ok.status).toBe(200);
    expect(agent.kyc_docs.selfie_ktp.status).toBe('REJECTED');
    expect(m.inserts[0].table).toBe('sp_notifications');
    expect(m.inserts[0].row.agent_id).toBe('a1');
  });

  it('finance staff can view but not review', async () => {
    const m = makeDb([{ id: 'a1', role: 'AGENT', kyc_docs: {} }]);
    const fin = { id: 'f1', role: 'FINANCE', spUser: {} };
    const view: any = await handleAgentKycAction('staff_get_agent_kyc', ctx(m.db, fin, { agent_id: 'a1' }));
    expect(view.body.data.can_review).toBe(false);
    const rev: any = await handleAgentKycAction('staff_review_agent_kyc', ctx(m.db, fin, { agent_id: 'a1', doc_type: 'ktp', decision: 'APPROVED' }));
    expect(rev.status).toBe(403);
  });
});

describe('withdrawal gate', () => {
  it('agent_request_withdrawal stops with KYC_PHOTOS_REQUIRED before any money moves', () => {
    const src = readFileSync(join(__dirname, '../../supabase/functions/data-gateway/actions/wallet.ts'), 'utf8');
    const gate = src.indexOf("code: 'KYC_PHOTOS_REQUIRED'");
    expect(gate).toBeGreaterThan(0);
    expect(src.indexOf("db.rpc('request_withdrawal_deduct'")).toBeGreaterThan(gate);
    expect(src.indexOf("from('sp_withdrawals')", gate)).toBeGreaterThan(gate);
  });
});

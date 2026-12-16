/**
 * insurerClaims.test.ts — menu Klaim di portal Insurer (v2.43.0).
 *
 * Mengunci: klaim yang keluar ke asuransi hanya membawa kode agen (tanpa id
 * akun, catatan internal atau analisis AI internal), foto hanya lewat folder
 * netral, dan aturan keputusan asuransi (setujui wajib nilai, tolak wajib
 * alasan, status final tidak bisa diubah, Dibayar tetap wewenang SurePath).
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  INSURER_CLAIM_SELECT, INSURER_HIDDEN_CLAIM_FIELDS, claimBelongsToInsurer, claimPhotoPath, claimPhotoUrls,
  decideInsurerClaim, insurerClaimNotice, neutralClaimPhotoPath, toInsurerClaim,
} from '../../supabase/functions/_shared/insurerClaimView.ts';
import { claimStatusMeta, filterInsurerClaims, parseRupiahInput } from '../insurerClaims.ts';

const AGENT_UUID = '7b0b6f3e-3d0e-4b9a-9a55-2f1c1d2e3f40';
const USER_UUID = '1c2d3e4f-5a6b-4c7d-8e9f-0a1b2c3d4e5f';
const ROW = {
  id: 'c1', claim_number: 'CLM-001', policy_id: 'o1', policy_number: null, insurer_id: 'ins-1',
  agent_id: AGENT_UUID, user_id: USER_UUID, client_id: USER_UUID,
  client_name: 'Budi Santoso', claim_type: 'VEHICLE', product_type: 'MOBIL',
  incident_date: '2026-12-10', location: 'Jakarta', chronology: 'Ditabrak dari belakang',
  amount_estimated: '12500000', amount_approved: null, status: 'SUBMITTED',
  adjuster_notes: null, admin_notes: 'Catatan internal SurePath',
  ai_fraud_score: 12, ai_fraud_verdict: 'CLEAN', ai_photo_reports: [{ x: 1 }],
  photo_urls: [`https://abc.supabase.co/storage/v1/object/public/claim-photos/${AGENT_UUID}/1.jpg`],
  created_at: '2026-12-11T00:00:00Z', updated_at: null,
};
const ORDER = { id: 'o1', order_number: 'ORD-1', policy_number: 'POL-9', product_name: 'Mobil Comprehensive', coverage_type: 'COMPREHENSIVE', sum_insured: 250000000, start_date: '2026-01-01', end_date: '2027-01-01' };

describe('bentuk klaim untuk asuransi', () => {
  it('hanya kode agen, tanpa id akun, catatan internal, analisis AI atau URL foto', () => {
    const v = toInsurerClaim(ROW, { agent_code: 'SP-20810', order_source: 'MITRA', contact: { name: 'Agen A', phone: '0812' } }, ORDER);
    const json = JSON.stringify(v);
    for (const k of INSURER_HIDDEN_CLAIM_FIELDS) expect(Object.keys(v)).not.toContain(k);
    expect(json).not.toContain(AGENT_UUID);
    expect(json).not.toContain(USER_UUID);
    expect(json).not.toContain('Catatan internal');
    expect(json).not.toContain('Agen A');
    expect(json).not.toContain('0812');
    expect(json).not.toContain('claim-photos');
    expect(v.agent_code).toBe('SP-20810');
    expect(v.order_source).toBe('MITRA');
    expect(v.photo_count).toBe(1);
    expect(v.amount_estimated).toBe(12500000);
    expect(v.policy?.policy_number).toBe('POL-9');
    expect(v.policy?.sum_insured).toBe(250000000);
  });

  it('tanpa info agen dianggap langsung; nomor polis klaim dipakai bila order tidak ada', () => {
    const v = toInsurerClaim({ ...ROW, policy_number: 'POL-X' }, null, null);
    expect(v.agent_code).toBeNull();
    expect(v.order_source).toBe('LANGSUNG');
    expect(v.policy?.policy_number).toBe('POL-X');
  });

  it('select klaim tidak memakai * dan tidak membaca kolom internal', () => {
    expect(INSURER_CLAIM_SELECT).not.toContain('*');
    for (const k of ['user_id', 'client_id', 'admin_notes', 'ai_fraud_score', 'ai_fraud_verdict', 'ai_photo_reports']) {
      expect(INSURER_CLAIM_SELECT.split(', ')).not.toContain(k);
    }
  });

  it('klaim milik asuransi: insurer_id sama, atau klaim lama lewat polisnya', () => {
    const ids = new Set(['o1']);
    expect(claimBelongsToInsurer({ insurer_id: 'ins-1', policy_id: 'o9' }, 'ins-1', ids)).toBe(true);
    expect(claimBelongsToInsurer({ insurer_id: 'ins-2', policy_id: 'o1' }, 'ins-1', ids)).toBe(false);
    expect(claimBelongsToInsurer({ insurer_id: null, policy_id: 'o1' }, 'ins-1', ids)).toBe(true);
    expect(claimBelongsToInsurer({ insurer_id: null, policy_id: 'o2' }, 'ins-1', ids)).toBe(false);
    expect(claimBelongsToInsurer({ insurer_id: null, policy_id: null }, 'ins-1', ids)).toBe(false);
  });
});

describe('foto klaim lewat folder netral', () => {
  const host = 'abc.supabase.co';
  it('path diambil hanya dari host storage proyek dan bucket claim-photos', () => {
    expect(claimPhotoPath(`https://${host}/storage/v1/object/public/claim-photos/u1/a.jpg`, host)).toBe('u1/a.jpg');
    expect(claimPhotoPath(`https://${host}/storage/v1/object/sign/claim-photos/u1/a%20b.png?token=x`, host)).toBe('u1/a b.png');
    expect(claimPhotoPath(`https://evil.com/storage/v1/object/public/claim-photos/u1/a.jpg`, host)).toBeNull();
    expect(claimPhotoPath(`http://${host}/storage/v1/object/public/claim-photos/u1/a.jpg`, host)).toBeNull();
    expect(claimPhotoPath(`https://${host}/storage/v1/object/public/agent-docs/u1/a.jpg`, host)).toBeNull();
    expect(claimPhotoPath(`https://${host}/storage/v1/object/public/claim-photos/u1/../x.jpg`, host)).toBeNull();
    expect(claimPhotoPath(`https://${host}/storage/v1/object/public/claim-photos/insurer-view/c/1.jpg`, host)).toBeNull();
    expect(claimPhotoPath('bukan url', host)).toBeNull();
  });

  it('path netral hanya membawa id klaim dan urutan', () => {
    expect(neutralClaimPhotoPath('c1', 0, `${AGENT_UUID}/foto.JPG`)).toBe('insurer-view/c1/1.jpg');
    expect(neutralClaimPhotoPath('c1', 2, `${AGENT_UUID}/foto.exe`)).toBe('insurer-view/c1/3.jpg');
    expect(neutralClaimPhotoPath('c1', 1, `${AGENT_UUID}/foto.webp`)).not.toContain(AGENT_UUID);
  });

  it('photo_urls lebih dulu, lalu kolom lama photos', () => {
    expect(claimPhotoUrls({ photo_urls: [], photos: ['a', 'b'] })).toEqual(['a', 'b']);
    expect(claimPhotoUrls({ photo_urls: ['x'], photos: ['a'] })).toEqual(['x']);
    expect(claimPhotoUrls({ photos: null })).toEqual([]);
  });
});

describe('keputusan asuransi atas klaim', () => {
  const now = '2026-12-16T00:00:00Z';
  it('setujui wajib nilai lebih dari nol', () => {
    expect(decideInsurerClaim({ status: 'SUBMITTED' }, { action: 'APPROVE' }, now).ok).toBe(false);
    expect(decideInsurerClaim({ status: 'SUBMITTED' }, { action: 'APPROVE', amount_approved: '0' }, now).ok).toBe(false);
    const d = decideInsurerClaim({ status: 'UNDER_REVIEW' }, { action: 'APPROVE', amount_approved: 'Rp 10.500.000' }, now);
    expect(d.ok).toBe(true);
    if (d.ok) {
      expect(d.status).toBe('APPROVED');
      expect(d.updates.amount_approved).toBe(10500000);
    }
  });

  it('tolak wajib alasan minimal 10 karakter', () => {
    expect(decideInsurerClaim({ status: 'SUBMITTED' }, { action: 'REJECT', notes: 'tidak' }, now).ok).toBe(false);
    const d = decideInsurerClaim({ status: 'SUBMITTED' }, { action: 'REJECT', notes: 'Kerusakan di luar pertanggungan' }, now);
    expect(d.ok && d.updates.adjuster_notes).toBe('Kerusakan di luar pertanggungan');
  });

  it('tinjau dari Diajukan; minta dokumen saat sudah ditinjau wajib catatan', () => {
    const d = decideInsurerClaim({ status: 'SUBMITTED' }, { action: 'REVIEW' }, now);
    expect(d.ok && d.status).toBe('UNDER_REVIEW');
    expect(decideInsurerClaim({ status: 'UNDER_REVIEW' }, { action: 'REVIEW' }, now).ok).toBe(false);
    expect(decideInsurerClaim({ status: 'UNDER_REVIEW' }, { action: 'REVIEW', notes: 'Mohon kirim foto SIM' }, now).ok).toBe(true);
  });

  it('status final tidak bisa diubah asuransi, dan asuransi tidak bisa menandai Dibayar', () => {
    for (const s of ['APPROVED', 'REJECTED', 'PAID']) {
      const d = decideInsurerClaim({ status: s }, { action: 'APPROVE', amount_approved: 1000 }, now);
      expect(d.ok).toBe(false);
      expect('code' in d ? d.code : null).toBe(409);
    }
    expect(decideInsurerClaim({ status: 'SUBMITTED' }, { action: 'PAID' }, now).ok).toBe(false);
  });

  it('notifikasi menyebut nama asuransi dan nilai, tanpa data agen', () => {
    const n = insurerClaimNotice({ status: 'APPROVED', notes: null, amount: 10500000 }, { claim_number: 'CLM-001' }, 'OONA');
    expect(n.customer.body).toContain('OONA');
    expect(n.customer.body).toContain('Rp 10.500.000');
    expect(n.agent.title).toBe('Klaim Nasabah Disetujui');
  });
});

describe('gateway klaim asuransi', () => {
  const src = readFileSync(resolve(__dirname, '../../supabase/functions/data-gateway/actions/insurers.ts'), 'utf8');
  const part = src.slice(src.indexOf("case 'insurer_list_claims'"), src.indexOf("case 'insurer_list_order_documents'"));
  it('memakai penyaring klaim, tidak select(*), tidak menandatangani path asli', () => {
    expect(part).toContain('toInsurerClaim(');
    expect(part).not.toContain(".select('*')");
    expect(part).toContain('neutralClaimPhotoPath(');
    expect(part).not.toMatch(/createSignedUrl\(src/);
    expect(part).toContain(".in('status', INSURER_DECIDABLE_STATUSES");
  });
  it('aksi token klaim terdaftar sebagai aksi publik bertoken', () => {
    const idx = readFileSync(resolve(__dirname, '../../supabase/functions/data-gateway/index.ts'), 'utf8');
    for (const a of ['insurer_list_claims', 'insurer_claim_photos', 'insurer_update_claim']) expect(idx).toContain(`'${a}'`);
  });
});

describe('layar klaim asuransi', () => {
  it('angka rupiah dari ketikan', () => {
    expect(parseRupiahInput('Rp 10.500.000')).toBe(10500000);
    expect(parseRupiahInput('')).toBeNull();
    expect(parseRupiahInput('abc')).toBeNull();
  });
  it('label status dan filter', () => {
    expect(claimStatusMeta('UNDER_REVIEW').label).toBe('Ditinjau');
    expect(claimStatusMeta('XYZ').label).toBe('XYZ');
    const list = [
      { ...toInsurerClaim(ROW, { agent_code: 'SP-1', order_source: 'MITRA' }, ORDER) },
      { ...toInsurerClaim({ ...ROW, id: 'c2', claim_number: 'CLM-002', status: 'APPROVED', client_name: 'Sari' }, null, null) },
    ];
    expect(filterInsurerClaims(list, 'open', '')).toHaveLength(1);
    expect(filterInsurerClaims(list, 'done', '')).toHaveLength(1);
    expect(filterInsurerClaims(list, 'all', 'sari')).toHaveLength(1);
    expect(filterInsurerClaims(list, 'all', 'sp-1')).toHaveLength(1);
    expect(filterInsurerClaims(list, 'all', 'pol-9')).toHaveLength(1);
  });
});

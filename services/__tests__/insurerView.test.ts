/**
 * insurerView.test.ts — asuransi hanya melihat kode agen (v2.35.0).
 *
 * Mengunci aturan Roland (Des 2026): order yang masuk ke asuransi tidak
 * membawa data agen apa pun selain kode agennya. Juga mengunci bahwa komisi,
 * diskon, premi neto, analisis AI internal dan metadata berkas mentah tidak
 * keluar lewat portal, halaman review bertoken, partner API, atau REST adapter.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  INSURER_HIDDEN_ORDER_FIELDS, INSURER_ORDER_SELECT, agentCodeFor, lookupAgentCodes,
  sanitizeDocumentMetaForInsurer, sanitizeVehicleDetailsForInsurer, toInsurerOrder, toInsurerOrders,
} from '../../supabase/functions/_shared/insurerView.ts';
import { normalizeIdPhone, stripAgentContactFromClient } from '../../supabase/functions/_shared/clientContact.ts';

const FORBIDDEN = [
  'agent_id', 'agent_name', 'agent_phone', 'agent_email', 'client_id', 'reviewer_id', 'reviewer_notes',
  'commission_rate', 'commission_amount', 'coin_reward', 'discount_rate', 'discount_amount', 'net_premium',
  'ai_admin_reasoning', 'ai_admin_flags',
];

const fullOrder: Record<string, unknown> = {
  id: 'o1', order_number: 'ORD-1', agent_id: 'u-agent', client_id: 'u-client',
  client_name: 'Budi', client_phone: '0812', total_premium: 1_000_000,
  net_premium: 900_000, discount_amount: 100_000, discount_rate: 10,
  commission_rate: 15, commission_amount: 150_000, coin_reward: 50,
  reviewer_id: 'u-op', reviewer_notes: 'catatan internal',
  ai_admin_reasoning: 'internal', ai_admin_flags: ['x'],
  vehicle_details: {
    make: 'Toyota', model: 'Avanza', year: 2022, plate: 'B 1234 XYZ', chassis: 'MHF', engine: 'E1', usage: 'PRIBADI',
    ai_report: { fraud: 'tinggi' }, ai_fraud_analysis: { risk: 'HIGH' }, ai_recommendations: ['x'],
    ai_manual_review: true, uw_manual_review: { by: 'op' }, uw_server: { decision: 'X' },
    uw: { vehicle_class: 'A', is_ev: false, loading_pct: 5, decision: 'REFER', findings: ['internal'] },
    photo_verification: {
      status: 'PASS', score: 92, threshold: 80, summary: 'ok', version: '2', deductions: [], unread_slots: [],
      photos: [{ path: 'ORD-1/x.jpg', sha256: 'abc', meta: { gps: { lat: -6.2 } } }], set_read: { plate: 'B' },
      checked_by_role: 'ADMIN',
    },
  },
};

describe('toInsurerOrder', () => {
  it('membuang semua data agen, komisi, diskon dan analisis internal', () => {
    const out = toInsurerOrder(fullOrder, { agent_code: 'SP-20810', order_source: 'MITRA' }) as Record<string, unknown>;
    for (const k of FORBIDDEN) expect(out, k).not.toHaveProperty(k);
    expect(out.agent_code).toBe('SP-20810');
    expect(out.order_source).toBe('MITRA');
    expect(out.total_premium).toBe(1_000_000);
    expect(out.client_name).toBe('Budi');
  });

  it('tanpa info kode agen dianggap Langsung', () => {
    const out = toInsurerOrder(fullOrder) as Record<string, unknown>;
    expect(out.agent_code).toBeNull();
    expect(out.order_source).toBe('LANGSUNG');
  });

  it('tidak mengubah objek asal', () => {
    const copy = JSON.parse(JSON.stringify(fullOrder)) as Record<string, unknown>;
    toInsurerOrder(copy);
    expect(copy).toEqual(fullOrder);
  });

  it('null tetap null', () => {
    expect(toInsurerOrder(null)).toBeNull();
  });
});

describe('sanitizeVehicleDetailsForInsurer', () => {
  it('menyimpan identitas kendaraan dan parameter tarif saja', () => {
    const vd = sanitizeVehicleDetailsForInsurer(fullOrder.vehicle_details)!;
    expect(vd).toMatchObject({ make: 'Toyota', model: 'Avanza', year: 2022, plate: 'B 1234 XYZ', chassis: 'MHF', engine: 'E1' });
    for (const k of ['ai_report', 'ai_fraud_analysis', 'ai_recommendations', 'ai_manual_review', 'uw_manual_review', 'uw_server']) {
      expect(vd, k).not.toHaveProperty(k);
    }
    expect(vd.uw).toEqual({ vehicle_class: 'A', is_ev: false, loading_pct: 5 });
  });

  it('ringkasan skor foto tetap ada, temuan per foto tanpa path dan GPS (v2.36)', () => {
    const vd = sanitizeVehicleDetailsForInsurer(fullOrder.vehicle_details)!;
    const pv = vd.photo_verification as Record<string, unknown>;
    expect(pv.score).toBe(92);
    expect(pv.deductions).toEqual([]);
    const photos = pv.photos as Array<Record<string, unknown>>;
    expect(photos).toHaveLength(1);
    expect(photos[0]).not.toHaveProperty('path');
    expect(JSON.stringify(photos)).not.toContain('ORD-1/x.jpg');
    expect(JSON.stringify(photos)).not.toContain('-6.2');
    expect(pv).not.toHaveProperty('set_read');
    expect(pv).not.toHaveProperty('checked_by_role');
  });

  it('data tertanggung, pernyataan dan bukti persetujuan SPPA ikut, jejak perangkat tidak (v2.36)', () => {
    const vd = sanitizeVehicleDetailsForInsurer({
      make: 'Toyota',
      insured: { name: 'Budi', nik: '3171999999999999', phone: '0811111111', birth_date: '1990-01-01', secret: 'x' },
      declarations: { no_prior_claim: true, accepted_at: '2026-12-16T10:00:00Z', note: 'teks bebas' },
      sppa_consent: { version: 1, method: 'LINK', content_hash: 'h', consented_at: 't', ip_hash: 'ip', ua_hash: 'ua', agent_device_match: false },
    })!;
    expect(vd.insured).toEqual({ name: 'Budi', nik: '3171999999999999', phone: '0811111111', birth_date: '1990-01-01' });
    expect(vd.declarations).toEqual({ no_prior_claim: true, accepted_at: '2026-12-16T10:00:00Z' });
    expect(vd.sppa_consent).toEqual({ version: 1, method: 'LINK', content_hash: 'h', consented_at: 't' });
  });

  it('non-motor (null atau bukan objek) menjadi null', () => {
    expect(sanitizeVehicleDetailsForInsurer(null)).toBeNull();
    expect(sanitizeVehicleDetailsForInsurer('x')).toBeNull();
    expect(sanitizeVehicleDetailsForInsurer([1])).toBeNull();
  });
});

describe('sanitizeDocumentMetaForInsurer', () => {
  it('hanya slot foto yang tersisa', () => {
    expect(sanitizeDocumentMetaForInsurer({ slot: 'depan', file: 'IMG_Budi.jpg', exif: { device: 'iPhone' }, photo: { gps: 1 } }))
      .toEqual({ slot: 'depan' });
    expect(sanitizeDocumentMetaForInsurer(null)).toEqual({ slot: null });
  });
  it('jenis dokumen pelengkap yang dikenal ikut, lainnya dibuang', () => {
    expect(sanitizeDocumentMetaForInsurer({ kind: 'PRIOR_POLICY', file: 'polis-Budi.pdf' })).toEqual({ slot: null, kind: 'PRIOR_POLICY' });
    expect(sanitizeDocumentMetaForInsurer({ kind: 'BSTK' })).toEqual({ slot: null, kind: 'BSTK' });
    expect(sanitizeDocumentMetaForInsurer({ kind: 'AGENT_NOTE' })).toEqual({ slot: null });
  });
});

describe('kode agen', () => {
  it('AGENT dengan kode → kode, tanpa kode → MITRA tanpa kode, lainnya → Langsung', () => {
    expect(agentCodeFor({ role: 'AGENT', agent_code: 'SP-20810' })).toEqual({ agent_code: 'SP-20810', order_source: 'MITRA' });
    expect(agentCodeFor({ role: 'AGENT', agent_code: null })).toEqual({ agent_code: null, order_source: 'MITRA' });
    expect(agentCodeFor({ role: 'CUSTOMER', agent_code: 'SP-1' })).toEqual({ agent_code: null, order_source: 'LANGSUNG' });
    expect(agentCodeFor(null)).toEqual({ agent_code: null, order_source: 'LANGSUNG' });
  });

  function fakeDb(rows: unknown[], error: unknown = null) {
    const calls: Array<{ table: string; cols: string; ids: string[] }> = [];
    return {
      calls,
      from(table: string) {
        return {
          select(cols: string) {
            return { in: async (_c: string, ids: string[]) => { calls.push({ table, cols, ids }); return { data: rows, error }; } };
          },
        };
      },
    };
  }

  it('satu query untuk semua order; kontak agen hanya dipakai untuk mengosongkan, tidak dikirim', async () => {
    const db = fakeDb([{ id: 'a1', role: 'AGENT', agent_code: 'SP-1' }, { id: 'c1', role: 'CUSTOMER', agent_code: null }]);
    const rows = await toInsurerOrders(db, [
      { id: 'o1', agent_id: 'a1' }, { id: 'o2', agent_id: 'c1' }, { id: 'o3', agent_id: 'a1' }, { id: 'o4', agent_id: null },
    ]);
    expect(db.calls).toHaveLength(1);
    expect(db.calls[0].cols).toBe('id, role, agent_code, name, phone, email, ktp');
    expect(db.calls[0].ids.sort()).toEqual(['a1', 'c1']);
    expect(rows.map((r) => r.agent_code)).toEqual(['SP-1', null, 'SP-1', null]);
    expect(rows.map((r) => r.order_source)).toEqual(['MITRA', 'LANGSUNG', 'MITRA', 'LANGSUNG']);
    for (const r of rows) {
      expect(r).not.toHaveProperty('agent_id');
      expect(r).not.toHaveProperty('contact');
    }
  });

  it('order lama dengan kontak agen sebagai kontak nasabah dikosongkan saat dibaca asuransi', async () => {
    const db = fakeDb([{ id: 'a1', role: 'AGENT', agent_code: 'SP-1', name: 'Rina Agen', phone: '+62 812-3456-7890', email: 'rina@mail.com', ktp: '3171012345678901' }]);
    const [row] = await toInsurerOrders(db, [{
      id: 'o1', agent_id: 'a1', client_name: 'Budi', client_phone: '081234567890', client_email: 'RINA@mail.com', client_ktp: '3171999999999999',
      vehicle_details: { make: 'Toyota', insured: { name: 'Budi', phone: '6281234567890', email: 'budi@mail.com', nik: '3171012345678901' } },
    }]) as unknown as Array<Record<string, unknown> & { vehicle_details: { insured: unknown } }>;
    expect(row.client_phone).toBeNull();
    expect(row.client_email).toBeNull();
    expect(row.client_ktp).toBe('3171999999999999');
    expect(row.vehicle_details.insured).toEqual({ name: 'Budi', email: 'budi@mail.com' });
    expect(JSON.stringify(row)).not.toContain('Rina');
  });

  it('galat baca tidak membuka data agen', async () => {
    const map = await lookupAgentCodes(fakeDb([], { message: 'boom' }), ['a1']);
    expect(map.size).toBe(0);
  });
});

describe('daftar kolom', () => {
  it('select untuk asuransi tidak memuat kolom terlarang selain agent_id untuk pencarian kode', () => {
    const cols = INSURER_ORDER_SELECT.split(',').map((c) => c.trim());
    for (const k of INSURER_HIDDEN_ORDER_FIELDS) {
      if (k === 'agent_id') continue;
      expect(cols, k).not.toContain(k);
    }
  });
});

describe('sumber edge function', () => {
  const read = (p: string) => readFileSync(resolve(__dirname, '../../supabase/functions', p), 'utf8');

  it('halaman review bertoken tidak lagi memilih * dan dashboard tanpa premi neto/diskon', () => {
    const src = read('data-gateway/actions/insurers.ts');
    const review = src.slice(src.indexOf("case 'get_insurer_review'"), src.indexOf("case 'submit_insurer_decision'"));
    expect(review).not.toContain(".select('*')");
    expect(review).toContain('INSURER_ORDER_SELECT');
    const dash = src.slice(src.indexOf("case 'get_insurer_dashboard'"), src.indexOf("case 'insurer_logout'"));
    expect(dash).not.toMatch(/\.select\([^)]*(net_premium|discount_amount)/);
    expect(dash).toContain('toInsurerOrders');
    const pay = src.slice(src.indexOf("case 'insurer_list_payments'"), src.indexOf("case 'insurer_list_order_documents'"));
    expect(pay).not.toMatch(/\.select\([^)]*payer_email/);
    expect(src).toContain('sanitizeDocumentMetaForInsurer(d.meta)');
  });

  it('partner API dan REST adapter memakai penyaring yang sama', () => {
    const partner = read('insurer-partner-api/index.ts');
    expect(partner).not.toMatch(/\.select\([^)]*net_premium/);
    expect(partner).toContain('toInsurerOrders');
    const rest = read('submit-policy-insurer/index.ts');
    expect(rest).toContain('sanitizeVehicleDetailsForInsurer(order.vehicle_details)');
    expect(rest).toContain('agent_code:');
  });
});

describe('isian bebas tidak membawa kontak mitra', () => {
  it('kolom bebas di order dan nama sudut foto disaring', () => {
    const vd = sanitizeVehicleDetailsForInsurer({
      make: 'Toyota', chassis: 'MHFM1BA3J8K012345', color: 'Hitam 0812-3456-7890',
      insured: { name: 'Budi', phone: '081299990001', occupation: 'Dokter rina@mail.com', address: 'Jl. Melati 8 No 12' },
    }) as { color: string; chassis: string; insured: Record<string, string> };
    expect(JSON.stringify(vd)).not.toMatch(/7890|rina@/);
    expect(vd.chassis).toBe('MHFM1BA3J8K012345');
    // Kontak nasabah pada kolomnya sendiri tetap sampai: asuransi membutuhkannya.
    expect(vd.insured).toMatchObject({ phone: '081299990001', address: 'Jl. Melati 8 No 12' });
    expect(sanitizeDocumentMetaForInsurer({ slot: 'front_left' })).toEqual({ slot: 'front_left' });
    expect(JSON.stringify(sanitizeDocumentMetaForInsurer({ slot: 'hubungi 081234567890' }) ?? null)).not.toContain('0812');
  });
});

describe('kontak agen bukan kontak nasabah', () => {
  const agent = { name: 'Rina Agen', phone: '+62 812-3456-7890', email: 'Rina@Mail.com', ktp: '3171012345678901' };

  it('menyamakan format nomor Indonesia', () => {
    expect(normalizeIdPhone('+62 812-3456-7890')).toBe('81234567890');
    expect(normalizeIdPhone('081234567890')).toBe('81234567890');
    expect(normalizeIdPhone('6281234567890')).toBe('81234567890');
  });

  it('mengosongkan telepon, email dan NIK nasabah yang milik agen', () => {
    const out = stripAgentContactFromClient({
      agent, client: { name: 'Budi', phone: '081234567890', email: 'rina@mail.com ', ktp: '3171-0123-4567-8901' },
    });
    expect(out).toEqual({ phone: null, email: null, ktp: null, dropped: ['phone', 'email', 'ktp'] });
  });

  it('kontak nasabah yang berbeda tidak diubah', () => {
    const out = stripAgentContactFromClient({ agent, client: { name: 'Budi', phone: '0811111111', email: 'budi@mail.com', ktp: '3171999999999999' } });
    expect(out.dropped).toEqual([]);
    expect(out.phone).toBe('0811111111');
  });

  it('agen yang mengasuransikan dirinya sendiri tetap memakai kontaknya', () => {
    const out = stripAgentContactFromClient({ agent, client: { name: 'rina  agen', phone: '081234567890', email: 'rina@mail.com' } });
    expect(out.dropped).toEqual([]);
  });

  it('nomor pendek atau kosong tidak dibandingkan', () => {
    const out = stripAgentContactFromClient({ agent: { name: 'A', phone: '123', email: '' }, client: { name: 'B', phone: '123', email: '' } });
    expect(out.dropped).toEqual([]);
  });
});

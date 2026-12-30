import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { EMAIL_CATALOG_BY_KEY, renderCatalogEmail, sampleVars } from '../../supabase/functions/_shared/emailCatalog';
import { EMAIL_DESIGNS } from '../../supabase/functions/_shared/emailDesigns';
import { insurerStage } from '../insurerWorkflow';
import { BATAS_JAM, susunBerkasAsuransi, telatBerkas, urutkanBerkas } from '../berkas';
import type { InsurerOrder } from '../insurerService';

const read = (rel: string) => readFileSync(join(process.cwd(), rel), 'utf8');
const NOW = Date.parse('2026-12-10T12:00:00Z');
const hoursAgo = (h: number) => new Date(NOW - h * 3_600_000).toISOString();

describe('email insurer-review', () => {
  const def = EMAIL_CATALOG_BY_KEY['insurer-review'];
  const vars = { ...sampleVars(def), nasabah: 'Dorman Siregar' };
  const out = renderCatalogEmail(def, undefined, vars);

  it('subjek memuat nama nasabah, pelat, dan nomor order', () => {
    expect(out.subject).toBe('Pengajuan siap ditinjau: Dorman Siregar · B 1234 XYZ · ORD-2026-0142');
  });
  it('memuat ilustrasi dari domain sendiri dengan latar cadangan', () => {
    expect(out.html).toMatch(/<img [^>]*src="https:\/\/surepath-two\.vercel\.app\/email\/kartu-pengajuan-\d+\.jpg"/);
    expect(out.html).toContain(`bgcolor="${EMAIL_DESIGNS.pengajuan.frame}"`);
    expect(out.html).not.toMatch(/gradient/i);
  });
  it('memuat tautan review langsung dan tautan masuk portal', () => {
    expect(out.html).toContain('/review/contoh');
    expect(out.html).toContain('https://myinsurepath.com/insurerapp');
    expect(out.text).toContain('Masuk ke Portal Insurer: https://myinsurepath.com/insurerapp');
  });
  it('tidak menyebut agen', () => {
    expect(out.html.toLowerCase()).not.toContain('agen');
    expect(def.vars.map((x) => x.key).join(',')).not.toMatch(/agen|agent|komisi/);
  });
  it('tautan portal non-https tidak dirender', () => {
    const bad = renderCatalogEmail(def, undefined, { ...vars, portal_url: 'javascript:alert(1)' });
    expect(bad.html).not.toContain('javascript:');
  });
  it('polis terbit memakai ilustrasi polis', () => {
    const o = renderCatalogEmail(EMAIL_CATALOG_BY_KEY['policy-issued'], undefined, sampleVars(EMAIL_CATALOG_BY_KEY['policy-issued']));
    expect(o.html).toContain('/email/kartu-polis-');
  });
});

describe('alur kerja insurer', () => {
  const o = (p: Record<string, unknown>) => ({ id: 'x', status: 'SUBMITTED', created_at: hoursAgo(1), ...p }) as never;
  it('menentukan tahap', () => {
    expect(insurerStage(o({}))).toBe('DECISION');
    expect(insurerStage(o({ status: 'UNDER_REVIEW', insurer_decision: 'REQUEST_INFO' }))).toBe('INFO');
    expect(insurerStage(o({ status: 'APPROVED' }))).toBe('EPOLICY');
    expect(insurerStage(o({ status: 'APPROVED', policy_document_url: 'https://x/policy-documents/a.pdf' }))).toBe('ISSUED');
    expect(insurerStage(o({ status: 'ISSUED' }))).toBe('ISSUED');
    expect(insurerStage(o({ status: 'REJECTED' }))).toBe('CLOSED');
  });
  it('satu batas terlambat 24 jam dan yang terlama di atas', () => {
    const berkas = susunBerkasAsuransi({
      orders: [
        o({ id: 'a', created_at: hoursAgo(5) }), o({ id: 'b', created_at: hoursAgo(80) }),
        o({ id: 'c', status: 'APPROVED', insurer_decision: 'APPROVED', insurer_decision_at: hoursAgo(10), created_at: hoursAgo(100) }),
      ] as unknown as InsurerOrder[],
      tugas: [], batches: [], klaim: [],
    });
    expect(BATAS_JAM).toBe(24);
    expect(berkas.filter((b) => telatBerkas(b, NOW)).map((b) => b.sumber.id)).toEqual(['b']);
    expect(urutkanBerkas(berkas, 'anda').map((b) => b.sumber.id)).toEqual(['b', 'c', 'a']);
  });
});

describe('insurer tidak menerima data agen', () => {
  const src = read('supabase/functions/data-gateway/actions/insurers.ts');
  it('halaman review dan hasil unggah e-polis disaring', () => {
    // v2.35.0: penyaring pindah ke _shared/insurerView.ts (dipakai juga
    // partner API dan REST adapter) dan kini menambahkan kode agen saja.
    expect(src).toContain('await toInsurerOrders(db, [order as Record<string, unknown>])');
    expect(src).toContain('await toInsurerOrders(db, [updated as Record<string, unknown>])');
    const view = read('supabase/functions/_shared/insurerView.ts');
    for (const f of ['agent_id', 'agent_name', 'commission_amount', 'client_id']) expect(view).toContain(`'${f}'`);
  });
  it('dashboard insurer tidak mengirim kolom agen', () => {
    const i = src.indexOf("case 'get_insurer_dashboard'");
    const slice = src.slice(i, src.indexOf("case 'insurer_logout'"));
    // agent_id hanya dibaca untuk mencari kode agen, lalu dibuang sebelum dikirim.
    expect(slice).not.toMatch(/commission|agent_name|agent_phone|agent_email/);
    expect(slice).toContain('toInsurerOrders(db, (rawOrders');
    expect(slice).toContain('orders: orders ??');
  });
  it('UI dan prompt AI insurer tidak memuat agen', () => {
    for (const f of ['components/insurer/meja/MenuAsuransi.tsx', 'components/insurer/InsurerDashboard.tsx', 'components/insurer/InsurerPortal.tsx', 'components/insurer/meja/IsiAsuransi.tsx', 'components/insurer/meja/PanelAsuransi.tsx', 'components/shared/InsurerAIPanel.tsx']) {
      expect(read(f)).not.toMatch(/agent_name|agentName|agentVerified|agent_id/);
    }
    expect(read('services/aiGateway.ts')).not.toMatch(/orderData\.agent/);
  });
});

describe('sinkronisasi alur', () => {
  it('webhook pembayaran otomatis mengemail PIC penanggung', () => {
    for (const f of ['xendit-webhook', 'doku-webhook']) {
      expect(read(`supabase/functions/${f}/index.ts`)).toContain('dispatchInsurerReviewEmail(');
    }
  });
  it('tautan review yang sudah dijawab tidak dihitung menunggu, apa pun jawabannya', () => {
    for (const f of ['xendit-webhook/index.ts', 'doku-webhook/index.ts', 'insurer-reminder-cron/index.ts', 'daily-report/index.ts', 'data-gateway/actions/orders.ts']) {
      const src = read(`supabase/functions/${f}`);
      const menunggu = src.split(".is('insurer_action', null)").slice(1);
      expect(menunggu.length, f).toBeGreaterThan(0);
      for (const lanjut of menunggu) expect(lanjut.trimStart().startsWith(".is('actioned_at', null)"), f).toBe(true);
    }
  });
  it('pengingat permintaan data memakai nomor pengaju order', () => {
    const src = read('supabase/functions/insurer-reminder-cron/index.ts');
    expect(src).toContain("submitter?.role === 'CUSTOMER'");
    expect(src).not.toMatch(/phone: String\(order\.client_phone\)/);
  });
  it('keputusan dan unggah e-polis insurer mengabari nasabah dan agen', () => {
    const src = read('supabase/functions/data-gateway/actions/insurers.ts');
    expect((src.match(/dispatchOrderOutcomeEmails\(/g) ?? []).length).toBe(3);
    expect(src).toContain("outcome: 'ISSUED'");
  });
  it('nasabah bisa mengunduh e-polis', () => {
    expect(read('components/customer/OrderDetailSheet.tsx')).toContain('policy_document_url');
  });
  it('ilustrasi email lama tetap ada, karena email yang sudah terkirim masih memakainya', () => {
    expect(readFileSync(join(process.cwd(), 'public/email/hero-approval.png')).length).toBeGreaterThan(1000);
    expect(readFileSync(join(process.cwd(), 'public/email/hero-policy.png')).length).toBeGreaterThan(1000);
  });
});

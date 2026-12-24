import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { EMAIL_CATALOG_BY_KEY, renderCatalogEmail, sampleVars } from '../../supabase/functions/_shared/emailCatalog';
import { insurerStage, summarizeWorkflow, ageHours, slaLevel } from '../insurerWorkflow';

const read = (rel: string) => readFileSync(join(process.cwd(), rel), 'utf8');
const NOW = Date.parse('2026-12-10T12:00:00Z');
const hoursAgo = (h: number) => new Date(NOW - h * 3_600_000).toISOString();

describe('email insurer-review', () => {
  const def = EMAIL_CATALOG_BY_KEY['insurer-review'];
  const vars = { ...sampleVars(def), nasabah: 'Dorman Siregar' };
  const out = renderCatalogEmail(def, undefined, vars);

  it('subjek memuat nama nasabah', () => {
    expect(out.subject).toBe('Pengajuan baru: an. Dorman Siregar butuh approval');
  });
  it('memuat ilustrasi dari domain sendiri dengan latar cadangan', () => {
    expect(out.html).toMatch(/<img src="https:\/\/myinsurepath\.com\/email\/hero-approval\.png"/);
    expect(out.html).toContain('bgcolor="#187038"');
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
    expect(o.html).toContain('hero-policy.png');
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
  it('SLA dan urutan antrean (terlama dulu)', () => {
    expect(ageHours(hoursAgo(30), NOW)).toBe(30);
    expect(slaLevel(23)).toBe('ok'); expect(slaLevel(24)).toBe('warn'); expect(slaLevel(72)).toBe('late');
    const s = summarizeWorkflow([
      o({ id: 'a', created_at: hoursAgo(5) }), o({ id: 'b', created_at: hoursAgo(80) }),
      o({ id: 'c', status: 'APPROVED', insurer_decision_at: hoursAgo(10), created_at: hoursAgo(100) }),
    ], NOW);
    expect(s.decisionQueue.map((x) => (x.order as { id: string }).id)).toEqual(['b', 'a']);
    expect(s.epolicyQueue[0].hours).toBe(10);
    expect(s.counts.EPOLICY).toBe(1);
    expect(s.lateCount).toBe(1);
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
    for (const f of ['components/insurer/InsurerOrders.tsx', 'components/insurer/InsurerDashboard.tsx', 'components/insurer/InsurerWorkflowBoard.tsx', 'components/shared/InsurerAIPanel.tsx']) {
      expect(read(f)).not.toMatch(/agent_name|agentName|agentVerified|agent_id/);
    }
    expect(read('services/aiGateway.ts')).not.toMatch(/orderData\.agent/);
  });
});

describe('sinkronisasi alur', () => {
  it('webhook pembayaran otomatis mengemail PIC penanggung', () => {
    // Kedua webhook memakai kabar yang sama lewat _shared/payments.
    expect(read('supabase/functions/_shared/payments/effects.ts')).toContain('dispatchInsurerReviewEmail(');
    expect(read('supabase/functions/_shared/payments/endpoint.ts')).toContain('onPaid: onPaymentApplied');
  });
  it('keputusan dan unggah e-polis insurer mengabari nasabah dan agen', () => {
    const src = read('supabase/functions/data-gateway/actions/insurers.ts');
    expect((src.match(/dispatchOrderOutcomeEmails\(/g) ?? []).length).toBe(3);
    expect(src).toContain("outcome: 'ISSUED'");
  });
  it('nasabah bisa mengunduh e-polis', () => {
    expect(read('components/customer/OrderDetailSheet.tsx')).toContain('policy_document_url');
  });
  it('file ilustrasi email tersedia', () => {
    expect(readFileSync(join(process.cwd(), 'public/email/hero-approval.png')).length).toBeGreaterThan(1000);
    expect(readFileSync(join(process.cwd(), 'public/email/hero-policy.png')).length).toBeGreaterThan(1000);
  });
});

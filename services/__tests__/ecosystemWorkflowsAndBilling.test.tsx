import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import fs from 'node:fs';
import path from 'node:path';
import {
  computeOrderBillingState,
} from '../billingCycle';
import SurveyScoreBreakdown from '../../components/shared/SurveyScoreBreakdown';
import type { SurveyScore } from '../surveyPhotoVerification';

const ROOT = path.resolve(__dirname, '../..');
const read = (rel: string) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

describe('Workstream A — B2B Calculator/Order removes 1-page PDF and keeps 3-page Executive PDF', () => {
  it('B2BUnitOrder and B2BQuotes no longer render B2BInvoiceButton (1-page PDF)', () => {
    const unitOrder = read('components/b2b/B2BUnitOrder.tsx');
    const quotes = read('components/b2b/B2BQuotes.tsx');
    expect(unitOrder).not.toContain('B2BInvoiceButton');
    expect(quotes).not.toContain('B2BInvoiceButton');
    expect(unitOrder).toContain('publishAndDownloadQuotation');
    expect(quotes).toContain('publishAndDownloadQuotation');
  });
});

describe('Workstream B — Insurer My Profile brief info & logo sync to Agent & B2B cards', () => {
  it('gateway exposes insurer_update_profile and insurer_logo_request_upload_url', () => {
    const gw = read('supabase/functions/data-gateway/actions/insurers.ts');
    expect(gw).toContain("case 'insurer_update_profile':");
    expect(gw).toContain("case 'insurer_logo_request_upload_url':");
    expect(gw).toContain('description, highlight_bullets, featured');
  });

  it('InsurerProfile wires updateInsurerProfile and uploadInsurerProfileLogo', () => {
    const profile = read('components/insurer/InsurerProfile.tsx');
    expect(profile).toContain('updateInsurerProfile');
    expect(profile).toContain('uploadInsurerProfileLogo');
    expect(profile).toContain('Pratinjau Kartu di Agent Apps & B2B Portal');
  });

  it('AgentQuoteBuilder and InsurerChoiceList display synced insurer description and highlight bullets', () => {
    const qb = read('components/agent/AgentQuoteBuilder.tsx');
    const choice = read('components/agent/purchase/InsurerChoiceList.tsx');
    expect(qb).toContain('insurer.description');
    expect(qb).toContain('insurer.highlight_bullets');
    expect(choice).toContain('p.insurer_description');
    expect(choice).toContain('p.insurer_highlight_bullets');
  });
});

describe('Workstream C — AI Photo Audit determinism and AI-generated image detection UI', () => {
  it('aiProvider supports deterministic seed and verify-survey-photos locks seed=42 with temperature=0', () => {
    const provider = read('supabase/functions/_shared/aiProvider.ts');
    // v2.66.0: the model call moved to vision.ts (shared with the promptfoo evals).
    const verify = read('supabase/functions/verify-survey-photos/vision.ts');
    expect(provider).toContain('seed?: number');
    expect(provider).toContain('body.seed = Math.trunc(params.seed)');
    expect(verify).toContain('temperature: 0');
    expect(verify).toContain('seed: 42');
  });

  it('SurveyScoreBreakdown shows the no-AI-indication banner (never a verified claim) when no AI flags exist', () => {
    const cleanScore: SurveyScore = {
      status: 'LOLOS',
      score: 96,
      threshold: 80,
      version: 'skor-foto-v1',
      summary: 'Foto survei memenuhi syarat.',
      deductions: [],
      unread_slots: [],
      missing_slots: [],
    };
    render(<SurveyScoreBreakdown score={cleanScore} />);
    // v2.35: tidak lagi mengklaim "terverifikasi"; hasil AI bisa keliru dan
    // catatan itu wajib tampil di setiap hasil.
    expect(screen.getByText(/Tidak ditemukan indikasi gambar AI/i)).toBeTruthy();
    expect(screen.queryByText(/Keaslian Foto Terverifikasi/i)).toBeNull();
    expect(screen.getByText(/SHA-256/i)).toBeTruthy();
    expect(screen.getByText(/bisa saja keliru/i)).toBeTruthy();
    expect(screen.getByText('Aturan penilaian')).toBeTruthy();
  });

  it('SurveyScoreBreakdown flags AI-generated images prominently when AI_IMAGE_CLEAR or AI_METADATA occurs', () => {
    const aiScore: SurveyScore = {
      status: 'DITOLAK',
      score: 0,
      threshold: 80,
      version: 'skor-foto-v1',
      summary: 'Terdeteksi gambar buatan AI.',
      deductions: [
        {
          code: 'AI_IMAGE_CLEAR',
          slot: 'front',
          label: 'Foto terindikasi buatan AI',
          detail: 'Artefak refleksi dan tekstur sintetis terdeteksi.',
          points: null,
          hard: true,
        },
      ],
      unread_slots: [],
      missing_slots: [],
    };
    render(<SurveyScoreBreakdown score={aiScore} />);
    expect(screen.getByText(/Terdeteksi Indikasi Gambar Buatan AI/i)).toBeTruthy();
    expect(screen.getByText('AI-Generated')).toBeTruthy();
  });
});

describe('Workstream D — Insurer Portal High-Res Downloads, SPPA Summary, and Post-Approval Reminder', () => {
  it('InsurerOrders includes SPPA summary, post-approval reminder, high-res downloads, and SurveyScoreBreakdown', () => {
    const orders = read('components/insurer/InsurerOrders.tsx');
    expect(orders).toContain('Ringkasan SPPA & Detail Polis');
    expect(orders).toContain('Pengingat Pasca-Persetujuan');
    expect(orders).toContain('Unduh Resolusi Penuh');
    expect(orders).toContain('Unduh HD');
    expect(orders).toContain('SurveyScoreBreakdown');
  });
});

describe('Workstream E — 30-Day Agent Outstanding Billing Cycle', () => {
  it('tidak menebak jatuh tempo bila server belum mengisi payment_due_at', () => {
    const state = computeOrderBillingState(
      { created_at: '2026-01-01T00:00:00.000Z', status: 'ISSUED', payment_status: 'UNPAID', total_premium: 1 },
      null,
      Date.parse('2026-12-01T00:00:00.000Z'),
    );
    expect(state).toMatchObject({ dueAt: null, isOverdue: false, label: 'Belum dibayar' });
  });

  it('marks unpaid ISSUED order within 7 days as DUE_SOON and payable', () => {
    const nowMs = Date.parse('2026-11-26T00:00:00.000Z');
    const state = computeOrderBillingState(
      {
        created_at: '2026-11-01T00:00:00.000Z',
        payment_due_at: '2026-12-01T00:00:00.000Z',
        status: 'ISSUED',
        payment_status: 'UNPAID',
        net_premium: 4_500_000,
      },
      null,
      nowMs,
    );
    expect(state.status).toBe('DUE_SOON');
    expect(state.isPayable).toBe(true);
    expect(state.isOverdue).toBe(false);
    expect(state.daysRemaining).toBe(5);
    expect(state.amountDue).toBe(4_500_000);
  });

  it('marks unpaid ISSUED order past 30 days as OVERDUE with exact daysOverdue', () => {
    const nowMs = Date.parse('2026-12-06T00:00:00.000Z');
    const state = computeOrderBillingState(
      {
        created_at: '2026-11-01T00:00:00.000Z',
        payment_due_at: '2026-12-01T00:00:00.000Z',
        status: 'ISSUED',
        payment_status: 'UNPAID',
        total_premium: 3_200_000,
      },
      null,
      nowMs,
    );
    expect(state.status).toBe('OVERDUE');
    expect(state.isOverdue).toBe(true);
    expect(state.daysOverdue).toBe(5);
    expect(state.isPayable).toBe(true);
    expect(state.amountDue).toBe(3_200_000);
  });

  it('marks settled payment as PAID with zero amountDue and CANCELLED as non-payable', () => {
    const paidState = computeOrderBillingState(
      { created_at: '2026-11-01T00:00:00.000Z', status: 'ISSUED', total_premium: 2_000_000 },
      { status: 'PAID', paid_at: '2026-11-10T00:00:00.000Z' },
    );
    expect(paidState.isPaid).toBe(true);
    expect(paidState.isPayable).toBe(false);
    expect(paidState.amountDue).toBe(0);

    const cancelledState = computeOrderBillingState(
      { created_at: '2026-11-01T00:00:00.000Z', status: 'CANCELLED', total_premium: 2_000_000 },
      null,
    );
    expect(cancelledState.isPayable).toBe(false);
    expect(cancelledState.amountDue).toBe(0);
  });
});

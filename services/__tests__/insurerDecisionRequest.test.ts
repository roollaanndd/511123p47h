// Keputusan asuransi yang dikirim ke gateway: permintaan berjenis ikut terkirim
// dari portal dan dari tautan review, dan hanya bila memang diisi.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../db', () => ({ supabase: {} }));

import { submitInsurerDecisionAuthed, submitInsurerReviewDecision } from '../insurerService';

const calls: Array<{ action: string; params: Record<string, unknown> }> = [];
let jawab: { status: number; body: unknown };

beforeEach(() => {
  calls.length = 0;
  jawab = { status: 200, body: { data: { success: true } } };
  vi.stubGlobal('fetch', vi.fn(async (_url: string, init: RequestInit) => {
    calls.push(JSON.parse(String(init.body)));
    return new Response(JSON.stringify(jawab.body), { status: jawab.status });
  }));
});
afterEach(() => { vi.unstubAllGlobals(); });

const permintaan = { kind: 'RETAKE_PHOTO' as const, slots: ['front'] };

describe('kiriman keputusan asuransi', () => {
  it('portal: permintaan ikut hanya bila diisi', async () => {
    await submitInsurerDecisionAuthed('tok', 'o1', 'REQUEST_INFO', 'Pelat buram', permintaan);
    await submitInsurerDecisionAuthed('tok', 'o1', 'DECLINED', 'Umur kendaraan');
    expect(calls).toEqual([
      { action: 'insurer_submit_decision_authed', params: { token: 'tok', order_id: 'o1', action: 'REQUEST_INFO', notes: 'Pelat buram', request: permintaan } },
      { action: 'insurer_submit_decision_authed', params: { token: 'tok', order_id: 'o1', action: 'DECLINED', notes: 'Umur kendaraan' } },
    ]);
  });

  it('tautan review: bentuknya sama, dan alasan server diteruskan ke layar', async () => {
    await submitInsurerReviewDecision('rev', 'REQUEST_INFO', 'Pelat buram', permintaan);
    expect(calls[0]).toEqual({ action: 'submit_insurer_decision', params: { token: 'rev', action: 'REQUEST_INFO', notes: 'Pelat buram', request: permintaan } });
    jawab = { status: 400, body: { error: 'Tulis alasan penolakannya, minimal 5 huruf.', code: 'REASON_REQUIRED' } };
    await expect(submitInsurerReviewDecision('rev', 'DECLINED', 'a')).rejects.toThrow('Tulis alasan penolakannya');
  });
});

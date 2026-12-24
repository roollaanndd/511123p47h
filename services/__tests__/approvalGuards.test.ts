// v2.63.0 — foto survei DITOLAK mengunci Setujui; selisih pembayaran disebut.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  photoApprovalGuard, overrideNote, paymentDifference, PHOTO_OVERRIDE_PREFIX,
} from '../approvalGuards';
import {
  photoRejected, hasPhotoOverride, PHOTO_OVERRIDE_PREFIX as SERVER_PREFIX,
} from '../../supabase/functions/_shared/photoGuard';

const pv = (status: string, score = 72) => ({
  photo_verification: { status, score, deductions: [], checked_at: '2026-12-24T00:00:00Z', photos: [] },
});

describe('kunci foto survei (v2.63.0)', () => {
  it('mobil dengan foto DITOLAK mengunci Setujui, LOLOS tidak', () => {
    expect(photoApprovalGuard({ vehicle_type: 'CAR', vehicle_details: pv('DITOLAK') }).blocked).toBe(true);
    expect(photoApprovalGuard({ vehicle_type: 'CAR', vehicle_details: pv('LOLOS', 88) }).blocked).toBe(false);
    expect(photoApprovalGuard({ vehicle_type: 'CAR', vehicle_details: {} }).blocked).toBe(false);
  });

  it('motor tidak memakai foto survei, jadi tidak dikunci', () => {
    expect(photoApprovalGuard({ vehicle_type: 'MOTORCYCLE', vehicle_details: pv('DITOLAK') }).blocked).toBe(false);
    expect(photoRejected({ vehicle_type: 'MOTORCYCLE', vehicle_details: pv('DITOLAK') })).toBe(false);
  });

  it('klien dan server memakai awalan alasan yang sama', () => {
    expect(PHOTO_OVERRIDE_PREFIX).toBe(SERVER_PREFIX);
    expect(photoRejected({ vehicle_type: 'CAR', vehicle_details: pv('DITOLAK') })).toBe(true);
  });

  it('server menerima persetujuan hanya dengan awalan dan alasan minimal 10 huruf', () => {
    expect(hasPhotoOverride(overrideNote('Foto sudah dicek ulang lewat video call'))).toBe(true);
    expect(hasPhotoOverride(overrideNote('ok'))).toBe(false);
    expect(hasPhotoOverride('Foto sudah dicek ulang lewat video call')).toBe(false);
    expect(overrideNote(overrideNote('alasan cukup panjang'))).toBe(overrideNote('alasan cukup panjang'));
  });

  it('admin_update_order menolak APPROVED tanpa alasan, dan AI tidak bisa menyetujuinya', () => {
    const src = readFileSync('supabase/functions/data-gateway/actions/orders.ts', 'utf8');
    expect(src).toMatch(/s === 'APPROVED' && photoRejected\(current as any\) && !hasPhotoOverride\(params\.reviewer_notes\)/);
    const ai = readFileSync('components/admin/AIAdminView.tsx', 'utf8');
    expect(ai).toMatch(/photoApprovalGuard\(order as any\)\.blocked\) return false/);
  });
});

describe('selisih pembayaran (v2.63.0)', () => {
  it('menyebut kurang bayar dan lebih bayar dalam rupiah', () => {
    expect(paymentDifference({ paid_amount: 4_300_000 }, 4_368_000)).toBe(-68_000);
    expect(paymentDifference({ paid_amount: 4_400_000 }, 4_368_000)).toBe(32_000);
  });

  it('tidak ada selisih atau data belum lengkap → null', () => {
    expect(paymentDifference({ paid_amount: 4_368_000 }, 4_368_000)).toBeNull();
    expect(paymentDifference({ paid_amount: 4_368_000.4 }, 4_368_000)).toBeNull();
    expect(paymentDifference({ amount: 4_368_000 }, 4_368_000)).toBeNull();
    expect(paymentDifference(null, 4_368_000)).toBeNull();
    expect(paymentDifference({ paid_amount: 100 }, 0)).toBeNull();
  });
});

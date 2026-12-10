import { describe, expect, it } from 'vitest';
import { statusLabel } from '../../components/admin/workspaces/shared/WorkspaceUI';

describe('statusLabel (admin workspace status pills)', () => {
  it('uses the shared statusMeta label for known order/claim statuses', () => {
    expect(statusLabel('SUBMITTED')).toBe('Diajukan');
  });
  it('translates common withdrawal / B2B statuses that statusMeta does not cover', () => {
    expect(statusLabel('PENDING')).toBe('Menunggu');
    expect(statusLabel('IN_REVIEW')).toBe('Ditinjau');
    expect(statusLabel('new')).toBe('Baru');
  });
  it('turns any other raw code into sentence case instead of SHOUTING_SNAKE', () => {
    expect(statusLabel('WAITING_ON_BANK')).toBe('Waiting on bank');
  });
  it('renders a dash for empty status', () => {
    expect(statusLabel(null)).toBe('—');
    expect(statusLabel('')).toBe('—');
  });
});

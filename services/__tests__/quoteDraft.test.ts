// Draf penawaran di HP mitra (v2.80.0).
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { clearAllQuoteDrafts, loadQuoteDraft, QUOTE_DRAFT_DAYS, saveQuoteDraft } from '../quoteDraft';

const store = new Map<string, string>();
const storage = {
  get length() { return store.size; },
  key: (i: number) => [...store.keys()][i] ?? null,
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => { store.set(k, String(v)); },
  removeItem: (k: string) => { store.delete(k); },
};

const DAY = 24 * 60 * 60 * 1000;
const T0 = Date.parse('2026-12-20T03:00:00Z');

describe('quoteDraft', () => {
  beforeEach(() => {
    store.clear();
    vi.stubGlobal('localStorage', storage);
  });

  it('survives closing the app and comes back for the same partner only', () => {
    saveQuoteDraft('agen-1', { step: 'client', product: 'CAR', carInputs: { brand: 'Toyota', year: 2019 } }, T0);
    expect(loadQuoteDraft('agen-1', T0 + 3 * DAY)).toMatchObject({ product: 'CAR', step: 'client', carInputs: { year: 2019 } });
    expect(loadQuoteDraft('agen-2', T0)).toBeNull();
    expect(loadQuoteDraft('', T0)).toBeNull();
  });

  it('never writes a client name or phone number to the phone', () => {
    saveQuoteDraft('agen-1', { product: 'CAR', selectedClientId: 'klien-9', customerName: 'Budi', customerPhone: '0812' } as never, T0);
    const raw = store.get('surepath:agent-quote-draft:agen-1') ?? '';
    expect(raw).toContain('klien-9');
    expect(raw).not.toContain('Budi');
    expect(raw).not.toContain('0812');
  });

  it('expires after a week and removes itself', () => {
    saveQuoteDraft('agen-1', { product: 'CAR' }, T0);
    expect(loadQuoteDraft('agen-1', T0 + QUOTE_DRAFT_DAYS * DAY - 1)).not.toBeNull();
    expect(loadQuoteDraft('agen-1', T0 + QUOTE_DRAFT_DAYS * DAY)).toBeNull();
    expect(store.size).toBe(0);
  });

  it('ignores a damaged draft', () => {
    store.set('surepath:agent-quote-draft:agen-1', '{rusak');
    expect(loadQuoteDraft('agen-1', T0)).toBeNull();
    store.set('surepath:agent-quote-draft:agen-1', JSON.stringify({ version: 1, agentId: 'agen-1', product: 'CAR' }));
    expect(loadQuoteDraft('agen-1', T0)).toBeNull();
  });

  it('signing out clears every draft and nothing else', () => {
    saveQuoteDraft('agen-1', { product: 'CAR' }, T0);
    saveQuoteDraft('agen-2', { product: 'MOTORCYCLE' }, T0);
    store.set('surepath:lain', 'tetap');
    clearAllQuoteDrafts();
    expect([...store.keys()]).toEqual(['surepath:lain']);
  });

  it('keeps quoting when the phone refuses to store anything', () => {
    vi.stubGlobal('localStorage', { ...storage, setItem: () => { throw new Error('QuotaExceededError'); } });
    expect(saveQuoteDraft('agen-1', { product: 'CAR' }, T0)).toBeNull();
  });
});

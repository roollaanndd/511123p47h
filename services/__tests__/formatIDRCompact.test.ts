import { describe, it, expect } from 'vitest';
import { formatIDRCompact } from '../../src/i18n';
import { Language } from '../../types';

describe('formatIDRCompact', () => {
  it('never renders NaN for missing stats', () => {
    for (const v of [undefined, null, NaN, 'abc', Infinity] as unknown as number[]) {
      expect(formatIDRCompact(v)).not.toMatch(/NaN|Infinity/);
    }
  });
  it('keeps normal compact formatting', () => {
    expect(formatIDRCompact(2_000_000)).toBe('Rp 2 jt');
    expect(formatIDRCompact(1_500_000_000, Language.EN)).toBe('Rp 1.5 B');
    expect(formatIDRCompact(-2_500_000)).toBe('-Rp 2,5 jt');
  });
});

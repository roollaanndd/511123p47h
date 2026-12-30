// Ringkasan harian lewat WhatsApp hanya dikirim bila pengirimnya tersambung.
import { describe, expect, it, vi } from 'vitest';
import { whatsappReady } from '../../supabase/functions/_shared/waReady';

const db = (data: unknown) => ({ rpc: vi.fn(async () => ({ data })) });

describe('whatsappReady', () => {
  it('belum ada pengirim', async () => { expect(await whatsappReady(db(null), (k) => ({} as Record<string, string>)[k])).toBe(false); });
  it('alamat wacrm tanpa kuncinya belum cukup', async () => { expect(await whatsappReady(db(null), (k) => ({ WACRM_BASE_URL: 'https://wa.contoh.id' } as Record<string, string>)[k])).toBe(false); });
  it('wacrm lengkap, atau Fonnte di pengaturan maupun di Vault', async () => {
    expect(await whatsappReady(db(null), (k) => ({ WACRM_BASE_URL: 'https://wa.contoh.id', WACRM_API_KEY: 'x' } as Record<string, string>)[k])).toBe(true);
    expect(await whatsappReady(db(null), (k) => ({ FONNTE_TOKEN: 'x' } as Record<string, string>)[k])).toBe(true);
    expect(await whatsappReady(db('x'), (k) => ({} as Record<string, string>)[k])).toBe(true);
  });
  it('database tidak terjangkau dianggap belum tersambung', async () => { expect(await whatsappReady({ rpc: () => { throw new Error('x'); } }, (k) => ({} as Record<string, string>)[k])).toBe(false); });
});

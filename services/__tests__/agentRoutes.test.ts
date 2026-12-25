import { describe, expect, it } from 'vitest';
import {
  AGENT_SCREEN_SLUGS,
  agentHashForScreen,
  agentScreenFromHash,
  isForeignHash,
} from '../../components/agent/agentRoutes';

// v2.30.2 — Apps Mitra: setiap layar punya alamat (/agapps#<layar>), jadi
// tombol kembali browser dan Android berpindah layar, bukan menutup aplikasi.
describe('alamat layar Apps Mitra', () => {
  it('setiap layar bolak-balik ke hash-nya sendiri', () => {
    const screens = Object.keys(AGENT_SCREEN_SLUGS);
    const hashes = screens.map(agentHashForScreen);
    expect(new Set(hashes).size).toBe(hashes.length);
    for (const s of screens) expect(agentScreenFromHash(agentHashForScreen(s))).toBe(s);
  });

  it('Beranda tanpa hash, layar lain memakai slug bahasa Indonesia', () => {
    expect(agentHashForScreen('home')).toBe('');
    expect(agentHashForScreen('clients')).toBe('#klien');
    expect(agentHashForScreen('wallet')).toBe('#tarik-dana');
    expect(agentScreenFromHash('')).toBe('home');
    expect(agentScreenFromHash('#')).toBe('home');
    expect(agentScreenFromHash('#KOMISI')).toBe('commission');
  });

  it('slug hanya huruf kecil dan tanda hubung', () => {
    for (const slug of Object.values(AGENT_SCREEN_SLUGS)) {
      expect(slug).toMatch(/^([a-z]+(-[a-z]+)*)?$/);
    }
  });

  it('hash login dan pemulihan Supabase tidak dibaca sebagai layar', () => {
    const recovery = '#access_token=abc&refresh_token=def&type=recovery';
    expect(agentScreenFromHash(recovery)).toBeNull();
    expect(isForeignHash(recovery)).toBe(true);
    expect(isForeignHash('#tidak-ada')).toBe(true);
    expect(isForeignHash('#klien')).toBe(false);
    expect(isForeignHash('')).toBe(false);
  });

  it('tautan giliran game membuka layar gamenya, juga saat isinya rusak', () => {
    expect(agentScreenFromHash('#main-c-k3j9x2ab-1a-zz')).toBe('game-catur');
    expect(isForeignHash('#main-c-potong')).toBe(false);
    expect(agentScreenFromHash('#main-x-k3j9x2ab')).toBeNull();
  });

  it('layar tak dikenal tidak punya hash', () => {
    expect(agentHashForScreen('tidak-ada')).toBe('');
  });
});

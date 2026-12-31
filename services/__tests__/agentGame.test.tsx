// @vitest-environment jsdom
// Pintu ke game di Agent App: ikon di Beranda, kartu di Order terkirim, dan
// alamat lama. Aturan dan layar tiap game: agentGameRingan.test.tsx (Kuis
// Puncak, Cari Beda, Tebak Kata, Tumpuk Balok), agentGameBoard.test.tsx (Catur),
// dan agentGameJadul.test.tsx (Tegel Jadul, Ular Kebun, Congklak, level dan lencana).
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import '@testing-library/jest-dom/vitest';
import { Language } from '../../types';
import { agentScreenFromHash, isForeignHash } from '../../components/agent/agentRoutes';
import { AGENT_GAMES, gamesArt, gamesLine } from '../../components/agent/game/registry';
import WaitCard from '../../components/agent/game/WaitCard';

const root = join(__dirname, '..', '..');
const read = (rel: string) => readFileSync(join(root, rel), 'utf8');

afterEach(cleanup);

describe('Pintu ke game', () => {
  it('satu kartu yang bisa menampung game berikutnya tanpa diubah', () => {
    const onOpen = vi.fn();
    render(<WaitCard lang={Language.ID} onOpen={onOpen} />);
    fireEvent.click(screen.getByRole('button', { name: /Sambil menunggu/ }));
    expect(onOpen).toHaveBeenCalledTimes(1);

    expect(gamesLine(AGENT_GAMES.slice(0, 1))).toBe(AGENT_GAMES[0].hook.id);
    expect(gamesLine(AGENT_GAMES.slice(0, 2))).toBe('Kuis Puncak dan Cari Beda');
    expect(gamesLine(AGENT_GAMES)).toBe('Kuis Puncak, Cari Beda, dan 6 game lain');
    expect(gamesArt(AGENT_GAMES)).toHaveLength(3);
  });

  it('satu ikon Game di menu Beranda dan kartu di Order terkirim, tidak di nav bar bawah', () => {
    const home = read('components/agent/AgentHome.tsx');
    const menuCepat = home.slice(home.indexOf('const features:'), home.indexOf('];', home.indexOf('const features:')));
    expect(menuCepat.match(/\{ id: 'game'/g)).toHaveLength(1);
    expect(menuCepat.match(/\{ id: '/g)).toHaveLength(8);
    expect(menuCepat).toContain("{ id: 'clients',      label");
    expect(home).not.toContain('WaitCard');
    expect(read('components/agent/VehicleUnderwritingWizard.tsx').match(/<WaitCard /g)).toHaveLength(1);
    const portal = read('components/agent/AgentPortal.tsx');
    expect(portal.slice(portal.indexOf('const TABS'), portal.indexOf('];', portal.indexOf('const TABS')))).not.toMatch(/game/);
  });

  it('Tameng Jalan sudah diganti: tidak di daftar, dan alamat lamanya membuka daftar game', () => {
    expect(AGENT_GAMES.map(g => g.id)).toEqual(['kuis', 'beda', 'kata', 'tumpuk', 'catur', 'tegel', 'ular', 'congklak']);
    expect(agentScreenFromHash('#game-tameng')).toBe('game');
    expect(agentScreenFromHash('#game')).toBe('game');
    expect(isForeignHash('#game-tameng')).toBe(false);
    expect(readdirSync(join(root, 'public/art/game')).filter(f => /^(bahaya-|tameng|sampul-tameng|mobil-putih|latar-jalan)/.test(f))).toEqual([]);
  });

  it('gayanya tidak mengunduh dari luar', () => {
    for (const file of ['agent-game', 'agent-game-board', 'agent-game-ringan', 'agent-game-naik', 'agent-game-lawan', 'agent-game-jadul']) expect(read(`src/styles/${file}.css`), file).not.toMatch(/url\(['"]?https?:/);
  });
});

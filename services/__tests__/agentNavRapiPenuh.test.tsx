// v2.47.0 "Rapi penuh": navigasi atas Apps Mitra tanpa rel sepuluh tujuan.
// Layar dalam mendapat tombol kembali/tutup, layar sekelompok dengan tab dock
// mendapat pilihan bagian, dan alur buat penawaran tanpa dock.
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { readFileSync } from 'fs';
import { join } from 'path';
import { AgTopBar, AgSegments } from '../../components/agent/ui/shell';

const read = (p: string) => readFileSync(join(__dirname, '../..', p), 'utf8');

const base = {
  eyebrow: 'SurePath Mitra', title: 'Klaim', initial: 'R', unreadCount: 0,
  onBellClick: vi.fn(), onAvatarClick: vi.fn(),
  labels: { notifications: 'Notifikasi', profile: 'Menu akun' },
};

describe('AgSegments', () => {
  const items = [
    { id: 'policy', label: 'Polis' },
    { id: 'claims', label: 'Klaim' },
    { id: 'renewals', label: 'Perpanjangan' },
    { id: 'endorsements', label: 'Endorsemen' },
  ];

  it('marks only the active section and moves to another on tap', () => {
    const onSelect = vi.fn();
    render(<AgSegments label="Bagian Polis" items={items} activeId="claims" onSelect={onSelect} />);
    const nav = screen.getByRole('navigation', { name: 'Bagian Polis' });
    const current = nav.querySelectorAll('[aria-current="page"]');
    expect(current).toHaveLength(1);
    expect(current[0].textContent).toBe('Klaim');
    fireEvent.click(screen.getByRole('button', { name: 'Perpanjangan' }));
    expect(onSelect).toHaveBeenCalledWith('renewals');
  });

  it('does nothing when the active section is tapped again', () => {
    const onSelect = vi.fn();
    render(<AgSegments label="Bagian Polis" items={items} activeId="claims" onSelect={onSelect} />);
    fireEvent.click(screen.getByRole('button', { name: 'Klaim' }));
    expect(onSelect).not.toHaveBeenCalled();
  });
});

describe('AgTopBar leading button and sections', () => {
  it('shows the avatar by default and no navigation row', () => {
    render(<AgTopBar {...base} />);
    expect(screen.getByRole('button', { name: 'Menu akun' })).toBeTruthy();
    expect(screen.queryByRole('navigation')).toBeNull();
  });

  it('replaces the avatar with a back button on inner screens', () => {
    const onPress = vi.fn();
    render(<AgTopBar {...base} leading={{ kind: 'back', label: 'Kembali', onPress }} />);
    expect(screen.queryByRole('button', { name: 'Menu akun' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Kembali' }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('uses a close button for the focused quote flow', () => {
    const onPress = vi.fn();
    const { container } = render(<AgTopBar {...base} leading={{ kind: 'close', label: 'Tutup', onPress }} />);
    expect(container.querySelector('[data-leading="close"]')).not.toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Tutup' }));
    expect(onPress).toHaveBeenCalled();
  });

  it('renders the section row under the title when given', () => {
    render(
      <AgTopBar
        {...base}
        segments={{ label: 'Bagian Dompet', items: [{ id: 'commission', label: 'Komisi' }, { id: 'wallet', label: 'Tarik dana' }], activeId: 'wallet', onSelect: vi.fn() }}
      />,
    );
    const nav = screen.getByRole('navigation', { name: 'Bagian Dompet' });
    expect(nav.querySelector('[aria-current="page"]')?.textContent).toBe('Tarik dana');
  });
});

describe('AgentPortal wiring', () => {
  const portal = read('components/agent/AgentPortal.tsx');

  it('groups claims, renewals and endorsements under Polis, and withdraw and ranking under Dompet', () => {
    expect(portal).toMatch(/policy: \['policy', 'claims', 'renewals', 'endorsements'\]/);
    expect(portal).toMatch(/commission: \['commission', 'wallet', 'leaderboard'\]/);
    expect(portal).toMatch(/claims: 'policy'/);
    expect(portal).toMatch(/leaderboard: 'commission'/);
    expect(portal).toMatch(/network: 'profile'/);
  });

  it('hides the dock in the focused quote flow and keeps Beranda header offset', () => {
    expect(portal).toContain("new Set(['quotes', 'quick'])");
    expect(portal).toContain('{!focusMode && (');
    expect(portal).toContain("activeTab === 'home' || topSegments ? '6.35rem' : '4rem'");
    // Seni kepala Beranda bergantung pada offset ini.
    expect(read('src/styles/agent-dna.css')).toContain('-6.35rem');
  });

  it('leaves the old feature rail out of the styles', () => {
    for (const f of ['src/styles/agent-glass.css', 'src/styles/agent-light.css', 'src/styles/agent-terrace.css']) {
      expect(read(f)).not.toContain('.ag-menu');
    }
  });
});

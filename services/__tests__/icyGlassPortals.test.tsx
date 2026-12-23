// Kaca Es (v2.57.0): stepper, skeleton, ikon Kristal, dan cakupan gaya.
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import fs from 'node:fs';
import path from 'node:path';
import { GlassStepper } from '../../components/shared/glass/GlassStepper';
import { GlassSkeletonList, GlassSkeletonDashboard } from '../../components/shared/glass/GlassSkeleton';
import { GLASS_ICONS } from '../../components/shared/glass/GlassIcons';

const root = path.resolve(__dirname, '../..');
const read = (p: string) => fs.readFileSync(path.join(root, p), 'utf8');

afterEach(() => cleanup());

describe('GlassStepper', () => {
  it('menandai langkah selesai, aktif, dan berikutnya', () => {
    render(<GlassStepper steps={['Unit', 'Paket', 'Nasabah', 'Lampiran']} current={2} />);
    const items = screen.getAllByRole('listitem');
    expect(items.map((li) => li.getAttribute('data-state'))).toEqual(['done', 'done', 'current', 'upcoming']);
    expect(items[2].getAttribute('aria-current')).toBe('step');
    expect(screen.getByLabelText('Langkah 3 dari 4: Nasabah, sedang berjalan')).toBeTruthy();
  });

  it('hanya langkah selesai yang bisa dipilih untuk kembali', () => {
    const onSelect = vi.fn();
    render(<GlassStepper steps={['A', 'B', 'C']} current={1} onStepSelect={onSelect} />);
    fireEvent.click(screen.getByLabelText('Langkah 1 dari 3: A, selesai'));
    fireEvent.click(screen.getByLabelText('Langkah 3 dari 3: C, belum'));
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(onSelect).toHaveBeenCalledWith(0);
  });

  it('current ≥ jumlah langkah = semua selesai; blockedIndex = berhenti', () => {
    const { rerender } = render(<GlassStepper steps={['A', 'B']} current={2} />);
    expect(screen.getAllByRole('listitem').every((li) => li.getAttribute('data-state') === 'done')).toBe(true);
    rerender(<GlassStepper steps={['A', 'B', 'C']} current={1} blockedIndex={1} />);
    expect(screen.getAllByRole('listitem')[1].getAttribute('data-state')).toBe('blocked');
  });
});

describe('GlassSkeleton', () => {
  it('satu wilayah status per preset, bentuknya disembunyikan dari pembaca layar', () => {
    render(<GlassSkeletonList rows={3} label="Memuat daftar polis…" />);
    const status = screen.getAllByRole('status');
    expect(status).toHaveLength(1);
    expect(status[0].getAttribute('aria-busy')).toBe('true');
    expect(screen.getByText('Memuat daftar polis…')).toBeTruthy();
    cleanup();
    render(<GlassSkeletonDashboard />);
    expect(screen.getAllByRole('status')).toHaveLength(1);
  });
});

describe('Ikon Kristal', () => {
  it('setiap ikon dekoratif secara bawaan dan berlabel bila diberi title', () => {
    for (const [name, Icon] of Object.entries(GLASS_ICONS)) {
      const { container, unmount } = render(<Icon size={20} />);
      const svg = container.querySelector('svg')!;
      expect(svg.getAttribute('aria-hidden'), name).toBe('true');
      expect(svg.getAttribute('viewBox')).toBe('0 0 24 24');
      unmount();
    }
    render(<GLASS_ICONS.policy title="Polis" />);
    expect(screen.getByRole('img', { name: 'Polis' })).toBeTruthy();
  });
});

describe('cakupan kaca es', () => {
  const css = read('src/styles/sp-icy-glass.css');

  it('tanpa biru dan menghormati reduced-motion serta reduced-transparency', () => {
    expect(css).not.toMatch(/#(?:3b82f6|2563eb|0ea5e9|06b6d4|6366f1)\b/i);
    expect(css).toContain('prefers-reduced-motion: reduce');
    expect(css).toContain('prefers-reduced-transparency: reduce');
  });

  it('animasi transisi tidak memakai filter (filter memutus backdrop-filter)', () => {
    const pageIn = css.slice(css.indexOf('@keyframes icy-page-in'), css.indexOf('.icy-page-in'));
    expect(pageIn).not.toContain('filter');
    expect(read('components/shared/StepFlowShell.tsx')).not.toMatch(/filter: 'blur/);
  });

  it('dipasang di Portal B2B dan Portal Asuransi saja', () => {
    expect(read('components/b2b/B2BPortal.tsx')).toContain('sp-b2b-root sp-icy-glass');
    expect(read('components/insurer/InsurerPortal.tsx')).toContain('sp-insurer-premium sp-icy-glass');
    for (const other of ['components/agent/AgentPortal.tsx', 'components/customer/CustomerPortal.tsx', 'components/operator/OperatorPortal.tsx', 'components/admin/AdminPortal.tsx']) {
      if (fs.existsSync(path.join(root, other))) expect(read(other)).not.toContain('sp-icy-glass');
    }
  });

  it('wizard order unit B2B memakai stepper kaca, Agent app tidak', () => {
    expect(read('components/b2b/B2BUnitOrder.tsx')).toContain('appearance="glass"');
    for (const f of ['components/agent/AgentQuoteBuilder.tsx', 'components/agent/VehicleUnderwritingWizard.tsx']) {
      expect(read(f)).not.toContain('appearance="glass"');
    }
  });
});

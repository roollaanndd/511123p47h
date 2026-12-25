import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import { AgAmount } from '../../components/agent/ui/kit';

const read = (rel: string) => readFileSync(resolve(process.cwd(), rel), 'utf8');

describe('SurePath §16 Standing UI, Motion, Typography & Dark Mode Guidelines', () => {
  it('documents all 4 standing rule sets in docs/DESIGN_SYSTEM.md and AGENTS.md', () => {
    const ds = read('docs/DESIGN_SYSTEM.md');
    expect(ds).toContain('## 16. Standar Craft UI, Motion, Tipografi & Dark Mode');
    expect(ds).toContain('### 16.1 Lima Aturan UI Craft');
    expect(ds).toContain('### 16.2 Lima Aturan Motion');
    expect(ds).toContain('### 16.3 Lima Aturan Tipografi');
    expect(ds).toContain('### 16.4 Lima Aturan Dark Mode');
    expect(ds).toContain('### 16.5 Lima Aturan Spasi (Spacing)');
    expect(ds).toContain('### 16.6 Tata Letak Responsif (Mobile, Tablet, Web)');
    expect(ds).toContain('14, 16, 20, 28');
    expect(ds).toContain('8, 16, 24');

    const agents = read('AGENTS.md');
    expect(agents).toContain('§16');
    expect(agents).toContain('14/16/20/28');
    expect(agents).toContain('8/16/24');
  });

  it('enforces ease-out motion, 32ms stagger, spring press, and 4-step typography in agent-glass.css & agent-terrace.css', () => {
    const glass = read('src/styles/agent-glass.css');
    expect(glass).toContain('font-size: 28px;');
    expect(glass).toContain('font-size: 20px;');
    expect(glass).toContain('font-size: 16px;');
    expect(glass).toContain('font-size: 14px; font-weight: 400; line-height: 1.5;');
    expect(glass).toContain('cubic-bezier(0.22, 1, 0.36, 1)');
    expect(glass).toContain('animation-delay: 32ms;');
    expect(glass).toContain('transform: scale(0.97);');
    expect(glass).not.toContain('animation: ag-shimmer 1.4s linear');

    const terrace = read('src/styles/agent-terrace.css');
    expect(terrace).toContain('--spc-canvas: #121315;');
    expect(terrace).toContain('--spc-glass-strong: #212428;');
    expect(terrace).toContain('--spc-text: #F0F2F4;');
    expect(terrace).not.toContain('#0F4724');
  });

  it('uses the SurePath workspace treatment for B2B and licensed editorial heroes where designed', () => {
    // Beranda Mitra, B2B dan Asuransi memakai bukit SurePath; menu lainnya
    // memakai kepala halaman tanpa foto.
    expect(read('components/agent/AgentHome.tsx')).toContain('<BukitHero');
    const b2bDashboard = read('components/b2b/B2BDashboard.tsx');
    expect(b2bDashboard).toContain('idJudul="b2b-dash-title"');
    expect(b2bDashboard).toContain('<Meja');
    expect(b2bDashboard).not.toContain('/art/heroes/b2b-hero.webp');
    expect(read('components/insurer/InsurerPayments.tsx')).toContain('<Halaman');
    expect(read('components/insurer/InsurerPayments.tsx')).not.toContain('/art/heroes/');
    expect(read('public/art/LICENSE.md')).toContain('heroes/{agent,b2b,insurer}-hero.webp');
    expect(read('src/styles/b2b-craft.css')).toContain('--b2b-canvas: #FFFFFF;');
  });

  it('animates B2B page changes accessibly and keeps loading skeletons', () => {
    const shell = read('components/b2b/dashboard/ui.tsx');
    const portal = read('components/b2b/B2BPortal.tsx');
    expect(portal).toContain('<PageTransition pageKey={activeId}>');
    expect(portal).toContain('transition={reduce ? { duration: 0.01 } : { duration: 0.26, ease: [0.2, 0.8, 0.2, 1] }}');
    expect(shell).toContain('@media (prefers-reduced-motion: reduce)');
    expect(shell).toContain('export const B2BPageSkeleton');
    expect(shell).toContain('export const B2BTableSkeleton');
    expect(shell).toContain('b2b-skel');
  });

  it('opens Agent bottom dock sheet from contextual origin with staggered items', () => {
    const shell = read('components/agent/ui/shell.tsx');
    expect(shell).toContain("transformOrigin: 'bottom center'");
    expect(shell).toContain('ease: [0.22, 1, 0.36, 1]');
    expect(shell).toContain('Math.min(idx * 0.025, 0.2)');
  });

  it('AgAmount formats numbers with thousands separators, smaller currency prefix, and smaller two-decimal cents', () => {
    const { container } = render(<AgAmount value={1250000.5} size="xl" />);
    expect(container.querySelector('.ag-amount__cur')?.textContent).toBe('Rp');
    expect(screen.getByText('1.250.000')).toBeTruthy();
    expect(container.querySelector('.ag-amount__dec')?.textContent).toBe(',50');
  });
});

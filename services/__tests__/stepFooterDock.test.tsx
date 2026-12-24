// @vitest-environment jsdom
import React from 'react';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { House } from 'lucide-react';
import StepFlowShell from '../../components/shared/StepFlowShell';
import PortalTabBar from '../../components/shared/PortalTabBar';

afterEach(cleanup);

const Portal: React.FC<{ flow: boolean; hideFooter?: boolean }> = ({ flow, hideFooter }) => (
  <>
    {flow && (
      <StepFlowShell intentLabel="Order" title="Unit" onBack={() => {}} steps={['Unit', 'Kirim']} currentStep={0} onNext={() => {}} nextLabel="Lanjut" hideFooter={hideFooter}>
        isi
      </StepFlowShell>
    )}
    <PortalTabBar tabs={[{ id: 'home', label: 'Beranda', Icon: House }]} activeId="home" onSelect={() => {}} />
  </>
);
const dock = () => screen.queryByRole('navigation', { name: 'Navigasi utama' });

describe('kaki langkah dan dock tidak berebut dasar layar (C1)', () => {
  it('dock menyingkir selama kaki langkah tampil, lalu kembali', () => {
    const view = render(<Portal flow />);
    expect(screen.getByRole('button', { name: /Lanjut/ })).toBeTruthy();
    expect(dock()).toBeNull();
    view.rerender(<Portal flow hideFooter />);
    expect(dock()).toBeTruthy();
    view.rerender(<Portal flow />);
    expect(dock()).toBeNull();
    view.rerender(<Portal flow={false} />);
    expect(dock()).toBeTruthy();
  });

  it('animasi masuk layar tidak menahan transform, supaya position: fixed tetap menempel ke layar', () => {
    const css = (p: string) => readFileSync(resolve(__dirname, '../..', p), 'utf8');
    expect(css('src/styles/agent-glass.css')).not.toMatch(/\.ag-screen\s*\{[^}]*will-change/);
    expect(css('styles.css')).toMatch(/animation: sp-page-enter [^;]* backwards;/);
    expect(css('src/styles/portal-modernization.css')).toMatch(/animation: sp-screen-enter [^;]* backwards;/);
  });
});

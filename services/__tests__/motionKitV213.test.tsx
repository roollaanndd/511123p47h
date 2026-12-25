import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react';
import fs from 'node:fs';
import path from 'node:path';
import { HeartPop, HoldToFill, SlideToConfirm, GrowToScreen, Spinner, AnimatedCheck, useShake } from '../../components/ui/motion';

afterEach(cleanup);

describe('motion kit v2.13', () => {
  it('Spinner punya role status dan label', () => {
    render(<Spinner label="Memuat" />);
    expect(screen.getByLabelText('Memuat')).toBeTruthy();
  });

  it('AnimatedCheck merender svg', () => {
    const { container } = render(<AnimatedCheck />);
    expect(container.querySelector('svg')).toBeTruthy();
  });

  it('HeartPop mengganti aria-pressed dan memanggil onChange', () => {
    const onChange = vi.fn();
    render(<HeartPop onChange={onChange} label="Suka" />);
    const btn = screen.getByRole('button', { name: 'Suka' });
    expect(btn.getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(btn);
    expect(onChange).toHaveBeenCalledWith(true);
    expect(btn.getAttribute('aria-pressed')).toBe('true');
  });

  it('HoldToFill tidak selesai bila dilepas sebelum waktunya', () => {
    const onComplete = vi.fn();
    render(<HoldToFill label="Tahan" onComplete={onComplete} duration={900} />);
    const btn = screen.getByRole('button');
    fireEvent.pointerDown(btn);
    fireEvent.pointerUp(btn);
    expect(onComplete).not.toHaveBeenCalled();
  });

  it('HoldToFill nonaktif tidak bereaksi', () => {
    const onComplete = vi.fn();
    render(<HoldToFill label="Tahan" onComplete={onComplete} disabled />);
    const btn = screen.getByRole('button') as HTMLButtonElement;
    expect(btn.disabled).toBe(true);
  });

  it('SlideToConfirm bisa dikonfirmasi lewat keyboard', async () => {
    const onConfirm = vi.fn();
    render(<SlideToConfirm label="Geser" onConfirm={onConfirm} />);
    const knob = screen.getByRole('slider');
    await act(async () => { fireEvent.keyDown(knob, { key: 'Enter' }); });
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it('SlideToConfirm nonaktif tidak mengonfirmasi', async () => {
    const onConfirm = vi.fn();
    render(<SlideToConfirm label="Geser" onConfirm={onConfirm} disabled />);
    const knob = screen.getByRole('slider');
    await act(async () => { fireEvent.keyDown(knob, { key: 'Enter' }); });
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('GrowToScreen menampilkan konten saat open dan menutup dengan Esc', () => {
    const onClose = vi.fn();
    const { rerender } = render(<GrowToScreen open={false} onClose={onClose} title="Panduan">isi</GrowToScreen>);
    expect(screen.queryByText('isi')).toBeNull();
    rerender(<GrowToScreen open onClose={onClose} title="Panduan">isi</GrowToScreen>);
    expect(screen.getByText('isi')).toBeTruthy();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalled();
  });

  it('useShake menambah kelas sp-shake', () => {
    const Probe = () => { const s = useShake<HTMLDivElement>(); return <div ref={s.ref} data-testid="p" onClick={s.shake} />; };
    render(<Probe />);
    const el = screen.getByTestId('p');
    fireEvent.click(el);
    expect(el.classList.contains('sp-shake')).toBe(true);
  });
});

describe('wiring dan palet', () => {
  const read = (f: string) => fs.readFileSync(path.resolve(__dirname, '../..', f), 'utf8');
  it('keputusan insurer selalu lewat satu langkah memastikan, bukan sekali tekan', () => {
    // v2.87.0: menu Polis memakai panel berkas yang sama dengan Beranda.
    // Perilakunya diuji di mejaKerja.test.tsx.
    const s = read('components/insurer/meja/PanelAsuransi.tsx');
    expect(s).toContain("'Ya, setujui'");
    expect(s).toContain("'Ya, tolak order'");
  });
  it('login B2B tidak lagi memakai indigo', () => {
    expect(read('components/b2b/B2BLogin.tsx')).not.toMatch(/4338ca|67,\s?56,\s?202/);
  });
  it('hero art ada untuk tiga portal', () => {
    for (const n of ['agent', 'b2b', 'insurer']) {
      expect(fs.existsSync(path.resolve(__dirname, `../../public/art/${n}-hero.svg`))).toBe(true);
      expect(fs.existsSync(path.resolve(__dirname, `../../public/art/${n}-hero@2x.png`))).toBe(true);
    }
  });
  it('ilustrasi tidak memakai warna biru', () => {
    for (const n of ['agent', 'b2b', 'insurer']) {
      const svg = read(`public/art/${n}-hero.svg`);
      const hexes = [...svg.matchAll(/#([0-9a-fA-F]{6})/g)].map(m => m[1]);
      for (const h of hexes) {
        const r = parseInt(h.slice(0, 2), 16), g = parseInt(h.slice(2, 4), 16), b = parseInt(h.slice(4, 6), 16);
        expect(b > g && b > r, `#${h} bernuansa biru`).toBe(false);
      }
    }
  });
});

describe('r2Upload', () => {
  it('menolak jenis berkas di luar aturan gateway', async () => {
    const { r2Accepts } = await import('../r2Upload');
    expect(r2Accepts('agent-document', new File(['x'], 'a.webp', { type: 'image/webp' }))).toBe(false);
    expect(r2Accepts('order-document', new File(['x'], 'a.webp', { type: 'image/webp' }))).toBe(true);
    expect(r2Accepts('order-document', new File([''], 'a.pdf', { type: 'application/pdf' }))).toBe(false);
  });
  it('rujukan r2: bolak-balik dengan kunci', async () => {
    const { toR2Ref, isR2Ref, keyFromR2Ref } = await import('../r2Upload');
    const ref = toR2Ref('agent/abc/KTP/x.jpg');
    expect(isR2Ref(ref)).toBe(true);
    expect(keyFromR2Ref(ref)).toBe('agent/abc/KTP/x.jpg');
    expect(isR2Ref('https://x.supabase.co/storage/v1/object/a/b')).toBe(false);
  });
});

// DSK-01, DSK-03, M-04: sheet, laci dan modal wajib lepas dari pembungkus
// halaman. Leluhur dengan z-index, transform atau filter mengurung `fixed`.
import React from 'react';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { ConfirmDialogProvider, OverlayPortal, OverlayScope, useConfirmDialog } from '../../components/ui';
import { AdminModal } from '../../components/admin/shared/AdminModal';
import { DetailDrawer } from '../../components/admin/shared/DetailDrawer';

afterEach(cleanup);

const layerOf = (el: Element) => el.closest('[data-overlay-layer]');

describe('OverlayPortal', () => {
  it('dirender ke body dan membawa kelas akar portal tanpa kotak sendiri', () => {
    const { container } = render(
      <OverlayScope className="sp-modern-app adm4"><OverlayPortal><p>isi</p></OverlayPortal></OverlayScope>,
    );
    const isi = screen.getByText('isi');
    expect(container.contains(isi)).toBe(false);
    expect(layerOf(isi)?.parentElement).toBe(document.body);
    // Aturan CSS `.adm4 :is(main, sp-overlay) …` harus kena.
    expect(isi.matches('.adm4 :is(main, sp-overlay) p')).toBe(true);
    expect((isi.closest('.adm4') as HTMLElement).style.display).toBe('contents');
  });
});

describe('modal dan laci admin', () => {
  it('AdminModal keluar dari pembungkus halaman dan Esc menutupnya', () => {
    const onClose = vi.fn();
    const { container } = render(<div style={{ filter: 'blur(0px)' }}><AdminModal title="Tambah" onClose={onClose}>isi</AdminModal></div>);
    expect(container.contains(screen.getByRole('dialog'))).toBe(false);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('DetailDrawer keluar dari pembungkus, fokus terkurung, Esc menutup', () => {
    const onClose = vi.fn();
    const { container } = render(<DetailDrawer open onClose={onClose} title="Order" footer={<button>Setujui</button>}>isi</DetailDrawer>);
    expect(container.contains(screen.getByRole('dialog'))).toBe(false);
    const first = screen.getByLabelText('Tutup panel');
    const last = screen.getByText('Setujui');
    expect(document.activeElement).toBe(first);
    last.focus();
    fireEvent.keyDown(last, { key: 'Tab' });
    expect(document.activeElement).toBe(first);
    fireEvent.keyDown(first, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(last);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe('dialog konfirmasi di atas laci', () => {
  let answer: boolean | undefined;
  const Ask = () => {
    const confirm = useConfirmDialog();
    return <button onClick={() => { void confirm({ title: 'Yakin?' }).then(r => { answer = r; }); }}>tanya</button>;
  };
  const open = () => {
    answer = undefined;
    const onClose = vi.fn();
    render(<ConfirmDialogProvider><DetailDrawer open onClose={onClose} title="Order"><Ask /></DetailDrawer></ConfirmDialogProvider>);
    fireEvent.click(screen.getByText('tanya'));
    return onClose;
  };

  it('Esc hanya menutup dialog, laci di belakangnya tetap terbuka', async () => {
    const onClose = open();
    fireEvent.keyDown(document.body, { key: 'Escape' });
    await new Promise(r => setTimeout(r));
    expect(answer).toBe(false);
    expect(onClose).not.toHaveBeenCalled();
  });

  it('Enter pada "Batal" atau Enter yang ditahan tidak menyetujui', async () => {
    open();
    fireEvent.keyDown(screen.getByText('Batal'), { key: 'Enter' });
    fireEvent.keyDown(document.body, { key: 'Enter', repeat: true });
    await new Promise(r => setTimeout(r));
    expect(answer).toBeUndefined();
    fireEvent.keyDown(document.body, { key: 'Enter' });
    await new Promise(r => setTimeout(r));
    expect(answer).toBe(true);
  });
});

// ── Penjaga sumber ───────────────────────────────────────────────────────────
const walk = (dir: string): string[] => readdirSync(dir).flatMap(f => {
  const p = join(dir, f);
  return statSync(p).isDirectory() ? walk(p) : [p];
});

describe('penjaga sumber', () => {
  it('pembungkus halaman portal tidak memakai `filter` pada transisinya', () => {
    const portals = walk('components').filter(f => /Portal\.tsx$/.test(f));
    expect(portals.length).toBeGreaterThan(4);
    for (const f of portals) {
      const animated = readFileSync(f, 'utf8').match(/\b(initial|animate|exit)=\{[^\n]*\bfilter:/g) ?? [];
      expect(animated, f).toEqual([]);
    }
  });

  it('animasi masuk halaman admin tidak meninggalkan stacking context', () => {
    expect(readFileSync('src/styles/admin-v4.css', 'utf8'))
      .toMatch(/\.adm4 main \.animate-fade-in \{ animation-fill-mode: backwards !important; \}/);
  });

  it('setiap lapisan layar penuh di portal asuransi dan operator ada di OverlayPortal', () => {
    for (const dir of ['components/insurer', 'components/operator']) {
      for (const f of walk(dir).filter(x => x.endsWith('.tsx'))) {
        const src = readFileSync(f, 'utf8');
        for (const m of src.matchAll(/className="fixed inset-0/g)) {
          const before = src.slice(0, m.index);
          const opened = before.split('<OverlayPortal').length - before.split('</OverlayPortal>').length;
          expect(opened, `${f}: ${src.slice(m.index, m.index + 60)}`).toBeGreaterThan(0);
        }
      }
    }
  });
});

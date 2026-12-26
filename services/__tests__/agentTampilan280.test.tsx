// v2.80.0: ikon kertas, kepala alur beli satu bar, promosi, dan layar perjanjian.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Language } from '../../types';

const api = vi.hoisted(() => ({
  fetchWebsiteSection: vi.fn(), acceptAgreement: vi.fn(), attachAgreementPdf: vi.fn(), getMyAgreement: vi.fn(),
  uploadAgentAgreementPdfBlob: vi.fn(), upsertWebsiteSection: vi.fn(), uploadSectionImage: vi.fn(),
}));
vi.mock('../supabaseService', () => api);
vi.mock('../agreementPdf', () => ({ generateAgreementPDF: vi.fn(), buildAgreementPdfBlob: vi.fn().mockResolvedValue(new Blob(['pdf'])) }));

import PaperIcon, { hasPaperIcon, PAPER_ICON_NAMES } from '../../components/agent/ui/PaperIcon';
import { AgTile } from '../../components/agent/ui/kit';
import { AgTopBar } from '../../components/agent/ui/shell';
import AgentPromoBanner from '../../components/agent/AgentPromoBanner';
import PromoBannerAdmin from '../../components/admin/PromoBannerAdmin';
import AgentAgreementGate from '../../components/agent/AgentAgreementGate';
import { AGREEMENT_CLAUSES, AGREEMENT_META } from '../../components/agent/agreementContent';

const read = (rel: string) => readFileSync(join(__dirname, '..', '..', rel), 'utf8');

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  api.fetchWebsiteSection.mockResolvedValue(null);
  api.uploadAgentAgreementPdfBlob.mockResolvedValue(null);
});
afterEach(cleanup);

describe('Ikon kertas', () => {
  it('draws every icon from separate sheets, hidden from screen readers', () => {
    for (const name of PAPER_ICON_NAMES) {
      const { container, unmount } = render(<PaperIcon name={name} size={32} />);
      const svg = container.querySelector('svg');
      expect(svg?.getAttribute('aria-hidden'), name).toBe('true');
      expect(svg?.querySelectorAll('g').length, name).toBeGreaterThanOrEqual(2);
      unmount();
    }
  });
  it('covers the menu and gives neighbouring menu items different motions or colours', () => {
    for (const name of ['policy', 'wallet', 'clients', 'claims', 'renewals', 'network', 'rank', 'calculator', 'endorsements', 'commission']) {
      expect(hasPaperIcon(name), name).toBe(true);
    }
    expect(hasPaperIcon('toString')).toBe(false);
  });
  it('fills the tile without the old capsule', () => {
    const { container } = render(<AgTile icon="claims" size={48} />);
    expect(container.querySelector('[data-paper] .agi')).toBeTruthy();
  });
  it('stands still when the phone asks for less motion', () => {
    expect(read('src/styles/agent-icons.css')).toMatch(/prefers-reduced-motion: reduce/);
  });
});

describe('Kepala alur beli', () => {
  const bar = { eyebrow: 'Langkah 3 dari 4 · Beli', title: 'Pilih asuransi', initial: 'S', unreadCount: 0, onAvatarClick: vi.fn(), labels: { notifications: 'Notifikasi', profile: 'Menu akun' } };
  it('keeps the steps behind the title, and lets a finished step be opened', async () => {
    const onSelect = vi.fn();
    render(<AgTopBar {...bar} steps={{ labels: ['Kendaraan', 'Jaminan', 'Asuransi', 'Data'], current: 2, onSelect }} />);
    expect(screen.queryByText('Jaminan')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Langkah 3 dari 4, lihat semua langkah' }));
    const sheet = await screen.findByRole('dialog');
    expect(within(sheet).getByText('Asuransi').closest('li')?.getAttribute('aria-current')).toBe('step');
    expect(within(sheet).queryByRole('button', { name: /Data/ })).toBeNull();
    fireEvent.click(within(sheet).getByRole('button', { name: /Jaminan/ }));
    expect(onSelect).toHaveBeenCalledWith(1);
  });
});

describe('Promosi di Beranda', () => {
  const owner = { name: 'Sari Dewi', code: 'SP-0012', phone: '081234567890' };
  it('offers ready-made posters to a partner who may sell', async () => {
    render(<AgentPromoBanner lang={Language.ID} owner={owner} />);
    // v2.98.0: enam topik berfoto, urutannya diacak, kartu pertama tampil lebar.
    const cards = screen.getAllByRole('button', { name: /Bagikan poster/ });
    expect(cards).toHaveLength(6);
    for (const card of cards) expect(card.querySelector('img')?.getAttribute('src')).toMatch(/^\/art\/promo\/[a-z-]+\.webp$/);
    fireEvent.click(screen.getByRole('button', { name: /Asuransi mobil/ }));
    const sheet = await screen.findByRole('dialog', { name: /Poster asuransi mobil/i });
    expect(within(sheet).getByRole('switch', { name: 'Tampilkan nomor HP saya' }).getAttribute('aria-checked')).toBe('false');
  });
  it('shows nothing when there is no promotion and nothing to sell yet', async () => {
    const { container } = render(<AgentPromoBanner lang={Language.ID} />);
    await waitFor(() => expect(api.fetchWebsiteSection).toHaveBeenCalledWith('promo_banner'));
    expect(container.textContent).toBe('');
  });
  it('puts the admin promotion first and remembers when it is closed', async () => {
    api.fetchWebsiteSection.mockImplementation(async (key: string) => (key === 'promo_banner_agent'
      ? { id: 7, section_key: key, headline: 'Bonus koin Januari', subtitle: 'Untuk polis mobil baru', is_visible: true, bg_type: 'none', updated_at: '2026-12-24' } : null));
    const { unmount } = render(<AgentPromoBanner lang={Language.ID} owner={owner} />);
    const first = await screen.findByRole('button', { name: /Bonus koin Januari/ });
    expect(first.closest('ul')?.querySelector('button')).toBe(first);
    fireEvent.click(screen.getByRole('button', { name: 'Tutup promosi' }));
    expect(screen.queryByRole('button', { name: /Bonus koin Januari/ })).toBeNull();
    unmount();
    render(<AgentPromoBanner lang={Language.ID} owner={owner} />);
    await waitFor(() => expect(api.fetchWebsiteSection).toHaveBeenCalledTimes(2));
    expect(screen.queryByRole('button', { name: /Bonus koin Januari/ })).toBeNull();
  });
});

describe('Admin: Promosi Apps Mitra', () => {
  it('saves the partner promotion under its own key and leaves the site banner alone', async () => {
    api.upsertWebsiteSection.mockResolvedValue({ section_key: 'promo_banner_agent' });
    render(<PromoBannerAdmin />);
    await waitFor(() => expect(api.fetchWebsiteSection).toHaveBeenCalledWith('promo_banner'));
    fireEvent.click(await screen.findByRole('button', { name: 'Apps Mitra' }));
    const link = await screen.findByLabelText('Tautan tombol (opsional)');
    fireEvent.change(link, { target: { value: 'javascript:alert(1)' } });
    fireEvent.click(screen.getByRole('button', { name: /Simpan/ }));
    expect(await screen.findByText(/harus diawali https/)).toBeTruthy();
    expect(api.upsertWebsiteSection).not.toHaveBeenCalled();
    fireEvent.change(link, { target: { value: 'https://myinsurepath.com/kontes' } });
    fireEvent.click(screen.getByRole('button', { name: /Simpan/ }));
    await waitFor(() => expect(api.upsertWebsiteSection).toHaveBeenCalledTimes(1));
    expect(api.upsertWebsiteSection.mock.calls[0][0]).toMatchObject({ section_key: 'promo_banner_agent', extra_json: { cta_url: 'https://myinsurepath.com/kontes' } });
  });
});

describe('Perjanjian kemitraan', () => {
  const open = () => {
    const onAccepted = vi.fn();
    const onLogout = vi.fn();
    render(<AgentAgreementGate agent={{ id: 'a1', name: 'Sari Dewi' }} lang={Language.ID} onAccepted={onAccepted} onLogout={onLogout} />);
    const doc = screen.getByRole('region', { name: AGREEMENT_META.title });
    Object.defineProperty(doc, 'clientHeight', { configurable: true, value: 600 });
    Object.defineProperty(doc, 'scrollHeight', { configurable: true, value: 6000 });
    return { doc, onAccepted, onLogout };
  };
  const readAll = (doc: HTMLElement) => { doc.scrollTop = 5400; fireEvent.scroll(doc); };

  it('prints every clause word for word', () => {
    const { doc } = open();
    const flat = (s: string) => s.replace(/\s+/g, ' ').trim();
    const shown = flat(doc.textContent ?? '');
    for (const clause of AGREEMENT_CLAUSES) for (const p of clause.body) expect(shown).toContain(flat(p));
    expect(doc.querySelectorAll('h2')).toHaveLength(AGREEMENT_CLAUSES.length);
  });

  it('asks for consent only after the end has been reached', () => {
    const { doc, onLogout } = open();
    doc.scrollTop = 900; fireEvent.scroll(doc);
    expect(screen.queryByRole('button', { name: 'Lanjut' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Keluar' }));
    expect(onLogout).toHaveBeenCalledTimes(1);
    readAll(doc);
    fireEvent.click(screen.getByRole('button', { name: 'Lanjut' }));
    expect(screen.getByRole('button', { name: 'SAYA SETUJU' })).toBeTruthy();
  });

  it('needs the name, all 16 digits and the partner’s own tick', async () => {
    const { doc, onAccepted } = open();
    readAll(doc);
    fireEvent.click(screen.getByRole('button', { name: 'Lanjut' }));
    const agree = screen.getByRole('button', { name: 'SAYA SETUJU' }) as HTMLButtonElement;
    const tick = screen.getByRole('checkbox') as HTMLInputElement;
    expect(tick.checked).toBe(false);
    fireEvent.change(screen.getByLabelText('Nomor KTP'), { target: { value: '317401010190000' } });
    fireEvent.click(tick);
    expect(agree.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText('Nomor KTP'), { target: { value: '3174 0101 0190 0001' } });
    expect(agree.disabled).toBe(false);
    const rec = { id: 'x', agent_id: 'a1', agreement_no: 'SP-MITRA-1', doc_version: 'v', full_name: 'Sari Dewi', ktp_number: '3174010101900001', accepted_at: '2026-12-24T00:00:00Z' };
    api.acceptAgreement.mockResolvedValue({ rec, error: null });
    fireEvent.click(agree);
    expect(await screen.findByText('SP-MITRA-1')).toBeTruthy();
    expect(api.acceptAgreement).toHaveBeenCalledWith('Sari Dewi', '3174010101900001');
    fireEvent.click(screen.getByRole('button', { name: 'Masuk aplikasi' }));
    expect(onAccepted).toHaveBeenCalledWith(rec);
  });
});

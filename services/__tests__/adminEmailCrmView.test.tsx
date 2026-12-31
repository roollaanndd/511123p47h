/**
 * adminEmailCrmView.test.tsx — Email CRM di dashboard admin (v2.11.0).
 * Gateway dimock: memastikan tab render, daftar template tampil, pratinjau
 * dipanggil dengan draf, template terkunci tidak punya saklar, dan kampanye
 * meminta konfirmasi sebelum mengirim.
 */
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { EMAIL_CATALOG } from '../../supabase/functions/_shared/emailCatalog';
import { EMAIL_DESIGN_KEYS, EMAIL_DESIGNS } from '../../supabase/functions/_shared/emailDesigns';

const calls: Array<{ action: string; params: any }> = [];
vi.mock('../db', () => ({
  callGateway: vi.fn(async (action: string, params: any) => {
    calls.push({ action, params });
    if (action === 'admin_email_overview') {
      return { data: {
        templates: EMAIL_CATALOG.map((t) => ({
          key: t.key, name: t.name, description: t.description, audience: t.audience, category: t.category,
          trigger: t.trigger, locked: t.locked, vars: t.vars, hasToken: !!t.tokenVar, hasCta: !!t.ctaUrlVar,
          rows: [], defaults: t.defaults, text: t.defaults, customized: false, enabled: true, submission: Boolean(t.submission), design: '',
        })),
        designs: EMAIL_DESIGN_KEYS.map((k) => ({ key: k, name: EMAIL_DESIGNS[k].name, usedFor: EMAIL_DESIGNS[k].usedFor, image: `/email/kartu-${k}-1.jpg` })),
        stats: { sentToday: 12, dailyCap: 90, paused: false, sent30: 120, failed30: 2, logReady: true, planDailyLimit: 100, planMonthlyLimit: 3000 },
        limits: { subject: 150, preheader: 200, eyebrow: 60, heading: 150, intro: 600, body: 1500, callout: 400, ctaLabel: 40, note: 400 },
        segments: { AGENTS_VERIFIED: 'Mitra agen terverifikasi', CUSTOMERS: 'Nasabah' },
      } };
    }
    if (action === 'admin_email_preview') return { data: { subject: 'Subjek contoh', html: '<p>halo</p>', design: 'sambutan' } };
    if (action === 'admin_email_audiences') return { data: { counts: { AGENTS_VERIFIED: 5, CUSTOMERS: 9 }, labels: {}, remainingToday: 78, dailyCap: 90 } };
    if (action === 'admin_email_log') return { data: { rows: [], logReady: true } };
    return { data: {} };
  }),
}));
vi.mock('../../components/ui', () => ({ useToast: () => ({ success: vi.fn(), error: vi.fn() }) }));

import AdminEmailCrmView from '../../components/admin/AdminEmailCrmView';

beforeEach(() => { calls.length = 0; });

describe('AdminEmailCrmView', () => {
  it('menampilkan ringkasan kuota', async () => {
    render(<AdminEmailCrmView />);
    expect(await screen.findByText('Kuota kirim hari ini')).toBeTruthy();
    expect(screen.getByText('Jeda semua email')).toBeTruthy();
  });

  it('tab Template: daftar, pratinjau draf, dan saklar hanya untuk yang tidak terkunci', async () => {
    render(<AdminEmailCrmView />);
    fireEvent.click(await screen.findByRole('tab', { name: /Template/ }));
    expect((await screen.findAllByText('Selamat datang · Nasabah')).length).toBeGreaterThan(0);
    await waitFor(() => expect(calls.some((c) => c.action === 'admin_email_preview')).toBe(true), { timeout: 2000 });
    expect(screen.getByRole('switch')).toBeTruthy();
    fireEvent.click(screen.getAllByText('Kode reset PIN agen')[0]);
    await waitFor(() => expect(screen.queryByRole('switch')).toBeNull());
    expect(screen.getByText('Selalu aktif')).toBeTruthy();
  });

  it('email tentang pengajuan menyebut penanda yang ditambahkan ke subjeknya, email lain tidak', async () => {
    const kalimat = 'Nama tertanggung, plat, dan nomor order ditambahkan otomatis di belakang subjek.';
    const pengajuan = EMAIL_CATALOG.find((t) => t.submission)!;
    render(<AdminEmailCrmView />);
    fireEvent.click(await screen.findByRole('tab', { name: /Template/ }));
    fireEvent.click((await screen.findAllByText(pengajuan.name))[0]);
    expect(await screen.findByText(kalimat)).toBeTruthy();
    fireEvent.click(screen.getAllByText('Kode reset PIN agen')[0]);
    await waitFor(() => expect(screen.queryByText(kalimat)).toBeNull());
  });

  it('pengumuman meminta konfirmasi lewat dry-run sebelum kirim', async () => {
    render(<AdminEmailCrmView />);
    fireEvent.click(await screen.findByRole('tab', { name: /Pengumuman/ }));
    const inputs = await screen.findAllByRole('textbox');
    const [name, subject, heading, intro] = inputs;
    for (const [el, v] of [[name, 'Info Natal'], [subject, 'Jadwal layanan Natal'], [heading, 'Halo {{nama}}'], [intro, 'Layanan tetap berjalan.']] as const) {
      fireEvent.change(el, { target: { value: v } });
    }
    fireEvent.click(screen.getByText('Periksa lalu kirim'));
    await waitFor(() => expect(calls.some((c) => c.action === 'admin_email_send_campaign' && c.params.dryRun === true)).toBe(true));
    expect(calls.some((c) => c.action === 'admin_email_send_campaign' && c.params.confirm === true)).toBe(false);
    expect(await screen.findByText(/Ya, kirim sekarang/)).toBeTruthy();
  });

  it('desain kartu bisa dipilih: pratinjau dan simpan membawa pilihannya', async () => {
    render(<AdminEmailCrmView />);
    fireEvent.click(await screen.findByRole('tab', { name: /Template/ }));
    const auto = await screen.findByRole('radio', { name: 'Otomatis' });
    expect((auto as HTMLInputElement).checked).toBe(true);
    expect(await screen.findByText(/Sekarang: Sambutan/, undefined, { timeout: 2000 })).toBeTruthy();
    fireEvent.click(screen.getByRole('radio', { name: 'Klaim' }));
    await waitFor(() => expect(calls.some((c) => c.action === 'admin_email_preview' && c.params.override.design === 'klaim')).toBe(true), { timeout: 2000 });
    fireEvent.click(screen.getByRole('button', { name: /Simpan/ }));
    await waitFor(() => expect(calls.some((c) => c.action === 'admin_email_save_template' && c.params.override.design === 'klaim')).toBe(true));
  });

  it('pengumuman mengirim desain pilihan', async () => {
    render(<AdminEmailCrmView />);
    fireEvent.click(await screen.findByRole('tab', { name: /Pengumuman/ }));
    fireEvent.click(await screen.findByRole('radio', { name: 'Kabar' }));
    const inputs = await screen.findAllByRole('textbox');
    ['Info', 'Subjek', 'Judul', 'Isi'].forEach((v, i) => fireEvent.change(inputs[i], { target: { value: v } }));
    fireEvent.click(screen.getByText('Periksa lalu kirim'));
    await waitFor(() => expect(calls.some((c) => c.action === 'admin_email_send_campaign' && c.params.design === 'kabar')).toBe(true));
  });
});

// v2.93.0 "Masuk dulu": mitra baru langsung di Beranda, datanya diminta saat dipakai.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { Language } from '../../types';

const api = vi.hoisted(() => ({
  updateAgentProfile: vi.fn(), recordTcAcceptance: vi.fn(), ensureProfile: vi.fn(), fetchMyProfileForLogin: vi.fn(),
  acceptAgreement: vi.fn(), attachAgreementPdf: vi.fn(), getMyAgreement: vi.fn(), uploadAgentAgreementPdfBlob: vi.fn(),
  supabase: { auth: { updateUser: vi.fn() } },
}));
vi.mock('../supabaseService', () => api);
vi.mock('../agreementPdf', () => ({ generateAgreementPDF: vi.fn(), buildAgreementPdfBlob: vi.fn() }));

import { displayNameFor, isGoogleOnly, loadSignInProfile, selfServeRole } from '../signInProfile';
import { PartnerLogin } from '../../components/agent/auth/PartnerViews';
import PartnerReadyProvider, { type TrustSnapshot } from '../../components/agent/ready/PartnerReadyProvider';
import { orderNeeds, usePartnerReady, whatsAppLink } from '../../components/agent/ready/partnerReady';
import AgentPinGate from '../../components/agent/AgentPinGate';
import { buildQuickQuoteShareText } from '../quickQuote';

const t = (_en: string, id: string) => id;
beforeEach(() => { vi.resetAllMocks(); localStorage.clear(); });
afterEach(() => { cleanup(); vi.useRealTimers(); });

describe('Dari akun ke profil', () => {
  const google = { id: 'u1', email: 'rina.saputri92@contoh.id', app_metadata: { provider: 'google', providers: ['google'] }, user_metadata: { full_name: 'Rina Saputri' } };

  it('asks the server for one profile although two screens hear the sign-in', async () => {
    api.fetchMyProfileForLogin.mockResolvedValue({ noProfile: true });
    api.ensureProfile.mockResolvedValue({ id: 'u1', role: 'AGENT', __existed: false });
    const [a, b] = await Promise.all([loadSignInProfile(google, 'AGENT'), loadSignInProfile(google, 'AGENT')]);
    expect(api.ensureProfile).toHaveBeenCalledTimes(1);
    expect(a).toBe(b);
    expect(a).toMatchObject({ kind: 'ready', created: true });
  });

  it('reads again when another tab created the profile first', async () => {
    vi.useFakeTimers();
    api.fetchMyProfileForLogin.mockResolvedValueOnce({ noProfile: true }).mockResolvedValueOnce({ profile: { id: 'u1', role: 'AGENT' } });
    api.ensureProfile.mockResolvedValue(null);
    const result = loadSignInProfile(google, 'AGENT');
    await vi.runAllTimersAsync();
    expect(await result).toMatchObject({ kind: 'ready', created: false });
  });

  it('never guesses a role, and never creates a profile when the lookup itself failed', async () => {
    api.fetchMyProfileForLogin.mockResolvedValueOnce({ noProfile: true });
    expect(await loadSignInProfile({ ...google, user_metadata: {} }, null)).toEqual({ kind: 'choose-role' });
    api.fetchMyProfileForLogin.mockResolvedValueOnce({ transientError: true, lastError: 'offline' });
    expect(await loadSignInProfile(google, 'AGENT')).toEqual({ kind: 'unavailable', reason: 'offline' });
    expect(api.ensureProfile).not.toHaveBeenCalled();
    expect(selfServeRole({ user_metadata: { role: 'ADMIN' } }, null)).toBeNull();
  });

  it('records the sign-up consent once, for Google accounts too', async () => {
    api.fetchMyProfileForLogin.mockResolvedValue({ noProfile: true });
    api.ensureProfile.mockResolvedValue({ id: 'u1', role: 'AGENT', __existed: false });
    await loadSignInProfile(google, 'AGENT');
    expect(api.supabase.auth.updateUser).toHaveBeenCalledTimes(1);
    expect(api.supabase.auth.updateUser.mock.calls[0][0].data).toMatchObject({ consent_via: 'google' });
    // Persetujuan perjanjian tetap ditandatangani sendiri, tidak dicatat diam-diam.
    expect(api.recordTcAcceptance).not.toHaveBeenCalled();
    await loadSignInProfile({ ...google, user_metadata: { terms_version: 'v1' } }, 'AGENT');
    expect(api.supabase.auth.updateUser).toHaveBeenCalledTimes(1);
  });

  it('shows a readable name until the partner gives one', () => {
    expect(displayNameFor(google)).toBe('Rina Saputri');
    expect(displayNameFor({ email: 'rina.saputri92@contoh.id' })).toBe('Rina Saputri');
    expect(displayNameFor({ email: '12345@contoh.id' })).toBe('Pengguna');
  });

  it('knows which accounts have no password', () => {
    expect(isGoogleOnly(google)).toBe(true);
    expect(isGoogleOnly({ app_metadata: { providers: ['google', 'email'] } })).toBe(false);
    expect(isGoogleOnly(null)).toBe(false);
  });
});

describe('Masuk kembali', () => {
  const props = () => ({
    lang: Language.ID, t, loading: false, error: null, email: 'rina@contoh.id', password: '', account: null, corporate: false,
    onEmail: vi.fn(), onPassword: vi.fn(), onSwitch: vi.fn(), onSubmit: vi.fn(), onForgot: vi.fn(), onEmailCode: vi.fn(), onRegister: vi.fn(),
  });
  const google = <button type="button">Google</button>;

  it('never shows a password box to an account that came from Google', () => {
    const p = { ...props(), account: { name: 'Rina', email: 'rina@contoh.id', via: 'google' as const } };
    render(<PartnerLogin {...p} google={google} />);
    expect(screen.queryByLabelText('Kata sandi')).toBeNull();
    expect(screen.getByText(/masuk lewat Google, jadi tidak perlu kata sandi/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Kirim kode ke email saja' }));
    fireEvent.click(screen.getByRole('button', { name: 'Pakai akun lain' }));
    expect([p.onEmailCode.mock.calls.length, p.onSwitch.mock.calls.length]).toEqual([1, 1]);
  });

  it('leaves the same account a way in where the Google button does not exist', () => {
    const p = { ...props(), account: { name: 'Rina', email: 'rina@contoh.id', via: 'google' as const } };
    render(<PartnerLogin {...p} />);
    fireEvent.click(screen.getByRole('button', { name: 'Kirim kode ke email' }));
    expect(p.onEmailCode).toHaveBeenCalledTimes(1);
  });

  it('after a refused password, offers Google and a code instead of a dead end', () => {
    const p = props();
    render(<PartnerLogin {...p} rejected error="Email atau kata sandi tidak cocok." google={google} />);
    expect(screen.getByRole('heading', { name: 'Dulu daftar lewat Google?' })).toBeTruthy();
    expect(screen.getAllByRole('button', { name: 'Google' })).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'Kirim kode ke email' }));
    expect(p.onEmailCode).toHaveBeenCalledTimes(1);
  });
});

describe('Yang masih kurang sebelum order', () => {
  const s = { agreementOk: false, phone: '', pending: true, canOrder: false };
  it.each([
    ['mitra baru', s, { agreement: true, phone: true, operator: false }],
    ['tinggal nomor', { ...s, agreementOk: true }, { agreement: false, phone: true, operator: false }],
    ['lengkap, menunggu operator', { ...s, agreementOk: true, phone: '0812' }, { agreement: false, phone: false, operator: true }],
    ['lengkap dan boleh', { ...s, agreementOk: true, phone: '0812', canOrder: true }, { agreement: false, phone: false, operator: false }],
    ['mitra lama tanpa nomor', { agreementOk: true, phone: '', pending: false, canOrder: true }, { agreement: false, phone: false, operator: false }],
    // Gagal membaca bukan tuduhan "belum menandatangani"; server yang menjawab.
    ['tidak diketahui', { agreementOk: null, phone: undefined, pending: false, canOrder: true }, { agreement: false, phone: false, operator: false }],
  ])('%s', (_name, state, want) => { expect(orderNeeds(state)).toEqual(want); });
});

describe('Diminta saat dipakai', () => {
  const fresh: TrustSnapshot = { pending: true, canOrder: false, profile: { phone: null, tc_accepted: false } };
  const urls = (from: { name: string; phone: string }) => `https://wa.me/?text=${from.name}/${from.phone}`;
  const run = vi.fn();
  const Quote = () => {
    const ready = usePartnerReady();
    return (
      <>
        <a {...whatsAppLink(ready, urls)}>Kirim</a>
        <button type="button" onClick={() => ready.beforeOrder(run)}>Beli</button>
        <button type="button" onClick={() => ready.complete('phone')}>Lengkapi</button>
      </>
    );
  };
  const setup = (over: Partial<React.ComponentProps<typeof PartnerReadyProvider>> = {}) => {
    const p = { agreementOk: false as boolean | null, trust: fresh, onRefresh: vi.fn().mockResolvedValue(null), onAgreed: vi.fn(), onContactSaved: vi.fn(), ...over };
    render(<PartnerReadyProvider agent={{ id: 'a1', name: 'Rina' }} lang={Language.ID} {...p}><Quote /></PartnerReadyProvider>);
    return p;
  };
  const type = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });

  it('asks where clients can reach the partner once, and sends in the same tap', async () => {
    const open = vi.spyOn(window, 'open').mockReturnValue(null);
    let saved!: (ok: boolean) => void;
    api.updateAgentProfile.mockReturnValue(new Promise(done => { saved = done; }));
    const p = setup();
    expect(fireEvent.click(screen.getByRole('link', { name: 'Kirim' }))).toBe(false);
    expect(screen.getByRole('dialog', { name: 'Nasabah menghubungi Anda ke mana?' })).toBeTruthy();
    expect((screen.getByLabelText('Nama Anda') as HTMLInputElement).value).toBe('Rina');
    type('Nomor WhatsApp', '021 555');
    fireEvent.click(screen.getByRole('button', { name: 'Simpan dan kirim' }));
    expect(screen.getByText(/Pakai nomor HP Indonesia/)).toBeTruthy();
    expect(open).not.toHaveBeenCalled();

    type('Nomor WhatsApp', '+62 812 3456 7890');
    fireEvent.click(screen.getByRole('button', { name: 'Simpan dan kirim' }));
    // Sebelum server menjawab: browser HP memblokir jendela yang dibuka belakangan.
    expect(open).toHaveBeenCalledWith(urls({ name: 'Rina', phone: '081234567890' }), '_blank', 'noopener,noreferrer');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(p.onContactSaved).not.toHaveBeenCalled();
    await act(async () => saved(true));
    expect(p.onContactSaved).toHaveBeenCalledWith({ name: 'Rina', phone: '081234567890' });
    open.mockRestore();
  });

  it('sends without a number when the partner says so, and does not ask again', () => {
    const open = vi.spyOn(window, 'open').mockReturnValue(null);
    setup();
    // Menutup lembarnya tidak mengirim apa pun.
    fireEvent.click(screen.getByRole('link', { name: 'Kirim' }));
    fireEvent.click(screen.getByRole('button', { name: 'Tutup' }));
    expect(open).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('link', { name: 'Kirim' }));
    fireEvent.click(screen.getByRole('button', { name: 'Kirim tanpa nomor' }));
    expect(open).toHaveBeenCalledWith(urls({ name: 'Rina', phone: '' }), '_blank', 'noopener,noreferrer');
    expect(fireEvent.click(screen.getByRole('link', { name: 'Kirim' }))).toBe(true); // tautan biasa
    expect(api.updateAgentProfile).not.toHaveBeenCalled();
    open.mockRestore();
  });

  it('leaves partners who already have a number, or whose profile could not be read, alone', () => {
    for (const profile of [{ phone: '081234567890' }, null]) {
      setup({ trust: { ...fresh, profile } });
      expect(fireEvent.click(screen.getByRole('link', { name: 'Kirim' }))).toBe(true);
      expect(screen.queryByRole('dialog')).toBeNull();
      cleanup();
    }
  });

  it('opens the agreement before the first order, and "Nanti saja" returns to the quote', async () => {
    setup();
    fireEvent.click(screen.getByRole('button', { name: 'Beli' }));
    expect(await screen.findByRole('dialog', { name: 'Satu langkah sebelum order' })).toBeTruthy();
    expect(run).not.toHaveBeenCalled();
    fireEvent.click(screen.getAllByRole('button', { name: 'Nanti saja' })[0]);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(run).not.toHaveBeenCalled();
  });

  it('continues the order as soon as the server allows it', async () => {
    api.updateAgentProfile.mockResolvedValue(true);
    setup({ agreementOk: true, onRefresh: vi.fn().mockResolvedValue({ ...fresh, canOrder: true }) });
    fireEvent.click(screen.getByRole('button', { name: 'Beli' }));
    type('Nomor WhatsApp', '0812 3456 7890');
    fireEvent.click(screen.getByRole('button', { name: 'Simpan' }));
    await waitFor(() => expect(run).toHaveBeenCalledTimes(1));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('says plainly that an operator is still reviewing, instead of failing at the end', async () => {
    api.updateAgentProfile.mockResolvedValue(true);
    setup({ agreementOk: true, onRefresh: vi.fn().mockResolvedValue({ ...fresh, profile: { phone: '081234567890' } }) });
    fireEvent.click(screen.getByRole('button', { name: 'Beli' }));
    type('Nomor WhatsApp', '0812 3456 7890');
    fireEvent.click(screen.getByRole('button', { name: 'Simpan' }));
    expect(await screen.findByRole('dialog', { name: 'Operator sedang meninjau akun Anda' })).toBeTruthy();
    expect(run).not.toHaveBeenCalled();
  });

  it('keeps the sheet and what was typed when saving fails', async () => {
    api.updateAgentProfile.mockRejectedValue(new Error('offline'));
    setup({ agreementOk: true });
    fireEvent.click(screen.getByRole('button', { name: 'Beli' }));
    type('Nomor WhatsApp', '0812 3456 7890');
    fireEvent.click(screen.getByRole('button', { name: 'Simpan' }));
    expect((await screen.findByRole('alert')).textContent).toMatch(/Gagal menyimpan/);
    expect((screen.getByLabelText('Nomor WhatsApp') as HTMLInputElement).value).toBe('0812 3456 7890');
    expect(run).not.toHaveBeenCalled();
  });

  it('can be completed early without starting an order', async () => {
    api.updateAgentProfile.mockResolvedValue(true);
    const p = setup();
    fireEvent.click(screen.getByRole('button', { name: 'Lengkapi' }));
    type('Nomor WhatsApp', '0812 3456 7890');
    fireEvent.click(screen.getByRole('button', { name: 'Simpan' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(p.onContactSaved).toHaveBeenCalledWith({ phone: '081234567890' });
    expect(run).not.toHaveBeenCalled();
  });

  it('lets existing partners order without a single question', () => {
    setup({ agreementOk: true, trust: { pending: false, canOrder: true, profile: { phone: null, tc_accepted: true } } });
    fireEvent.click(screen.getByRole('button', { name: 'Beli' }));
    expect(run).toHaveBeenCalledTimes(1);
  });

  it('gives focus back to where the partner was', () => {
    setup();
    const link = screen.getByRole('link', { name: 'Kirim' });
    link.focus();
    fireEvent.click(link);
    expect(document.activeElement).toBe(screen.getByRole('heading', { name: /Nasabah menghubungi/ }));
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(document.activeElement).toBe(link);
  });
});

describe('PIN dan penawaran', () => {
  it('can be postponed when it is asked inside the app, but not when the app is locked', () => {
    const p = { userId: 'a1', onUnlocked: vi.fn(), onLogout: vi.fn() };
    const onLater = vi.fn();
    const { unmount } = render(<AgentPinGate mode="setup" {...p} onLater={onLater} />);
    fireEvent.click(screen.getByRole('button', { name: 'Nanti saja' }));
    expect(onLater).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('button', { name: 'Keluar' })).toBeNull();
    unmount();
    render(<AgentPinGate mode="unlock" {...p} />);
    expect(screen.queryByRole('button', { name: 'Nanti saja' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Keluar' }));
    expect(p.onLogout).toHaveBeenCalledTimes(1);
  });

  it('prints the partner’s number on the quote only when there is one', () => {
    const data = {
      vehicle: { brand: 'Toyota', model: 'Avanza', year: 2023, plate: '', province: 'DKI Jakarta', sumInsured: 200_000_000 },
      coverage: 'COMPREHENSIVE', addons: {}, insurer: { name: 'A' }, valid_until: '2027-01-08T00:00:00Z', pricing: { lines: [], payable: 1 },
    } as never;
    expect(buildQuickQuoteShareText(data, { agentName: 'Rina', agentPhone: '081234567890' })).toContain('WhatsApp 081234567890');
    expect(buildQuickQuoteShareText(data, { agentName: 'Rina', agentPhone: '' })).not.toContain('WhatsApp');
  });
});

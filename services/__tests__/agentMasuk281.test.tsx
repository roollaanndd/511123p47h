// v2.81.0: layar masuk mitra, daftar 3 langkah, kartu pengenalan di Beranda, dan
// alamat pada pencairan pertama.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Language, UserRole } from '../../types';

const api = vi.hoisted(() => ({
  fetchWebsiteSection: vi.fn(), acceptAgreement: vi.fn(), attachAgreementPdf: vi.fn(), getMyAgreement: vi.fn(),
  getMyAgreementStatus: vi.fn(), uploadAgentAgreementPdfBlob: vi.fn(),
}));
const net = vi.hoisted(() => ({ callPublicGateway: vi.fn(), callGateway: vi.fn() }));
vi.mock('../supabaseService', () => api);
vi.mock('../db', () => net);
vi.mock('../agreementPdf', () => ({ generateAgreementPDF: vi.fn(), buildAgreementPdfBlob: vi.fn().mockResolvedValue(new Blob(['pdf'])) }));

import {
  SIGNUP_TTL_MS, forgetPartner, heldSignup, holdSignup, inboxLink, maskEmail, partnerPhone, readPartner, releaseSignup, rememberPartner,
} from '../../components/agent/auth/partnerDevice';
import { PartnerLogin } from '../../components/agent/auth/PartnerViews';
import AgentOnboarding from '../../components/agent/AgentOnboarding';
import AgentSignupAgreement from '../../components/agent/AgentSignupAgreement';
import AgentIntroCard from '../../components/agent/AgentIntroCard';
import AgentKycSheet from '../../components/agent/AgentKycSheet';
import { AGREEMENT_CLAUSES, AGREEMENT_CONSENT, AGREEMENT_META, AGREEMENT_SUMMARY } from '../../components/agent/agreementContent';
import { TERMS_POINTS, TERMS_TICK } from '../../components/TermsModal';
import { shouldShowWelcome } from '../../components/agent/welcomeState';

const read = (rel: string) => readFileSync(join(__dirname, '..', '..', rel), 'utf8');
const t = (_en: string, id: string) => id;

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  api.fetchWebsiteSection.mockResolvedValue(null);
  api.uploadAgentAgreementPdfBlob.mockResolvedValue(null);
});
afterEach(() => cleanup());

describe('Catatan kecil di HP mitra', () => {
  it('keeps a first name and an email, nothing else', () => {
    rememberPartner({ name: 'Rina Saputri', email: ' Rina@Contoh.id ', phone: '0812', ktp: '3174' } as never);
    expect(readPartner()).toEqual({ name: 'Rina', email: 'rina@contoh.id' });
    expect(Object.keys(JSON.parse(localStorage.getItem('sp_partner_account') ?? '{}')).sort()).toEqual(['email', 'name']);
    forgetPartner();
    expect(readPartner()).toBeNull();
  });

  it('ignores a damaged or edited note', () => {
    for (const bad of ['{', '[]', '"x"', '{"email":"bukan email"}', '{"name":"Rina"}']) {
      localStorage.setItem('sp_partner_account', bad);
      expect(readPartner()).toBeNull();
    }
  });

  it('shows enough of the address to recognise it, not enough to copy it', () => {
    expect(maskEmail('rina.saputri@contoh.id')).toBe('ri***@contoh.id');
    expect(maskEmail('ab@contoh.id')).toBe('a***@contoh.id');
  });

  it('remembers a pending sign-up for as long as the code works', () => {
    holdSignup('Rina@Contoh.id', 1_000_000);
    expect(heldSignup(1_000_000 + SIGNUP_TTL_MS)).toBe('rina@contoh.id');
    expect(heldSignup(1_000_001 + SIGNUP_TTL_MS)).toBeNull();
    expect(localStorage.getItem('sp_partner_signup')).toBeNull();
    holdSignup('rina@contoh.id');
    releaseSignup();
    expect(heldSignup()).toBeNull();
  });

  it('stores Indonesian mobile numbers in one shape and refuses the rest', () => {
    for (const same of ['0812 3456 7890', '+62 812-3456-7890', '6281234567890', '81234567890', '+62 (0)812 3456 7890']) expect(partnerPhone(same)).toBe('081234567890');
    for (const bad of ['', '021 555 0101', '0812', '+1 415 555 0100', '08123456789012345']) expect(partnerPhone(bad)).toBe('');
  });

  it('offers an inbox only for mail services it knows', () => {
    expect(inboxLink('rina@gmail.com')?.name).toBe('Gmail');
    expect(inboxLink('rina@yahoo.co.id')?.name).toBe('Yahoo Mail');
    expect(inboxLink('rina@kantor.co.id')).toBeNull();
  });

  it('skips the welcome slides on a phone a partner already used', () => {
    const real = window.matchMedia;
    window.matchMedia = ((q: string) => ({ matches: true, media: q, addEventListener() {}, removeEventListener() {} })) as never;
    try {
      expect(shouldShowWelcome()).toBe(true);
      rememberPartner({ name: 'Rina', email: 'rina@contoh.id' });
      expect(shouldShowWelcome()).toBe(false);
      forgetPartner();
      holdSignup('rina@contoh.id');
      expect(shouldShowWelcome()).toBe(false);
    } finally { window.matchMedia = real; }
  });
});

describe('Masuk', () => {
  const props = () => ({
    lang: Language.ID, t, loading: false, error: null, email: '', password: '', account: null, corporate: false,
    onEmail: vi.fn(), onPassword: vi.fn(), onSwitch: vi.fn(), onSubmit: vi.fn(e => e.preventDefault()), onForgot: vi.fn(), onEmailCode: vi.fn(), onRegister: vi.fn(),
  });

  it('asks a returning partner for the password only', () => {
    const p = { ...props(), email: 'rina@contoh.id', account: { name: 'Rina', email: 'rina@contoh.id' } };
    render(<PartnerLogin {...p} />);
    expect(screen.getByRole('heading', { name: 'Halo lagi, Rina' })).toBeTruthy();
    expect(screen.getByText('ri***@contoh.id')).toBeTruthy();
    expect(screen.queryByLabelText('Alamat email')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Ganti akun' }));
    expect(p.onSwitch).toHaveBeenCalledTimes(1);
  });

  it('keeps password, email code, reset and registration one tap away', () => {
    const p = props();
    render(<PartnerLogin {...p} />);
    fireEvent.click(screen.getByRole('button', { name: 'Masuk dengan kode email' }));
    fireEvent.click(screen.getByRole('button', { name: 'Lupa kata sandi?' }));
    fireEvent.click(screen.getByRole('button', { name: 'Daftar jadi mitra' }));
    expect([p.onEmailCode, p.onForgot, p.onRegister].map(f => f.mock.calls.length)).toEqual([1, 1, 1]);
  });

  it('shows the password only while asked to', () => {
    render(<PartnerLogin {...props()} />);
    const field = screen.getByLabelText('Kata sandi') as HTMLInputElement;
    expect(field.type).toBe('password');
    fireEvent.click(screen.getByRole('button', { name: 'Tampilkan kata sandi' }));
    expect(field.type).toBe('text');
    fireEvent.click(screen.getByRole('button', { name: 'Sembunyikan kata sandi' }));
    expect(field.type).toBe('password');
  });
});

describe('Daftar, langkah 1 dan 2', () => {
  const fill = (over: Partial<Record<'nama' | 'hp' | 'email' | 'sandi', string>> = {}) => {
    const v = { nama: 'Rina Saputri', hp: '+62 812 3456 7890', email: 'Rina@Contoh.id', sandi: 'jualan2026', ...over };
    fireEvent.change(screen.getByLabelText('Nama lengkap sesuai KTP'), { target: { value: v.nama } });
    fireEvent.change(screen.getByLabelText('Nomor WhatsApp'), { target: { value: v.hp } });
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: v.email } });
    fireEvent.change(screen.getByLabelText('Kata sandi'), { target: { value: v.sandi } });
  };
  const next = () => fireEvent.click(screen.getByRole('button', { name: 'Lanjut' }));

  it('asks for four things and one tick, the password once', () => {
    render(<AgentOnboarding lang={Language.ID} onBack={vi.fn()} />);
    expect(document.querySelectorAll('form input:not([type="checkbox"])')).toHaveLength(4);
    expect(screen.getAllByLabelText('Kata sandi')).toHaveLength(1);
    expect(screen.queryByLabelText(/KTP$/)?.getAttribute('name')).toBe('name');
    expect(screen.queryByLabelText(/Alamat/)).toBeNull();
  });

  it('sends nothing until every answer and the consent are in', () => {
    render(<AgentOnboarding lang={Language.ID} onBack={vi.fn()} />);
    fill({ hp: '021 555' });
    next();
    expect(screen.getByText(/Pakai nomor HP Indonesia/)).toBeTruthy();
    expect(screen.getByRole('alert').textContent).toMatch(/Centang kotak ini/);
    expect(net.callPublicGateway).not.toHaveBeenCalled();
  });

  it('creates the account through the gateway with consent, referral and one phone shape', async () => {
    localStorage.setItem('SUREPATH_REF', 'SP-REF01');
    net.callPublicGateway.mockResolvedValue({ data: {}, error: null });
    render(<AgentOnboarding lang={Language.ID} onBack={vi.fn()} />);
    fill();
    fireEvent.click(screen.getByRole('checkbox'));
    next();
    expect(await screen.findByRole('heading', { name: 'Masukkan kode dari email' })).toBeTruthy();
    const [action, params] = net.callPublicGateway.mock.calls[0] as [string, { email: string; password: string; data: Record<string, unknown> }];
    expect(action).toBe('register_with_email');
    expect(params).toMatchObject({ email: 'rina@contoh.id', password: 'jualan2026' });
    expect(params.data).toMatchObject({ name: 'Rina Saputri', phone: '081234567890', role: 'AGENT', referral_code: 'SP-REF01' });
    expect(Object.keys(params.data).some(k => /consent|tnc|privacy|age/i.test(k))).toBe(true);
    expect(params.data).not.toHaveProperty('ktp');
    expect(heldSignup()).toBe('rina@contoh.id');
    expect(localStorage.getItem('sp_partner_signup')).not.toContain('jualan2026');
  });

  it('stays on step 1 with the server’s reason when the account is refused', async () => {
    net.callPublicGateway.mockResolvedValue({ error: 'Terlalu banyak percobaan. Coba lagi nanti.' });
    render(<AgentOnboarding lang={Language.ID} onBack={vi.fn()} />);
    fill();
    fireEvent.click(screen.getByRole('checkbox'));
    next();
    expect(await screen.findByText('Terlalu banyak percobaan. Coba lagi nanti.')).toBeTruthy();
    expect(heldSignup()).toBeNull();
  });

  it('comes back to the code after the phone closed the app', () => {
    holdSignup('rina@contoh.id');
    const onBack = vi.fn();
    render(<AgentOnboarding lang={Language.ID} onBack={onBack} />);
    expect(screen.getByRole('heading', { name: 'Masukkan kode dari email' })).toBeTruthy();
    expect(screen.getByText('rina@contoh.id')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Masuk' }));
    expect(onBack).toHaveBeenCalledWith('rina@contoh.id');
    expect(heldSignup()).toBeNull();
  });
});

describe('Daftar, langkah 3: perjanjian', () => {
  const rec = { id: 'x', agent_id: 'a1', agreement_no: 'SP-MITRA-1', doc_version: 'v', full_name: 'Rina Saputri', ktp_number: '3174010101900001', accepted_at: '2026-12-25T00:00:00Z' };
  const open = async (status: object = { agreement: null, required: true, activeVersion: 'v', error: null }) => {
    api.getMyAgreementStatus.mockResolvedValue(status);
    const p = { onAcceptTerms: vi.fn().mockResolvedValue('TNC-1'), onDone: vi.fn(), onLogout: vi.fn() };
    render(<AgentSignupAgreement agent={{ id: 'a1', name: 'Rina Saputri' }} lang={Language.ID} fallback={<p>memuat</p>} {...p} />);
    await waitFor(() => expect(screen.queryByText('memuat')).toBeNull());
    return p;
  };
  const readAll = () => {
    fireEvent.click(screen.getByRole('button', { name: /Baca perjanjian lengkap/ }));
    const doc = screen.getByRole('region', { name: AGREEMENT_META.title });
    Object.defineProperty(doc, 'clientHeight', { configurable: true, value: 600 });
    Object.defineProperty(doc, 'scrollHeight', { configurable: true, value: 6000 });
    return doc;
  };
  const toEnd = (doc: HTMLElement) => {
    doc.scrollTop = 5400; fireEvent.scroll(doc);
    fireEvent.click(screen.getByRole('button', { name: 'Selesai membaca' }));
  };
  const agreeButton = () => screen.getByRole('button', { name: 'SAYA SETUJU' }) as HTMLButtonElement;

  it('sums up four points, each with the clause it comes from', async () => {
    await open();
    expect(AGREEMENT_SUMMARY).toHaveLength(4);
    for (const p of AGREEMENT_SUMMARY) {
      expect(AGREEMENT_CLAUSES.some(c => c.heading.startsWith(`PASAL ${p.clause} `))).toBe(true);
      expect(screen.getByText(p.ID[0])).toBeTruthy();
      expect(screen.getByText(`Pasal ${p.clause}`)).toBeTruthy();
    }
    expect(screen.getByText(/Yang mengikat adalah perjanjian lengkapnya/)).toBeTruthy();
  });

  it('prints the whole agreement and the terms word for word', async () => {
    await open();
    const flat = (s: string) => s.replace(/\s+/g, ' ').trim();
    const shown = flat(readAll().textContent ?? '');
    for (const clause of AGREEMENT_CLAUSES) for (const p of clause.body) expect(shown).toContain(flat(p));
    for (const p of TERMS_POINTS.ID) expect(shown).toContain(flat(p));
  });

  it('opens both ticks only after the end has been reached, and ticks neither itself', async () => {
    await open();
    const boxes = () => screen.getAllByRole('checkbox') as HTMLInputElement[];
    expect(boxes().map(b => [b.disabled, b.checked])).toEqual([[true, false], [true, false]]);
    const doc = readAll();
    doc.scrollTop = 900; fireEvent.scroll(doc);
    expect((screen.getByRole('button', { name: 'Gulir sampai akhir dulu' }) as HTMLButtonElement).disabled).toBe(true);
    toEnd(doc);
    expect(boxes().map(b => [b.disabled, b.checked])).toEqual([[false, false], [false, false]]);
    expect(screen.getByLabelText(AGREEMENT_CONSENT.ID)).toBeTruthy();
    expect(screen.getByLabelText(TERMS_TICK.ID)).toBeTruthy();
  });

  it('needs the name, all 16 digits and both ticks, then records terms before the agreement', async () => {
    const p = await open();
    api.acceptAgreement.mockResolvedValue({ rec, error: null });
    toEnd(readAll());
    fireEvent.change(screen.getByLabelText('Nomor KTP'), { target: { value: '3174 0101 0190 0001' } });
    fireEvent.click(screen.getByLabelText(AGREEMENT_CONSENT.ID));
    expect(agreeButton().disabled).toBe(true);
    fireEvent.click(screen.getByLabelText(TERMS_TICK.ID));
    fireEvent.change(screen.getByLabelText('Nama lengkap sesuai KTP'), { target: { value: 'R' } });
    expect(agreeButton().disabled).toBe(true);
    fireEvent.change(screen.getByLabelText('Nama lengkap sesuai KTP'), { target: { value: 'Rina Saputri' } });
    fireEvent.click(agreeButton());
    expect(await screen.findByText('SP-MITRA-1')).toBeTruthy();
    expect(api.acceptAgreement).toHaveBeenCalledWith('Rina Saputri', '3174010101900001');
    expect(p.onAcceptTerms.mock.invocationCallOrder[0]).toBeLessThan(api.acceptAgreement.mock.invocationCallOrder[0]);
    expect(screen.getByText(/buat PIN 6 angka/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Lanjut' }));
    expect(p.onDone).toHaveBeenCalledTimes(1);
  });

  it('records the terms once even when the agreement has to be retried', async () => {
    const p = await open();
    api.acceptAgreement.mockResolvedValueOnce({ rec: null, error: { code: 'X' } }).mockResolvedValueOnce({ rec, error: null });
    toEnd(readAll());
    fireEvent.change(screen.getByLabelText('Nomor KTP'), { target: { value: '3174010101900001' } });
    fireEvent.click(screen.getByLabelText(AGREEMENT_CONSENT.ID));
    fireEvent.click(screen.getByLabelText(TERMS_TICK.ID));
    fireEvent.click(agreeButton());
    expect((await screen.findByRole('alert')).textContent).toMatch(/Gagal menyimpan perjanjian/);
    fireEvent.click(agreeButton());
    expect(await screen.findByText('SP-MITRA-1')).toBeTruthy();
    expect(p.onAcceptTerms).toHaveBeenCalledTimes(1);
  });

  it('leaves without agreeing when the partner wants to', async () => {
    const p = await open();
    fireEvent.click(screen.getByRole('button', { name: 'Keluar tanpa menyetujui' }));
    expect(p.onLogout).toHaveBeenCalledTimes(1);
    expect(p.onAcceptTerms).not.toHaveBeenCalled();
  });

  it('falls back to the terms alone when the agreement is signed, not required, or unknown', async () => {
    for (const status of [
      { agreement: rec, required: true, activeVersion: 'v', error: null },
      { agreement: null, required: false, activeVersion: null, error: null },
      { agreement: null, required: true, activeVersion: null, error: 'timeout' },
    ]) {
      await open(status);
      expect(screen.queryByText('Perjanjian mitra')).toBeNull();
      expect((screen.getByRole('button', { name: /Setuju & Lanjutkan/ }) as HTMLButtonElement).disabled).toBe(true);
      cleanup();
    }
  });

  it('shares one consent path with the gate inside the app', () => {
    for (const f of ['components/agent/AgentAgreementGate.tsx', 'components/agent/AgentSignupAgreement.tsx']) {
      expect(read(f)).toContain('useAgreementConsent({');
      expect(read(f)).not.toMatch(/[^.]acceptAgreement\(/);
    }
  });
});

describe('Kartu Kenali aplikasi', () => {
  it('opens the tour or goes away, as the partner chooses', async () => {
    const onOpen = vi.fn(); const onDismiss = vi.fn();
    render(<AgentIntroCard lang={Language.ID} onOpen={onOpen} onDismiss={onDismiss} />);
    fireEvent.click(await screen.findByRole('button', { name: /Kenali aplikasi/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Tutup kartu ini' }));
    expect([onOpen.mock.calls.length, onDismiss.mock.calls.length]).toEqual([1, 1]);
  });

  it('stays hidden when admin switched the introduction off', async () => {
    api.fetchWebsiteSection.mockResolvedValue({ is_visible: false });
    const { container } = render(<AgentIntroCard lang={Language.ID} onOpen={vi.fn()} onDismiss={vi.fn()} />);
    await waitFor(() => expect(api.fetchWebsiteSection).toHaveBeenCalledWith('onboarding'));
    await Promise.resolve();
    expect(container.innerHTML).toBe('');
  });
});

describe('Alamat pada pencairan pertama', () => {
  const docs = ['ktp', 'selfie_ktp', 'buku_tabungan'].map(type => ({ type, present: true, status: 'SUBMITTED' }));
  const server = (address: string | null, saved = true) => net.callGateway.mockImplementation(async (action: string) => {
    if (action === 'get_my_profile') return address === null ? { error: 'x' } : { data: { address } };
    if (action === 'update_my_profile') return saved ? { data: {} } : { error: 'x' };
    return { data: { complete: true, docs } };
  });
  const go = () => screen.getByRole('button', { name: 'Lanjutkan pencairan' }) as HTMLButtonElement;

  it('asks once when the profile has none, saves it, then continues', async () => {
    server('');
    const onComplete = vi.fn();
    render(<AgentKycSheet open reason="withdrawal" onClose={vi.fn()} onComplete={onComplete} />);
    const field = await screen.findByLabelText('Alamat tinggal');
    await screen.findByText('3 dari 3 foto');
    expect(go().disabled).toBe(true);
    fireEvent.change(field, { target: { value: ' Jalan Melati 5, Tebet, Jakarta ' } });
    fireEvent.click(go());
    await waitFor(() => expect(onComplete).toHaveBeenCalledTimes(1));
    expect(net.callGateway).toHaveBeenCalledWith('update_my_profile', { address: 'Jalan Melati 5, Tebet, Jakarta' });
  });

  it('says so when the address could not be saved', async () => {
    server('', false);
    const onComplete = vi.fn();
    render(<AgentKycSheet open reason="withdrawal" onClose={vi.fn()} onComplete={onComplete} />);
    fireEvent.change(await screen.findByLabelText('Alamat tinggal'), { target: { value: 'Jalan Melati 5, Jakarta' } });
    await screen.findByText('3 dari 3 foto');
    fireEvent.click(go());
    expect((await screen.findByRole('alert')).textContent).toMatch(/belum tersimpan/);
    expect(onComplete).not.toHaveBeenCalled();
  });

  it('does not ask when it is known, cannot be read, or nothing is being withdrawn', async () => {
    for (const [address, reason] of [['Jalan Melati 5', 'withdrawal'], [null, 'withdrawal'], ['', 'reminder']] as const) {
      server(address);
      render(<AgentKycSheet open reason={reason} onClose={vi.fn()} />);
      const sheet = within(await screen.findByRole('dialog'));
      await sheet.findByText('3 dari 3 foto');
      expect(sheet.queryByLabelText('Alamat tinggal')).toBeNull();
      cleanup();
    }
  });
});

describe('Alur setelah mendaftar', () => {
  const app = read('App.tsx');
  it('shows step 3 before the PIN check and only to partners', () => {
    const consent = app.indexOf('if (showTc && currentUser');
    expect(consent).toBeGreaterThan(0);
    expect(consent).toBeLessThan(app.indexOf('if (pinChecking && agentUserId) return'));
    expect(consent).toBeLessThan(app.indexOf('if (pinGate && agentUserId)'));
    expect(app).toContain('if (currentUser.role !== UserRole.AGENT) return <TermsModal');
  });

  it('never opens the introduction by itself', () => {
    const portal = read('components/agent/AgentPortal.tsx');
    expect(portal).toContain('const [showOnboarding, setShowOnboarding] = useState(false);');
    expect(portal).toContain('introPending && activeTab === \'home\' && <AgentIntroCard');
  });

  it('forgets the remembered account when the account is deleted', () => {
    expect(read('components/shared/DeleteAccountSheet.tsx')).toContain('forgetPartner();');
  });

  it('keeps the customer sign-in apart from the partner screens', () => {
    const gate = read('components/AuthGate.tsx');
    expect(gate).toContain('const isAgentPortal = intendedRole === UserRole.AGENT;');
    expect(UserRole.AGENT).not.toBe(UserRole.CUSTOMER);
  });
});

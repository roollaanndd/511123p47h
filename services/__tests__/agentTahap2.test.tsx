// v2.76.0 (Tahap 2): Pathy di bar atas, Beranda dua wajah, jual polis dari
// kamera, pilih asuransi yang ringkas, dan satu jalan mundur.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import React from 'react';
import { Language } from '../../types';

const { getExpiringPolicies, extractStnkOcr } = vi.hoisted(() => ({ getExpiringPolicies: vi.fn(), extractStnkOcr: vi.fn() }));
vi.mock('../supabaseService', () => ({
  getExpiringPolicies,
  addClient: vi.fn(), createPolicyOrder: vi.fn(), addNotification: vi.fn(), getProductConfig: vi.fn().mockResolvedValue(null),
  listPurchasableInsurerProducts: vi.fn().mockResolvedValue([]),
  getMyTierProgress: vi.fn().mockResolvedValue(null),
}));
vi.mock('../stnkOcr', () => ({ extractStnkOcr }));
vi.mock('../pathyVision', () => ({ pathyAnalyzeVehiclePhotos: vi.fn() }));
vi.mock('../geminiService', () => ({ validateVehiclePhoto: vi.fn(), compressImageBase64: vi.fn(async (x: string) => x) }));
vi.mock('../../components/agent/AgentPromoBanner', () => ({ default: () => null }));
vi.mock('../../components/agent/AgentInstallNudge', () => ({ AgentInstallCard: () => null }));

import AgentHome from '../../components/agent/AgentHome';
import AgentToday from '../../components/agent/AgentToday';
import { AgentOnboardingChecklistCard } from '../../components/agent/AgentVerificationPending';
import VehicleUnderwritingWizard from '../../components/agent/VehicleUnderwritingWizard';
import InsurerChoiceList, { estimatedRowTotal, type InsurerChoiceRow } from '../../components/agent/purchase/InsurerChoiceList';
import AgStepHeader from '../../components/agent/ui/AgStepHeader';
import { AgFocusBarProvider, useFocusBar, type AgFocusBarState } from '../../components/agent/ui/focusBar';
import { AgTopBar } from '../../components/agent/ui/shell';
import { applyInsurerFees } from '../insurerFees';
import { AGENT_APPLICATION_FEE } from '../agentFees';
import { buildOnboardingChecklist } from '../agentOnboardingChecklist';

const ROOT = join(__dirname, '..', '..');
const read = (rel: string) => readFileSync(join(ROOT, rel), 'utf8');
// Hari dihitung menurut WIB, sama dengan layarnya; jam server tes bisa masih kemarin.
const inDays = (n: number) => new Date(Date.now() + 7 * 3600_000 + n * 86400_000).toISOString().slice(0, 10);

beforeEach(() => { localStorage.clear(); sessionStorage.clear(); getExpiringPolicies.mockReset().mockResolvedValue([]); extractStnkOcr.mockReset(); });
afterEach(cleanup);

describe('Pathy di bar atas', () => {
  const bar = { eyebrow: 'Halo', title: 'Rina', initial: 'R', unreadCount: 3, onAvatarClick: vi.fn(), labels: { notifications: 'Notifikasi', pathy: 'Tanya Pathy', profile: 'Akun' } };

  it('opens Pathy from the top bar, and nothing floats over the content any more', () => {
    const onPathy = vi.fn();
    render(<AgTopBar {...bar} onBellClick={vi.fn()} onPathy={onPathy} />);
    fireEvent.click(screen.getByRole('button', { name: 'Tanya Pathy' }));
    expect(onPathy).toHaveBeenCalledTimes(1);
    expect(read('components/agent/AgentPortal.tsx')).toMatch(/<PathyChat lang=\{lang\} hideLauncher currentUser/);
  });

  it('leaves only the help button in a selling flow', () => {
    render(<AgTopBar {...bar} onPathy={vi.fn()} leading={{ kind: 'close', label: 'Tutup', onPress: vi.fn() }} />);
    expect(screen.queryByRole('button', { name: /Notifikasi/ })).toBeNull();
    expect(screen.getByRole('button', { name: 'Tutup' })).toBeTruthy();
  });
});

describe('Satu jalan mundur', () => {
  const Flow: React.FC<{ step: number; back: () => void }> = ({ step, back }) => {
    const inBar = useFocusBar({ title: step === 0 ? 'Jual polis mobil' : 'Pilih asuransi', onBack: step === 0 ? undefined : back });
    return <AgStepHeader title="Jual polis mobil" steps={['A', 'B', 'C']} current={step} onBack={back} inBar={inBar} />;
  };

  it('hands the title and the back button to the top bar, and takes them back when it closes', () => {
    const seen: Array<AgFocusBarState | null> = [];
    const back = vi.fn();
    // Penyedia harus tetap sama antar render, seperti setState di portal.
    const onChange = (b: AgFocusBarState | null) => { seen.push(b); };
    const wrap = (step: number) => <AgFocusBarProvider onChange={onChange}><Flow step={step} back={back} /></AgFocusBarProvider>;
    const view = render(wrap(0));
    expect(seen.at(-1)).toMatchObject({ title: 'Jual polis mobil', onBack: undefined });
    expect(screen.queryByRole('button', { name: 'Kembali' })).toBeNull();
    view.rerender(wrap(1));
    seen.at(-1)?.onBack?.();
    expect(back).toHaveBeenCalledTimes(1);
    view.unmount();
    expect(seen.at(-1)).toBeNull();
  });

  it('shows its own title and arrow when there is no top bar around it', () => {
    const onBack = vi.fn();
    const onStepSelect = vi.fn();
    render(<AgStepHeader title="Pilih asuransi" steps={['Kendaraan', 'Asuransi', 'Foto']} current={1} onBack={onBack} onStepSelect={onStepSelect} />);
    expect(screen.getByRole('status').textContent).toBe('Langkah 2/3: Asuransi');
    fireEvent.click(screen.getByRole('button', { name: 'Kembali' }));
    fireEvent.click(screen.getByRole('button', { name: /Kendaraan/ }));
    expect(onBack).toHaveBeenCalledTimes(1);
    expect(onStepSelect).toHaveBeenCalledWith(0);
  });
});

describe('Beranda dua wajah', () => {
  const zero = { policiesCount: 0, clientsCount: 0, totalCommissionMonth: 0, pendingCommission: 0 };
  const home = (props: Partial<React.ComponentProps<typeof AgentHome>> = {}) => {
    const onNavigate = vi.fn();
    return { onNavigate, ...render(<AgentHome agent={{}} agentId="a-1" stats={zero} recentCommissions={[]} onNavigate={onNavigate} lang={Language.ID} walletBalance={0} {...props} />) };
  };

  it('gives a new partner one next step and no empty numbers', () => {
    const { onNavigate, container } = home();
    expect(screen.getByRole('heading', { name: 'Jual polis pertama Anda' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Mulai dari foto STNK' }));
    expect(onNavigate).toHaveBeenCalledWith('quotes:buy:CAR');
    expect(container.querySelectorAll('.ag-btn--primary, [data-primary="true"]').length).toBe(1);
    expect(container.querySelector('.agb-stats')).toBeNull();
    expect(screen.queryByText('Kinerja Anda')).toBeNull();
    expect(screen.queryByText('Belum ada komisi')).toBeNull();
    // Satu pintu jual (v2.110.0): motor dan alat hitung ada di dalamnya, bukan di Beranda.
    expect(screen.queryByRole('button', { name: /^Beli polis/ })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Klien' }));
    expect(onNavigate).toHaveBeenCalledWith('clients');
  });

  it('puts the first sale above the account review once orders are open', () => {
    home({ notices: <p>Operator sedang meninjau</p> });
    const sale = screen.getByRole('heading', { name: 'Jual polis pertama Anda' });
    expect(sale.compareDocumentPosition(screen.getByText('Operator sedang meninjau')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('puts finishing the account first while orders are still locked', () => {
    home({ orderLocked: true, notices: <p>isi nomor HP</p> });
    expect(screen.getByText('isi nomor HP')).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Jual polis pertama Anda' })).toBeNull();
  });

  it('never mistakes a failed load, or a paid partner, for a new one', () => {
    const failed = home({ loadFailed: true });
    expect(failed.container.querySelector('.agb-actions')).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Jual polis pertama Anda' })).toBeNull();
    cleanup();
    expect(home({ walletBalance: 150_000 }).container.querySelector('.agb-stats')).toBeTruthy();
    cleanup();
    expect(home({ stats: { ...zero, policiesCount: 1 } }).container.querySelector('.agb-stats')).toBeTruthy();
  });

  it('speaks to the partner as "Anda", never "kamu" or "-mu"', () => {
    for (const f of ['AgentHome.tsx', 'AgentToday.tsx', 'AgentVerificationPending.tsx']) {
      expect(read(`components/agent/${f}`), f).not.toMatch(/\b(kamu|pertamamu|komisimu|klienmu|akunmu)\b/i);
    }
  });
});

describe('Hari ini', () => {
  const today = (props: Partial<React.ComponentProps<typeof AgentToday>> = {}) => {
    const onNavigate = vi.fn();
    return { onNavigate, ...render(<AgentToday agentId={`a-${Math.random()}`} lang={Language.ID} onNavigate={onNavigate} draftProduct={null} pendingCount={0} {...props} />) };
  };

  it('stays away when nothing waits', async () => {
    const { container } = today();
    await waitFor(() => expect(getExpiringPolicies).toHaveBeenCalled());
    expect(container.textContent).toBe('');
  });

  it('counts everything that waits, with one button each', async () => {
    getExpiringPolicies.mockResolvedValue([
      { id: 'p1', type: 'CAR', policy_number: 'POL-1', end_date: inDays(3), client_name_resolved: 'Sari' },
      { id: 'p2', type: 'MOTORCYCLE', policy_number: 'POL-2', end_date: inDays(0), client_name_resolved: '' },
      { id: 'p3', type: 'CAR', policy_number: 'POL-3', end_date: inDays(200), client_name_resolved: 'Masih lama' },
    ]);
    const { onNavigate } = today({ draftProduct: 'CAR', pendingCount: 2 });
    expect(await screen.findByRole('heading', { name: 'Hari ini, 4 hal' })).toBeTruthy();
    expect(screen.getByText('Polis mobil berakhir 3 hari lagi')).toBeTruthy();
    expect(screen.getByText('Polis motor berakhir hari ini')).toBeTruthy();
    expect(screen.queryByText('Masih lama')).toBeNull();
    const offer = screen.getByRole('link', { name: 'Tawarkan perpanjangan ke Sari lewat WhatsApp' });
    expect(offer.getAttribute('href')).toMatch(/^https:\/\/wa\.me\/\?text=/);
    expect(offer.getAttribute('rel')).toContain('noopener');
    expect(decodeURIComponent(offer.getAttribute('href') ?? '')).not.toMatch(/CAR|undefined|null/);
    fireEvent.click(screen.getByRole('button', { name: 'Lanjutkan' }));
    expect(onNavigate).toHaveBeenCalledWith('quotes:quote');
    fireEvent.click(screen.getByRole('button', { name: 'Lihat komisi yang menunggu' }));
    expect(onNavigate).toHaveBeenCalledWith('commission');
  });

  it('keeps the list when the renewal request fails', async () => {
    getExpiringPolicies.mockRejectedValue(new Error('offline'));
    today({ pendingCount: 1 });
    expect(await screen.findByRole('heading', { name: 'Hari ini, 1 hal' })).toBeTruthy();
  });
});

describe('Langkah akun mitra baru', () => {
  it('says what is still asked and when, and lets the partner do it early', () => {
    const onOpenStep = vi.fn();
    render(<AgentOnboardingChecklistCard lang={Language.ID} checklist={buildOnboardingChecklist({}, { agreementOk: false })} onOpenStep={onOpenStep} />);
    expect(screen.getByRole('heading', { name: 'Lengkapi akun' })).toBeTruthy();
    expect(screen.getByText('1 dari 3')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Nomor WhatsApp.*saat kirim penawaran/ }));
    fireEvent.click(screen.getByRole('button', { name: /KTP dan perjanjian.*sebelum order pertama/ }));
    expect(onOpenStep.mock.calls.map(c => c[0].opens)).toEqual(['phone', 'agreement']);
    // Yang sudah selesai bukan tombol.
    expect(screen.queryByRole('button', { name: /Email terverifikasi/ })).toBeNull();
  });

  it('does not ask again for what is already complete', () => {
    render(<AgentOnboardingChecklistCard lang={Language.ID} checklist={buildOnboardingChecklist({ phone: '0812', ktp: '3171011003900000' }, { agreementOk: true })} onOpenStep={vi.fn()} />);
    expect(screen.getByRole('heading', { name: 'Operator sedang meninjau akun Anda' })).toBeTruthy();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('tells why an ID was sent back', () => {
    render(<AgentOnboardingChecklistCard lang={Language.ID} checklist={buildOnboardingChecklist({ phone: '0812', tc_accepted: true, identity_status: 'REJECTED', identity_reject_reason: 'Foto buram' })} onOpenStep={vi.fn()} />);
    expect(screen.getByText('Catatan operator: Foto buram')).toBeTruthy();
  });
});

describe('Pilih asuransi', () => {
  const breakdown = { basePremium: 4_000_000, addonPremium: 0, adminFee: 50_000, stampDuty: 10_000, total: 4_060_000, rate: 0.02, zone: 2, category: 3, addonsDetail: {}, loadingPct: 0, loadingAmount: 0 };
  const row = (id: string, name: string, product: Record<string, unknown> = {}): InsurerChoiceRow => ({
    product: { id, insurer_id: id, insurer_code: id, insurer_name: name, base_commission_rate: 0.25, max_discount_rate: 0.25, policy_cost: 45_000, stamp_duty: 10_000, uw_rules: { deductibles: [{ label: 'Kerugian sebagian', value: 'Rp 300.000 per kejadian' }], exclusions: ['Mobil sport'] }, ...product } as never,
    evaluation: { decision: 'ACCEPT', loadingPct: 0, survey: 'PHOTOS', findings: [], vehicleAge: 1, minPhotos: 5, unconfigured: false } as never,
    breakdown: breakdown as never,
  });
  const list = (rows: InsurerChoiceRow[], props: Partial<React.ComponentProps<typeof InsurerChoiceList>> = {}) => render(
    <InsurerChoiceList rows={rows} loading={false} error={false} selectedId={null} onSelect={vi.fn()} onRetry={vi.fn()} contextLabel="All Risk Avanza 2024" tierCoinRate={0.02} {...props} />,
  );

  it('shows the amount the client really pays: insurer fees replace the defaults, plus the app fee', () => {
    const r = row('a', 'Asuransi A');
    const expected = applyInsurerFees(breakdown, r.product).total + AGENT_APPLICATION_FEE;
    expect(expected).toBe(4_061_000);
    // Bilah bawah memakai rumus yang sama, jadi angkanya tidak ditulis dua kali.
    expect(estimatedRowTotal(r)).toBe(expected);
    expect(read('components/agent/VehicleUnderwritingWizard.tsx')).toMatch(/map\(estimatedRowTotal\)/);
    const { container } = list([r]);
    expect(container.textContent).not.toMatch(/4\.061\.000/);
    expect(read('components/agent/VehicleUnderwritingWizard.tsx')).toMatch(/AGENT_APPLICATION_FEE/);
  });

  it('leaves an equal price to the bottom bar, and shows what differs on each row', () => {
    const { container } = list([row('a', 'Asuransi A'), row('b', 'Asuransi B', { uw_rules: { deductibles: [{ label: 'Kerugian sebagian', value: 'Rp 500.000 per kejadian' }] } })]);
    expect(screen.getByText(/Total bayarnya sama di 2 asuransi/)).toBeTruthy();
    expect(container.textContent).not.toMatch(/4\.061\.000/);
    expect(screen.getByText('Risiko sendiri Rp 500.000 per kejadian')).toBeTruthy();
    // Tidak ada yang bisa diurutkan, jadi tidak ada tombol urut.
    expect(screen.queryByRole('group', { name: 'Urutkan daftar asuransi' })).toBeNull();
  });

  it('puts prices on the rows, with sorting, once they differ', () => {
    list([row('a', 'Asuransi A'), row('b', 'Asuransi B', { policy_cost: 25_000, base_commission_rate: 0.1 })]);
    expect(screen.queryByText(/sama di 2 asuransi/)).toBeNull();
    const sort = within(screen.getByRole('group', { name: 'Urutkan daftar asuransi' }));
    fireEvent.click(sort.getByRole('button', { name: 'Premi termurah' }));
    expect(screen.getAllByRole('button').filter(b => /Asuransi [AB]/.test(b.textContent ?? ''))[0].textContent).toContain('Asuransi B');
    expect(sort.getByRole('button', { name: 'Komisi tertinggi' })).toBeTruthy();
  });

  it('opens details on the chosen row only, and hides every earning when the partner hides commission', () => {
    const rows = [row('a', 'Asuransi A'), row('b', 'Asuransi B', { base_commission_rate: 0.1 })];
    const shown = list(rows, { selectedId: 'a' });
    expect(shown.container.textContent).toMatch(/Komisi 25%/);
    expect(screen.getAllByText('Risiko sendiri dan pengecualian').length).toBe(1);
    cleanup();
    const hidden = list(rows, { selectedId: 'a', hideComm: true });
    expect(hidden.container.textContent).not.toMatch(/komisi|koin|diskon/i);
    cleanup();
    // Tanpa rincian lain, kartu terpilih tidak menyisakan garis kosong.
    expect(list([row('a', 'Asuransi A', { uw_rules: null })], { selectedId: 'a', hideComm: true }).container.querySelector('.agb-ins__detail')).toBeNull();
  });
});

describe('Jual polis dari kamera', () => {
  const wizard = (props: Partial<React.ComponentProps<typeof VehicleUnderwritingWizard>> = {}) => render(
    <VehicleUnderwritingWizard agentId="a-1" agent={{ name: 'Mitra' }} clients={[]} lang={Language.ID} onBack={vi.fn()} {...props} />,
  );
  const ocr = { ok: true, status: 'OK', confidence: 0.9, brand: 'Toyota', model: null, variant: null, color: 'Putih', year: 2022, plate: 'B 1234 KJT', vin: null, engineNo: null, validation: { plate: true, year: true, brand: true } };
  const upload = (container: HTMLElement) => {
    const input = container.querySelector('input[type="file"][capture="environment"]') as HTMLInputElement;
    fireEvent.change(input, { target: { files: [new File(['x'], 'stnk.jpg', { type: 'image/jpeg' })] } });
  };

  it('starts at the camera without the form or a bottom bar', () => {
    const { container } = wizard();
    expect(screen.getByRole('button', { name: 'Buka kamera untuk memotret STNK' })).toBeTruthy();
    expect(screen.queryByText('Merek')).toBeNull();
    expect(screen.queryByRole('button', { name: /Pilih Asuransi/ })).toBeNull();
    expect(container.querySelector('input[capture="environment"]')).toBeTruthy();
  });

  it('fills the form from the STNK, then lets the partner check it before any insurer shows', async () => {
    extractStnkOcr.mockResolvedValue({ ...ocr, model: 'AVANZA 1.3 E CVT' });
    const { container } = wizard();
    upload(container);
    const card = await screen.findByRole('region', { name: 'Hasil pindai STNK' });
    expect(card.textContent).toContain('STNK terbaca');
    expect(card.textContent).toContain('B 1234 KJT');
    expect(card.textContent).toContain('2022');
    expect(screen.getByText('Merek')).toBeTruthy();
    expect((screen.getByLabelText('Tahun pembuatan') as HTMLSelectElement).value).toBe('2022');
    expect((screen.getByRole('button', { name: /Pilih Asuransi/ }) as HTMLButtonElement).disabled).toBe(false);
    expect(screen.getByRole('button', { name: 'Foto ulang' })).toBeTruthy();
  });

  it('leaves what the STNK did not say empty, and shows no premium until it is filled', async () => {
    extractStnkOcr.mockResolvedValue({ ...ocr, ok: false, status: 'PARTIAL', model: 'AVANZA 1.3 E CVT', year: null, validation: { plate: true, year: false, brand: true } });
    const { container } = wizard();
    upload(container);
    expect(await screen.findByText('STNK terbaca sebagian')).toBeTruthy();
    expect(screen.getByText('Isi tahun dan nilai mobil di bawah.')).toBeTruthy();
    const year = screen.getByLabelText('Tahun pembuatan') as HTMLSelectElement;
    expect(year.value).toBe('');
    expect((screen.getByRole('button', { name: /Pilih Asuransi/ }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(year, { target: { value: '2019' } });
    expect(await screen.findByText('STNK terbaca')).toBeTruthy();
    expect((screen.getByRole('button', { name: /Pilih Asuransi/ }) as HTMLButtonElement).disabled).toBe(false);
  });

  it('stays at the camera with a clear way on when the photo cannot be read', async () => {
    extractStnkOcr.mockResolvedValue({ ...ocr, ok: false, status: 'UNCLEAR' });
    const { container } = wizard();
    upload(container);
    expect((await screen.findByRole('alert')).textContent).toMatch(/belum terbaca/);
    fireEvent.click(screen.getByRole('button', { name: 'Tanpa STNK, isi data kendaraan sendiri' }));
    expect(await screen.findByText('Merek')).toBeTruthy();
  });

  it('skips the camera when the vehicle already came from a quote', () => {
    wizard({ initialQuote: { brand: 'Toyota', model: 'Avanza' } });
    expect(screen.queryByRole('button', { name: 'Buka kamera untuk memotret STNK' })).toBeNull();
    expect(screen.getByText('Data kendaraan sudah terisi dari Penawaran.')).toBeTruthy();
  });

  it('keeps the safeguards of the last step: consent first, payment closed during review', () => {
    const src = read('components/agent/VehicleUnderwritingWizard.tsx');
    expect(src).toMatch(/\{needsManualReview \? \(\s*<SppaHandoffPanel \{\.\.\.handoff\} waitingReview \/>/);
    expect(src).toContain('safeAgentUrl(invoiceUrl)');
    expect(read('components/agent/purchase/SppaHandoffPanel.tsx')).toMatch(/\{!waitingReview && onPayOnDevice && \(/);
    // Gagal kirim: data tetap ada, dan order yang sudah bernomor tidak dikirim ulang.
    expect(src).toContain('const orderSent = step === 5 && !submitting && Boolean(orderNumber);');
    // Kode server tidak pernah tampil ke mitra; pesan aturan order tetap apa adanya.
    expect(src).toContain("setOrderError(technical ? 'Server belum menjawab. Coba lagi sebentar lagi.' : msg);");
    // Perkiraan sebelum asuransi dipilih memakai biaya aplikasi yang sama.
    expect(src).toContain('liveBreakdown.total + AGENT_APPLICATION_FEE');
  });
});

describe('Hanya tampilan', () => {
  it('adds no data access, storage, or raw HTML in the new pieces', () => {
    for (const f of ['ui/focusBar.tsx', 'ui/AgStepHeader.tsx', 'ui/StnkScanHero.tsx']) {
      expect(read(`components/agent/${f}`), f).not.toMatch(/supabase|fetch\(|localStorage|sessionStorage|dangerouslySetInnerHTML|innerHTML|eval\(/);
    }
  });
});

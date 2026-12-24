// Pathy generative UI (v2.69.0): OpenUI programs lay out server cards, never
// carry prices. Covers the server gate (pathy-agent/genui.ts), the client
// helpers, the rendered components, and prompt/library parity.
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';
import fs from 'node:fs';
import path from 'node:path';
import PathyGenUi from '../../components/shared/pathy/genui/PathyGenUi';
import { pathyGenUiSignatures } from '../../components/shared/pathy/genui/library';
import {
  defaultProgram, looksLikeMoney, planCards, referencedCardIds, withCardIds,
} from '../../components/shared/pathy/genui/program';
import { extractGenUi, genUiPromptSection, GENUI_SIGNATURES } from '../../supabase/functions/pathy-agent/genui';
import type { PathyCard } from '../website';

afterEach(() => cleanup());

const root = path.resolve(__dirname, '../..');
const read = (p: string) => fs.readFileSync(path.join(root, p), 'utf8');

const OFFERS: PathyCard = {
  id: 'c1',
  type: 'offers',
  data: {
    vehicle: { brand: 'Toyota', model: 'Avanza', year: 2021, plate: null },
    vehicleType: 'CAR', sumInsured: 200_000_000, zone: 2, rateSetVersion: 'SEOJK-6-2017',
    disclaimer: 'Estimasi indikatif, premi final ditentukan insurer.',
    options: [
      { id: 'comprehensive', label: 'Comprehensive', blurb: 'Kerusakan sebagian dan total.', ratePercent: 2.67, total: 5_390_000,
        rows: [{ label: 'Premi Dasar', amount: 5_340_000 }, { label: 'Biaya Admin', amount: 40_000 }, { label: 'Materai', amount: 10_000 }] },
      { id: 'comprehensive_plus', label: 'Comprehensive + Perluasan', blurb: 'Ditambah banjir dan gempa.', ratePercent: 2.67, total: 6_812_345,
        rows: [{ label: 'Premi Dasar', amount: 5_340_000 }, { label: 'Perluasan Banjir', amount: 1_422_345 }, { label: 'Biaya Admin', amount: 40_000 }, { label: 'Materai', amount: 10_000 }] },
      { id: 'tlo', label: 'TLO', blurb: 'Hanya kerugian total.', ratePercent: 0.47, total: 990_000,
        rows: [{ label: 'Premi Dasar', amount: 940_000 }, { label: 'Biaya Admin', amount: 40_000 }, { label: 'Materai', amount: 10_000 }] },
    ],
  },
};

const PREMIUM: PathyCard = {
  id: 'c2',
  type: 'premium',
  data: {
    coverageType: 'COMPREHENSIVE', sumInsured: 150_000_000, zone: 1, ratePercent: 3.1,
    basePremium: 4_650_000, addonPremium: 75_000, adminFee: 40_000, stampDuty: 10_000, total: 4_775_000,
    addonsDetail: { flood: 75_000, earthquake: 0 }, rateSetVersion: 'SEOJK-6-2017',
  },
};

describe('signatures: client library and edge-function prompt stay in step', () => {
  it('GENUI_SIGNATURES equals what OpenUI generates from the library', () => {
    expect(GENUI_SIGNATURES).toBe(pathyGenUiSignatures());
  });
  it('the prompt section carries the signatures and forbids numbers', () => {
    const p = genUiPromptSection();
    expect(p).toContain(GENUI_SIGNATURES);
    expect(p).toMatch(/DILARANG menulis angka/);
  });
  it('the agent prompt includes the section and numbers cards for the model', () => {
    const src = read('supabase/functions/pathy-agent/index.ts');
    expect(read('supabase/functions/pathy-agent/prompt.ts')).toContain('${genUiPromptSection()}');
    expect(src).toContain('card_ref: cardRef');
    expect(src).toContain('extractGenUi(rawContent, cards)');
  });
});

describe('extractGenUi (server gate)', () => {
  const cards = [OFFERS, PREMIUM];
  const wrap = (body: string) => `Ini opsi yang cocok.\n\n\`\`\`openui-lang\n${body}\n\`\`\``;

  it('accepts a program that only points at cards and uses known components', () => {
    const r = extractGenUi(wrap('root = Answer([q, s])\nq = QuoteCard("c1", "comprehensive_plus")\ns = NextSteps(["Buatkan proposalnya"])'), cards);
    expect(r.rejected).toBeNull();
    expect(r.ui).toContain('QuoteCard("c1"');
    expect(r.text).toBe('Ini opsi yang cocok.');
  });

  it('returns prose untouched when there is no block', () => {
    expect(extractGenUi('Halo!', cards)).toEqual({ text: 'Halo!', ui: null, rejected: null });
  });

  it.each([
    ['unknown card', 'root = Answer([q])\nq = QuoteCard("c9", "tlo")', 'unknown_card'],
    ['card the library cannot draw', 'root = Answer([q])\nq = PremiumSummary("c3")', 'unknown_card'],
    ['component on the wrong card type', 'root = Answer([q])\nq = QuoteCard("c2", "tlo")', 'wrong_card_type'],
    ['a number prop', 'root = Answer([q])\nq = Price(5390000)', 'number_literal'],
    ['money in a Note', 'root = Answer([n])\nn = Note("Totalnya Rp 5.390.000 saja")', 'money_in_text'],
    ['figure in juta', 'root = Answer([n])\nn = Note("Cuma 5 juta")', 'money_in_text'],
    ['unknown component', 'root = Answer([x])\nx = Table(["a"])', 'unknown_component'],
    ['Query tool call', 'root = Answer([x])\nx = Query("get_my_policies")', 'unknown_component'],
    ['state binding', 'root = Answer([x])\nx = Note($name)', 'bindings_not_allowed'],
    ['missing root', 'q = QuoteCard("c1", "tlo")', 'no_root'],
  ])('drops a program with %s', (_label, body, reason) => {
    const withThirdCard = [...cards, { id: 'c3', type: 'policies', data: {} }];
    const r = extractGenUi(wrap(body), withThirdCard);
    expect(r.ui).toBeNull();
    expect(r.rejected).toBe(reason);
    expect(r.text).toBe('Ini opsi yang cocok.');
  });

  it('drops an oversized program', () => {
    const lines = ['root = Answer([n])', `n = Note("${'a'.repeat(1600)}")`];
    expect(extractGenUi(wrap(lines.join('\n')), cards).rejected).toBe('too_long');
  });
});

describe('client helpers', () => {
  it('numbers cards from an older edge function the way the server does', () => {
    const out = withCardIds([{ type: 'offers', data: {} }, { type: 'premium', data: {}, id: 'c7' }]);
    expect(out.map(c => c.id)).toEqual(['c1', 'c7']);
  });
  it('finds referenced card ids', () => {
    expect([...referencedCardIds('root = Answer([a])\na = PremiumComparison("c1")\nb = QuoteCard("c2", "tlo")')]).toEqual(['c1', 'c2']);
  });
  it('builds a default layout only for drawable cards not already placed', () => {
    const cards = [OFFERS, PREMIUM, { id: 'c3', type: 'policies', data: {} } as PathyCard];
    expect(defaultProgram(cards)).toBe('root = Answer([b1, b2])\nb1 = PremiumComparison("c1")\nb2 = PremiumSummary("c2")');
    expect(defaultProgram(cards, new Set(['c1']))).toBe('root = Answer([b1])\nb1 = PremiumSummary("c2")');
    const plan = planCards(cards, 'root = Answer([q, w])\nq = QuoteCard("c1", "tlo")\nw = QuoteCard("c2", "tlo")');
    expect([...plan.claimed]).toEqual(['c1']);
    expect(plan.fallbackProgram).toBe('root = Answer([b1])\nb1 = PremiumSummary("c2")');
    expect(plan.classic.map(c => c.type)).toEqual(['policies']);
  });
  it('treats rupiah and long figures as money', () => {
    expect(looksLikeMoney('Rp 500.000')).toBe(true);
    expect(looksLikeMoney('sekitar 1.250.000')).toBe(true);
    expect(looksLikeMoney('Mulai 2 jt')).toBe(true);
    expect(looksLikeMoney('Pilih opsi yang paling lengkap')).toBe(false);
  });
});

describe('PathyGenUi rendering', () => {
  it('draws the comparison table from the server card when Pathy wrote no program', async () => {
    render(<PathyGenUi cards={[OFFERS]} en={false} />);
    expect(await screen.findByText('Banding premi')).toBeTruthy();
    expect(screen.getByText('Rp 6.812.345')).toBeTruthy();
    expect(screen.getAllByText('Rp 990.000').length).toBeGreaterThan(0);
    expect(screen.getByText('Perluasan Banjir')).toBeTruthy();
    // TLO has no flood row: shown as a dash, not a made-up zero.
    expect(screen.getAllByText('—').length).toBeGreaterThan(0);
  });

  it('renders Pathy\'s program: one quote card, numbers from the card, pick sends a chat message', async () => {
    const onAsk = vi.fn();
    render(
      <PathyGenUi
        cards={[OFFERS]}
        program={'root = Answer([n, q, s])\nn = Note("Yang ini paling lengkap.")\nq = QuoteCard("c1", "comprehensive_plus")\ns = NextSteps(["Bandingkan semua opsi"])'}
        en={false}
        onAsk={onAsk}
      />,
    );
    expect(await screen.findByText('Yang ini paling lengkap.')).toBeTruthy();
    expect(screen.getAllByText('Rp 6.812.345').length).toBeGreaterThan(0);
    // The comparison table is not drawn twice: the card is placed by the program.
    expect(screen.queryByText('Banding premi')).toBeNull();
    fireEvent.click(screen.getByText('Pilih opsi ini'));
    expect(onAsk).toHaveBeenCalledWith('Aku pilih opsi Comprehensive + Perluasan. Tolong siapkan proposalnya.');
    fireEvent.click(screen.getByText('Bandingkan semua opsi'));
    expect(onAsk).toHaveBeenCalledWith('Bandingkan semua opsi');
  });

  it('never shows money-like text a model wrote, even if it got past the server', async () => {
    render(
      <PathyGenUi
        cards={[OFFERS]}
        program={'root = Answer([n, q, s])\nn = Note("Hanya Rp 100.000!")\nq = QuoteCard("c1", "tlo")\ns = NextSteps(["Bayar Rp 5.000"])'}
        en={false}
        onAsk={() => {}}
      />,
    );
    await screen.findAllByText('TLO');
    expect(screen.queryByText(/100\.000/)).toBeNull();
    expect(screen.queryByText(/Bayar Rp/)).toBeNull();
  });

  it('falls back to the default layout when the program uses an unknown component', async () => {
    render(<PathyGenUi cards={[OFFERS]} program={'root = Answer([q, t])\nq = QuoteCard("c1", "tlo")\nt = Table("x")'} en={false} />);
    await waitFor(() => expect(screen.getByText('Banding premi')).toBeTruthy());
  });

  it('lists every premium line separately, no grouped fee label', async () => {
    render(<PathyGenUi cards={[PREMIUM]} en={false} />);
    expect(await screen.findByText('Estimasi premi')).toBeTruthy();
    expect(screen.getByText('Perluasan Banjir')).toBeTruthy();
    expect(screen.getByText('Biaya Admin')).toBeTruthy();
    expect(screen.getByText('Materai')).toBeTruthy();
    expect(screen.queryByText(/Admin \+ /)).toBeNull();
    expect(screen.getByText('Rp 4.775.000')).toBeTruthy();
    // Zero-priced add-ons are not listed.
    expect(screen.queryByText('Perluasan Gempa Bumi')).toBeNull();
  });

  it('shows no commission, coin or SurePath revenue', async () => {
    const { container } = render(<PathyGenUi cards={[OFFERS, PREMIUM]} en={false} />);
    await screen.findByText('Banding premi');
    expect(container.textContent ?? '').not.toMatch(/komisi|koin|commission|coin|pendapatan/i);
  });
});

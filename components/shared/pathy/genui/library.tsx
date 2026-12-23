/**
 * Pathy generative UI library (v2.61.0) — the ONLY components a Pathy OpenUI
 * program may use.
 *
 * Trust split, same as the classic cards: data from the server, layout from
 * the model, buttons from us.
 *  - No component accepts a number. Prices, rates and totals are read from the
 *    server card the program points at ("c1"), which pathy-agent computed from
 *    the active OJK rate set. A model cannot type a premium into the UI.
 *  - Model text (Note, NextSteps) that looks like money is dropped.
 *  - Buttons only ever send a chat message, exactly as if the user typed it.
 *  - Nothing here shows commission, coins or SurePath revenue (CLAUDE.md
 *    "Komisi agen, koin, dan pendapatan SurePath").
 *
 * The component signatures below are mirrored in the system prompt by
 * supabase/functions/pathy-agent/genui.ts; services/__tests__/pathyGenUi.test.tsx
 * fails when the two drift.
 */
import React, { createContext, useContext } from 'react';
import { createLibrary, defineComponent } from '@openuidev/react-lang';
import { z } from 'zod/v4';
import type { PathyCard } from '../../../../services/supabaseService';
import {
  GENUI_MAX_CHOICE_CHARS, GENUI_MAX_TEXT_CHARS, OFFER_OPTION_IDS, looksLikeMoney,
} from './program';

export interface GenUiContextValue {
  cards: PathyCard[];
  en: boolean;
  onAsk?: (msg: string) => void;
}

export const GenUiContext = createContext<GenUiContextValue>({ cards: [], en: false });

const rp = (n: unknown) => 'Rp ' + Math.round(Number(n) || 0).toLocaleString('id-ID');
const t = (en: boolean, id: string, e: string) => (en ? e : id);

function useCard(ref: unknown, type: string): any | null {
  const { cards } = useContext(GenUiContext);
  const card = cards.find(c => c.id === ref);
  return card && card.type === type ? card.data ?? null : null;
}

const cardRef = z.string().regex(/^c\d{1,2}$/).describe('id kartu dari hasil tool, mis. "c1"');

// ─── Shared pieces ───────────────────────────────────────────────────────────

const Shell: React.FC<{ title: string; subtitle?: string | null; children: React.ReactNode }> = ({ title, subtitle, children }) => (
  <section className="pathy-card mt-2.5 overflow-hidden">
    <header
      className="px-4 pt-3.5 pb-2"
      style={{ background: 'linear-gradient(180deg, var(--spc-accent-tint), transparent)' }}
    >
      <h3 className="text-[13px] font-semibold" style={{ color: 'var(--spc-text)' }}>{title}</h3>
      {subtitle && <p className="text-2xs mt-0.5" style={{ color: 'var(--spc-text-2)' }}>{subtitle}</p>}
    </header>
    <div className="px-4 pt-1 pb-3.5 space-y-2">{children}</div>
  </section>
);

const Line: React.FC<{ label: React.ReactNode; value: React.ReactNode; strong?: boolean }> = ({ label, value, strong }) => (
  <div className="flex items-baseline justify-between gap-3 text-[13px]">
    <span style={{ color: strong ? 'var(--spc-text)' : 'var(--spc-text-2)' }} className={strong ? 'font-semibold' : ''}>{label}</span>
    <span
      className="font-bold tabular-nums text-right"
      style={{ color: strong ? 'var(--spc-accent-ink)' : 'var(--spc-text)' }}
    >
      {value}
    </span>
  </div>
);

const Footnote: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <p className="text-2xs leading-snug pt-1" style={{ color: 'var(--spc-text-3)' }}>{children}</p>
);

const vehicleLine = (d: any, en: boolean): string | null => {
  const parts = [d?.vehicle?.brand, d?.vehicle?.model, d?.vehicle?.year].filter(Boolean).join(' ');
  const bits = [
    parts || null,
    d?.sumInsured ? `${t(en, 'Pertanggungan', 'Sum insured')} ${rp(d.sumInsured)}` : null,
    d?.zone ? `${t(en, 'Zona', 'Zone')} ${d.zone}` : null,
  ].filter(Boolean);
  return bits.length ? bits.join(' · ') : null;
};

const PickButton: React.FC<{ label: string; onPick: () => void; primary?: boolean }> = ({ label, onPick, primary }) => (
  <button
    type="button"
    onClick={onPick}
    className="w-full h-12 rounded-2xl text-[14px] font-semibold active:scale-[0.97] transition-transform duration-200"
    style={primary
      ? { background: 'var(--spc-primary)', color: 'var(--spc-on-primary)' }
      : { background: 'var(--spc-surface-2)', color: 'var(--spc-text)', border: '1px solid var(--spc-border)' }}
  >
    {label}
  </button>
);

// ─── Components ──────────────────────────────────────────────────────────────

const Answer = defineComponent({
  name: 'Answer',
  description: 'Akar jawaban. Menumpuk blok dari atas ke bawah.',
  props: z.object({
    blocks: z.array(z.any()).describe('Blok: Note, PremiumComparison, QuoteCard, PremiumSummary, NextSteps'),
  }),
  component: ({ props, renderNode }) => <div className="pathy-genui">{renderNode(props.blocks)}</div>,
});

const Note = defineComponent({
  name: 'Note',
  description: 'Satu kalimat pengantar singkat. Tanpa angka rupiah.',
  props: z.object({ text: z.string() }),
  component: ({ props }) => {
    const text = String(props.text ?? '').trim().slice(0, GENUI_MAX_TEXT_CHARS);
    if (!text || looksLikeMoney(text)) return null;
    return <p className="mt-2 text-[14px] leading-[21px]" style={{ color: 'var(--spc-text)' }}>{text}</p>;
  },
});

const PremiumComparison = defineComponent({
  name: 'PremiumComparison',
  description: 'Tabel banding semua opsi dari kartu offers (hasil compare_offers).',
  props: z.object({ card: cardRef }),
  component: ({ props }) => <PremiumComparisonView cardId={props.card} />,
});

const QuoteCard = defineComponent({
  name: 'QuoteCard',
  description: 'Kartu satu opsi dari kartu offers, dengan rincian premi dan tombol pilih.',
  props: z.object({ card: cardRef, option: z.enum(OFFER_OPTION_IDS) }),
  component: ({ props }) => <QuoteCardView cardId={props.card} optionId={props.option} />,
});

const PremiumSummary = defineComponent({
  name: 'PremiumSummary',
  description: 'Rincian satu estimasi premi dari kartu premium (hasil estimate_premium).',
  props: z.object({ card: cardRef }),
  component: ({ props }) => <PremiumSummaryView cardId={props.card} />,
});

const NextSteps = defineComponent({
  name: 'NextSteps',
  description: 'Maks. 3 pilihan balasan singkat yang dikirim sebagai pesan pengguna.',
  props: z.object({ choices: z.array(z.string()) }),
  component: ({ props }) => <NextStepsView choices={props.choices} />,
});

// ─── Views (read numbers from the server card only) ─────────────────────────

const pickMessage = (label: string, en: boolean) =>
  en ? `I'll take the ${label} option. Please prepare the proposal.`
     : `Aku pilih opsi ${label}. Tolong siapkan proposalnya.`;

export const PremiumComparisonView: React.FC<{ cardId: string }> = ({ cardId }) => {
  const { en, onAsk } = useContext(GenUiContext);
  const d = useCard(cardId, 'offers');
  const options = Array.isArray(d?.options) ? (d.options as any[]) : [];
  if (options.length === 0) return null;

  // Union of row labels, in the order the quotation slip prints them.
  const labels: string[] = [];
  for (const o of options) {
    for (const r of (o.rows ?? []) as any[]) if (!labels.includes(r.label)) labels.push(r.label);
  }
  const amount = (o: any, label: string) => ((o.rows ?? []) as any[]).find(r => r.label === label)?.amount;

  return (
    <Shell title={t(en, 'Banding premi', 'Premium comparison')} subtitle={vehicleLine(d, en)}>
      <div className="-mx-4 overflow-x-auto" role="region" aria-label={t(en, 'Tabel banding premi', 'Premium comparison table')} tabIndex={0}>
        <table className="min-w-[30rem] w-full text-[13px] border-separate border-spacing-0">
          <thead>
            <tr>
              <th scope="col" className="sticky left-0 z-10 text-left font-semibold px-4 py-2 text-2xs" style={{ background: 'var(--spc-surface)', color: 'var(--spc-text-2)' }}>
                {t(en, 'Komponen', 'Item')}
              </th>
              {options.map(o => (
                <th key={o.id} scope="col" className="text-right font-semibold px-3 py-2" style={{ color: 'var(--spc-text)' }}>
                  {o.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {labels.map(label => (
              <tr key={label}>
                <th scope="row" className="sticky left-0 z-10 text-left font-normal px-4 py-1.5 align-top" style={{ background: 'var(--spc-surface)', color: 'var(--spc-text-2)', borderTop: '1px solid var(--spc-border)' }}>
                  {label}
                </th>
                {options.map(o => {
                  const v = amount(o, label);
                  return (
                    <td key={o.id} className="text-right tabular-nums px-3 py-1.5 align-top" style={{ color: v == null ? 'var(--spc-text-3)' : 'var(--spc-text)', borderTop: '1px solid var(--spc-border)' }}>
                      {v == null ? '—' : rp(v)}
                    </td>
                  );
                })}
              </tr>
            ))}
            <tr>
              <th scope="row" className="sticky left-0 z-10 text-left font-semibold px-4 py-2" style={{ background: 'var(--spc-surface)', color: 'var(--spc-text)', borderTop: '1px solid var(--spc-border-strong, var(--spc-border))' }}>
                {t(en, 'Total estimasi', 'Estimated total')}
              </th>
              {options.map(o => (
                <td key={o.id} className="text-right tabular-nums font-bold px-3 py-2" style={{ color: 'var(--spc-accent-ink)', borderTop: '1px solid var(--spc-border-strong, var(--spc-border))' }}>
                  {rp(o.total)}
                </td>
              ))}
            </tr>
            <tr>
              <th scope="row" className="sticky left-0 z-10 text-left font-normal px-4 py-1 text-2xs" style={{ background: 'var(--spc-surface)', color: 'var(--spc-text-3)' }}>
                {t(en, 'Tarif dasar', 'Base rate')}
              </th>
              {options.map(o => (
                <td key={o.id} className="text-right tabular-nums px-3 py-1 text-2xs" style={{ color: 'var(--spc-text-3)' }}>
                  {o.ratePercent}%
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>
      {onAsk && (
        <div className="grid gap-2 pt-1" style={{ gridTemplateColumns: `repeat(${Math.min(options.length, 3)}, minmax(0, 1fr))` }}>
          {options.slice(0, 3).map((o, i) => (
            <PickButton key={o.id} primary={i === 0} label={t(en, `Pilih ${o.label}`, `Choose ${o.label}`)} onPick={() => onAsk(pickMessage(o.label, en))} />
          ))}
        </div>
      )}
      <Footnote>{d.disclaimer}</Footnote>
    </Shell>
  );
};

export const QuoteCardView: React.FC<{ cardId: string; optionId: string }> = ({ cardId, optionId }) => {
  const { en, onAsk } = useContext(GenUiContext);
  const d = useCard(cardId, 'offers');
  const o = (Array.isArray(d?.options) ? (d.options as any[]) : []).find(x => x.id === optionId);
  if (!o) return null;
  return (
    <section className="pathy-card mt-2.5 overflow-hidden">
      <div className="px-4 pt-3.5 pb-3" style={{ background: 'linear-gradient(180deg, var(--spc-accent-tint), transparent)' }}>
        <h3 className="text-[13px] font-semibold" style={{ color: 'var(--spc-text)' }}>{o.label}</h3>
        {o.blurb && <p className="text-2xs leading-snug mt-0.5" style={{ color: 'var(--spc-text-2)' }}>{o.blurb}</p>}
        <p className="mt-2 text-[28px] leading-[32px] font-bold tabular-nums tracking-[-0.01em]" style={{ color: 'var(--spc-text)' }}>
          {rp(o.total)}
        </p>
        <p className="text-2xs" style={{ color: 'var(--spc-text-2)' }}>
          {t(en, 'estimasi total per tahun', 'estimated total per year')}
          {vehicleLine(d, en) ? ` · ${vehicleLine(d, en)}` : ''}
        </p>
      </div>
      <div className="px-4 pt-1 pb-3.5 space-y-2">
        {((o.rows ?? []) as any[]).map(r => <Line key={r.label} label={r.label} value={rp(r.amount)} />)}
        <div className="pt-1.5" style={{ borderTop: '1px solid var(--spc-border)' }}>
          <Line strong label={t(en, 'Total estimasi', 'Estimated total')} value={rp(o.total)} />
        </div>
        <Footnote>{t(en, 'Tarif dasar', 'Base rate')} {o.ratePercent}% · {d.disclaimer}</Footnote>
        {onAsk && <PickButton primary label={t(en, 'Pilih opsi ini', 'Choose this option')} onPick={() => onAsk(pickMessage(o.label, en))} />}
      </div>
    </section>
  );
};

const ADDON_LABELS: Record<string, [string, string]> = {
  flood: ['Perluasan Banjir', 'Flood extension'],
  earthquake: ['Perluasan Gempa Bumi', 'Earthquake extension'],
  riot: ['Perluasan Huru-hara (SRCC)', 'Riot extension (SRCC)'],
  terrorism: ['Perluasan Terorisme & Sabotase', 'Terrorism & sabotage extension'],
  tpl: ['TPL (Tanggung Jawab Pihak Ketiga)', 'Third-party liability (TPL)'],
  paDriver: ['Kecelakaan Diri — Pengemudi', 'Personal accident — driver'],
  paPassenger: ['Kecelakaan Diri — Penumpang', 'Personal accident — passengers'],
};

export const PremiumSummaryView: React.FC<{ cardId: string }> = ({ cardId }) => {
  const { en } = useContext(GenUiContext);
  const d = useCard(cardId, 'premium');
  if (!d) return null;
  const addons = Object.entries((d.addonsDetail ?? {}) as Record<string, number>).filter(([, v]) => Number(v) > 0);
  return (
    <Shell
      title={t(en, 'Estimasi premi', 'Premium estimate')}
      subtitle={[
        d.coverageType === 'TLO' ? 'TLO' : 'Comprehensive',
        d.sumInsured ? `${t(en, 'Pertanggungan', 'Sum insured')} ${rp(d.sumInsured)}` : null,
        d.zone ? `${t(en, 'Zona', 'Zone')} ${d.zone}` : null,
      ].filter(Boolean).join(' · ')}
    >
      <Line label={`${t(en, 'Premi dasar', 'Base premium')} (${d.ratePercent}%)`} value={rp(d.basePremium)} />
      {addons.map(([k, v]) => (
        <Line key={k} label={ADDON_LABELS[k] ? t(en, ADDON_LABELS[k][0], ADDON_LABELS[k][1]) : k} value={rp(v)} />
      ))}
      <Line label={t(en, 'Biaya Admin', 'Admin fee')} value={rp(d.adminFee)} />
      <Line label={t(en, 'Materai', 'Stamp duty')} value={rp(d.stampDuty)} />
      <div className="pt-1.5" style={{ borderTop: '1px solid var(--spc-border)' }}>
        <Line strong label={t(en, 'Total estimasi', 'Estimated total')} value={rp(d.total)} />
      </div>
      <Footnote>
        {t(en,
          `Tarif OJK ${d.rateSetVersion ?? ''}. Estimasi indikatif, premi final ditentukan insurer.`,
          `OJK tariff ${d.rateSetVersion ?? ''}. Indicative estimate; the insurer sets the final premium.`)}
      </Footnote>
    </Shell>
  );
};

export const NextStepsView: React.FC<{ choices: unknown }> = ({ choices }) => {
  const { onAsk } = useContext(GenUiContext);
  const list = (Array.isArray(choices) ? choices : [])
    .map(c => String(c ?? '').trim())
    .filter(c => c && c.length <= GENUI_MAX_CHOICE_CHARS && !looksLikeMoney(c))
    .slice(0, 3);
  if (!onAsk || list.length === 0) return null;
  return (
    <div className="mt-2.5 flex flex-wrap gap-2">
      {list.map(c => (
        <button
          key={c}
          type="button"
          onClick={() => onAsk(c)}
          className="pathy-chip min-h-[44px] px-3.5 rounded-full text-[13px] font-semibold active:scale-[0.97] transition-transform duration-200"
          style={{ background: 'var(--spc-surface-2)', color: 'var(--spc-text)', border: '1px solid var(--spc-border)' }}
        >
          {c}
        </button>
      ))}
    </div>
  );
};

export const pathyGenUiLibrary = createLibrary({
  components: [Answer, Note, PremiumComparison, QuoteCard, PremiumSummary, NextSteps],
  root: 'Answer',
});

/**
 * The "Component Signatures" block of the OpenUI prompt, exactly as OpenUI
 * generates it from this library. The edge function keeps a copy
 * (GENUI_SIGNATURES in pathy-agent/genui.ts); the test compares them.
 */
export function pathyGenUiSignatures(): string {
  const prompt = pathyGenUiLibrary.prompt({});
  const start = prompt.indexOf('## Component Signatures');
  const end = prompt.indexOf('\n## ', start + 5);
  const block = prompt.slice(start, end < 0 ? undefined : end);
  return block
    .split('\n')
    .filter(l => /^[A-Z][A-Za-z]+\(/.test(l))
    .join('\n');
}

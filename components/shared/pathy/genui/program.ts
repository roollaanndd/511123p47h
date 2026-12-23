/**
 * Pathy generative UI (v2.62.0) — the parts that do not need OpenUI itself.
 *
 * Pathy can answer with a small OpenUI Lang program that LAYS OUT cards the
 * server already computed (premium comparison, quote card, next-step chips).
 * The program never carries a price: every component takes a card id ("c1")
 * and reads its numbers from that server card. See docs/PATHY_AGENT.md
 * § "Kartu generatif (OpenUI)".
 *
 * Kept free of the OpenUI import so PathyChat can decide what to render
 * without pulling the renderer chunk.
 */
import type { PathyCard } from '../../../../services/supabaseService';

/** Server card types that the OpenUI components know how to draw. */
export const GENUI_CARD_TYPES: ReadonlySet<string> = new Set(['offers', 'premium']);

/** Option ids `compare_offers` returns (supabase/functions/pathy-agent/tools.ts OFFER_SHAPES). */
export const OFFER_OPTION_IDS = ['comprehensive', 'comprehensive_plus', 'tlo'] as const;

/** Same limits the server applies in pathy-agent/genui.ts. */
export const GENUI_MAX_PROGRAM_CHARS = 1500;
export const GENUI_MAX_TEXT_CHARS = 240;
export const GENUI_MAX_CHOICE_CHARS = 40;

/**
 * Text a model writes must not look like money or a long figure. Prices live
 * on the server card; a "Rp 1.250.000" typed by the model is exactly the drift
 * the cards exist to prevent, so such text is dropped, not shown.
 */
const MONEYISH = /rp\s*\.?\s*\d|\d[\d.,]{3,}|\d+\s*(?:jt|juta|rb|ribu|k)\b/i;
export function looksLikeMoney(text: string): boolean {
  return MONEYISH.test(text);
}

/**
 * Cards from an older edge function carry no id. Ids follow the server's
 * scheme — position in the turn, from 1 — so a program written against the
 * server's ids still resolves.
 */
export function withCardIds(cards: PathyCard[] | undefined): PathyCard[] {
  return (cards ?? []).map((c, i) => (c.id ? c : { ...c, id: `c${i + 1}` }));
}

/** Card ids a program points at, e.g. `PremiumComparison("c1")` → c1. */
export function referencedCardIds(program: string | null | undefined): Set<string> {
  const out = new Set<string>();
  if (!program) return out;
  for (const m of program.matchAll(/"(c\d{1,2})"/g)) out.add(m[1]);
  return out;
}

/**
 * The layout used when Pathy wrote no program (or an older edge function is
 * live): one component per server card the library can draw, in order.
 * Cards in `exclude` are already placed by the model's program.
 */
export function defaultProgram(cards: PathyCard[], exclude: ReadonlySet<string> = new Set()): string | null {
  const blocks: string[] = [];
  const lines: string[] = [];
  for (const card of cards) {
    if (!card.id || exclude.has(card.id) || !GENUI_CARD_TYPES.has(card.type)) continue;
    const name = `b${blocks.length + 1}`;
    blocks.push(name);
    lines.push(card.type === 'offers'
      ? `${name} = PremiumComparison("${card.id}")`
      : `${name} = PremiumSummary("${card.id}")`);
  }
  if (blocks.length === 0) return null;
  return [`root = Answer([${blocks.join(', ')}])`, ...lines].join('\n');
}

/** Which card type each card-reading component draws. */
const COMPONENT_CARD_TYPE: Record<string, string> = {
  PremiumComparison: 'offers',
  QuoteCard: 'offers',
  PremiumSummary: 'premium',
};

/**
 * Card ids a program actually places: the id exists AND the component that
 * names it draws that card type. `QuoteCard("c2")` on a premium card places
 * nothing, so c2 keeps its default layout instead of vanishing.
 */
export function claimedCardIds(cards: PathyCard[], program: string | null | undefined): Set<string> {
  const out = new Set<string>();
  if (!program) return out;
  for (const m of program.matchAll(/\b(PremiumComparison|QuoteCard|PremiumSummary)\s*\(\s*"(c\d{1,2})"/g)) {
    const card = cards.find(c => c.id === m[2]);
    if (card && card.type === COMPONENT_CARD_TYPE[m[1]]) out.add(m[2]);
  }
  return out;
}

/**
 * Splits a turn's cards into what the generative layer draws and what the
 * classic card list still draws.
 */
export function planCards(cards: PathyCard[], program: string | null | undefined) {
  const usable = program && program.length <= GENUI_MAX_PROGRAM_CHARS ? program : null;
  const claimed = claimedCardIds(cards, usable);
  return {
    program: usable,
    fallbackProgram: defaultProgram(cards, claimed),
    classic: cards.filter(c => !GENUI_CARD_TYPES.has(c.type)),
    claimed,
  };
}

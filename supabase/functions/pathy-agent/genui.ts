// Pathy generative UI (v2.61.0) — server half.
//
// Pathy may close an answer with a short OpenUI Lang program that LAYS OUT the
// cards this turn's tools produced: a premium comparison table, one quote
// card, a few reply chips. The client renders it with
// components/shared/pathy/genui (OpenUI, @openuidev/react-lang).
//
// The program never carries a price. Every component takes a card id ("c1")
// and the client reads the numbers from that card, which the tools computed
// from the active OJK rate set. This file is the gate: a program that names an
// unknown component, points at a card that does not exist, contains a number,
// or puts money-like text in a string is dropped whole, and the client falls
// back to its default layout. The model's prose still goes out as `reply`.
//
// Pure TypeScript, no Deno or npm imports, so the Vitest suite can import it
// (services/__tests__/pathyGenUi.test.tsx).

/**
 * Component signatures exactly as OpenUI generates them from the client
 * library (`pathyGenUiSignatures()` in components/shared/pathy/genui/library.tsx).
 * The test fails when the two drift; copy the new text from its message.
 */
export const GENUI_SIGNATURES = `Answer(blocks: any[]) — Akar jawaban. Menumpuk blok dari atas ke bawah.
Note(text: string) — Satu kalimat pengantar singkat. Tanpa angka rupiah.
PremiumComparison(card: string) — Tabel banding semua opsi dari kartu offers (hasil compare_offers).
QuoteCard(card: string, option: "comprehensive" | "comprehensive_plus" | "tlo") — Kartu satu opsi dari kartu offers, dengan rincian premi dan tombol pilih.
PremiumSummary(card: string) — Rincian satu estimasi premi dari kartu premium (hasil estimate_premium).
NextSteps(choices: string[]) — Maks. 3 pilihan balasan singkat yang dikirim sebagai pesan pengguna.`;

/** Card types the client library can draw (must match GENUI_CARD_TYPES on the client). */
export const GENUI_CARD_TYPES = new Set(['offers', 'premium']);

const ALLOWED_COMPONENTS = new Set(['Answer', 'Note', 'PremiumComparison', 'QuoteCard', 'PremiumSummary', 'NextSteps']);
const OPTION_IDS = new Set(['comprehensive', 'comprehensive_plus', 'tlo']);
const COMPONENT_CARD_TYPE: Record<string, string> = {
  PremiumComparison: 'offers',
  QuoteCard: 'offers',
  PremiumSummary: 'premium',
};

export const GENUI_MAX_PROGRAM_CHARS = 1500;
const MAX_STATEMENTS = 12;
const MAX_TEXT_CHARS = 240;

const MONEYISH = /rp\s*\.?\s*\d|\d[\d.,]{3,}|\d+\s*(?:jt|juta|rb|ribu|k)\b/i;

/** The system-prompt section. Kept short: it rides on every turn. */
export function genUiPromptSection(): string {
  return `TAMPILAN KARTU (OpenUI, opsional)
Setelah compare_offers atau estimate_premium, antarmuka SUDAH menampilkan kartunya otomatis. Kamu boleh menata ulang tampilannya dengan menutup jawaban memakai satu blok kode \`\`\`openui-lang. Tiap hasil tool berkartu membawa "card_ref" (mis. "c1"); hanya itu yang boleh kamu rujuk.
Komponen (argumen posisional, string pakai kutip ganda):
${GENUI_SIGNATURES}
Aturan blok:
- Baris pertama: root = Answer([...]). Satu pernyataan per baris: nama = Komponen(...). Maks. ${MAX_STATEMENTS} baris. Setiap nama harus dipakai di root.
- DILARANG menulis angka apa pun di blok (premi, tarif, tahun, nominal). Angka diambil antarmuka dari kartu.
- Note hanya untuk kalimat pendek tanpa rupiah. NextSteps maks. 3 pilihan, masing-masing maks. 40 huruf.
- Pakai QuoteCard bila pengguna minta rekomendasi atau sudah condong ke satu opsi; PremiumComparison untuk membandingkan semua opsi.
- Tanpa kartu di giliran ini, jangan tulis blok. Teks jawaban tetap ditulis di luar blok seperti biasa.
Contoh:
\`\`\`openui-lang
root = Answer([q, s])
q = QuoteCard("c1", "comprehensive_plus")
s = NextSteps(["Buatkan proposalnya", "Bandingkan semua opsi"])
\`\`\``;
}

export interface GenUiExtraction {
  /** The answer text with the program block removed. */
  text: string;
  /** The checked program, or null when there was none or it failed a check. */
  ui: string | null;
  /** Why a program was dropped (for logs/tests), null when accepted or absent. */
  rejected: string | null;
}

const FENCE = /```(?:openui-lang|openui)\s*\n([\s\S]*?)```/i;

/**
 * Splits the model reply into prose and an OpenUI program, and checks the
 * program against the cards this turn actually produced.
 */
export function extractGenUi(reply: string, cards: Array<{ id?: string; type: string }>): GenUiExtraction {
  const m = FENCE.exec(reply);
  if (!m) return { text: reply.trim(), ui: null, rejected: null };
  const text = (reply.slice(0, m.index) + reply.slice(m.index + m[0].length)).replace(/\n{3,}/g, '\n\n').trim();
  const program = m[1].trim();
  const reason = checkProgram(program, cards);
  return reason ? { text, ui: null, rejected: reason } : { text, ui: program, rejected: null };
}

function checkProgram(program: string, cards: Array<{ id?: string; type: string }>): string | null {
  if (!program) return 'empty';
  if (program.length > GENUI_MAX_PROGRAM_CHARS) return 'too_long';

  const lines = program.split('\n').map(l => l.trim()).filter(Boolean);
  if (lines.length > MAX_STATEMENTS) return 'too_many_statements';
  if (!/^root\s*=\s*Answer\s*\(/.test(lines[0])) return 'no_root';
  for (const line of lines) {
    if (!/^[a-z][A-Za-z0-9_]{0,30}\s*=\s*\S/.test(line)) return 'bad_statement';
  }

  // Every string literal is either a card ref, an option id, or short prose
  // that must not look like money.
  const drawable = new Set(cards.filter(c => c.id && GENUI_CARD_TYPES.has(c.type)).map(c => c.id as string));
  const strings = [...program.matchAll(/"((?:[^"\\\n]|\\.)*)"/g)].map(s => s[1]);
  for (const s of strings) {
    if (/^c\d{1,2}$/.test(s)) {
      if (!drawable.has(s)) return 'unknown_card';
      continue;
    }
    if (OPTION_IDS.has(s)) continue;
    if (s.length > MAX_TEXT_CHARS) return 'text_too_long';
    if (MONEYISH.test(s)) return 'money_in_text';
  }

  // Outside strings: only identifiers, component calls, brackets, commas and
  // "=". No numbers (no prop may carry a figure), no $state, no @functions.
  const bare = program.replace(/"((?:[^"\\\n]|\\.)*)"/g, '""');
  if (/[@$]/.test(bare)) return 'bindings_not_allowed';
  if (/(^|[^A-Za-z0-9_])\d/.test(bare)) return 'number_literal';
  if (!/^[A-Za-z0-9_\s=(),[\]"]*$/.test(bare)) return 'bad_character';
  for (const c of bare.matchAll(/\b([A-Z][A-Za-z0-9]*)\s*\(/g)) {
    if (!ALLOWED_COMPONENTS.has(c[1])) return 'unknown_component';
  }
  // A card-reading component must point at a card of the type it draws.
  for (const c of program.matchAll(/\b(PremiumComparison|QuoteCard|PremiumSummary)\s*\(\s*"(c\d{1,2})"/g)) {
    const card = cards.find(x => x.id === c[2]);
    if (!card || card.type !== COMPONENT_CARD_TYPE[c[1]]) return 'wrong_card_type';
  }
  return null;
}

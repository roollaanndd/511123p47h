// Bundled high-resolution official insurer logos served same-origin from
// `public/insurer-logos/*.png`. Same-origin PNGs avoid CORS failures during
// jsPDF quotation slip generation (`services/quotationSlipPdf.ts`) and work
// offline in Capacitor/Android builds as well as web & Vercel previews.

export interface OfficialInsurerLogoPreset {
  id: string;
  label: string;
  path: string;
  accent: string;
  /** Lowercased codes or name substrings that map cleanly to this brand. */
  matchTokens: readonly string[];
}

export const OFFICIAL_INSURER_LOGOS: readonly OfficialInsurerLogoPreset[] = [
  {
    id: 'zurich',
    label: 'Zurich',
    path: '/insurer-logos/zurich.png',
    accent: '#1F4EA8',
    matchTokens: ['zai', 'zurich'],
  },
  {
    id: 'tugu',
    label: 'Tugu Insurance',
    path: '/insurer-logos/tugu.png',
    accent: '#0E3A5D',
    matchTokens: ['tugu'],
  },
  {
    id: 'sompo',
    label: 'Sompo',
    path: '/insurer-logos/sompo.png',
    accent: '#C8102E',
    matchTokens: ['sompo'],
  },
  {
    id: 'sinarmas',
    label: 'Sinar Mas',
    path: '/insurer-logos/sinarmas.png',
    accent: '#D92027',
    matchTokens: ['sinarmas', 'sinar mas', 'asm'],
  },
  {
    id: 'intra',
    label: 'Intra Asia',
    path: '/insurer-logos/intra.png',
    accent: '#E11D48',
    matchTokens: ['intra', 'intra asia', 'iai'],
  },
  {
    id: 'astra',
    label: 'Asuransi Astra',
    path: '/insurer-logos/astra.png',
    accent: '#005BAC',
    matchTokens: ['asuransi_astra', 'astra', 'garda oto'],
  },
] as const;

/**
 * Matches a real SurePath insurer code or name to its bundled official hi-res
 * logo preset. Deliberately strict so unknown/custom insurers return `null`
 * and never display the wrong company's brand identity on a quotation slip.
 */
export function resolveOfficialInsurerLogo(
  code?: string | null,
  name?: string | null,
): OfficialInsurerLogoPreset | null {
  const c = (code ?? '').trim().toLowerCase();
  const n = (name ?? '').trim().toLowerCase();
  if (!c && !n) return null;

  for (const preset of OFFICIAL_INSURER_LOGOS) {
    if (c && preset.matchTokens.some(tok => c === tok)) {
      return preset;
    }
  }
  for (const preset of OFFICIAL_INSURER_LOGOS) {
    if (n && preset.matchTokens.some(tok => tok.length >= 4 && n.includes(tok))) {
      return preset;
    }
  }
  return null;
}

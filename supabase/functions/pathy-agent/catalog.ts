// pathy-agent/catalog.ts — katalog produk SurePath untuk mencegah model
// mengarang nama produk atau manfaat.

export const PRODUCTS = [
  {
    id: 'car',
    name: 'Asuransi Mobil (All Risk / TLO)',
    type: 'CAR',
    coverages: ['COMPREHENSIVE', 'TLO'],
    addons: ['flood', 'earthquake', 'srcc', 'terrorism', 'authorized_workshop', 'tpl', 'pa_driver', 'pa_passenger'],
  },
  {
    id: 'travel',
    name: 'Asuransi Perjalanan',
    type: 'TRAVEL',
    coverages: ['TRAVEL'],
    addons: [],
  },
  {
    id: 'pa',
    name: 'Asuransi Kecelakaan Diri (PA)',
    type: 'PA',
    coverages: ['PA'],
    addons: [],
  },
  {
    id: 'mpar',
    name: 'Asuransi Properti (MPAR)',
    type: 'MPAR',
    coverages: ['MPAR'],
    addons: [],
  },
  {
    id: 'health',
    name: 'Asuransi Kesehatan',
    type: 'HEALTH',
    coverages: ['HEALTH'],
    addons: [],
  },
];

export function catalogSection(): string {
  const lines = PRODUCTS.map((p) => {
    const addonList = p.addons.length > 0 ? ` (perluasan: ${p.addons.join(', ')})` : '';
    return `- ${p.name} (${p.type})${addonList}`;
  });
  return `KATALOG PRODUK SUREPATH (pilih salah satu):\n${lines.join('\n')}\n\nJangan sebutkan produk di luar daftar ini.`;
}

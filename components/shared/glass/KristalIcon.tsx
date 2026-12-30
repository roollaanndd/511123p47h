// KristalIcon.tsx — satu set ikon SurePath untuk semua portal (v2.62.0,
// DESIGN_SYSTEM.md §17.3).
//
// `KRISTAL_BY_ID` memetakan setiap ID Icon Manager (dan id menu Admin yang
// dulu memakai ikon garis Lucide) ke satu gambar keluarga Kristal. Dua tampilan
// dari gambar yang sama:
//   - <KristalIcon>  garis satu warna, mengikuti `currentColor` (Admin, B2B,
//                    Portal Asuransi, kontrol Agent App).
//   - <KristalTile>  gambar yang sama di atas ubin hijau logo yang berkilau
//                    (pengganti pelat ilustrasi lama di Agent dan Customer App).
// Gambar unggahan admin tetap menang; itu diurus pemanggil (ManagedPortalIcon,
// AgIcon, PathyNavIcon).
import React from 'react';
import '../../../src/styles/sp-kristal.css';
import { FACET, KRISTAL_DRAW } from './GlassIcons';

/** Nama gambar Kristal (kunci KRISTAL_DRAW). */
export type KristalName =
  | 'home' | 'order-unit' | 'quote' | 'bulk-import' | 'submission' | 'batches' | 'quotes' | 'payments'
  | 'documents' | 'analytics' | 'calendar' | 'workshop' | 'audit' | 'help' | 'company' | 'policy' | 'claim'
  | 'profile' | 'create' | 'upload' | 'pending' | 'commission' | 'bell' | 'network' | 'car' | 'car-shield'
  | 'motor' | 'renewal' | 'pathy' | 'chat' | 'mail' | 'withdraw' | 'trophy' | 'people' | 'box' | 'gadget'
  | 'personal-safety' | 'travel' | 'health' | 'endorse' | 'order' | 'rates' | 'insurer' | 'dashboard'
  | 'website' | 'image' | 'security' | 'settings' | 'receipt';

/**
 * ID Icon Manager / menu → gambar Kristal. Berdasarkan arti, bukan pencocokan
 * potongan kata (lihat docs/ICON_SYSTEM_AUDIT.md). Kunci `SurePathGlyph`
 * (bank, gear, shield, wallet …) ikut dipetakan supaya override `glyph` lama
 * tetap bekerja.
 */
export const KRISTAL_BY_ID: Record<string, KristalName> = {
  // Navigasi
  home: 'home', dashboard: 'dashboard', policy: 'policy', quotes: 'quotes', profile: 'profile',
  notifications: 'bell',
  // Relasi
  clients: 'people', users: 'people', user_mgmt: 'people', account_deletions: 'people', contact_leads: 'mail',
  agents: 'network', network: 'network', b2b: 'company', insurers: 'insurer', agent_agreements: 'submission',
  // Operasional
  claims: 'claim', claims_admin: 'claim', approvals: 'submission', credit_approvals: 'submission',
  payments: 'payments', transactions: 'receipt', withdraw: 'withdraw', withdrawals: 'withdraw',
  activity_log: 'audit', signup_log: 'people', workshops: 'workshop',
  // Keuangan
  commission: 'commission', commission_ledger: 'commission', manual_credit: 'commission', wallet: 'payments',
  financial: 'analytics', analytics: 'analytics', reports: 'quotes', inventory: 'documents',
  // Produk & konten
  documents: 'documents', product_config: 'box', product: 'box', policy_orders: 'order', offline_policies: 'order', endorsements: 'endorse',
  vehicle_pricelist: 'car', vehicle: 'car', ojk_rates: 'rates', b2b_fleet_rates: 'rates', b2b_plans: 'batches',
  website_editor: 'website', tier_promo: 'trophy', leaderboard: 'trophy', tnc_admin: 'quotes', portal_icons: 'image',
  renewals: 'renewal', renewal: 'renewal',
  // AI & sistem
  pathy: 'pathy', pathy_ai: 'pathy', ai_admin: 'pathy', ai_finance: 'pathy', pathy_logs: 'chat', wa_crm: 'chat',
  email_crm: 'mail', ops_console: 'analytics', security: 'security', settings: 'settings', system: 'settings',
  // Produk asuransi
  car_protection: 'car-shield', moto_protection: 'motor', travel_safe: 'travel', personal_safety: 'personal-safety',
  item_shield: 'gadget', family_health: 'health',
  // Kunci SurePathGlyph lama (override `glyph` di ManagedPortalIcon/PortalTabBar)
  bank: 'insurer', library: 'documents', trophy: 'trophy', payment: 'payments', car: 'car', travel: 'travel',
  health: 'health', shield: 'policy', quote: 'quotes', document: 'documents', people: 'people', gear: 'settings',
  bell: 'bell', box: 'box',
};

/** Gambar Kristal untuk sebuah id (atau override glyph); undefined bila tidak dikenal. */
export function kristalNameFor(id: string, glyph?: string): KristalName | undefined {
  // Arti id didahulukan; `glyph` hanya untuk id yang belum dikenal.
  if (KRISTAL_BY_ID[id]) return KRISTAL_BY_ID[id];
  if (glyph && KRISTAL_BY_ID[glyph]) return KRISTAL_BY_ID[glyph];
  return (id in KRISTAL_DRAW ? id : undefined) as KristalName | undefined;
}

/** Isi <svg> mentah untuk dipakai komponen lain (AgIcon). */
export function kristalBody(name: KristalName, facet: number = FACET): React.ReactNode {
  const draw = KRISTAL_DRAW[name] ?? KRISTAL_DRAW.pending;
  return draw(facet);
}

export interface KristalIconProps {
  /** ID Icon Manager / menu, atau nama gambar Kristal. */
  id: string;
  glyph?: string;
  size?: number;
  strokeWidth?: number;
  className?: string;
  style?: React.CSSProperties;
  /** Isi hanya bila ikon berdiri sendiri tanpa label teks. */
  title?: string;
}

/** Ikon garis Kristal satu warna. Id yang tidak dikenal memakai gambar netral (jam tunggu). */
export const KristalIcon: React.FC<KristalIconProps> = ({ id, glyph, size = 20, strokeWidth = 1.75, className = '', style, title }) => {
  const name = kristalNameFor(id, glyph) ?? 'pending';
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`sp-glass-icon sp-kristal sp-kristal--${name} ${className}`}
      style={{ flexShrink: 0, ...style }}
      role={title ? 'img' : undefined}
      aria-hidden={title ? undefined : true}
      aria-label={title}
      focusable="false"
      data-kristal={name}
    >
      {title ? <title>{title}</title> : null}
      {kristalBody(name)}
    </svg>
  );
};

export interface KristalTileProps extends Omit<KristalIconProps, 'strokeWidth'> {
  /** `solid` = ubin hijau logo (bawaan); `soft` = ubin kaca terang untuk item tidak aktif. */
  tone?: 'solid' | 'soft';
}

/** Gambar Kristal di atas ubin berkilau. Ukuran = sisi ubin; gambar ~56% darinya. */
export const KristalTile: React.FC<KristalTileProps> = ({ id, glyph, size = 32, tone = 'solid', className = '', style, title }) => {
  const glyphSize = Math.max(12, Math.round(size * 0.56));
  return (
    <span
      className={`sp-kristal-tile ${className}`}
      data-tone={tone}
      style={{ width: size, height: size, borderRadius: Math.round(size * 0.32), ...style }}
      role={title ? 'img' : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
    >
      <KristalIcon id={id} glyph={glyph} size={glyphSize} strokeWidth={size >= 56 ? 1.6 : 1.75} />
    </span>
  );
};

export default KristalIcon;

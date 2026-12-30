import React, { useEffect, useState } from 'react';
import { getPortalIconMap, subscribePortalIcons } from '../../services/portalIcons';
import { KristalTile } from './glass/KristalIcon';

/** Canonical artwork keys understood by the SurePath SVG icon library. */
export type SurePathGlyph =
  | 'pathy' | 'bank' | 'library' | 'trophy' | 'network' | 'renewal' | 'withdraw'
  | 'payment' | 'home' | 'car' | 'travel' | 'health' | 'shield' | 'wallet'
  | 'quote' | 'document' | 'people' | 'gear' | 'bell' | 'analytics' | 'box';

/**
 * Explicit ID -> artwork mapping. Upload keys remain the original IDs, while
 * fallback art is selected by meaning instead of substring guessing. This
 * avoids unrelated portal tabs silently sharing the wrong icon.
 */
const GLYPH_BY_ID: Record<string, SurePathGlyph> = {
  home: 'home', dashboard: 'home', policy: 'document', quotes: 'quote',
  profile: 'people', notifications: 'bell', clients: 'people', users: 'people',
  agents: 'network', insurers: 'bank', b2b: 'network', user_mgmt: 'people', account_deletions: 'people',
  claims: 'shield', claims_admin: 'shield', approvals: 'shield', payments: 'payment',
  withdraw: 'withdraw', withdrawals: 'withdraw', transactions: 'payment',
  activity_log: 'analytics', signup_log: 'people', commission: 'wallet', commission_ledger: 'wallet',
  financial: 'wallet', analytics: 'analytics', reports: 'document', inventory: 'library',
  documents: 'document', product_config: 'box', policy_orders: 'document',
  endorsements: 'document', vehicle_pricelist: 'car', ojk_rates: 'analytics',
  website_editor: 'library', tier_promo: 'trophy', pathy: 'pathy', ai_admin: 'pathy',
  ai_finance: 'pathy', pathy_logs: 'document', ops_console: 'analytics',
  security: 'shield', settings: 'gear', system: 'gear', product: 'box',
  car_protection: 'car', moto_protection: 'car', travel_safe: 'travel', personal_safety: 'shield',
  item_shield: 'shield', family_health: 'health',
  wallet: 'wallet', renewals: 'renewal', network: 'network', leaderboard: 'trophy', wa_crm: 'pathy',
};

type Props = {
  id: string;
  /** Optional per-screen override when the same upload key has different meaning. */
  glyph?: SurePathGlyph;
  size?: number;
  fallback?: React.ReactNode;
  className?: string;
  imageClassName?: string;
};

export default function ManagedPortalIcon({ id, glyph, size = 24, fallback, className = '', imageClassName = '' }: Props) {
  const [icons, setIcons] = useState<Record<string, string>>({});
  const [failedSrc, setFailedSrc] = useState('');
  useEffect(() => {
    const unsubscribeIcons = subscribePortalIcons(setIcons);
    getPortalIconMap().catch(() => {});
    return () => { unsubscribeIcons(); };
  }, []);
  const src = icons[id];
  useEffect(() => { setFailedSrc(''); }, [src]);
  // A stale/deleted storage URL must never leave a blank icon in navigation.
  if (src && failedSrc !== src) {
    return <img
      src={src}
      alt=""
      aria-hidden="true"
      draggable={false}
      width={size}
      height={size}
      onError={() => setFailedSrc(src)}
      className={imageClassName || className}
      style={{ width: size, height: size, objectFit: 'contain', display: 'block', flexShrink: 0 }}
    />;
  }
  // Tanpa unggahan: pemanggil yang memberi `fallback` (mis. PortalTabBar dengan
  // ikon garis) memakai fallback itu; selain itu ubin Kristal di bawah.
  if (fallback) return <>{fallback}</>;
  // Tanpa unggahan admin: ikon Kristal di atas ubin hijau logo (v2.62.0).
  // `glyph` (override per layar) didahulukan, lalu arti id.
  return <span className={className} style={{ width: size, height: size, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
    <KristalTile id={id} glyph={glyph ?? GLYPH_BY_ID[id]} size={size} className={imageClassName} />
  </span>;
}

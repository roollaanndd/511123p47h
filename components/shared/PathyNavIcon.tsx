import React, { useEffect, useState } from 'react';
import { getPortalIconMap, subscribePortalIcons } from '../../services/portalIcons';
import { KristalTile } from './glass/KristalIcon';
import { useIconStyle, LineIcon } from './iconStyle';

type Props = { id: string; size?: number; active?: boolean; className?: string };

/**
 * v2.62.0: the fallback is now the Kristal family (KristalTile: one glyph per
 * Icon Manager id on a glossy logo-green tile), shared with Admin, B2B and the
 * insurer portal. Uploaded custom art (Icon Manager) still overrides it.
 *
 * History: SurePath's bespoke illustrated icon language, rebuilt v2.7.28 as one
 * unified visual system app-wide, and re-art-directed v2.8.11 as the
 * "Aureate Emerald" premium set: roland's custom "Brand" artwork renders
 * wherever a bespoke illustration exists for the id, and every other id
 * falls back to SurePathPremiumIcon (deep-emerald plates, precision white
 * glyphs, champagne-gold accents — no cartoon faces) — never a per-icon
 * style picker, never a mismatched placeholder. Uploaded custom art (Icon
 * Manager) always overrides both.
 */
export const PathyNavIcon: React.FC<Props> = ({ id, size = 30, className = '' }) => {
  const style = useIconStyle();
  const [imageMap, setImageMap] = useState<Record<string, string>>({});
  useEffect(() => {
    if (style === 'line') return;
    const unsubscribeIcons = subscribePortalIcons(setImageMap);
    getPortalIconMap().catch(() => {});
    return () => { unsubscribeIcons(); };
  }, [style]);
  if (style === 'line') return <LineIcon id={id} size={Math.max(16, Math.min(20, Math.round(size * 0.64)))} className={className} />;
  const imageUrl = imageMap[id];
  if (imageUrl) return <img src={imageUrl} width={size} height={size} alt="" aria-hidden="true" draggable={false} className={className} style={{ objectFit: 'contain', display: 'block', flexShrink: 0 }} />;
  return <KristalTile id={id} size={size} className={className} />;
};

export default PathyNavIcon;

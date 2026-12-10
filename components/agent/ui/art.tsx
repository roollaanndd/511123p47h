import React, { useEffect, useState } from 'react';
import { useAdminIcon } from './AgIcon';

/* Ilustrasi Apps Mitra (public/art/agent/*.svg, dibangun oleh
 * scripts/art/build-agent-art.mjs). Dekoratif: alt kosong + aria-hidden,
 * informasinya selalu ada di teks di sebelahnya. */

export type AgArtName =
  | 'product-car' | 'product-motor' | 'product-travel' | 'product-pa' | 'product-gadget' | 'product-life'
  | 'hero-policy' | 'hero-clients' | 'hero-claims' | 'hero-renewals' | 'hero-network'
  | 'hero-endorse' | 'hero-rank' | 'hero-wallet' | 'hero-quote' | 'hero-scan' | 'banner-sell'
  | 'onboard-welcome' | 'onboard-quote' | 'onboard-wallet' | 'onboard-network' | 'onboard-install';

const RATIO: Record<string, number> = { product: 1, hero: 128 / 160, banner: 150 / 320, onboard: 220 / 280 };

export const AgArt: React.FC<{
  name: AgArtName;
  width: number;
  className?: string;
  style?: React.CSSProperties;
  /** Id Icon Manager admin. Bila admin mengunggah gambar untuk id ini, gambar admin
   *  yang tampil menggantikan ilustrasi (sama seperti AgIcon). */
  managedId?: string;
}> = ({ name, width, className, style, managedId }) => {
  const adminSrc = useAdminIcon(managedId);
  const [failed, setFailed] = useState(false);
  useEffect(() => { setFailed(false); }, [adminSrc]);
  const height = Math.round(width * RATIO[name.split('-')[0]]);
  const useAdmin = Boolean(adminSrc) && !failed;
  return (
    <img
      src={useAdmin ? adminSrc : `/art/agent/${name}.svg`}
      alt=""
      aria-hidden="true"
      draggable={false}
      decoding="async"
      width={width}
      height={height}
      onError={useAdmin ? () => setFailed(true) : undefined}
      className={className}
      style={useAdmin ? { objectFit: 'contain', ...style } : style}
    />
  );
};

export default AgArt;

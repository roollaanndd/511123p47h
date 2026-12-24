// PortalSideRail.tsx — navigasi samping DNA SurePath untuk portal di layar lebar (v2.48.0).
// Muncul mulai 1024px (lg). Di bawah itu portal tetap memakai PortalTabBar
// di bawah layar, jadi komponen ini tidak mengubah tampilan ponsel/tablet.
import React from 'react';
import type { PortalTab } from '../PortalTabBar';
import '../../../src/styles/sp-portal-dna.css';

interface RailTab {
  id: string;
  label: string;
  Icon: PortalTab['Icon'];
}

interface Props {
  tabs: RailTab[];
  activeId: string;
  onSelect: (id: string) => void;
  portalLabel: string;
  /** Mitra yang sedang masuk (co-brand), mis. nama dan logo perusahaan asuransi. */
  partnerName?: string;
  partnerLogoUrl?: string | null;
  ariaLabel?: string;
}

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map(w => w[0]?.toUpperCase() ?? '')
    .join('');
}

const PortalSideRail: React.FC<Props> = ({
  tabs, activeId, onSelect, portalLabel, partnerName, partnerLogoUrl, ariaLabel = 'Navigasi portal',
}) => {
  const [logoFailed, setLogoFailed] = React.useState(false);
  React.useEffect(() => { setLogoFailed(false); }, [partnerLogoUrl]);

  return (
    <aside className="sp-dna sp-rail" data-testid="portal-side-rail">
      <div className="sp-rail__brand">
        <img src="/logo-sm.png" alt="" className="sp-rail__logo" width={32} height={32} />
        <div className="min-w-0">
          <p className="sp-rail__name">SurePath</p>
          <p className="sp-rail__portal">{portalLabel}</p>
        </div>
      </div>

      {partnerName && (
        <div className="sp-rail__partner" aria-label={`Masuk sebagai ${partnerName}`}>
          <span className="sp-rail__partner-mark" aria-hidden>
            {partnerLogoUrl && !logoFailed ? (
              <img src={partnerLogoUrl} alt="" onError={() => setLogoFailed(true)} />
            ) : (
              initials(partnerName) || 'SP'
            )}
          </span>
          <span className="sp-rail__partner-text">
            <span className="sp-rail__partner-label">Mitra asuransi</span>
            <span className="sp-rail__partner-name">{partnerName}</span>
          </span>
        </div>
      )}

      <nav aria-label={ariaLabel}>
        <ul className="sp-rail__list">
          {tabs.map(({ id, label, Icon }) => {
            const active = id === activeId;
            return (
              <li key={id}>
                <button
                  type="button"
                  className="sp-rail__item"
                  aria-current={active ? 'page' : undefined}
                  onClick={() => onSelect(id)}
                >
                  <Icon size={20} />
                  <span>{label}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </nav>
    </aside>
  );
};

export default PortalSideRail;

import React, { useEffect, useState } from 'react';
import { ChevronRight, Phone } from 'lucide-react';
import { AgChip, AgGlass, AgTile, type AgChipTone } from './ui/kit';
import { Language } from '../../types';
import { getExpiringPolicies, type SpPolicy } from '../../services/supabaseService';

interface Props {
  agentId: string;
  lang: Language;
  onNavigate: (tab: string) => void;
}

type ExpiringPolicy = SpPolicy & { client_name_resolved: string };

function daysUntil(dateStr: string): number {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const end = new Date(dateStr);
  end.setHours(0, 0, 0, 0);
  return Math.round((end.getTime() - today.getTime()) / 86400000);
}

/** Merah ≤7 hari, oranye ≤14 hari, netral sisanya. Teks selalu menyebut harinya. */
function daysTone(days: number): AgChipTone {
  if (days <= 7) return 'danger';
  if (days <= 14) return 'spark';
  return 'mute';
}

/** Kode produk tidak pernah ditampilkan mentah, apalagi di pesan ke klien. */
const PRODUCT_NAME: Record<string, string> = { CAR: 'mobil', MOTORCYCLE: 'motor', TRAVEL: 'perjalanan', PA: 'kecelakaan diri', MPAR: 'gadget' };

function buildWAMessage(policy: ExpiringPolicy, days: number): string {
  const clientName = policy.client_name_resolved || policy.policy_number;
  const text = [
    `Halo ${clientName},`,
    ``,
    `Polis asuransi ${PRODUCT_NAME[policy.type] ? `${PRODUCT_NAME[policy.type]} ` : ''}Anda (No. ${policy.policy_number ?? '-'}) akan berakhir dalam ${days} hari (${policy.end_date}).`,
    ``,
    `Segera hubungi kami untuk proses renewal agar perlindungan Anda tetap aktif.`,
    ``,
    `Terima kasih,`,
    `Mitra SurePath`,
  ].join('\n');
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

const RenewalAlerts: React.FC<Props> = ({ agentId, lang, onNavigate }) => {
  const t = (en: string, id: string) => lang === Language.EN ? en : id;

  const [policies, setPolicies] = useState<ExpiringPolicy[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let cancelled = false;
    getExpiringPolicies(agentId, 30).then((result) => {
      if (!cancelled) {
        setPolicies(result);
        setLoaded(true);
      }
    });
    return () => { cancelled = true; };
  }, [agentId]);

  if (!loaded || policies.length === 0) return null;

  const visible = policies.slice(0, 3);
  const extra = policies.length - 3;

  return (
    <AgGlass strong className="overflow-hidden">
      <div className="flex items-center justify-between gap-3 px-4 pt-4 pb-2">
        <div className="flex min-w-0 items-center gap-3">
          <AgTile icon="renewals" size={36} tone="sun" />
          <div className="min-w-0">
            <h2 className="text-base font-bold leading-tight" style={{ color: 'var(--ag-ink)' }}>
              {t('Policies ending soon', 'Polis segera berakhir')}
            </h2>
            <p className="text-xs" style={{ color: 'var(--ag-ink3)' }}>
              {t(`${policies.length} in the next 30 days`, `${policies.length} dalam 30 hari ke depan`)}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('clients')}
          className="ag-btn ag-btn--quiet ag-press -mr-2 shrink-0"
        >
          {t('View all', 'Lihat semua')} <ChevronRight size={14} aria-hidden="true" />
        </button>
      </div>

      <div className="pb-2">
        {visible.map((policy) => {
          const days = daysUntil(policy.end_date);
          const clientLabel = policy.client_name_resolved || policy.policy_number || '-';

          return (
            <div key={policy.id} className="ag-row">
              <div className="flex-1 min-w-0">
                <p className="font-semibold text-sm leading-tight truncate" style={{ color: 'var(--ag-ink)' }}>{clientLabel}</p>
                <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                  {PRODUCT_NAME[policy.type] && <AgChip tone="mute"><span className="first-letter:uppercase">{PRODUCT_NAME[policy.type]}</span></AgChip>}
                  <AgChip tone={daysTone(days)}>
                    {days <= 0
                      ? t('Ends today', 'Berakhir hari ini')
                      : t(`${days} days left`, `${days} hari lagi`)}
                  </AgChip>
                </div>
              </div>
              <a
                href={buildWAMessage(policy, days)}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={t(`Contact ${clientLabel} on WhatsApp`, `Hubungi ${clientLabel} lewat WhatsApp`)}
                className="ag-btn ag-btn--glass ag-btn--sm ag-press shrink-0"
              >
                <Phone size={14} aria-hidden="true" />
                {t('Contact', 'Hubungi')}
              </a>
            </div>
          );
        })}
      </div>

      {extra > 0 && (
        <div className="px-4 pb-4">
          <button
            type="button"
            onClick={() => onNavigate('clients')}
            className="ag-btn ag-btn--quiet ag-btn--sm ag-press -ml-2"
          >
            {t(`${extra} more`, `${extra} lainnya`)}
          </button>
        </div>
      )}
    </AgGlass>
  );
};

export default RenewalAlerts;

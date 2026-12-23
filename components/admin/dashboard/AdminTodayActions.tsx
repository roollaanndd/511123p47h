// AdminTodayActions.tsx — blok "Perlu tindakan hari ini" di atas Dashboard Admin (v2.48.0).
// Merangkum antrean yang menunggu keputusan admin dari data dashboard yang
// sudah dimuat (tanpa panggilan baru), supaya hal pertama yang dilihat
// operator adalah apa yang harus diselesaikan, bukan grafik.
import React from 'react';
import '../../../src/styles/sp-portal-dna.css';

export interface TodayActionInput {
  pendingOrders: number;
  pendingClaims: number;
  pendingWithdrawals: number;
  tierPending: number;
  /** Pengajuan polis yang sudah menunggu lebih dari 24 jam. */
  lateOrders?: number;
}

export interface TodayActionItem {
  id: string;
  label: string;
  count: number;
  tab: string;
  urgent: boolean;
}

/** Susun ubin tindakan; yang mendesak dan berisi lebih dulu. */
export function buildTodayActions(input: TodayActionInput): TodayActionItem[] {
  const items: TodayActionItem[] = [
    { id: 'orders', label: 'Ajuan polis', count: input.pendingOrders, tab: 'policy_orders', urgent: (input.lateOrders ?? 0) > 0 },
    { id: 'withdrawals', label: 'Penarikan komisi', count: input.pendingWithdrawals, tab: 'withdrawals', urgent: false },
    { id: 'claims', label: 'Klaim', count: input.pendingClaims, tab: 'claims_admin', urgent: false },
    { id: 'tier', label: 'Naik tier mitra', count: input.tierPending, tab: 'tier_promo', urgent: false },
  ];
  return items.sort((a, b) => Number(b.urgent) - Number(a.urgent) || Number(b.count > 0) - Number(a.count > 0));
}

interface Props extends TodayActionInput {
  onNavigate: (tab: string) => void;
}

const AdminTodayActions: React.FC<Props> = ({ onNavigate, ...input }) => {
  const items = buildTodayActions(input);
  const total = items.reduce((s, i) => s + i.count, 0);
  const late = input.lateOrders ?? 0;

  return (
    <section className="sp-dna sp-today" aria-labelledby="admin-today-title" data-testid="admin-today-actions">
      <div className="relative z-[1]">
        <h2 id="admin-today-title" className="sp-today__title">Perlu tindakan hari ini</h2>
        <p className="sp-today__sub">
          {total === 0
            ? 'Semua antrean kosong. Tidak ada yang menunggu keputusan Anda.'
            : late > 0
              ? `${total} hal menunggu, ${late} ajuan polis sudah lewat 24 jam.`
              : `${total} hal menunggu keputusan Anda.`}
        </p>
      </div>
      {total > 0 && (
        <div className="sp-today__grid">
          {items.map(item => (
            <button
              key={item.id}
              type="button"
              className="sp-today__item"
              data-urgent={item.urgent ? 'true' : undefined}
              onClick={() => onNavigate(item.tab)}
              aria-label={`${item.label}: ${item.count} menunggu`}
            >
              <span className="sp-today__count">{item.count}</span>
              <span className="sp-today__label">{item.label}</span>
            </button>
          ))}
        </div>
      )}
    </section>
  );
};

export default AdminTodayActions;

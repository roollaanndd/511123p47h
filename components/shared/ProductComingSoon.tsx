// ProductComingSoon.tsx — "Segera hadir" gate for the non-vehicle products.
// Admin sets the flag in Admin › Konsol Operasi › Siaran & Kendali Platform › Status Produk non-kendaraan.
// The gate wraps the purchase wizards, so the Agent app (/agapps) and the
// customer app both stop at the same screen with no way to buy.

import React, { useEffect, useState } from 'react';
import { Building2, HeartPulse, House, PawPrint, ShieldCheck, Store, Truck, type LucideIcon } from 'lucide-react';
import { DuotoneSvg, TINT, GOLD } from './duotone';
import {
  type GatedProductCode,
  type ProductAvailabilityConfig,
  GATED_PRODUCTS,
  PLANNED_PRODUCTS,
  type PlannedProductCode,
  SP_PRODUCT_AVAILABILITY_UPDATED,
  comingSoonNote,
  fetchProductAvailability,
  isProductComingSoon,
  peekProductAvailability,
} from '../../services/productAvailability';

/** Live availability. `ready` is false until the first read finishes. */
export function useProductAvailability(): { config: ProductAvailabilityConfig | null; ready: boolean } {
  const [config, setConfig] = useState<ProductAvailabilityConfig | null>(() => peekProductAvailability());
  const [ready, setReady] = useState<boolean>(() => peekProductAvailability() !== null);

  useEffect(() => {
    let alive = true;
    // A slow read must not hold a live product hostage: after 2.5 s the gate
    // opens with what it has (fail open), and closes if the read then says so.
    const timer = window.setTimeout(() => { if (alive) setReady(true); }, 2500);
    void fetchProductAvailability().then((cfg) => {
      if (!alive) return;
      setConfig(cfg);
      setReady(true);
    });
    const onUpdated = (e: Event) => {
      const detail = (e as CustomEvent<ProductAvailabilityConfig>).detail;
      if (detail && alive) setConfig(detail);
    };
    window.addEventListener(SP_PRODUCT_AVAILABILITY_UPDATED, onUpdated);
    return () => {
      alive = false;
      window.clearTimeout(timer);
      window.removeEventListener(SP_PRODUCT_AVAILABILITY_UPDATED, onUpdated);
    };
  }, []);

  return { config, ready };
}

const HourglassIcon: React.FC<{ size?: number }> = ({ size = 40 }) => (
  <DuotoneSvg size={size}>
    <path d="M14 7h20v6c0 5-4 8-10 11 6 3 10 6 10 11v6H14v-6c0-5 4-8 10-11-6-3-10-6-10-11V7z" fill={TINT} />
    <path d="M12 7h24M12 41h24M14 7v6c0 5 4 8 10 11 6-3 10-6 10-11V7M14 41v-6c0-5 4-8 10-11 6 3 10 6 10 11v6" />
    <circle cx="24" cy="34" r="3" fill={GOLD} stroke="none" />
  </DuotoneSvg>
);

/** Small pill for product tiles. */
export const ComingSoonPill: React.FC<{ className?: string }> = ({ className = '' }) => (
  <span
    className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-bold leading-none ${className}`}
    style={{ background: 'var(--ds-amber-soft, rgba(234,179,8,0.16))', color: 'var(--ds-amber-text, #854D0E)' }}
  >
    Segera hadir
  </span>
);

export const ComingSoonPanel: React.FC<{ code: GatedProductCode; note?: string; onBack: () => void }> = ({ code, note, onBack }) => {
  const meta = GATED_PRODUCTS.find(p => p.code === code);
  return (
    <div className="mx-auto max-w-md px-4 py-10" data-testid="product-coming-soon">
      <div className="rounded-[24px] border border-ds-border bg-ds-card p-6 text-center shadow-sm">
        <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl text-ds-green" style={{ background: 'var(--ds-card2)' }}>
          <HourglassIcon size={40} />
        </div>
        <ComingSoonPill />
        <h2 className="mt-3 text-lg font-bold text-ds-ink">{meta?.label ?? 'Produk ini'} segera hadir</h2>
        <p className="mt-2 text-sm leading-relaxed text-ds-ink2">
          {note?.trim()
            ? note.trim()
            : 'Produk ini belum bisa dibeli. Kami sedang menyiapkan mitra asuransinya.'}
        </p>
        <p className="mt-2 text-[13px] leading-relaxed text-ds-ink3">
          Belum ada premi yang ditagih dan belum ada polis yang terbit.
        </p>
        <button
          type="button"
          onClick={onBack}
          className="mt-5 inline-flex h-12 w-full items-center justify-center rounded-xl bg-ds-green px-4 text-sm font-bold text-ds-on-green transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ds-green focus-visible:ring-offset-2"
        >
          Kembali
        </button>
      </div>
    </div>
  );
};

/**
 * Renders `children` when the product is live; the coming-soon panel when the
 * admin has marked it "Segera hadir". Waits for the first read (max 2.5 s) so a
 * wizard never opens and then closes under the user.
 */
export const ProductComingSoonGate: React.FC<{ code: GatedProductCode; onBack: () => void; children: React.ReactNode }> = ({ code, onBack, children }) => {
  const { config, ready } = useProductAvailability();
  if (!ready) {
    return (
      <div className="flex min-h-[40vh] items-center justify-center" role="status" aria-busy="true">
        <span className="h-6 w-6 animate-spin rounded-full border-2 border-ds-border border-t-ds-green" />
        <span className="sr-only">Memuat produk…</span>
      </div>
    );
  }
  if (isProductComingSoon(config, code)) {
    return <ComingSoonPanel code={code} note={comingSoonNote(config, code)} onBack={onBack} />;
  }
  return <>{children}</>;
};

/** Wraps a purchase wizard so every place that mounts it gets the gate. */
export function withComingSoonGate<P extends object>(
  Wizard: React.ComponentType<P>,
  code: GatedProductCode,
  pickBack: (props: P) => () => void,
): React.FC<P> {
  const Gated: React.FC<P> = (props) => (
    <ProductComingSoonGate code={code} onBack={pickBack(props)}>
      <Wizard {...props} />
    </ProductComingSoonGate>
  );
  Gated.displayName = `ComingSoonGate(${Wizard.displayName || Wizard.name || code})`;
  return Gated;
}

const PLANNED_ICON: Record<PlannedProductCode, LucideIcon> = {
  HOME: House,
  SHOP: Store,
  PROPERTY: Building2,
  CARGO: Truck,
  PET: PawPrint,
  HEALTH: HeartPulse,
  CYBER: ShieldCheck,
};

/**
 * Products announced as "Segera hadir" that have no buy flow yet (Rumah, Toko
 * & Usaha, Properti, Kargo, Hewan peliharaan, Kesehatan, Siber). Read-only
 * cards: nothing to tap, no price, no promise of a date. A product leaves this
 * list on its own once it gets a buy flow and the admin sets it to "Dijual".
 */
export const UpcomingProductsList: React.FC<{
  config: ProductAvailabilityConfig | null;
  exclude?: ReadonlyArray<PlannedProductCode>;
  title?: string;
  className?: string;
}> = ({ config, exclude = [], title = 'Segera hadir', className = '' }) => {
  const items = PLANNED_PRODUCTS.filter(p => !exclude.includes(p.code as PlannedProductCode) && isProductComingSoon(config, p.code));
  if (items.length === 0) return null;
  return (
    <section className={className} aria-labelledby="upcoming-products-title" data-testid="upcoming-products">
      <div className="mb-2 flex items-center justify-between gap-2">
        <h3 id="upcoming-products-title" className="text-xs font-bold text-ds-ink2">{title}</h3>
        <span className="text-[11px] text-ds-ink3">Belum bisa dibeli</span>
      </div>
      <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {items.map(({ code, label, desc }) => {
          const Icon = PLANNED_ICON[code as PlannedProductCode];
          return (
            <li key={code} className="flex items-start gap-2.5 rounded-xl border border-ds-border bg-ds-card p-3">
              <span className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg text-ds-green" style={{ background: 'var(--ds-card2)' }} aria-hidden="true">
                <Icon size={18} strokeWidth={1.8} />
              </span>
              <span className="min-w-0">
                <span className="block text-xs font-bold leading-tight text-ds-ink">{label}</span>
                <span className="mt-0.5 block text-[11px] leading-snug text-ds-ink3">{desc}</span>
                <ComingSoonPill className="mt-1.5" />
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
};

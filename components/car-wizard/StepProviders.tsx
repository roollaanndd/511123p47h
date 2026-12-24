import React, { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { formatIDR, keepAmounts } from './WizardUI';
import { InsurerLogo, INSURER_BRANDS } from '../shared/InsurerLogos';
import PremiumLinesList from '../shared/PremiumLinesList';
import { Button, EmptyState, Skeleton } from '../ui';
import type { SpInsurerProduct } from '../../services/dbTypes';
import type { PremiumLine } from '../../services/premiumLines';
import type { CustomerCarPricing } from '../../services/customerCarPricing';
import type { UwEvaluation } from '../../supabase/functions/_shared/underwriting';
import { Notice } from './parts';

interface StepProvidersProps {
  /** Produk aktif, urutan admin dengan yang layak di depan. */
  products: SpInsurerProduct[];
  assessments: Record<string, UwEvaluation>;
  /** Harga lengkap tiap produk, rumus sama dengan total yang ditagih. */
  prices: Record<string, CustomerCarPricing>;
  linesFor: (product: SpInsurerProduct) => PremiumLine[];
  loading: boolean;
  loadError: boolean;
  onRetry: () => void;
  hasPrice: boolean;
  onEditVehicle: () => void;
  selectedId: string | null;
  onSelect: (id: string) => void;
}

/** Satu baris yang membedakan asuransi ini. Hanya dari data yang benar-benar ada. */
function differenceLine(p: SpInsurerProduct, ev: UwEvaluation | undefined, price: CustomerCarPricing | undefined, cheapest: boolean): string {
  if (ev?.decision === 'REFER') return 'Perlu persetujuan asuransi dulu';
  if (cheapest) return 'Total paling murah';
  if (price && price.loadingPct > 0) return `Termasuk tambahan usia mobil ${price.loadingPct}%`;
  const own = p.uw_rules?.deductibles?.[0];
  if (own) return keepAmounts(`Risiko sendiri: ${own.label.toLowerCase()} ${own.value}`);
  const bullet = p.insurer_highlight_bullets?.[0] ?? p.benefits?.[0] ?? p.advantages?.[0];
  if (bullet) return bullet;
  return `Biaya polis ${formatIDR(price?.adminFee ?? p.policy_cost)}`;
}

const List: React.FC<{ title: string; items?: string[] | null }> = ({ title, items }) => (items?.length ? (
  <div>
    <h3 className="text-sm font-bold text-ds-ink">{title}</h3>
    <ul className="mt-1 list-disc space-y-1 pl-5 text-sm leading-normal text-ds-ink2">{items.map((x) => <li key={x}>{x}</li>)}</ul>
  </div>
) : null);

const Logo: React.FC<{ p: SpInsurerProduct }> = ({ p }) => (
  <span className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-ds-border" style={{ background: INSURER_BRANDS[(p.insurer_code ?? '').toLowerCase()]?.bg ?? '#fff' }}>
    {p.insurer_logo_url
      ? <img src={p.insurer_logo_url} alt="" className="h-full w-full object-contain p-1" />
      : <InsurerLogo id={p.insurer_code ?? p.insurer_name ?? p.id} size={28} />}
  </span>
);

const StepProviders: React.FC<StepProvidersProps> = ({
  products, assessments, prices, linesFor, loading, loadError, onRetry, hasPrice, onEditVehicle, selectedId, onSelect,
}) => {
  const [open, setOpen] = useState<string | null>(null);
  const [cheapestFirst, setCheapestFirst] = useState(false);

  if (!hasPrice) {
    return (
      <Notice tone="warn" title="Harga mobil belum diisi" action={<Button variant="secondary" onClick={onEditVehicle}>Isi harga mobil</Button>}>
        Premi dihitung dari harga mobil, jadi daftar asuransi baru muncul setelah harganya diisi.
      </Notice>
    );
  }
  if (loading) {
    return (
      <div role="status" aria-label="Memuat daftar asuransi" className="space-y-2">
        {[0, 1, 2].map((i) => (
          <div key={i} className="flex items-center gap-3 rounded-2xl border border-ds-border p-4">
            <Skeleton className="h-11 w-11 rounded-xl" />
            <div className="flex-1 space-y-2"><Skeleton className="h-4 w-1/2" /><Skeleton className="h-5 w-2/5" /><Skeleton className="h-3 w-2/3" /></div>
          </div>
        ))}
      </div>
    );
  }
  if (loadError) {
    return (
      <EmptyState pose="oops" title="Daftar asuransi belum bisa dimuat" description="Periksa koneksi internet, lalu coba lagi. Data mobil Anda tetap tersimpan." action={<Button onClick={onRetry}>Coba lagi</Button>} />
    );
  }

  const eligible = products.filter((p) => assessments[p.id]?.decision !== 'DECLINE');
  const declined = products.filter((p) => assessments[p.id]?.decision === 'DECLINE');
  if (products.length === 0) {
    return (
      <EmptyState title="Belum ada asuransi untuk pilihan ini" description="Coba ganti jenis perlindungan di langkah sebelumnya." />
    );
  }

  const totals = eligible.map((p) => prices[p.id]?.totalPayable ?? 0);
  const lowest = Math.min(...totals);
  const samePrice = eligible.length > 1 && totals.every((t) => t === lowest);
  const onlyLowest = totals.filter((t) => t === lowest).length === 1;
  const rows = cheapestFirst
    ? [...eligible].sort((a, b) => (prices[a.id]?.totalPayable ?? 0) - (prices[b.id]?.totalPayable ?? 0))
    : eligible;

  return (
    <>
      {eligible.length > 1 && (
        <div className="flex items-center justify-between gap-4">
          <p className="text-sm leading-normal text-ds-ink2">
            {samePrice
              ? `${eligible.length} asuransi bisa dipilih. Harganya sama karena mengikuti tarif OJK, jadi bandingkan syaratnya.`
              : `${eligible.length} asuransi bisa dipilih untuk mobil ini.`}
          </p>
          {!samePrice && (
            <button
              type="button"
              aria-pressed={cheapestFirst}
              onClick={() => setCheapestFirst((v) => !v)}
              className={`h-11 shrink-0 rounded-full border px-4 text-sm font-medium transition-colors ${cheapestFirst ? 'border-ds-green bg-ds-green-tint text-ds-green' : 'border-ds-border text-ds-ink2 hover:border-ds-border-strong'}`}
            >
              Termurah dulu
            </button>
          )}
        </div>
      )}

      {eligible.length === 0 && (
        <Notice tone="warn" title="Belum ada asuransi yang menerima mobil ini">
          Alasannya ada di bawah. Anda bisa mencoba jenis perlindungan lain, atau memeriksa lagi data pemakaian mobil.
        </Notice>
      )}

      {rows.length > 0 && (
        <ul aria-label="Daftar asuransi" className="space-y-2">
          {rows.map((p) => {
            const price = prices[p.id];
            const ev = assessments[p.id];
            const selected = selectedId === p.id;
            const expanded = open === p.id;
            const name = p.insurer_name ?? 'Asuransi';
            const reasons = (ev?.findings ?? []).filter((f) => f.severity !== 'DECLINE').map((f) => keepAmounts(f.message));
            return (
              <li key={p.id} className={`rounded-2xl border transition-colors ${selected ? 'border-ds-green bg-ds-green-tint ring-1 ring-inset ring-emerald-700/40' : 'border-ds-border bg-ds-card'}`}>
                <div className="flex items-stretch">
                  <button type="button" aria-pressed={selected} onClick={() => onSelect(p.id)} className="flex min-w-0 flex-1 items-center gap-3 rounded-2xl py-3 pl-3 pr-1 text-left">
                    <span aria-hidden className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 ${selected ? 'border-ds-green' : 'border-neutral-300 dark:border-white/30'}`}>
                      {selected && <span className="h-2.5 w-2.5 rounded-full bg-ds-green" />}
                    </span>
                    <Logo p={p} />
                    <span className="min-w-0 flex-1 sm:flex sm:items-center sm:justify-between sm:gap-4">
                      <span className="block min-w-0">
                        <span className="block text-sm font-medium leading-snug text-ds-ink">{name}</span>
                        <span className={`hidden text-xs font-normal leading-normal sm:block ${ev?.decision === 'REFER' ? 'text-ds-amber' : 'text-ds-ink3'}`}>{differenceLine(p, ev, price, onlyLowest && eligible.length > 1 && price?.totalPayable === lowest)}</span>
                      </span>
                      <span className="block shrink-0 whitespace-nowrap text-base font-bold tabular-nums text-ds-ink">
                        {formatIDR(price?.totalPayable ?? 0)}<span className="text-xs font-normal text-ds-ink3"> / tahun</span>
                      </span>
                      <span className={`block text-xs font-normal leading-normal sm:hidden ${ev?.decision === 'REFER' ? 'text-ds-amber' : 'text-ds-ink3'}`}>{differenceLine(p, ev, price, onlyLowest && eligible.length > 1 && price?.totalPayable === lowest)}</span>
                    </span>
                  </button>
                  <button type="button" aria-expanded={expanded} aria-label={`${expanded ? 'Tutup' : 'Lihat'} rincian ${name}`} onClick={() => setOpen(expanded ? null : p.id)} className="flex w-12 shrink-0 items-center justify-center rounded-2xl text-ds-ink3 hover:text-ds-ink">
                    <ChevronDown size={20} strokeWidth={1.75} aria-hidden className={`transition-transform ${expanded ? 'rotate-180' : ''}`} />
                  </button>
                </div>
                {expanded && (
                  <div className="space-y-4 rounded-b-2xl border-t border-ds-border bg-ds-card p-4">
                    {(p.rating || p.insurer_description) && (
                      <p className="text-sm leading-normal text-ds-ink2">{p.rating ? `Rating ${p.rating.toLocaleString('id-ID')} dari 5. ` : ''}{p.insurer_description}</p>
                    )}
                    <List title="Catatan untuk mobil Anda" items={reasons} />
                    <List title="Kelebihan" items={p.advantages?.length ? p.advantages : p.benefits?.length ? p.benefits : p.insurer_highlight_bullets} />
                    <List title="Yang perlu diperhatikan" items={p.disadvantages} />
                    {p.uw_rules?.deductibles?.length ? (
                      <div>
                        <h3 className="text-sm font-bold text-ds-ink">Risiko sendiri</h3>
                        <p className="text-xs leading-normal text-ds-ink3">Bagian biaya yang Anda bayar sendiri setiap kali klaim.</p>
                        <dl className="mt-1 divide-y divide-ds-border text-sm">
                          {p.uw_rules.deductibles.map((d) => (
                            <div key={d.label} className="flex justify-between gap-4 py-2"><dt className="text-ds-ink2">{d.label}</dt><dd className="text-right font-medium text-ds-ink">{d.value}</dd></div>
                          ))}
                        </dl>
                      </div>
                    ) : null}
                    <List title="Tidak ditanggung" items={p.uw_rules?.exclusions} />
                    <div>
                      <h3 className="text-sm font-bold text-ds-ink">Rincian harga setahun</h3>
                      <PremiumLinesList size="md" lines={linesFor(p)} total={price?.totalPayable} />
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {declined.length > 0 && (
        <details open={eligible.length === 0} className="group rounded-2xl border border-ds-border bg-ds-card">
          <summary className="flex min-h-[48px] cursor-pointer list-none items-center justify-between gap-4 px-4 text-sm font-medium text-ds-ink2 [&::-webkit-details-marker]:hidden">
            {eligible.length === 0 ? `Alasan dari ${declined.length} asuransi` : `${declined.length} asuransi belum menerima mobil ini`}
            <ChevronDown size={20} strokeWidth={1.75} aria-hidden className="shrink-0 transition-transform group-open:rotate-180" />
          </summary>
          <ul className="divide-y divide-ds-border border-t border-ds-border px-4">
            {declined.map((p) => (
              <li key={p.id} className="flex items-start gap-3 py-3">
                <Logo p={p} />
                <div className="min-w-0 text-sm leading-normal">
                  <p className="font-medium text-ds-ink">{p.insurer_name}</p>
                  {assessments[p.id].findings.filter((f) => f.severity === 'DECLINE').map((f) => <p key={f.code} className="text-ds-ink2">{keepAmounts(f.message)}</p>)}
                </div>
              </li>
            ))}
          </ul>
        </details>
      )}
    </>
  );
};

export default StepProviders;

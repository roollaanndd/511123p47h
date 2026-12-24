import React, { useEffect, useMemo, useState } from 'react';
import { X, CheckCircle, Lock, AlertTriangle } from 'lucide-react';
import { Language } from '../../types';
import {
  createPolicyOrder,
  getActiveOjkRateSet,
  listPurchasableInsurerProducts,
  upsertRenewal,
  type SpInsurerProduct,
  type SpPolicyOrder,
} from '../../services/supabaseService';
import {
  assessRenewal, buildRenewalOrder, recalculateRenewal, renewalBlocker, renewalMissing, renewalNeedsDeclarations, renewalPeriod,
  type RenewalPricing,
} from '../../services/renewalUnderwriting';
import { SPPA_DECLARATIONS, type SppaDeclarationKey } from '../../supabase/functions/_shared/insuredKyc';
import { applyOjkRateSet } from '../../services/ojkRates';
import { formatIDR } from '../car-wizard/WizardUI';

export interface RenewalModalProps {
  order: SpPolicyOrder;
  agentId: string;
  lang: Language;
  onClose: () => void;
  onSuccess: () => void;
}

function fmt(d?: string): string {
  if (!d) return '-';
  return new Date(d).toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' });
}

function SummaryRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between items-start gap-4">
      <span className="text-xs text-slate-500 dark:text-slate-400 font-medium shrink-0">{label}</span>
      <span className="text-sm font-bold text-right">{value}</span>
    </div>
  );
}

const RenewalModal: React.FC<RenewalModalProps> = ({ order, agentId, lang, onClose, onSuccess }) => {
  const t = (en: string, id: string) => lang === Language.EN ? en : id;
  const [saving, setSaving] = useState(false);
  const [done,   setDone]   = useState(false);
  const [err,    setErr]    = useState('');

  const { start: newStartStr, end: newEndStr } = renewalPeriod(order);
  const newStart = new Date(`${newStartStr}T00:00:00Z`);

  // Nasabah menyatakan ulang untuk polis baru; centang tidak pernah terisi dari order lama.
  const needsDeclarations = renewalNeedsDeclarations(order);
  const [email, setEmail] = useState(order.client_email ?? '');
  const [phone, setPhone] = useState(order.client_phone ?? '');
  const [nik, setNik] = useState(order.client_ktp ?? '');
  const [declared, setDeclared] = useState<Partial<Record<SppaDeclarationKey, boolean>>>({});
  const confirmation = { email, phone, nik, declarations: declared };

  // v2.19.1 — polis mobil dinilai ulang dengan aturan underwriting produk
  // asuransi yang sama pada tanggal mulai periode baru (kendaraan setahun
  // lebih tua: batas usia & loading usia bisa berubah).
  const isCar = order.vehicle_type === 'CAR' && !!order.insurer_id;
  const [product, setProduct] = useState<SpInsurerProduct | null>(null);
  const [productState, setProductState] = useState<'idle' | 'loading' | 'ready' | 'missing' | 'error'>(isCar ? 'loading' : 'idle');
  useEffect(() => {
    if (!isCar) return;
    let cancelled = false;
    listPurchasableInsurerProducts('CAR', String(order.coverage_type ?? 'COMPREHENSIVE'))
      .then(rows => {
        if (cancelled) return;
        const p = rows.find(r => r.insurer_id === order.insurer_id) ?? null;
        setProduct(p);
        setProductState(p ? 'ready' : 'missing');
      })
      .catch(() => { if (!cancelled) setProductState('error'); });
    return () => { cancelled = true; };
  }, [isCar, order.coverage_type, order.insurer_id]);

  const renewal = useMemo(
    () => (product ? assessRenewal(order, product, newStart) : null),
    // newStart berasal dari order.end_date
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [product, order],
  );
  const declined = renewal?.evaluation.decision === 'DECLINE';
  const blocker = renewalBlocker(order);
  const blocked = !!blocker || (isCar && (productState !== 'ready' || declined));
  // Terisi setelah server menolak premi lama karena tarif OJK sudah naik.
  const [repriced, setRepriced] = useState<RenewalPricing | null>(null);
  const oldTotal = renewal?.pricing.total_premium ?? order.total_premium;
  const pricing = repriced ?? renewal?.pricing;

  /** Hitung ulang dengan tarif terbaru; agen melihat harga barunya sebelum mengirim lagi. */
  const recalculate = async (): Promise<boolean> => {
    const rates = await getActiveOjkRateSet().catch(() => null);
    if (rates) applyOjkRateSet(rates as unknown as Parameters<typeof applyOjkRateSet>[0]);
    const next = recalculateRenewal(order, renewal);
    if (!next || next.total_premium === (pricing?.total_premium ?? order.total_premium)) return false;
    setRepriced(next);
    return true;
  };

  const handleCreate = async () => {
    if (blocked) return;
    const missing = renewalMissing(order, confirmation);
    if (missing) { setErr(missing); return; }
    setSaving(true);
    setErr('');
    try {
      const newOrder = await createPolicyOrder(buildRenewalOrder(order, agentId, confirmation, renewal, undefined, repriced));

      if (!newOrder) {
        setErr(t('Failed to create renewal order.', 'Gagal membuat order perpanjangan.'));
        setSaving(false);
        return;
      }

      await upsertRenewal({
        original_order_id: order.id,
        agent_id:          agentId,
        client_name:       order.client_name,
        client_phone:      order.client_phone,
        product_name:      order.product_name,
        expiry_date:       order.end_date ?? '',
      });

      setDone(true);
    } catch (e) {
      if ((e as { code?: string } | null)?.code === 'PREMIUM_BELOW_OJK') {
        if (!(await recalculate())) {
          setErr(t('The OJK rate has changed and this premium cannot be recalculated here. Create a new quote for this customer.',
            'Tarif OJK sudah berubah dan premi ini tidak bisa dihitung ulang di sini. Buat penawaran baru untuk nasabah ini.'));
        }
        setSaving(false);
        return;
      }
      // Server menjelaskan apa yang kurang; hanya galat jaringan yang diganti pesan umum.
      const msg = e instanceof Error ? e.message : '';
      setErr(msg && !/^Gateway error|fetch|network|timeout/i.test(msg)
        ? msg
        : t('Failed to create renewal order. Please try again.', 'Gagal membuat order perpanjangan. Coba lagi.'));
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 backdrop-blur-sm px-4 pb-8 sm:pb-0">
      <div className="ag-rise w-full max-w-md bg-white dark:bg-ds-card rounded-[24px] border border-slate-100 dark:border-white/10 shadow-lg max-h-[88dvh] overflow-y-auto overscroll-contain" style={{ transformOrigin: 'bottom center' }}>
        <div className="flex items-center justify-between px-5 pt-5 pb-4 border-b border-slate-100 dark:border-white/10 text-left">
          <div>
            <p className="font-bold text-[20px] leading-[1.2] tracking-tight">{t('Renew policy', 'Perpanjang polis')}</p>
            <p className="text-[14px] text-slate-500 mt-1">{order.client_name}</p>
          </div>
          <button onClick={onClose} className="ag-press w-9 h-9 rounded-full bg-slate-100 dark:bg-white/10 flex items-center justify-center" aria-label={t('Close', 'Tutup')}>
            <X size={16} />
          </button>
        </div>

        <div className="px-5 py-4 space-y-2">
          <SummaryRow label={t('Product', 'Produk')}                  value={order.product_name} />
          <SummaryRow label={t('Coverage', 'Tipe Proteksi')}          value={order.coverage_type} />
          <SummaryRow label={t('Sum Insured', 'Uang Pertanggungan')}  value={formatIDR(order.sum_insured)} />
          <SummaryRow label={t('Premium', 'Premi')}                   value={formatIDR(pricing?.total_premium ?? order.total_premium)} />
          {renewal && renewal.loadingDelta !== 0 && (
            <SummaryRow
              label={t('Age loading', 'Loading usia')}
              value={`${renewal.previousLoadingPct}% → ${renewal.newLoadingPct}% (${renewal.loadingDelta > 0 ? '+' : '-'}${formatIDR(Math.abs(renewal.loadingDelta))})`}
            />
          )}
          <SummaryRow label={t('New Period', 'Periode Baru')}         value={`${fmt(newStartStr)} – ${fmt(newEndStr)}`} />
          {order.insurer_name && (
            <SummaryRow label={t('Insurer', 'Penanggung')} value={order.insurer_name} />
          )}
        </div>

        {blocker && (
          <p role="alert" className="mx-5 mb-2 flex items-start gap-2 text-xs font-bold text-amber-700 dark:text-amber-300">
            <AlertTriangle size={14} className="shrink-0 mt-0.5" />
            {t('This policy covers more than 1 year, so its price must be calculated again for 1 year. Create a new quote for this customer.', blocker)}
          </p>
        )}
        {repriced && !done && (
          <p role="status" className="mx-5 mb-2 flex items-start gap-2 text-xs font-bold text-amber-700 dark:text-amber-300">
            <AlertTriangle size={14} className="shrink-0 mt-0.5" />
            {t(`The OJK rate has changed. The premium is now ${formatIDR(repriced.total_premium)} (was ${formatIDR(oldTotal)}). Tell the customer, then create the order.`,
              `Tarif OJK sudah berubah. Preminya sekarang ${formatIDR(repriced.total_premium)}, sebelumnya ${formatIDR(oldTotal)}. Sampaikan ke nasabah, lalu buat ordernya.`)}
          </p>
        )}
        {isCar && productState === 'loading' && (
          <p className="mx-5 text-xs text-slate-500">{t('Checking underwriting rules…', 'Memeriksa aturan underwriting…')}</p>
        )}
        {isCar && (productState === 'missing' || productState === 'error') && (
          <p role="alert" className="mx-5 mb-2 flex items-start gap-2 text-xs font-bold text-amber-700 dark:text-amber-300">
            <AlertTriangle size={14} className="shrink-0 mt-0.5" />
            {productState === 'missing'
              ? t('This insurer no longer offers this product. Create a new quote instead.', 'Asuransi ini tidak lagi menawarkan produk ini. Buat penawaran baru.')
              : t('Underwriting rules could not be loaded. Try again.', 'Aturan underwriting gagal dimuat. Coba lagi.')}
          </p>
        )}
        {declined && renewal && (
          <div role="alert" className="mx-5 mb-2 rounded-xl border border-rose-200 dark:border-rose-400/30 bg-rose-50 dark:bg-rose-500/10 p-3">
            <p className="flex items-center gap-2 text-xs font-bold text-rose-700 dark:text-rose-300"><Lock size={13}/> {t('Not eligible for renewal with this insurer', 'Tidak bisa diperpanjang di asuransi ini')}</p>
            <ul className="mt-1 space-y-0.5">
              {renewal.evaluation.findings.filter(f => f.severity === 'DECLINE').map((f, i) => (
                <li key={i} className="text-xs text-rose-700 dark:text-rose-300">{f.message}</li>
              ))}
            </ul>
          </div>
        )}
        {renewal?.evaluation.decision === 'REFER' && (
          <p className="mx-5 mb-2 flex items-start gap-2 text-xs font-bold text-amber-700 dark:text-amber-300">
            <AlertTriangle size={14} className="shrink-0 mt-0.5" />
            {t('Needs insurer approval: ', 'Perlu persetujuan asuransi: ')}
            {renewal.evaluation.findings.filter(f => f.severity === 'REFER').map(f => f.message).join(' ')}
          </p>
        )}
        {needsDeclarations && !done && !declined && !blocker && (
          <fieldset disabled={saving} className="mx-5 mb-3 space-y-3 border-t border-slate-100 pt-3 dark:border-white/10">
            <legend className="sr-only">{t('Customer data and declarations', 'Data dan pernyataan nasabah')}</legend>
            <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              {t('Check the data with the customer, then ask each statement again.', 'Cek data ini dengan nasabah, lalu tanyakan lagi setiap pernyataan untuk polis yang baru.')}
            </p>
            {([
              ['renewal-nik', 'NIK', nik, setNik, 'numeric', 'text'],
              ['renewal-phone', t('Phone', 'Nomor HP'), phone, setPhone, 'tel', 'tel'],
              ['renewal-email', 'Email', email, setEmail, 'email', 'email'],
            ] as const).map(([id, label, value, set, inputMode, type]) => (
              <div key={id}>
                <label htmlFor={id} className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">{label}</label>
                <input
                  id={id} type={type} inputMode={inputMode} autoComplete="off" value={value}
                  onChange={e => { setErr(''); set(e.target.value); }}
                  className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500/40 dark:border-white/15 dark:bg-white/5"
                />
              </div>
            ))}
            <div className="space-y-1">
              {SPPA_DECLARATIONS.map(d => (
                <label key={d.key} className="flex min-h-[44px] cursor-pointer items-center gap-3 text-xs font-medium">
                  <input
                    type="checkbox" checked={declared[d.key] === true}
                    onChange={e => { setErr(''); setDeclared(prev => ({ ...prev, [d.key]: e.target.checked })); }}
                    className="h-5 w-5 shrink-0 accent-brand-600"
                  />
                  {d.label}
                </label>
              ))}
            </div>
          </fieldset>
        )}
        {err && <p role="alert" className="mx-5 text-xs text-rose-600 dark:text-rose-400 font-bold">{err}</p>}

        <div className="px-5 pb-5 pt-2">
          {done ? (
            <div role="status" className="space-y-3 text-center">
              <p className="flex items-center justify-center gap-2 pt-2 text-sm font-black text-brand-700 dark:text-brand-300">
                <CheckCircle size={18} />
                {t('Renewal order created.', 'Order perpanjangan dibuat.')}
              </p>
              {needsDeclarations && (
                <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  {t('Next, open the order and send the SPPA link. The customer must approve it before paying.',
                    'Berikutnya, buka order ini dan kirim tautan SPPA. Nasabah perlu menyetujuinya sendiri sebelum membayar.')}
                </p>
              )}
              <button type="button" onClick={() => { onSuccess(); onClose(); }} className="ag-press w-full rounded-xl bg-brand-700 py-3.5 text-sm font-bold text-white hover:bg-brand-800 dark:bg-brand-400 dark:text-slate-950">
                {t('Done', 'Selesai')}
              </button>
            </div>
          ) : (
            <button
              onClick={handleCreate}
              disabled={saving || blocked}
              className="w-full py-3.5 bg-brand-700 text-white hover:bg-brand-800 dark:bg-brand-400 dark:text-slate-950 rounded-xl font-bold text-sm tracking-tight disabled:opacity-60 active:scale-[0.98] motion-reduce:active:scale-100 transition"
            >
              {saving ? t('Creating…', 'Membuat…') : t('Create renewal order', 'Buat order perpanjangan')}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

export default RenewalModal;

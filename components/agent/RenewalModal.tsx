import React, { useEffect, useMemo, useState } from 'react';
import { X, CheckCircle, Lock, AlertTriangle } from 'lucide-react';
import { OverlayPortal } from '../ui/OverlayPortal';
import { Language } from '../../types';
import {
  createPolicyOrder,
  listPurchasableInsurerProducts,
  upsertRenewal,
  type SpInsurerProduct,
  type SpPolicyOrder,
} from '../../services/supabaseService';
import { assessRenewal } from '../../services/renewalUnderwriting';
import { formatIDR } from '../car-wizard/WizardUI';
import { usePartnerReady } from './ready/partnerReady';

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
  const { beforeOrder } = usePartnerReady();

  const currentEnd = order.end_date ? new Date(order.end_date) : new Date();
  const newStart   = new Date(currentEnd);
  newStart.setDate(newStart.getDate() + 1);
  const newEnd = new Date(newStart);
  newEnd.setFullYear(newEnd.getFullYear() + 1);
  const newStartStr = newStart.toISOString().split('T')[0];
  const newEndStr   = newEnd.toISOString().split('T')[0];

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
  const blocked = isCar && (productState !== 'ready' || declined);
  const pricing = renewal?.pricing;

  const handleCreate = async () => {
    if (blocked) return;
    setSaving(true);
    setErr('');
    try {
      const newOrder = await createPolicyOrder({
        agent_id:          agentId,
        client_id:         order.client_id,
        client_name:       order.client_name,
        client_phone:      order.client_phone,
        client_ktp:        order.client_ktp,
        product_code:      order.product_code,
        product_name:      order.product_name,
        vehicle_type:      order.vehicle_type,
        vehicle_details:   renewal ? renewal.vehicleDetails : (order.vehicle_details ?? {}),
        coverage_type:     order.coverage_type,
        sum_insured:       order.sum_insured,
        zone:              order.zone,
        vehicle_category:  order.vehicle_category,
        addons:            order.addons ?? {},
        base_premium:      pricing?.base_premium ?? order.base_premium,
        addon_premium:     order.addon_premium,
        admin_fee:         order.admin_fee,
        stamp_duty:        order.stamp_duty,
        total_premium:     pricing?.total_premium ?? order.total_premium,
        ojk_rate:          order.ojk_rate,
        discount_rate:     order.discount_rate,
        discount_amount:   pricing?.discount_amount ?? order.discount_amount,
        net_premium:       pricing?.net_premium ?? order.net_premium,
        commission_rate:   order.commission_rate,
        commission_amount: pricing?.commission_amount ?? order.commission_amount,
        coin_reward:       pricing?.coin_reward ?? order.coin_reward,
        start_date:        newStartStr,
        end_date:          newEndStr,
        status:            'SUBMITTED',
        insurer_id:        order.insurer_id,
        insurer_name:      order.insurer_name,
      });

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
      setTimeout(() => { onSuccess(); onClose(); }, 1500);
    } catch (e) {
      const msg = e instanceof Error ? e.message : '';
      setErr(msg.startsWith('Tidak memenuhi syarat underwriting')
        ? msg
        : t('Failed to create renewal order. Please try again.', 'Gagal membuat order perpanjangan. Coba lagi.'));
      setSaving(false);
    }
  };

  return (
    <OverlayPortal>
    <div className="sp-scrim fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 backdrop-blur-sm px-4 pb-8 sm:pb-0">
      <div className="ag-rise w-full max-w-md bg-white dark:bg-ds-card rounded-[24px] border border-slate-100 dark:border-white/10 shadow-lg overflow-hidden" style={{ transformOrigin: 'bottom center' }}>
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
        {err && <p className="mx-5 text-xs text-rose-600 dark:text-rose-400 font-bold">{err}</p>}

        <div className="px-5 pb-5 pt-2">
          {done ? (
            <div className="flex items-center gap-2 justify-center py-3 text-brand-700 dark:text-brand-300 font-black text-sm">
              <CheckCircle size={18} />
              {t('Renewal order created.', 'Order perpanjangan dibuat.')}
            </div>
          ) : (
            <button
              onClick={() => beforeOrder(() => void handleCreate())}
              disabled={saving || blocked}
              className="w-full py-3.5 bg-brand-700 text-white hover:bg-brand-800 dark:bg-brand-400 dark:text-slate-950 rounded-xl font-bold text-sm tracking-tight disabled:opacity-60 active:scale-[0.98] motion-reduce:active:scale-100 transition"
            >
              {saving ? t('Creating…', 'Membuat…') : t('Create renewal order', 'Buat order perpanjangan')}
            </button>
          )}
        </div>
      </div>
    </div>
    </OverlayPortal>
  );
};

export default RenewalModal;

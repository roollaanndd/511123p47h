import React, { useEffect, useState, useCallback } from 'react';
import { RefreshCw, MessageCircle, CheckCircle } from 'lucide-react';
import { Language } from '../../types';
import {
  getExpiringOrders,
  upsertRenewal,
  markRenewalReminderSent,
  getRenewalsByAgent,
  type SpPolicyOrder,
  type SpRenewal,
} from '../../services/supabaseService';
import { formatIDR } from '../car-wizard/WizardUI';
import { AgentArtKeyframes, AgentHero } from './AgentArt';
import { AgArt } from './ui/art';
import RenewalModal from './RenewalModal';
import { AgChip, AgEmpty, AgGlass, AgLoadError, AgSegmentedTabs, AgScreenSkeleton, type AgChipTone } from './ui/kit';
import { safeWhatsAppUrl } from '../../services/agentSecurity';

interface Props {
  agentId: string;
  lang: Language;
  agent: any;
}

type FilterBand = 'ALL' | '7' | '14' | '30';

const BANDS: Array<{ id: FilterBand; labelEn: string; labelId: string }> = [
  { id: 'ALL', labelEn: 'All',       labelId: 'Semua' },
  { id: '7',   labelEn: '≤7 days',   labelId: '≤7 hari' },
  { id: '14',  labelEn: '8–14 days', labelId: '8–14 hari' },
  { id: '30',  labelEn: '15–30 days',labelId: '15–30 hari' },
];

function daysUntil(dateStr: string): number {
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const end   = new Date(dateStr); end.setHours(0, 0, 0, 0);
  return Math.round((end.getTime() - today.getTime()) / 86400000);
}

/** Merah ≤7 hari, oranye 8–14 hari, netral sisanya. Teks selalu menyebut harinya. */
function daysTone(days: number): AgChipTone {
  if (days <= 7)  return 'danger';
  if (days <= 14) return 'spark';
  return 'mute';
}

function buildWALink(phone: string, order: SpPolicyOrder, days: number): string | null {
  const text = [
    `Halo ${order.client_name},`,
    ``,
    `Polis asuransi ${order.product_name} Anda (No. ${order.policy_number ?? '-'}) akan berakhir dalam ${days} hari (${order.end_date ?? '-'}).`,
    ``,
    `Segera hubungi kami untuk proses renewal agar perlindungan Anda tetap aktif.`,
    ``,
    `Terima kasih,`,
    `Mitra SurePath`,
  ].join('\n');
  return safeWhatsAppUrl(phone, text);
}

function fmt(d?: string): string {
  if (!d) return '-';
  return new Date(d).toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' });
}

// ── Main Component ─────────────────────────────────────────────────────────────

const RenewalManager: React.FC<Props> = ({ agentId, lang }) => {
  const t = (en: string, id: string) => lang === Language.EN ? en : id;

  const [orders,   setOrders]   = useState<SpPolicyOrder[]>([]);
  const [renewals, setRenewals] = useState<SpRenewal[]>([]);
  const [loading,  setLoading]  = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [filter,   setFilter]   = useState<FilterBand>('ALL');
  const [modal,    setModal]    = useState<SpPolicyOrder | null>(null);
  const [sentIds,  setSentIds]  = useState<Set<string>>(new Set());

  const load = useCallback(async () => {
    setLoading(true);
    let ordersData: SpPolicyOrder[];
    let renewalsData: SpRenewal[];
    try {
      [ordersData, renewalsData] = await Promise.all([
        getExpiringOrders(agentId, 30, true),
        getRenewalsByAgent(agentId),
      ]);
    } catch {
      setLoadError(true);
      setLoading(false);
      return;
    }
    setLoadError(false);
    setOrders(ordersData);
    setRenewals(renewalsData);

    // Seed any orders not yet tracked in sp_renewals
    const existing = new Set(renewalsData.map((r) => r.original_order_id));
    for (const o of ordersData) {
      if (!existing.has(o.id)) {
        upsertRenewal({
          original_order_id: o.id,
          agent_id:          agentId,
          client_name:       o.client_name,
          client_phone:      o.client_phone,
          product_name:      o.product_name,
          expiry_date:       o.end_date ?? '',
        }).catch(() => {});
      }
    }

    setLoading(false);
  }, [agentId]);

  useEffect(() => { load(); }, [load]);

  const count7  = orders.filter((o) => daysUntil(o.end_date ?? '') <= 7).length;
  const count14 = orders.filter((o) => { const d = daysUntil(o.end_date ?? ''); return d >= 8 && d <= 14; }).length;
  const count30 = orders.filter((o) => { const d = daysUntil(o.end_date ?? ''); return d >= 15 && d <= 30; }).length;

  const filtered = orders.filter((o) => {
    const days = daysUntil(o.end_date ?? '');
    if (filter === '7')  return days <= 7;
    if (filter === '14') return days >= 8 && days <= 14;
    if (filter === '30') return days >= 15 && days <= 30;
    return true;
  });

  const renewalMap = new Map(renewals.map((r) => [r.original_order_id, r]));

  const handleWAClick = async (order: SpPolicyOrder) => {
    await markRenewalReminderSent(order.id);
    setSentIds((prev) => new Set(prev).add(order.id));
  };

  if (loading) {
    return (
      <AgScreenSkeleton label={t('Loading renewals…', 'Memuat perpanjangan…')} hero={0} rows={5} />
    );
  }

  return (
    <div className="px-4 pt-4 pb-6 space-y-5 max-w-2xl mx-auto font-sora">
      {/* Kepala bergambar, hanya saat ada isinya: layar kosong punya gambar sendiri. */}
      <AgentArtKeyframes />
      {orders.length > 0 && <AgentHero
        title={t('Policy renewals', 'Perpanjangan polis')}
        subtitle={t('Policies ending in the next 30 days.', 'Polis yang berakhir dalam 30 hari ke depan.')}
        art={<AgArt name="hero-renewals" width={150} className="ag-herocard__art" />}
        tone="sun"
      />}
      {loadError && (
        <AgLoadError
          title={t('Renewals could not be loaded', 'Daftar perpanjangan belum bisa dimuat')}
          body={t('Check your connection, then try again.', 'Periksa koneksi internet, lalu coba lagi.')}
          retryLabel={t('Try again', 'Coba lagi')}
          onRetry={() => void load()}
        />
      )}
      {/* Pilihan rentang baru berguna setelah ada polis di daftar. */}
      {orders.length > 0 && <AgSegmentedTabs<FilterBand>
        layoutId="ag-renewal-band-tabs"
        value={filter}
        onChange={setFilter}
        options={BANDS.map((b) => ({
          id: b.id,
          label: lang === Language.EN ? b.labelEn : b.labelId,
          count: b.id === 'ALL' ? orders.length : b.id === '7' ? count7 : b.id === '14' ? count14 : count30,
        }))}
      />}

      {/* Policy list */}
      {loadError && orders.length === 0 ? null : filtered.length === 0 ? (
        <AgGlass strong className="overflow-hidden">
          {filter === 'ALL' ? (
            <AgEmpty
              scene="verifikasi"
              title={t('No policies ending in the next 30 days', 'Tidak ada polis yang berakhir dalam 30 hari')}
              body={t('A policy appears here 30 days before it ends, ready to be offered again.', 'Polis nasabah muncul di sini 30 hari sebelum berakhir, siap ditawarkan lagi.')}
            />
          ) : (
            <AgEmpty
              icon="renewals"
              tone="sun"
              title={t('No policies in this range', 'Tidak ada polis di rentang ini')}
              body={t('Pick another range or view all.', 'Pilih rentang lain atau lihat semua.')}
              action={{ label: t('View all', 'Lihat semua'), onClick: () => setFilter('ALL') }}
            />
          )}
        </AgGlass>
      ) : (
        <div className="space-y-3">
          {filtered.map((order) => {
            const days        = daysUntil(order.end_date ?? '');
            const renewal     = renewalMap.get(order.id);
            const alreadySent = sentIds.has(order.id) || !!renewal?.reminder_sent_at;
            const hasRenewal  = !!renewal?.renewal_order_id;
            const productKey  = order.product_code?.split('-')[0] ?? '';
            const waLink      = order.client_phone ? buildWALink(order.client_phone, order, days) : null;

            return (
              <AgGlass key={order.id} strong className="p-4">
                <div className="flex items-start justify-between gap-3 mb-3">
                  <div className="min-w-0">
                    <p className="font-bold text-base truncate" style={{ color: 'var(--ag-ink)' }}>{order.client_name}</p>
                    {order.policy_number && (
                      <p className="text-xs mt-0.5" style={{ color: 'var(--ag-ink3)' }}>{order.policy_number}</p>
                    )}
                  </div>
                  <AgChip tone="mute" className="shrink-0">{productKey || order.product_name}</AgChip>
                </div>

                <div className="flex items-center gap-2 flex-wrap mb-3">
                  <AgChip tone={daysTone(days)}>
                    {days <= 0 ? t('Ends today', 'Berakhir hari ini') : t(`${days} days left`, `${days} hari lagi`)}
                  </AgChip>
                  <span className="text-xs" style={{ color: 'var(--ag-ink3)' }}>{t('Ends', 'Berakhir')} {fmt(order.end_date)}</span>
                  {order.sum_insured > 0 && (
                    <span className="text-xs font-semibold ag-num" style={{ color: 'var(--ag-ink2)' }}>{formatIDR(order.sum_insured)}</span>
                  )}
                </div>

                {/* Satu aksi utama per kartu: Perpanjang. Pengingat WA tombol kedua. */}
                <div className="flex flex-wrap gap-2">
                  {waLink ? (
                    <a
                      href={waLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => handleWAClick(order)}
                      className="ag-btn ag-btn--glass ag-press flex-1"
                    >
                      {alreadySent ? <CheckCircle size={16} aria-hidden="true" /> : <MessageCircle size={16} aria-hidden="true" />}
                      {alreadySent ? t('Reminder sent', 'Pengingat terkirim') : t('Remind on WhatsApp', 'Ingatkan lewat WA')}
                    </a>
                  ) : (
                    <span className="ag-btn ag-btn--quiet flex-1 cursor-default" style={{ color: 'var(--ag-ink3)' }}>
                      <MessageCircle size={16} aria-hidden="true" />
                      {t('No phone number yet', 'Nomor HP belum ada')}
                    </span>
                  )}

                  {hasRenewal ? (
                    <AgChip tone="green" icon="check" className="self-center">{t('Renewed', 'Sudah diperpanjang')}</AgChip>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setModal(order)}
                      className="ag-btn ag-btn--primary ag-press flex-1"
                    >
                      <RefreshCw size={16} aria-hidden="true" />
                      {t('Renew', 'Perpanjang')}
                    </button>
                  )}
                </div>
              </AgGlass>
            );
          })}
        </div>
      )}

      {modal && (
        <RenewalModal
          order={modal}
          agentId={agentId}
          lang={lang}
          onClose={() => setModal(null)}
          onSuccess={load}
        />
      )}
    </div>
  );
};

export default RenewalManager;

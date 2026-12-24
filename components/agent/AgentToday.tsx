// "Hari ini, N hal" di Beranda (v2.76.0).
//
// Satu daftar untuk semua yang menunggu tindakan mitra: polis klien yang segera
// berakhir, draf penawaran, dan komisi yang menunggu pembayaran klien. Tiap baris
// punya satu tombol. Menggantikan dua blok terpisah (RenewalAlerts dan "Perlu
// ditindak hari ini") yang dulu ada jauh di bawah kisi menu.
import React, { useEffect, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { jakartaTodayISO } from '../../supabase/functions/_shared/insuredKyc';
import { AgIcon, triggerAgRipple, type AgIconName } from './ui/kit';
import { Language } from '../../types';
import { whatsappUrl } from '../../services/quickQuote';
import { getExpiringPolicies, type SpPolicy } from '../../services/supabaseService';

type ExpiringPolicy = SpPolicy & { client_name_resolved: string };

interface Props {
  agentId: string;
  lang: Language;
  onNavigate: (tab: string) => void;
  /** Kode produk draf penawaran di sesi ini, bila ada. */
  draftProduct: string | null;
  /** Jumlah komisi yang menunggu pembayaran klien. */
  pendingCount: number;
}

const RENEWAL_WINDOW_DAYS = 30;
const MAX_RENEWALS = 3;

/** Selisih hari kalender menurut WIB. */
function daysUntil(dateStr: string): number {
  return Math.round((Date.parse(dateStr.slice(0, 10)) - Date.parse(jakartaTodayISO())) / 86400000);
}

/** Kode produk tidak pernah ditampilkan mentah, apalagi di pesan ke klien. */
const PRODUCT_NAME: Record<string, string> = { CAR: 'mobil', MOTORCYCLE: 'motor', TRAVEL: 'perjalanan', PA: 'kecelakaan diri', MPAR: 'gadget' };
const PRODUCT_NAME_EN: Record<string, string> = { CAR: 'car', MOTORCYCLE: 'motorcycle', TRAVEL: 'travel', PA: 'accident', MPAR: 'gadget' };

function buildWAMessage(policy: ExpiringPolicy, days: number): string {
  const clientName = policy.client_name_resolved || policy.policy_number;
  const text = [
    `Halo ${clientName},`,
    ``,
    `Polis asuransi ${PRODUCT_NAME[policy.type] ? `${PRODUCT_NAME[policy.type]} ` : ''}Anda (No. ${policy.policy_number ?? '-'}) akan berakhir ${days <= 0 ? 'hari ini' : `dalam ${days} hari`} (${policy.end_date}).`,
    ``,
    `Segera hubungi kami untuk proses perpanjangan agar perlindungan Anda tetap aktif.`,
    ``,
    `Terima kasih,`,
    `Mitra SurePath`,
  ].join('\n');
  // Nomor klien dari order; tanpa nomor, WhatsApp meminta mitra memilih kontak.
  return whatsappUrl(policy.client_phone ?? '', text);
}

/* Hasil terakhir per mitra, selama aplikasi terbuka: kembali ke Beranda langsung
 * menampilkan daftar yang sama, tanpa kartu yang muncul belakangan. */
const lastSeen = new Map<string, ExpiringPolicy[]>();

type RowTone = 'danger' | 'spark' | 'leaf';

const TodayRow: React.FC<{
  icon: AgIconName;
  tone: RowTone;
  title: string;
  hint: string;
  action: string;
  ariaLabel?: string;
  href?: string;
  onPress?: () => void;
}> = ({ icon, tone, title, hint, action, ariaLabel, href, onPress }) => (
  <li className="agb-today__row">
    <span className="agb-today__icon" data-tone={tone} aria-hidden="true"><AgIcon name={icon} size={20} strokeWidth={1.9} managedId={false} /></span>
    <span className="min-w-0 flex-1">
      <span className="agb-today__title">{title}</span>
      <span className="agb-today__hint" data-tone={tone}>{hint}</span>
    </span>
    {href
      ? <a href={href} target="_blank" rel="noopener noreferrer" aria-label={ariaLabel} className="agb-today__go ag-press">{action}</a>
      : <button type="button" aria-label={ariaLabel} onClick={(e) => { triggerAgRipple(e); onPress?.(); }} className="agb-today__go ag-press">{action}</button>}
  </li>
);

const AgentToday: React.FC<Props> = ({ agentId, lang, onNavigate, draftProduct, pendingCount }) => {
  const en = lang === Language.EN;
  const t = (e: string, id: string) => (en ? e : id);
  const reduce = useReducedMotion();
  const [policies, setPolicies] = useState<ExpiringPolicy[]>(() => lastSeen.get(agentId) ?? []);
  // Hanya daftar yang datang belakangan yang membuka diri dengan gerak.
  const [arrivedLate] = useState(() => !lastSeen.has(agentId));

  useEffect(() => {
    if (!agentId) return undefined;
    let cancelled = false;
    getExpiringPolicies(agentId, RENEWAL_WINDOW_DAYS)
      .then((found) => {
        const result = found.filter((p) => daysUntil(p.end_date) <= RENEWAL_WINDOW_DAYS);
        lastSeen.set(agentId, result);
        if (!cancelled) setPolicies(result);
      })
      // Gagal dimuat: daftar lain tetap tampil, layar Perpanjangan punya pesannya.
      .catch(() => {});
    return () => { cancelled = true; };
  }, [agentId]);

  const total = policies.length + (draftProduct ? 1 : 0) + (pendingCount > 0 ? 1 : 0);
  if (total === 0) return null;

  const extra = policies.length - MAX_RENEWALS;
  const product = (code: string) => (en ? PRODUCT_NAME_EN : PRODUCT_NAME)[code] ?? '';
  const title = t(`Today, ${total} ${total === 1 ? 'thing' : 'things'}`, `Hari ini, ${total} hal`);

  return (
    <motion.section
      aria-label={title}
      className="-mb-6 overflow-hidden pb-6"
      initial={arrivedLate && !reduce ? { height: 0, opacity: 0 } : false}
      animate={{ height: 'auto', opacity: 1 }}
      transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
    >
      <div className="mb-3 flex items-center justify-between gap-3 px-4">
        <h2 className="ag-title">{title}</h2>
        {extra > 0 && (
          <button type="button" onClick={() => onNavigate('renewals')} className="ag-btn ag-btn--quiet ag-press -mr-2">
            {t('See all', 'Lihat semua')} <AgIcon name="chevron" size={14} strokeWidth={2} />
          </button>
        )}
      </div>
      <ul className="agb-today">
        {policies.slice(0, MAX_RENEWALS).map((policy) => {
          const days = daysUntil(policy.end_date);
          const client = policy.client_name_resolved || policy.policy_number || '-';
          const kind = product(policy.type);
          return (
            <TodayRow
              key={policy.id}
              icon="renewals"
              tone={days <= 7 ? 'danger' : 'spark'}
              title={client}
              hint={en
                ? `${kind ? `${kind[0].toUpperCase()}${kind.slice(1)} policy` : 'Policy'} ends ${days <= 0 ? 'today' : `in ${days} days`}`
                : `Polis ${kind ? `${kind} ` : ''}berakhir ${days <= 0 ? 'hari ini' : `${days} hari lagi`}`}
              action={t('Offer', 'Tawarkan')}
              ariaLabel={t(`Offer a renewal to ${client} on WhatsApp`, `Tawarkan perpanjangan ke ${client} lewat WhatsApp`)}
              href={buildWAMessage(policy, days)}
            />
          );
        })}
        {draftProduct && (
          <TodayRow
            icon="quote"
            tone="leaf"
            title={t(`${product(draftProduct)} quote draft`.trim(), `Draf penawaran ${product(draftProduct)}`.trim())}
            hint={t('Saved for this session', 'Tersimpan selama aplikasi terbuka')}
            action={t('Continue', 'Lanjutkan')}
            onPress={() => onNavigate('quotes')}
          />
        )}
        {pendingCount > 0 && (
          <TodayRow
            icon="history"
            tone="spark"
            title={t(`${pendingCount} commissions waiting`, `${pendingCount} komisi menunggu`)}
            hint={t('Remind clients to pay', 'Ingatkan klien untuk membayar')}
            action={t('View', 'Lihat')}
            ariaLabel={t('View waiting commissions', 'Lihat komisi yang menunggu')}
            onPress={() => onNavigate('commission')}
          />
        )}
      </ul>
    </motion.section>
  );
};

export default AgentToday;

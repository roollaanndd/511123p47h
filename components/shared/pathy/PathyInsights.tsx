import React, { useEffect, useMemo, useState } from 'react';
import { getCustomerOrders, getLeaderboard } from '../../../services/supabaseService';
import { isActivePolicy } from '../../../services/customerProtection';
import type { SpPolicyOrder } from '../../../services/dbTypes';

/**
 * Pathy Insights — layar pembuka Pathy (v2.10.0, SurePath Clear §9).
 *
 * Owner: "Pathy harus lebih informatif tanpa harus mengetik pertanyaan di kolom
 * chat." Maka Pathy dibuka dengan ringkasan dari DATA pengguna sendiri (bukan
 * jawaban model), daftar "perlu perhatian" yang masing-masing punya satu aksi,
 * dan kartu aksi besar untuk pekerjaan yang paling sering. Chat tetap ada di
 * bawah untuk pertanyaan bebas.
 *
 * Aturan kepercayaan briefing tetap: hanya hitungan dan tanggal, tidak pernah
 * tabel uang (angka uang tetap di halaman Komisi/Ledger).
 */

export interface PathyInsightAction {
  id: string;
  title: string;
  desc: string;
  icon: 'quote' | 'chat' | 'commission' | 'claim' | 'policy' | 'renew' | 'pay' | 'help';
  onTap: () => void;
}

interface Props {
  en: boolean;
  isAgent: boolean;
  userId?: string;
  firstName?: string;
  salutation: string;
  actions: PathyInsightAction[];
  /** Kirim pertanyaan siap-pakai ke Pathy (dipakai tombol di "Perlu perhatian"). */
  onAsk: (prompt: string) => void;
}

type Order = Record<string, unknown>;

const OPEN_PIPELINE = new Set(['SUBMITTED', 'UNDER_REVIEW', 'ANALYZING']);
const AWAIT_PAY = new Set(['PENDING_PAYMENT', 'AWAITING_PAYMENT', 'UNPAID', 'QUOTED', 'APPROVED']);

const DAY = 86_400_000;
const str = (v: unknown) => String(v ?? '').trim();
const statusOf = (o: Order) => str(o.status).toUpperCase();
const labelOf = (o: Order, en: boolean) => {
  const name = str(o.client_name ?? o.customer_name ?? o.insured_name);
  const prod = str(o.product_name ?? o.product ?? o.product_type);
  const plate = str(o.plate ?? o.vehicle_plate);
  return [name || prod || (en ? 'Policy' : 'Polis'), plate].filter(Boolean).join(' · ');
};

const Icon: React.FC<{ name: PathyInsightAction['icon'] | 'alert' | 'clock' | 'rank'; size?: number }> = ({ name, size = 20 }) => {
  const p = { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true };
  switch (name) {
    case 'quote': return <svg {...p}><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" /><path d="M14 3v5h5M9 13h6M9 17h4" /></svg>;
    case 'chat': return <svg {...p}><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z" /></svg>;
    case 'commission': return <svg {...p}><rect x="3" y="6" width="18" height="13" rx="2.5" /><path d="M3 10h18M16 15h2" /></svg>;
    case 'claim': return <svg {...p}><path d="M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6z" /><path d="M9 12l2 2 4-4" /></svg>;
    case 'policy': return <svg {...p}><rect x="4" y="3" width="16" height="18" rx="2.5" /><path d="M8 8h8M8 12h8M8 16h5" /></svg>;
    case 'renew': return <svg {...p}><path d="M20 11a8 8 0 0 0-14.9-3M4 4v4h4M4 13a8 8 0 0 0 14.9 3M20 20v-4h-4" /></svg>;
    case 'pay': return <svg {...p}><rect x="2.5" y="5" width="19" height="14" rx="2.5" /><path d="M2.5 10h19" /></svg>;
    case 'alert': return <svg {...p}><circle cx="12" cy="12" r="9" /><path d="M12 7v6M12 16.5v.5" /></svg>;
    case 'clock': return <svg {...p}><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>;
    case 'rank': return <svg {...p}><path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0z" /><path d="M17 5h3a3 3 0 0 1-3 4M7 5H4a3 3 0 0 0 3 4" /></svg>;
    default: return <svg {...p}><circle cx="12" cy="12" r="9" /><path d="M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6v.6M12 17h.01" /></svg>;
  }
};

const PathyInsights: React.FC<Props> = ({ en, isAgent, userId, firstName, salutation, actions, onAsk }) => {
  const t = (id: string, e: string) => (en ? e : id);
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [rank, setRank] = useState<{ pos: number; total: number } | null>(null);

  useEffect(() => {
    let cancelled = false;
    setFailed(false);
    setOrders(null);
    void (async () => {
      try {
        // Mode ketat: kegagalan harus terlihat sebagai kegagalan, bukan daftar
        // kosong yang terbaca "semua beres". Aksinya (get_my_orders) sama untuk
        // mitra dan nasabah; server yang menentukan order milik siapa.
        const [o, lb] = await Promise.all([
          getCustomerOrders(userId ?? '', true),
          isAgent ? getLeaderboard().catch(() => [] as Array<{ agent_id: string }>) : Promise.resolve([] as Array<{ agent_id: string }>),
        ]);
        if (cancelled) return;
        setOrders(Array.isArray(o) ? (o as unknown as Order[]) : []);
        if (isAgent) {
          const idx = lb.findIndex(e => e.agent_id === userId);
          setRank(idx >= 0 ? { pos: idx + 1, total: lb.length } : null);
        }
      } catch {
        if (!cancelled) setFailed(true);
      }
    })();
    return () => { cancelled = true; };
  }, [isAgent, userId, reloadKey]);

  const facts = useMemo(() => {
    const list = orders ?? [];
    const now = Date.now();
    const expiring = list
      .filter(o => isActivePolicy(o as unknown as SpPolicyOrder))
      .map(o => ({ o, ts: new Date(str(o.end_date ?? o.policy_end_date)).getTime() }))
      .filter(x => !isNaN(x.ts) && x.ts >= now && x.ts - now <= 30 * DAY)
      .sort((a, b) => a.ts - b.ts);
    return {
      pipeline: list.filter(o => OPEN_PIPELINE.has(statusOf(o))),
      awaitPay: list.filter(o => AWAIT_PAY.has(statusOf(o))),
      active: list.filter(o => isActivePolicy(o as unknown as SpPolicyOrder)),
      expiring,
    };
  }, [orders]);

  const loading = orders === null && !failed;
  const num = (n: number) => (failed ? '—' : String(n));
  const dateLabel = new Date().toLocaleDateString(en ? 'en-GB' : 'id-ID', { weekday: 'long', day: 'numeric', month: 'long' });

  const stats: Array<{ label: string; value: string; icon: 'policy' | 'clock' | 'rank' | 'pay' | 'alert' }> = isAgent
    ? [
        { label: t('Pipeline terbuka', 'Open pipeline'), value: num(facts.pipeline.length), icon: 'clock' },
        { label: t('Polis aktif', 'Active policies'), value: num(facts.active.length), icon: 'policy' },
        { label: t('Peringkat', 'Rank'), value: rank ? `#${rank.pos}` : '—', icon: 'rank' },
      ]
    : [
        { label: t('Polis aktif', 'Active policies'), value: num(facts.active.length), icon: 'policy' },
        { label: t('Berakhir ≤30 hari', 'Ending ≤30 days'), value: num(facts.expiring.length), icon: 'clock' },
        { label: t('Menunggu bayar', 'Awaiting payment'), value: num(facts.awaitPay.length), icon: 'pay' },
      ];

  type Attention = { key: string; tone: 'warn' | 'info'; title: string; sub: string; cta: string; prompt: string };
  const attention: Attention[] = [];
  if (isAgent && facts.pipeline.length) {
    attention.push({
      key: 'pipeline', tone: 'warn',
      title: t(`${facts.pipeline.length} pengajuan menunggu tindak lanjut`, `${facts.pipeline.length} submissions awaiting follow-up`),
      sub: facts.pipeline.slice(0, 2).map(o => labelOf(o, en)).join(', '),
      cta: t('Bantu follow-up', 'Help me follow up'),
      prompt: t('Tampilkan pipeline yang belum di-follow-up dan draf balasannya.', 'Show the pipeline awaiting follow-up and draft replies for it.'),
    });
  }
  if (facts.awaitPay.length) {
    attention.push({
      key: 'pay', tone: 'warn',
      title: isAgent
        ? t(`${facts.awaitPay.length} klien belum membayar`, `${facts.awaitPay.length} clients have not paid yet`)
        : t(`${facts.awaitPay.length} polis menunggu pembayaran`, `${facts.awaitPay.length} policies awaiting payment`),
      sub: facts.awaitPay.slice(0, 2).map(o => labelOf(o, en)).join(', '),
      cta: isAgent ? t('Tulis pengingat', 'Write a reminder') : t('Cara bayar', 'How to pay'),
      prompt: isAgent
        ? t('Tulis pesan WhatsApp pengingat bayar yang sopan untuk klien yang belum membayar.', 'Write a polite WhatsApp payment reminder for clients who have not paid.')
        : t('Bagaimana cara membayar polis saya yang menunggu pembayaran?', 'How do I pay for my policy that is awaiting payment?'),
    });
  }
  if (facts.expiring.length) {
    const first = facts.expiring[0];
    const days = Math.max(0, Math.ceil((first.ts - Date.now()) / DAY));
    attention.push({
      key: 'renew', tone: 'info',
      title: t(`${facts.expiring.length} polis berakhir dalam 30 hari`, `${facts.expiring.length} policies end within 30 days`),
      sub: `${labelOf(first.o, en)} · ${t(`${days} hari lagi`, `${days} days left`)}`,
      cta: t('Siapkan perpanjangan', 'Prepare renewal'),
      prompt: t('Buatkan penawaran perpanjangan untuk polis yang akan jatuh tempo ya.', 'Please prepare renewal offers for the policies about to expire.'),
    });
  }

  return (
    <section aria-label={isAgent ? t('Briefing pagi', 'Morning briefing') : t('Ringkasan polismu', 'Your policy summary')} className="space-y-5 pb-1">
      {/* Sapaan + tanggal */}
      <div>
        <p className="text-[13px] font-medium" style={{ color: 'var(--spc-text-3)' }}>
          {isAgent ? t('Briefing pagi', 'Morning briefing') : t('Ringkasan polismu', 'Your policy summary')} · {dateLabel}
        </p>
        <h2 className="mt-1 text-2xl font-bold tracking-[-0.02em] leading-tight" style={{ color: 'var(--spc-text)' }}>
          {salutation}{firstName ? `, ${firstName}` : ''}.
        </h2>
      </div>

      {/* Tiga angka dari datamu sendiri */}
      <div className="grid grid-cols-3 gap-2">
        {stats.map(s => (
          <div key={s.label} className="pathy-card p-3">
            <span className="grid h-8 w-8 place-items-center rounded-full" style={{ color: 'var(--spc-accent)', background: 'var(--spc-surface-2)' }}>
              <Icon name={s.icon} size={16} />
            </span>
            <p className="mt-2.5 text-2xl font-bold tracking-[-0.02em] tabular-nums" style={{ color: 'var(--spc-text)' }}>
              {loading ? <span className="pathy-skel inline-block h-6 w-8 align-middle" /> : s.value}
            </p>
            <p className="mt-0.5 text-2xs font-medium leading-tight" style={{ color: 'var(--spc-text-3)' }}>{s.label}</p>
          </div>
        ))}
      </div>

      {/* Perlu perhatian — tiap baris satu aksi */}
      {!loading && (
        <div>
          <h3 className="mb-2 text-[13px] font-semibold" style={{ color: 'var(--spc-text-2)' }}>{t('Perlu perhatian', 'Needs attention')}</h3>
          {failed ? (
            <div role="alert" className="pathy-card flex items-center gap-3 p-3.5">
              <p className="min-w-0 flex-1 text-sm font-medium" style={{ color: 'var(--spc-text)' }}>
                {t('Data polis belum bisa dimuat, jadi Pathy belum tahu apa yang perlu diperhatikan.', 'Policy data could not be loaded, so Pathy cannot tell what needs attention yet.')}
              </p>
              <button
                type="button"
                onClick={() => setReloadKey(k => k + 1)}
                className="shrink-0 rounded-full px-3 py-2 text-xs font-semibold active:scale-95 transition-transform"
                style={{ color: 'var(--spc-accent-ink)', background: 'var(--spc-accent-tint)' }}
              >
                {t('Coba lagi', 'Try again')}
              </button>
            </div>
          ) : attention.length === 0 ? (
            <div className="pathy-card flex items-center gap-3 p-3.5">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full" style={{ color: 'var(--spc-success)', background: 'var(--spc-success-tint)' }}>
                <svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M5 12l5 5 9-10" /></svg>
              </span>
              <p className="text-sm font-medium" style={{ color: 'var(--spc-text)' }}>{t('Tidak ada yang mendesak hari ini.', 'Nothing urgent today.')}</p>
            </div>
          ) : (
            <ul className="pathy-card divide-y" style={{ borderColor: 'var(--spc-border)' }}>
              {attention.map(a => (
                <li key={a.key} className="flex items-center gap-3 p-3.5" style={{ borderColor: 'var(--spc-border)' }}>
                  <span
                    className="grid h-9 w-9 shrink-0 place-items-center rounded-full"
                    style={a.tone === 'warn'
                      ? { color: 'var(--spc-warning)', background: 'var(--spc-warning-tint)' }
                      : { color: 'var(--spc-accent)', background: 'var(--spc-surface-2)' }}
                  >
                    <Icon name={a.tone === 'warn' ? 'alert' : 'renew'} size={18} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold leading-snug" style={{ color: 'var(--spc-text)' }}>{a.title}</p>
                    {a.sub && <p className="mt-0.5 truncate text-xs" style={{ color: 'var(--spc-text-3)' }}>{a.sub}</p>}
                  </div>
                  <button
                    type="button"
                    onClick={() => onAsk(a.prompt)}
                    className="shrink-0 rounded-full px-3 py-2 text-xs font-semibold active:scale-95 transition-transform"
                    style={{ color: 'var(--spc-accent-ink)', background: 'var(--spc-accent-tint)' }}
                  >
                    {a.cta}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* Kartu aksi — sekali ketuk, tanpa mengetik */}
      <div>
        <h3 className="mb-2 text-[13px] font-semibold" style={{ color: 'var(--spc-text-2)' }}>{t('Mau mulai dari mana?', 'Where shall we start?')}</h3>
        <div className="grid grid-cols-2 gap-2">
          {actions.map(a => (
            <button
              key={a.id}
              type="button"
              onClick={a.onTap}
              className="pathy-card pathy-card--press flex flex-col items-start gap-2 p-3.5 text-left"
            >
              <span className="grid h-9 w-9 place-items-center rounded-xl" style={{ color: 'var(--spc-on-primary)', background: 'var(--spc-primary)' }}>
                <Icon name={a.icon} size={18} />
              </span>
              <span className="text-sm font-semibold leading-tight" style={{ color: 'var(--spc-text)' }}>{a.title}</span>
              <span className="text-xs leading-snug" style={{ color: 'var(--spc-text-3)' }}>{a.desc}</span>
            </button>
          ))}
        </div>
      </div>
    </section>
  );
};

export default PathyInsights;

// PlatformBroadcastBanner.tsx — Live cross-platform announcement & maintenance
// strip mounted across Customer, Agent, B2B, Operator, Insurer, and Website.
// Controlled centrally from Admin Dashboard → Konsol Operasi → Siaran & Kendali Platform.

import React, { useEffect, useState } from 'react';
import {
  AlertTriangle, ArrowUpRight, Info, Megaphone, Sparkles, Wrench, X,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  broadcastDismissKey,
  DEFAULT_PLATFORM_CONTROL,
  fetchPlatformControl,
  isBroadcastActiveFor,
  sanitizePlatformCtaUrl,
  SP_PLATFORM_CONTROL_UPDATED,
  type BroadcastTone,
  type PlatformBroadcastConfig,
  type PlatformTarget,
} from '../../services/platformControl';

const TONE_META: Record<BroadcastTone, {
  icon: typeof Info;
  badge: string;
  container: string;
  iconBg: string;
  cta: string;
}> = {
  info: {
    icon: Info,
    badge: 'Info Platform',
    container: 'bg-sky-50/95 dark:bg-sky-950/60 border-sky-500/25 text-sky-950 dark:text-sky-100',
    iconBg: 'bg-sky-500/15 text-sky-700 dark:text-sky-300',
    cta: 'bg-sky-600 hover:bg-sky-500 text-white',
  },
  promo: {
    icon: Sparkles,
    badge: 'Pengumuman',
    container: 'bg-emerald-50/95 dark:bg-emerald-950/60 border-emerald-500/25 text-emerald-950 dark:text-emerald-100',
    iconBg: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
    cta: 'bg-emerald-600 hover:bg-emerald-500 text-white',
  },
  warning: {
    icon: AlertTriangle,
    badge: 'Perhatian',
    container: 'bg-amber-50/95 dark:bg-amber-950/60 border-amber-500/30 text-amber-950 dark:text-amber-100',
    iconBg: 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
    cta: 'bg-amber-600 hover:bg-amber-500 text-white',
  },
  maintenance: {
    icon: Wrench,
    badge: 'Pemeliharaan',
    container: 'bg-rose-50/95 dark:bg-rose-950/60 border-rose-500/30 text-rose-950 dark:text-rose-100',
    iconBg: 'bg-rose-500/15 text-rose-700 dark:text-rose-300',
    cta: 'bg-rose-600 hover:bg-rose-500 text-white',
  },
};

export function usePlatformControl(): PlatformBroadcastConfig {
  const [config, setConfig] = useState<PlatformBroadcastConfig>(DEFAULT_PLATFORM_CONTROL);

  useEffect(() => {
    let alive = true;
    void fetchPlatformControl().then((cfg) => {
      if (alive) setConfig(cfg);
    });
    const onUpdated = (e: Event) => {
      const detail = (e as CustomEvent<PlatformBroadcastConfig>).detail;
      if (detail && alive) setConfig(detail);
    };
    window.addEventListener(SP_PLATFORM_CONTROL_UPDATED, onUpdated);
    return () => {
      alive = false;
      window.removeEventListener(SP_PLATFORM_CONTROL_UPDATED, onUpdated);
    };
  }, []);

  return config;
}

export const PlatformBroadcastBanner: React.FC<{
  target: PlatformTarget;
  className?: string;
  wrapperClassName?: string;
}> = ({ target, className = '', wrapperClassName }) => {
  const config = usePlatformControl();
  const reduce = useReducedMotion();
  const [dismissed, setDismissed] = useState(false);

  const dismissKey = broadcastDismissKey(config);

  useEffect(() => {
    try {
      setDismissed(sessionStorage.getItem(dismissKey) === '1');
    } catch {
      setDismissed(false);
    }
  }, [dismissKey]);

  const showBroadcast = !dismissed && isBroadcastActiveFor(config, target);
  const showMaintenance =
    config.controls.checkoutMaintenance
    && (target === 'customer' || target === 'agent' || target === 'b2b');

  if (!showBroadcast && !showMaintenance) return null;

  const activeTone: BroadcastTone = showBroadcast ? config.tone : 'maintenance';
  const meta = TONE_META[activeTone] ?? TONE_META.info;
  const Icon = showBroadcast ? meta.icon : Megaphone;
  const title = showBroadcast
    ? (config.title || meta.badge)
    : 'Pemberitahuan Layanan Checkout';
  const message = showBroadcast
    ? config.message
    : (config.controls.checkoutMaintenanceNote || 'Penerbitan polis sedang dalam jadwal pemeliharaan berkala. Anda tetap dapat menyimpan draft & penawaran.');
  const safeHref = showBroadcast ? sanitizePlatformCtaUrl(config.ctaUrl) : null;
  const isExternal = Boolean(safeHref && /^https?:\/\//i.test(safeHref));

  const handleDismiss = () => {
    setDismissed(true);
    try {
      sessionStorage.setItem(dismissKey, '1');
    } catch {
      // ignore storage restrictions
    }
  };

  const banner = (
    <AnimatePresence initial={false}>
      <motion.div
        key={`${dismissKey}-${showBroadcast ? 'b' : 'm'}`}
        role="status"
        aria-live="polite"
        initial={reduce ? { opacity: 0 } : { opacity: 0, y: -6, filter: 'blur(3px)' }}
        animate={reduce ? { opacity: 1 } : { opacity: 1, y: 0, filter: 'blur(0px)' }}
        exit={reduce ? { opacity: 0 } : { opacity: 0, y: -6 }}
        transition={reduce ? { duration: 0.01 } : { duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
        className={`rounded-2xl border px-3.5 py-2.5 backdrop-blur-md shadow-xs ${meta.container} ${className}`}
        data-testid={`platform-broadcast-${target}`}
      >
        <div className="flex items-start sm:items-center gap-2.5">
          <span className={`w-7 h-7 rounded-xl flex items-center justify-center flex-shrink-0 ${meta.iconBg}`}>
            <Icon size={14} strokeWidth={1.75} />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-black tracking-tight">{title}</span>
              {config.controls.supportHotline && activeTone === 'maintenance' && (
                <span className="text-2xs font-bold opacity-80">
                  · Hotline: {config.controls.supportHotline}
                </span>
              )}
            </div>
            {message && (
              <p className="text-xs opacity-85 leading-snug mt-0.5">{message}</p>
            )}
          </div>
          <div className="flex items-center gap-1.5 flex-shrink-0">
            {safeHref && config.ctaLabel && (
              <a
                href={safeHref}
                target={isExternal ? '_blank' : undefined}
                rel={isExternal ? 'noopener noreferrer' : undefined}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-xl text-2xs font-black uppercase tracking-wider transition-all active:scale-95 ${meta.cta}`}
              >
                {config.ctaLabel}
                {isExternal && <ArrowUpRight size={11} strokeWidth={1.75} />}
              </a>
            )}
            {showBroadcast && (
              <button
                type="button"
                onClick={handleDismiss}
                aria-label="Tutup pengumuman"
                className="p-1 rounded-lg opacity-65 hover:opacity-100 hover:bg-black/5 dark:hover:bg-white/10 transition-all"
              >
                <X size={13} strokeWidth={1.75} />
              </button>
            )}
          </div>
        </div>
      </motion.div>
    </AnimatePresence>
  );

  return wrapperClassName ? <div className={wrapperClassName}>{banner}</div> : banner;
};

export default PlatformBroadcastBanner;

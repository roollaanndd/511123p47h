// InsurerNotifications.tsx — slide-in drawer showing recent orders + decisions.
// Simplified version: shows the insurer's recent orders as activity feed.

import React, { useEffect, useState, useCallback } from 'react';
import { FileText, CheckCircle2, AlertTriangle, XCircle, Clock, ShieldCheck } from 'lucide-react';
import { Language } from '../../types';
import { SkeletonCard, OverlayPortal } from '../ui';
import { AgentEmpty } from '../agent/AgentArt';
import { getInsurerDashboard, type InsurerOrder } from '../../services/insurerService';
import { triggerAdminRipple } from '../admin/dashboard/ui';
import ModuleIcon from '../shared/ModuleIcon';
import LoadFailed from '../shared/LoadFailed';

interface Props {
  authToken: string;
  lang: Language;
  onClose: () => void;
  onNavigate: (tab: string) => void;
}

const ICON_MAP: Record<string, any> = {
  SUBMITTED:    Clock,
  UNDER_REVIEW: AlertTriangle,
  APPROVED:     CheckCircle2,
  ISSUED:       ShieldCheck,
  REJECTED:     XCircle,
};

const COLOR_MAP: Record<string, string> = {
  SUBMITTED:    'bg-ds-admin-lime-tint text-ds-admin-forest dark:bg-lime-950/30 dark:text-lime-300',
  UNDER_REVIEW: 'bg-amber-50 text-ds-amber dark:bg-amber-950/30 dark:text-amber-400',
  APPROVED:     'bg-emerald-50 text-ds-green dark:bg-emerald-950/30 dark:text-emerald-400',
  ISSUED:       'bg-emerald-50 text-ds-green dark:bg-emerald-950/30 dark:text-emerald-400',
  REJECTED:     'bg-rose-50 text-rose-600 dark:bg-rose-950/30 dark:text-rose-400',
};

const InsurerNotifications: React.FC<Props> = ({ authToken, onClose, onNavigate }) => {
  const [orders, setOrders] = useState<InsurerOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadFailed(false);
    try {
      const d = await getInsurerDashboard(authToken);
      setOrders(d.orders.slice(0, 20));
    } catch (e) {
      console.error('InsurerNotifications load:', e);
      setLoadFailed(true);
    } finally {
      setLoading(false);
    }
  }, [authToken]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const handleClick = (status: string) => {
    onNavigate(`orders:${status}`);
    onClose();
  };

  return (
    <OverlayPortal>
    <div className="fixed inset-0 z-50 flex items-end">
      <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={onClose} />
      <div className="relative w-full max-w-4xl mx-auto bg-ds-card rounded-t-3xl max-h-[90dvh] flex flex-col">
        <div className="w-12 h-1 bg-ds-border rounded-full mx-auto mt-3 shrink-0" />

        <div className="flex items-center justify-between p-4 border-b border-ds-border shrink-0">
          <div className="flex items-center gap-2">
            <ModuleIcon id="notifications" size={30} />
            <h3 className="text-base font-black text-ds-ink">Aktivitas Terbaru</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup aktivitas"
            className="adm-press w-8 h-8 rounded-full bg-ds-card2 text-ds-ink3 flex items-center justify-center"
          >
            ✕
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-3">
          {loading ? (
            <div className="space-y-3">
              <SkeletonCard />
              <SkeletonCard />
              <SkeletonCard />
            </div>
          ) : loadFailed ? (
            <LoadFailed what="Aktivitas" onRetry={() => void load()} />
          ) : orders.length === 0 ? (
            <AgentEmpty
              title="Belum ada aktivitas"
              desc="Pengajuan polis baru akan muncul di sini secara real-time."
            />
          ) : (
            <div className="space-y-2">
              {orders.map(o => {
                const Icon = ICON_MAP[o.status] ?? FileText;
                const color = COLOR_MAP[o.status] ?? 'bg-ds-card2 text-ds-ink2';
                return (
                  <button
                    key={o.id}
                    type="button"
                    onClick={(e) => { triggerAdminRipple(e); handleClick(o.status); }}
                    className="adm-ripple adm-press w-full text-left p-3 rounded-2xl border border-ds-border bg-ds-card hover:border-ds-green/40 hover:shadow-ds-sm transition-all"
                  >
                    <div className="flex items-start gap-3">
                      <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${color}`}>
                        <Icon size={15} />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-bold text-ds-ink truncate">{o.client_name}</p>
                        <p className="text-xs text-ds-ink2 mt-0.5 truncate">{o.order_number} · {o.product_name}</p>
                        <div className="flex items-center gap-2 mt-1">
                          <span className={`text-2xs font-black uppercase tracking-wider px-2 py-0.5 rounded-full ${color}`}>
                            {o.status.replace('_', ' ')}
                          </span>
                          <span className="text-2xs text-ds-ink3">{new Date(o.created_at).toLocaleString('id-ID')}</span>
                        </div>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
    </OverlayPortal>
  );
};

export default InsurerNotifications;

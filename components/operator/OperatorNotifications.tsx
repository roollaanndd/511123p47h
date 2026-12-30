// OperatorNotifications.tsx — slide-in drawer listing all admin notifications.
import React, { useEffect, useState, useCallback } from 'react';
import { CheckCheck } from 'lucide-react';
import { Language } from '../../types';
import { SkeletonCard, useToast } from '../ui';
import { AgentEmpty } from '../agent/AgentArt';
import { listNotifications, markNotificationRead, markAllNotificationsRead, type OperatorNotification } from '../../services/operatorService';
import { triggerAdminRipple } from '../admin/dashboard/ui';
import ModuleIcon from '../shared/ModuleIcon';

interface Props {
  lang: Language;
  onClose: () => void;
  onNavigate: (tab: string) => void;
}

const ICON_MAP: Record<string, string> = {
  NEW_ORDER:                  'policy_orders',
  ORDER_RESUBMITTED:          'policy_orders',
  ORDER_SAVE_FAILED:          'settings',
  NEW_CLAIM:                  'claims_admin',
  NEW_WITHDRAWAL:             'withdrawals',
  NEW_AGENT:                  'agents',
  NEW_CUSTOMER:               'clients',
  NEW_PAYMENT:                'payments',
  INSURER_APPROVED:           'insurers',
  INSURER_DECLINED:           'insurers',
  INSURER_REQUEST_INFO:       'insurers',
  INSURER_REVIEW_OVERDUE:     'insurers',
  INSURER_REVIEW_SENT:        'insurers',
  POLICY_ISSUED:              'policy_orders',
  B2B_BULK_PAID:              'documents',
  B2B_BULK_ISSUED:            'documents',
  B2B_INSURER_ASSIGNED:       'insurers',
  B2B_QUOTE_DECIDED:          'documents',
  B2B_INSURER_QUOTE_RECEIVED: 'insurers',
  B2B_INSURER_REQUEST_INFO:   'insurers',
  B2B_INSURER_DECLINED:       'insurers',
  B2B_POLICY_COPY_EXPIRED:    'documents',
};

const COLOR_MAP: Record<string, string> = {
  NEW_ORDER:                  'bg-blue-50 text-blue-600 dark:bg-blue-950/30 dark:text-blue-400',
  ORDER_RESUBMITTED:          'bg-amber-50 text-amber-700 dark:bg-amber-950/30 dark:text-amber-400',
  ORDER_SAVE_FAILED:          'bg-rose-50 text-rose-600 dark:bg-rose-950/30 dark:text-rose-400',
  NEW_CLAIM:                  'bg-rose-50 text-rose-600 dark:bg-rose-950/30 dark:text-rose-400',
  NEW_WITHDRAWAL:             'bg-amber-50 text-ds-amber dark:bg-amber-950/30 dark:text-amber-400',
  NEW_AGENT:                  'bg-emerald-50 text-ds-green dark:bg-emerald-950/30 dark:text-emerald-400',
  NEW_CUSTOMER:               'bg-emerald-50 text-ds-green dark:bg-emerald-950/30 dark:text-emerald-400',
  NEW_PAYMENT:                'bg-ds-green-tint text-ds-green',
  INSURER_APPROVED:           'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-400',
  INSURER_DECLINED:           'bg-rose-50 text-rose-600 dark:bg-rose-950/30 dark:text-rose-400',
  INSURER_REQUEST_INFO:       'bg-amber-50 text-amber-700 dark:bg-amber-950/30 dark:text-amber-400',
  INSURER_REVIEW_OVERDUE:     'bg-rose-50 text-rose-600 dark:bg-rose-950/30 dark:text-rose-400',
  INSURER_REVIEW_SENT:        'bg-blue-50 text-blue-600 dark:bg-blue-950/30 dark:text-blue-400',
  POLICY_ISSUED:              'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-400',
  B2B_BULK_PAID:              'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-400',
  B2B_BULK_ISSUED:            'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-400',
  B2B_INSURER_ASSIGNED:       'bg-blue-50 text-blue-600 dark:bg-blue-950/30 dark:text-blue-400',
  B2B_QUOTE_DECIDED:          'bg-blue-50 text-blue-600 dark:bg-blue-950/30 dark:text-blue-400',
  B2B_INSURER_QUOTE_RECEIVED: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-400',
  B2B_INSURER_REQUEST_INFO:   'bg-amber-50 text-amber-700 dark:bg-amber-950/30 dark:text-amber-400',
  B2B_INSURER_DECLINED:       'bg-rose-50 text-rose-600 dark:bg-rose-950/30 dark:text-rose-400',
  B2B_POLICY_COPY_EXPIRED:    'bg-amber-50 text-amber-700 dark:bg-amber-950/30 dark:text-amber-400',
};

const OperatorNotifications: React.FC<Props> = ({ onClose, onNavigate }) => {
  const toast = useToast();
  const [items, setItems] = useState<OperatorNotification[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await listNotifications(false, 100);
      setItems(data);
    } catch (e: any) {
      console.error('OperatorNotifications load:', e);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const handleMarkAllRead = async () => {
    try {
      await markAllNotificationsRead();
      toast.success('Semua notifikasi ditandai dibaca');
      load();
    } catch (e: any) {
      toast.error(`Gagal: ${e.message}`);
    }
  };

  const handleClick = async (n: OperatorNotification) => {
    if (!n.read) {
      try { await markNotificationRead(n.id); } catch {}
    }
    const type = String(n.type ?? '');
    if (type.startsWith('B2B_')) onNavigate('orders:b2b');
    // Order lunas yang diperbaiki kembali ke tab Ditinjau, bukan tab Baru.
    else if (type === 'ORDER_RESUBMITTED') onNavigate(n.metadata?.status === 'UNDER_REVIEW' ? 'orders:UNDER_REVIEW' : 'orders:SUBMITTED');
    else if (
      type === 'NEW_ORDER'
      || type === 'NEW_PAYMENT'
      || type === 'POLICY_ISSUED'
      || type.startsWith('INSURER_')
      || type === 'ORDER_SAVE_FAILED'
    ) onNavigate('orders');
    else if (type === 'NEW_CLAIM') onNavigate('claims');
    else if (type === 'NEW_WITHDRAWAL') onNavigate('withdrawals');
    else if (type === 'NEW_AGENT') onNavigate('agents');
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end">
      <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={onClose} />
      <div className="relative w-full max-w-4xl mx-auto bg-ds-card rounded-t-3xl max-h-[90vh] flex flex-col">
        <div className="w-12 h-1 bg-ds-border rounded-full mx-auto mt-3 shrink-0" />

        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-ds-border shrink-0">
          <div className="flex items-center gap-2">
            <ModuleIcon id="notifications" size={30} />
            <h3 className="text-base font-black text-ds-ink">Notifikasi</h3>
            {items.filter(i => !i.read).length > 0 && (
              <span className="bg-ds-admin-forest text-white text-2xs font-black px-2 py-0.5 rounded-full tabular-nums">
                {items.filter(i => !i.read).length}
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            {items.some(i => !i.read) && (
              <button
                type="button"
                onClick={(e) => { triggerAdminRipple(e); void handleMarkAllRead(); }}
                className="adm-ripple adm-press text-xs font-bold text-ds-admin-forest dark:text-emerald-400 flex items-center gap-1 px-2 py-1 rounded-lg"
              >
                <CheckCheck size={12} /> Tandai semua
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup notifikasi"
              className="adm-press w-8 h-8 rounded-full bg-ds-card2 text-ds-ink3 flex items-center justify-center"
            >
              ✕
            </button>
          </div>
        </div>

        {/* List */}
        <div className="flex-1 overflow-y-auto p-3">
          {loading ? (
            <div className="space-y-3">
              <SkeletonCard />
              <SkeletonCard />
              <SkeletonCard />
            </div>
          ) : items.length === 0 ? (
            <AgentEmpty
              title="Belum ada notifikasi"
              desc="Notifikasi pengajuan baru akan muncul di sini secara real-time."
            />
          ) : (
            <div className="space-y-2">
              {items.map(n => {
                const iconId = ICON_MAP[String(n.type)] ?? 'notifications';
                const color = COLOR_MAP[String(n.type)] ?? 'bg-ds-card2 text-ds-ink2';
                return (
                  <button
                    key={n.id}
                    type="button"
                    onClick={(e) => { triggerAdminRipple(e); void handleClick(n); }}
                    className={`adm-ripple adm-press w-full text-left p-3 rounded-2xl border transition-all ${
                      n.read
                        ? 'bg-ds-card2 border-ds-border opacity-60'
                        : 'bg-ds-card border-ds-admin-forest/30 hover:shadow-ds-sm'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${color}`}>
                        <ModuleIcon id={iconId} size={26} />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-bold text-ds-ink truncate">{n.title}</p>
                        {n.body && <p className="text-xs text-ds-ink2 mt-0.5 line-clamp-2">{n.body}</p>}
                        <p className="text-2xs text-ds-ink3 mt-1">{new Date(n.created_at).toLocaleString('id-ID')}</p>
                      </div>
                      {!n.read && <div className="w-2 h-2 rounded-full bg-ds-admin-forest shrink-0 mt-2" />}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default OperatorNotifications;

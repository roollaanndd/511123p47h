// AppSelector.tsx — Multi-app picker screen.
// Shown when a user has more than 1 entry in the normalized effective app
// list (routeHelpers.effectiveAppsFor — v2.8.9: agents never see a Customer
// App card here). User picks which app to enter; we then navigate to that
// app's route. The choice is NOT persisted across sessions — boot routing
// always re-derives from role + allowed_apps (resolvePortalPath).

import React from 'react';
import { ArrowRight, LogOut, ShieldCheck } from 'lucide-react';
import { moduleIcon } from './shared/ModuleIcon';
import { AdminStyles, triggerAdminRipple } from './admin/dashboard/ui';

type AppId = 'CUSTOMER' | 'AGENT' | 'OPERATOR' | 'ADMIN' | 'MARKETING';

interface AppSelectorProps {
  user: any;
  /** Normalized app list from App.tsx (effectiveApps) — preferred over the
   *  raw allowed_apps array, which may contain stale raw-role names. */
  apps?: string[];
  onSelect: (app: AppId) => void;
  onLogout: () => void;
}

const APPS: Array<{
  id: AppId;
  label: string;
  desc: string;
  Icon: React.FC<any>;
  bg: string;
}> = [
  {
    id: 'CUSTOMER',
    label: 'Customer App',
    desc: 'Beli polis, klaim, lacak proteksi Anda',
    Icon: moduleIcon('home'),
    bg: 'bg-ds-admin-lime-tint',
  },
  {
    id: 'AGENT',
    label: 'Agent App',
    desc: 'Buat penawaran, kelola nasabah, komisi',
    Icon: moduleIcon('agents'),
    bg: 'bg-ds-admin-lime-tint',
  },
  {
    id: 'OPERATOR',
    label: 'Operator App',
    desc: 'Approve polis, klaim, verifikasi agen',
    Icon: moduleIcon('ops_console'),
    bg: 'bg-ds-admin-lime-tint',
  },
  {
    id: 'ADMIN',
    label: 'Admin CMS',
    desc: 'Kelola produk, rates, users, laporan',
    Icon: moduleIcon('settings'),
    bg: 'bg-ds-admin-lime-tint',
  },
  {
    id: 'MARKETING',
    label: 'Marketing App',
    desc: 'CRM, KPI tim sales, dan pipeline mitra',
    Icon: moduleIcon('analytics'),
    bg: 'bg-ds-admin-lime-tint',
  },
];

const AppSelector: React.FC<AppSelectorProps> = ({ user, apps, onSelect, onLogout }) => {
  const allowedApps: string[] = apps ?? (Array.isArray(user?.allowed_apps) ? user.allowed_apps : []);
  const visibleApps = APPS.filter(a => allowedApps.includes(a.id));

  return (
    <div className="min-h-screen bg-ds-bg dark:bg-[#080B12] flex flex-col items-center justify-center p-5 sm:p-8 relative overflow-x-hidden font-sora">
      <AdminStyles />
      <div aria-hidden className="sp-ambient" />

      <div className="relative z-10 w-full max-w-md space-y-5">
        {/* Greeting hero — aligned with Admin Dashboard */}
        <section
          className="relative overflow-hidden rounded-[1.75rem] p-6 text-white shadow-ds-md"
          style={{ background: 'var(--ds-admin-hero, linear-gradient(125deg, #0b3329 0%, #0f3d31 52%, #076653 100%))' }}
        >
          <div
            aria-hidden
            className="absolute -right-10 -top-12 h-36 w-36 rounded-full pointer-events-none"
            style={{ background: 'radial-gradient(circle, rgba(227,239,38,0.16) 0%, transparent 66%)' }}
          />
          <div className="relative z-10 flex items-center gap-4">
            <div className="w-14 h-14 rounded-2xl bg-white/12 border border-white/20 backdrop-blur-md flex items-center justify-center shrink-0">
              <img loading="lazy" src="/logo-sm.png" alt="SurePath" className="w-9 h-10 object-contain" />
            </div>
            <div className="min-w-0">
              <p className="text-2xs font-black uppercase tracking-[0.2em] text-ds-admin-lime">
                Selamat datang kembali
              </p>
              <h1 className="text-2xl font-black tracking-tight mt-0.5 truncate">
                {user?.name?.split(' ')[0] ?? 'Pengguna'}
              </h1>
              <p className="text-xs text-white/80 mt-1 leading-relaxed">
                Pilih ruang kerja yang ingin Anda buka.
              </p>
            </div>
          </div>
        </section>

        {/* App cards */}
        <div className="space-y-3">
          {visibleApps.map(({ id, label, desc, Icon, bg }) => (
            <button
              key={id}
              type="button"
              onClick={(e) => { triggerAdminRipple(e); onSelect(id); }}
              className="adm-ripple adm-press group w-full flex items-center gap-4 p-4 rounded-[1.5rem] border border-ds-border bg-ds-card shadow-ds-sm hover:-translate-y-0.5 hover:border-ds-admin-forest/45 hover:shadow-ds-md transition-all duration-200"
            >
              <div className={`w-12 h-12 rounded-xl ${bg} flex items-center justify-center shrink-0`}>
                <Icon size={34} />
              </div>
              <div className="flex-1 text-left min-w-0">
                <p className="text-sm font-black text-ds-ink">{label}</p>
                <p className="text-xs text-ds-ink3 mt-0.5 truncate">{desc}</p>
              </div>
              <ArrowRight size={18} className="text-ds-ink3 shrink-0 transition-transform group-hover:translate-x-1 group-hover:text-ds-admin-forest" />
            </button>
          ))}
        </div>

        {/* Logout + footer */}
        <div className="flex flex-col items-center gap-3 pt-2">
          <button
            type="button"
            onClick={(e) => { triggerAdminRipple(e); onLogout(); }}
            className="adm-ripple adm-press inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-bold text-ds-ink3 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors"
          >
            <LogOut size={13} /> Keluar
          </button>

          <p className="inline-flex items-center gap-1.5 text-2xs text-ds-ink3 font-bold uppercase tracking-widest">
            <ShieldCheck size={12} className="text-ds-admin-forest" />
            SurePath · PT Ruang Proteksi Indonesia
          </p>
        </div>
      </div>
    </div>
  );
};

export default AppSelector;

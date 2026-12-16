// Portal Pathy Coll (/wacrm). Menu berbasis alamat supaya bisa dibuka
// langsung (/wacrm/impor, dst.) dan tombol kembali browser bekerja.
import React, { lazy, Suspense } from 'react';
import { BarChart3, FileSpreadsheet, Inbox, LayoutDashboard, LogOut, MessageCircle, RotateCcw, Users } from 'lucide-react';
import { useHaptic, Skeleton } from '../ui';
import { WacrmDemoProvider, useWacrmDemo } from './WacrmDemoStore';

const OverviewView = lazy(() => import('./views/OverviewView'));
const DebtorsView = lazy(() => import('./views/DebtorsView'));
const ImportView = lazy(() => import('./views/ImportView'));
const RemindersView = lazy(() => import('./views/RemindersView'));
const InboxView = lazy(() => import('./views/InboxView'));
const ReportsView = lazy(() => import('./views/ReportsView'));

export type WacrmMenu = 'ringkasan' | 'debitur' | 'impor' | 'pengingat' | 'kotak-masuk' | 'laporan';

const MENUS: Array<{ id: WacrmMenu; label: string; short: string; icon: React.ComponentType<{ size?: number }> }> = [
  { id: 'ringkasan', label: 'Ringkasan', short: 'Ringkasan', icon: LayoutDashboard },
  { id: 'debitur', label: 'Debitur', short: 'Debitur', icon: Users },
  { id: 'impor', label: 'Impor Excel', short: 'Impor', icon: FileSpreadsheet },
  { id: 'pengingat', label: 'Pengingat WA', short: 'Pengingat', icon: MessageCircle },
  { id: 'kotak-masuk', label: 'Kotak Masuk', short: 'Balasan', icon: Inbox },
  { id: 'laporan', label: 'Laporan', short: 'Laporan', icon: BarChart3 },
];

export const menuFromPath = (pathname: string): WacrmMenu => {
  const seg = pathname.replace(/^\/wacrm\/?/, '').split('/')[0];
  return (MENUS.find((m) => m.id === seg)?.id) ?? 'ringkasan';
};

export const menuPath = (id: WacrmMenu) => (id === 'ringkasan' ? '/wacrm' : `/wacrm/${id}`);

interface Props {
  user: { name?: string; role?: string };
  pathname: string;
  navigate: (path: string) => void;
  onLogout: () => void;
}

const DemoBanner: React.FC = () => {
  const { resetDemo } = useWacrmDemo();
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-ds-amber/30 bg-ds-amber-lt px-3 py-2">
      <p className="text-xs font-semibold text-ds-amber">
        Mode demo: data contoh fiktif, tidak ada pesan WhatsApp yang terkirim.
      </p>
      <button type="button" onClick={resetDemo} className="inline-flex items-center gap-1 text-xs font-bold text-ds-amber hover:underline">
        <RotateCcw size={12} /> Ulang data contoh
      </button>
    </div>
  );
};

const Body: React.FC<{ menu: WacrmMenu; go: (m: WacrmMenu) => void }> = ({ menu, go }) => {
  switch (menu) {
    case 'debitur': return <DebtorsView />;
    case 'impor': return <ImportView onDone={() => go('debitur')} />;
    case 'pengingat': return <RemindersView />;
    case 'kotak-masuk': return <InboxView />;
    case 'laporan': return <ReportsView />;
    default: return <OverviewView go={go} />;
  }
};

const WacrmPortal: React.FC<Props> = ({ user, pathname, navigate, onLogout }) => {
  const haptic = useHaptic();
  const menu = menuFromPath(pathname);
  const go = (m: WacrmMenu) => {
    if (m !== menu) haptic.selection();
    navigate(menuPath(m));
    window.scrollTo({ top: 0 });
  };
  const firstName = (user?.name ?? '').split(' ')[0] || 'Tim';

  return (
    <WacrmDemoProvider>
      <div className="min-h-screen bg-white text-ds-ink" style={{ fontFamily: "'Poppins', sans-serif" }}>
        <div className="mx-auto flex max-w-7xl">
          {/* Navigasi samping (desktop) */}
          <aside className="sticky top-0 hidden h-screen w-60 flex-shrink-0 flex-col border-r border-ds-border px-4 py-6 lg:flex">
            <div className="px-2">
              <p className="text-2xs font-bold uppercase tracking-[0.16em] text-ds-ink3">SurePath</p>
              <p className="text-lg font-extrabold text-ds-ink">Pathy Coll</p>
              <p className="text-2xs text-ds-ink3">Demo untuk perusahaan pembiayaan</p>
            </div>
            <nav className="mt-6 flex-1 space-y-1" aria-label="Menu Pathy Coll">
              {MENUS.map(({ id, label, icon: Icon }) => {
                const active = id === menu;
                return (
                  <button
                    key={id} type="button" onClick={() => go(id)} aria-current={active ? 'page' : undefined}
                    className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition-colors ${active ? 'bg-ds-green-tint text-ds-green' : 'text-ds-ink2 hover:bg-ds-card2'}`}
                  >
                    <Icon size={17} /> {label}
                  </button>
                );
              })}
            </nav>
            <div className="border-t border-ds-border px-2 pt-4">
              <p className="truncate text-xs font-bold text-ds-ink">{user?.name ?? 'Pengguna'}</p>
              <button type="button" onClick={onLogout} className="mt-2 inline-flex items-center gap-1.5 text-xs font-bold text-ds-ink3 hover:text-ds-red">
                <LogOut size={13} /> Keluar
              </button>
            </div>
          </aside>

          <div className="min-w-0 flex-1">
            {/* Header (mobile & tablet) */}
            <header className="sticky top-0 z-20 flex items-center justify-between border-b border-ds-border bg-white/95 px-4 py-3 backdrop-blur lg:hidden">
              <div>
                <p className="text-base font-extrabold leading-tight">Pathy Coll</p>
                <p className="text-2xs text-ds-ink3">Halo, {firstName}</p>
              </div>
              <button type="button" onClick={onLogout} aria-label="Keluar" className="flex h-10 w-10 items-center justify-center rounded-xl text-ds-ink3 hover:bg-ds-card2">
                <LogOut size={18} />
              </button>
            </header>

            <main className="space-y-5 px-4 pb-28 pt-4 sm:px-6 lg:px-8 lg:pb-10 lg:pt-8">
              <DemoBanner />
              <Suspense fallback={<div className="space-y-3"><Skeleton className="h-8 w-48" /><Skeleton className="h-32 w-full" /><Skeleton className="h-64 w-full" /></div>}>
                <Body menu={menu} go={go} />
              </Suspense>
            </main>
          </div>
        </div>

        {/* Navigasi bawah (mobile & tablet) */}
        <nav aria-label="Menu Pathy Coll" className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-6 border-t border-ds-border bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden">
          {MENUS.map(({ id, short, icon: Icon }) => {
            const active = id === menu;
            return (
              <button
                key={id} type="button" onClick={() => go(id)} aria-current={active ? 'page' : undefined}
                className={`flex min-h-[56px] flex-col items-center justify-center gap-0.5 text-2xs font-semibold ${active ? 'text-ds-green' : 'text-ds-ink3'}`}
              >
                <Icon size={19} />
                <span className="truncate">{short}</span>
              </button>
            );
          })}
        </nav>
      </div>
    </WacrmDemoProvider>
  );
};

export default WacrmPortal;

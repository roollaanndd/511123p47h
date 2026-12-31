import React from 'react';
import { ArrowRight, BriefcaseBusiness, Building2, ShieldCheck, UserRound, ChevronLeft } from 'lucide-react';
import { AdminStyles, triggerAdminRipple } from './admin/dashboard/ui';
import { isCustomerPortalOpen } from '../services/customerPortal';

type AppChoice = {
  href: string;
  title: string;
  tag: string;
  description: string;
  Icon: React.FC<{ size?: number }>;
};

const ALL_CHOICES: AppChoice[] = [
  { href: '/custapp', title: 'Nasabah', tag: 'Personal', description: 'Beli polis, ajukan klaim, dan pantau perlindungan.', Icon: UserRound },
  { href: '/agapps', title: 'Mitra', tag: 'Agen Resmi', description: 'Kelola nasabah, buat penawaran, dan pantau komisi.', Icon: BriefcaseBusiness },
  { href: '/operatorapp', title: 'Operator', tag: 'Internal Ops', description: 'Kelola verifikasi, klaim, dan antrean layanan.', Icon: ShieldCheck },
  { href: '/admin', title: 'Admin', tag: 'Command Center', description: 'Kelola produk, pengguna, dan operasional platform.', Icon: Building2 },
];

// Portal nasabah ditutup sementara (services/customerPortal.ts): kartunya
// diganti satu baris keterangan di bawah daftar.
const choices = () => ALL_CHOICES.filter((c) => c.href !== '/custapp' || isCustomerPortalOpen());

// v2.28.0 — the store app (Capacitor build) only carries the two consumer
// apps. Operator, Admin, B2B and Insurer stay on the web, so the native
// chooser shows Nasabah and Mitra only and drops the links to the website
// and the other portals (store review rejects an app whose entry screen
// leads into staff tools or out to a marketing site).
const nativeChoices = () => choices().filter((c) => c.href === '/custapp' || c.href === '/agapps');

export interface PublicAppChooserProps {
  /** True inside the Android/iOS app: consumer apps only, no web links. */
  native?: boolean;
}

const PublicAppChooser: React.FC<PublicAppChooserProps> = ({ native = false }) => (
  <main
    className="min-h-screen px-4 sm:px-6 py-10 sm:py-14 font-sora text-slate-900 relative overflow-x-hidden flex flex-col items-center justify-center"
    style={{ background: '#f5f9f7' }}
  >
    <AdminStyles />
    <div
      aria-hidden
      className="absolute inset-0 pointer-events-none"
      style={{
        backgroundImage: 'radial-gradient(rgba(7,102,83,0.06) 1px, transparent 1px)',
        backgroundSize: '26px 26px',
      }}
    />

    <div className="relative z-10 mx-auto w-full max-w-2xl space-y-6">
      {/* Forest-emerald editorial hero — matches Admin Dashboard */}
      <section
        className="relative overflow-hidden rounded-[2rem] p-6 sm:p-8 text-white shadow-ds-md"
        style={{ background: 'var(--ds-admin-hero, linear-gradient(125deg, #0b3329 0%, #0f3d31 52%, #076653 100%))' }}
      >
        <div
          aria-hidden
          className="absolute -right-14 -top-16 h-52 w-52 rounded-full pointer-events-none"
          style={{ background: 'radial-gradient(circle, rgba(227,239,38,0.16) 0%, transparent 66%)' }}
        />
        <div className="relative z-10 flex flex-col sm:flex-row sm:items-center gap-4">
          <div className="w-14 h-14 rounded-2xl bg-white/12 border border-white/20 backdrop-blur-md flex items-center justify-center shrink-0">
            <img src="/logo-sm.png" width={36} height={36} alt="SurePath" className="object-contain" />
          </div>
          <div className="min-w-0">
            <p className="text-2xs font-black uppercase tracking-[0.22em] text-ds-admin-lime">
              SurePath Portal Access
            </p>
            <h1 className="mt-1 text-2xl sm:text-3xl font-black tracking-tight leading-tight">
              Pilih aplikasi untuk masuk
            </h1>
            <p className="mt-1.5 text-xs sm:text-sm text-white/80 leading-relaxed max-w-lg">
              {native
                ? 'Masuk sebagai nasabah untuk membeli dan memantau polis, atau sebagai mitra untuk melayani nasabahmu.'
                : 'Pilihan ini menentukan ruang kerja dan aplikasi yang akan kamu pasang. Akses tetap diverifikasi setelah login.'}
            </p>
          </div>
        </div>
      </section>

      {/* Primary portal cards */}
      <div className="grid w-full gap-3.5 sm:grid-cols-2">
        {(native ? nativeChoices() : choices()).map(({ href, title, tag, description, Icon }) => (
          <a
            key={href}
            href={href}
            onClick={(e) => triggerAdminRipple(e)}
            className="adm-ripple adm-press group flex min-h-[144px] flex-col justify-between rounded-[1.5rem] sm:last:odd:col-span-2 border border-emerald-950/10 bg-white/95 p-5 shadow-ds-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-ds-admin-forest/45 hover:shadow-ds-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ds-admin-forest"
          >
            <span className="flex items-start justify-between gap-3">
              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-ds-admin-lime-tint text-ds-admin-forest">
                <Icon size={22} />
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span
                  aria-hidden="true"
                  className="rounded-full bg-slate-100 px-2.5 py-0.5 text-2xs font-bold uppercase tracking-wider text-slate-500"
                >
                  {tag}
                </span>
                <ArrowRight size={16} className="text-slate-400 transition-all group-hover:translate-x-1 group-hover:text-ds-admin-forest" />
              </span>
            </span>
            <span className="mt-4 block">
              <span className="block text-base font-black text-slate-900">{title}</span>
              <span className="mt-1 block text-xs leading-relaxed text-slate-500">{description}</span>
            </span>
          </a>
        ))}
      </div>

      {!isCustomerPortalOpen() && (
        <a
          href="/custapp"
          className="adm-press flex min-h-[64px] items-center gap-3 rounded-[1.5rem] border border-dashed border-emerald-950/20 bg-white/60 px-5 py-4 transition-colors hover:border-ds-admin-forest/45 hover:bg-white"
        >
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-500">
            <UserRound size={22} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-black text-slate-900">Nasabah: ditutup sementara</span>
            <span className="mt-0.5 block text-xs leading-relaxed text-slate-500">Butuh asuransi sekarang? Tim kami siap membantu.</span>
          </span>
          <ArrowRight size={16} className="shrink-0 text-slate-400" />
        </a>
      )}

      {/* Secondary links & back to website (web only) */}
      {native ? (
        <div className="flex justify-center px-1 pt-1">
          <a
            href="/privacy"
            className="adm-press inline-flex min-h-[44px] items-center text-xs font-bold text-ds-ink3 hover:text-ds-admin-forest transition-colors"
          >
            Kebijakan privasi
          </a>
        </div>
      ) : (
      <div className="flex flex-wrap items-center justify-between gap-3 px-1 pt-1">
        <a
          href="/"
          className="adm-press inline-flex items-center gap-1 text-xs font-bold text-slate-500 hover:text-ds-admin-forest transition-colors"
        >
          <ChevronLeft size={14} /> Kembali ke website
        </a>
        <div className="flex items-center gap-3 text-2xs font-bold uppercase tracking-wider">
          <a href="/b2bapps" className="text-slate-500 hover:text-ds-admin-forest hover:underline underline-offset-4">
            Portal B2B
          </a>
          <span className="text-slate-300">·</span>
          <a href="/insurerapp" className="text-slate-500 hover:text-ds-admin-forest hover:underline underline-offset-4">
            Insurer Portal
          </a>
        </div>
      </div>
      )}
    </div>
  </main>
);

export default PublicAppChooser;

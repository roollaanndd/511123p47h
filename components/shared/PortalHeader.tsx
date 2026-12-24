import React from 'react';
import { Sun, Moon } from 'lucide-react';
import { SurePathLogo } from '../Navbar';
import { APP_VERSION } from '../../src/version';
import ModuleIcon from './ModuleIcon';

/* Shared accessible header for customer, agent and internal portals. */
export interface PortalHeaderProps {
  portalLabel: string;
  userName: string;
  userCode?: string;
  userMeta?: React.ReactNode;
  avatarInitial?: string;
  unreadCount?: number;
  onBellClick: () => void;
  darkMode: boolean;
  onToggleDark: () => void;
  onAvatarClick: () => void;
  /** @deprecated The bell is now the shared illustrated `notifications` icon; kept so callers still compile. */
  BellIcon?: React.ComponentType<{ size?: number; className?: string }>;
  labels: { notifications: string; theme: string; profile: string };
}

const CONTROL =
  'w-9 h-9 shrink-0 rounded-full bg-ds-card2 border border-ds-border flex items-center justify-center ' +
  'active:scale-90 hover:bg-ds-card transition-all motion-reduce:transition-none motion-reduce:active:scale-100 ' +
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ds-green focus-visible:ring-offset-2 focus-visible:ring-offset-ds-card';

const PortalHeader: React.FC<PortalHeaderProps> = ({
  portalLabel, userName, userCode, userMeta, avatarInitial,
  unreadCount = 0, onBellClick, darkMode, onToggleDark, onAvatarClick,
  labels,
}) => (
  <header className="fixed top-0 inset-x-0 z-40 sp-glass-strong border-x-0 border-t-0 rounded-none" style={{ paddingTop: "env(safe-area-inset-top, 0px)", paddingLeft: "env(safe-area-inset-left, 0px)", paddingRight: "env(safe-area-inset-right, 0px)" }}>
    <div className="flex items-center justify-between gap-2 px-5 py-3">
      <div className="flex items-center gap-2.5 shrink-0">
        <div className="shrink-0 w-9 h-9 rounded-xl bg-ds-green-tint flex items-center justify-center overflow-hidden">
          <SurePathLogo className="w-8 h-8 object-contain" />
        </div>
        <div className="min-w-0">
          <div className="font-black text-sm tracking-tighter uppercase leading-none text-ds-ink whitespace-nowrap">
            Sure<span className="text-ds-green">Path</span>
          </div>
          <div className="text-2xs font-bold text-ds-ink3 uppercase tracking-wider leading-none mt-0.5 truncate">
            {portalLabel} <span className="text-ds-green/70 normal-case hidden min-[420px]:inline">v{APP_VERSION}</span>
          </div>
        </div>
      </div>

      <div className="flex items-center gap-1 min-w-0">
        {/* Di bawah 480px nama menimpa wordmark (M-11). Identitas tetap ada di
            tombol profil dan di layar Beranda. */}
        <div className="hidden min-[480px]:block text-right mr-2 min-w-0 max-w-[6.5rem] sm:max-w-[11rem]">
          <div className="text-xs font-black tracking-tight leading-none text-ds-ink truncate">{userName}</div>
          {userCode && (
            <div className="text-2xs font-bold text-ds-green uppercase tracking-wider leading-none mt-0.5 truncate">
              {userCode}
            </div>
          )}
          {userMeta}
        </div>

        <button
          onClick={onBellClick}
          aria-label={unreadCount > 0 ? `${labels.notifications}, ${unreadCount} belum dibaca` : labels.notifications}
          className={`relative ${CONTROL}`}
        >
          <ModuleIcon id="notifications" size={26} />
          {unreadCount > 0 && (
            <span aria-hidden="true" className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 bg-ds-green text-ds-on-green rounded-full text-[8px] font-black flex items-center justify-center leading-none ring-2 ring-ds-card">
              {unreadCount > 9 ? '9+' : unreadCount}
            </span>
          )}
        </button>

        <button onClick={onToggleDark} aria-label={labels.theme} aria-pressed={darkMode} className={CONTROL}>
          {darkMode ? <Sun size={15} className="text-ds-amber" /> : <Moon size={15} className="text-ds-ink2" />}
        </button>

        <button
          onClick={onAvatarClick}
          aria-label={labels.profile}
          title={userName}
          className="w-9 h-9 rounded-full flex items-center justify-center ml-1 shrink-0 text-white text-xs font-black active:scale-90 transition-all motion-reduce:transition-none motion-reduce:active:scale-100 ring-2 ring-ds-green/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ds-green focus-visible:ring-offset-2 focus-visible:ring-offset-ds-card"
          style={{ background: 'linear-gradient(135deg, #187038, #003B2F)' }}
        >
          {(avatarInitial ?? userName?.[0] ?? 'S').toUpperCase()}
        </button>
      </div>
    </div>
  </header>
);

export default PortalHeader;

import React from 'react';
import { ChevronDown, LayoutDashboard } from 'lucide-react';
import { type AdminWorkspaceKey } from '../../src/admin/roleConfig';

/**
 * Pemilih workspace dashboard untuk MASTER_ADMIN.
 *
 * v2.16.1 — dulu (v2.8.0–v2.16.0) kontrol segmen delapan tombol yang berdiri
 * sebagai BAR TAB KEDUA di bawah tab section (Dashboard / Konsol Operasi /
 * Prospek Kontak / Analytics), sehingga dua baris navigasi bertumpuk di atas
 * judul "Command Center" (temuan A2 di DASHBOARD_VISUAL_REFRESH.md).
 *
 * Workspace bukan tujuan navigasi melainkan LENSA untuk tab Dashboard — jadi
 * sekarang menjadi satu kontrol pilih yang menempel di ujung kanan bar tab
 * section (di ponsel: baris sendiri di bawahnya). `<select>` native dipakai
 * dengan sengaja: keyboard, pembaca layar, dan pemilih bawaan ponsel gratis.
 */
export const WORKSPACE_OPTIONS: { key: AdminWorkspaceKey; label: string }[] = [
  // Label = judul halaman yang dihasilkannya. Dulu "Ringkasan", yang bentrok
  // dengan nama section sidebar dan bar bawah yang juga "Ringkasan".
  { key: 'command', label: 'Command Center' },
  { key: 'ops', label: 'Operasional' },
  { key: 'finance', label: 'Keuangan' },
  { key: 'collections', label: 'Penagihan' },
  { key: 'support', label: 'Dukungan' },
  { key: 'onboarding', label: 'Onboarding agen' },
  { key: 'marketing', label: 'Marketing' },
  { key: 'insurer', label: 'Insurer' },
];

const AdminWorkspaceSwitcher: React.FC<{
  value: AdminWorkspaceKey;
  onChange: (key: AdminWorkspaceKey) => void;
  className?: string;
}> = ({ value, onChange, className = '' }) => (
  <label className={`adm-ws-picker relative inline-flex items-center text-[13px] ${className}`}>
    <LayoutDashboard size={15} aria-hidden className="pointer-events-none absolute z-10 left-3 text-[#187038]" />
    <span className="pointer-events-none absolute z-10 left-[34px] text-neutral-500">Workspace</span>
    <select
      aria-label="Workspace dashboard"
      value={value}
      onChange={e => onChange(e.target.value as AdminWorkspaceKey)}
      className="h-[42px] w-full min-w-0 cursor-pointer appearance-none rounded-[9px] border border-[#E0E0E0] bg-white pl-[108px] pr-9 font-semibold text-[#161616] shadow-[0_1px_2px_rgba(16,24,40,0.05)] outline-none transition-colors hover:border-[#CFCFCF] focus-visible:border-[#187038] focus-visible:ring-2 focus-visible:ring-[#187038]/15 sm:h-9 sm:min-h-0"
    >
      {WORKSPACE_OPTIONS.map(({ key, label }) => (
        <option key={key} value={key}>{label}</option>
      ))}
    </select>
    <ChevronDown size={15} aria-hidden className="pointer-events-none absolute z-10 right-3 text-neutral-500" />
  </label>
);

export default AdminWorkspaceSwitcher;

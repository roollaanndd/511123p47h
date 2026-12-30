import React, { useState } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import { Briefcase, CalendarCheck, Car, Truck, Zap, Gauge, Landmark, ChevronDown, AlertTriangle } from 'lucide-react';
import AgIcon from '../ui/AgIcon';
import {
  UW_USE_CATEGORIES,
  UW_VEHICLE_CLASSES,
  type UwUseCategory,
  type UwVehicleClass,
} from '../../../supabase/functions/_shared/underwriting';

/**
 * v2.19.0 — profil risiko kendaraan untuk underwriting.
 *
 * Isinya dibaca oleh aturan underwriting tiap asuransi (uw_rules) di langkah
 * Pilih Asuransi: kelas kendaraan menentukan batas usia dan loading, jenis
 * penggunaan menentukan apakah risiko diterima, mobil baru + BSTK menentukan
 * apakah survei foto boleh dilewati.
 */
export interface UwProfile {
  vehicleClass: UwVehicleClass;
  useCategory: UwUseCategory;
  isBrandNew: boolean;
  bstkDate: string;
  isEv: boolean;
  isSportCar: boolean;
  onLeasing: boolean;
  leasingCompany: string;
}

export const DEFAULT_UW_PROFILE: UwProfile = {
  vehicleClass: 'PASSENGER',
  useCategory: 'PRIVATE',
  isBrandNew: false,
  bstkDate: '',
  isEv: false,
  isSportCar: false,
  onLeasing: false,
  leasingCompany: '',
};

/** Peta ke kolom lama vehicle_details.usage (PERSONAL / COMMERCIAL). */
// Memetakan ke VEHICLE_USAGES lama (ojkRates) supaya order, laporan dan admin
// tetap membaca nilai `usage` yang sama seperti sebelum v2.19.0.
export function legacyUsageFor(use: UwUseCategory): 'PERSONAL' | 'COMMERCIAL' | 'SOCIAL' {
  if (use === 'SOCIAL') return 'SOCIAL';
  return use === 'PRIVATE' || use === 'CORPORATE' ? 'PERSONAL' : 'COMMERCIAL';
}

export function isUwProfileComplete(p: UwProfile): boolean {
  if (p.isBrandNew && !p.bstkDate) return false;
  if (p.onLeasing && p.leasingCompany.trim().length < 3) return false;
  return true;
}

/** Ringkasan 1-baris seluruh atribut risiko aktif agar tetap transparan saat dilipat. */
export function summarizeUwProfile(p: UwProfile): string {
  const cls = UW_VEHICLE_CLASSES.find(c => c.value === p.vehicleClass)?.label ?? 'Penumpang';
  const use = UW_USE_CATEGORIES.find(u => u.value === p.useCategory)?.label ?? 'Pribadi';
  const flags: string[] = [cls, use];
  if (p.isBrandNew) flags.push(p.bstkDate ? `Mobil baru (BSTK ${p.bstkDate})` : 'Mobil baru (BSTK belum diisi)');
  if (p.isEv) flags.push('EV');
  if (p.isSportCar) flags.push('Sport');
  if (p.onLeasing) flags.push(p.leasingCompany.trim() ? `Leasing: ${p.leasingCompany.trim()}` : 'Leasing (belum diisi)');
  else flags.push('Non-leasing');
  return flags.join(' · ');
}

interface Props {
  value: UwProfile;
  onChange: (next: UwProfile) => void;
  todayIso: string;
  /** Bila true, tampil ringkas 1-kartu dengan seluruh nilai aktif terlihat jelas & tombol Ubah. */
  collapsible?: boolean;
  defaultExpanded?: boolean;
  /**
   * v2.100.0 — Apps Mitra: mobil baru yang belum punya STNK cukup BAST/BSTK,
   * yang sudah punya STNK tetap wajib foto. Tanpa prop ini pilihannya tidak tampil.
   */
  noStnkYet?: boolean;
  onNoStnkYetChange?: (v: boolean) => void;
}

const chip = (active: boolean) =>
  `inline-flex items-center gap-1.5 rounded-full border px-3 py-2 text-xs font-semibold transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
    active
      ? 'border-emerald-700 bg-emerald-700 text-white shadow-xs dark:border-emerald-400 dark:bg-emerald-400 dark:text-neutral-950'
      : 'border-neutral-200 bg-white text-neutral-700 hover:border-emerald-400 dark:border-white/10 dark:bg-white/5 dark:text-neutral-200'
  }`;

const Toggle: React.FC<{
  checked: boolean;
  onChange: (v: boolean) => void;
  icon: React.ReactNode;
  title: string;
  hint: string;
}> = ({ checked, onChange, icon, title, hint }) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    onClick={() => onChange(!checked)}
    className={`flex w-full items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
      checked
        ? 'border-emerald-500/60 bg-emerald-50/80 dark:bg-emerald-500/10'
        : 'border-neutral-200 bg-white hover:border-emerald-400 dark:border-white/10 dark:bg-white/[0.03]'
    }`}
  >
    <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${checked ? 'bg-emerald-700 text-white' : 'bg-neutral-100 text-neutral-500 dark:bg-white/10 dark:text-neutral-300'}`}>
      {icon}
    </span>
    <span className="min-w-0 flex-1">
      <span className="block text-sm font-semibold text-neutral-900 dark:text-neutral-100">{title}</span>
      <span className="block text-2xs leading-snug text-neutral-500 dark:text-neutral-400">{hint}</span>
    </span>
    <span className={`relative h-6 w-10 shrink-0 rounded-full transition-colors duration-200 ${checked ? 'bg-emerald-700' : 'bg-neutral-300 dark:bg-white/20'}`}>
      <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow-xs transition-transform duration-200 ${checked ? 'translate-x-[18px]' : 'translate-x-0.5'}`} />
    </span>
  </button>
);

const UnderwritingProfileCard: React.FC<Props> = ({
  value,
  onChange,
  todayIso,
  collapsible = false,
  defaultExpanded = false,
  noStnkYet,
  onNoStnkYetChange,
}) => {
  const reduceMotion = useReducedMotion();
  const complete = isUwProfileComplete(value);
  const [expanded, setExpanded] = useState(!collapsible || defaultExpanded || !complete);
  const isOpen = !collapsible || expanded || !complete;
  const set = <K extends keyof UwProfile>(key: K, v: UwProfile[K]) => onChange({ ...value, [key]: v });
  const reveal = reduceMotion
    ? {}
    : { initial: { opacity: 0, height: 0 }, animate: { opacity: 1, height: 'auto' }, exit: { opacity: 0, height: 0 }, transition: { duration: 0.2 } };

  const summary = summarizeUwProfile(value);

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <AgIcon name="document" paper size={30} managedId={false} />
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <p className="font-sora text-sm font-bold text-neutral-900 dark:text-white">Profil risiko underwriting</p>
              {!complete && (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/30 px-2 py-0.5 text-[11px] font-semibold text-amber-800 dark:text-amber-300">
                  <AlertTriangle size={11} /> Perlu dilengkapi
                </span>
              )}
            </div>
            <p className="text-xs leading-relaxed text-neutral-600 dark:text-neutral-300 mt-0.5">
              {isOpen
                ? 'Dipakai untuk mencocokkan syarat underwriting & OJK tiap asuransi. Isi sesuai kondisi sebenarnya.'
                : summary}
            </p>
            {!isOpen && (
              <p className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-0.5">
                Ubah jika mobil baru (BSTK), EV, sport, komersial, atau kredit/leasing.
              </p>
            )}
          </div>
        </div>
        {collapsible && (
          <button
            type="button"
            onClick={() => setExpanded(v => !v)}
            aria-expanded={isOpen}
            className="shrink-0 inline-flex items-center gap-1 rounded-xl border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-white/5 px-3 py-1.5 text-xs font-semibold text-brand-700 dark:text-brand-300 hover:border-brand-400 transition-colors"
          >
            <span>{isOpen ? 'Tutup' : 'Ubah'}</span>
            <ChevronDown size={14} className={`transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`} />
          </button>
        )}
      </div>

      <AnimatePresence initial={false}>
        {isOpen && (
          <motion.div key="uw-body" {...reveal} className="overflow-hidden">
            <div className="space-y-4 pt-1">
              <fieldset>
                <legend className="mb-1.5 text-xs font-semibold text-neutral-600 dark:text-neutral-300">Jenis kendaraan</legend>
                <div className="grid grid-cols-2 gap-2">
                  {UW_VEHICLE_CLASSES.map(c => {
                    const active = value.vehicleClass === c.value;
                    return (
                      <button
                        key={c.value}
                        type="button"
                        aria-pressed={active}
                        onClick={() => set('vehicleClass', c.value)}
                        className={`flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 ${
                          active
                            ? 'border-brand-600 bg-brand-50/80 ring-1 ring-brand-600/20 dark:bg-brand-500/10'
                            : 'border-neutral-200 bg-white hover:border-brand-400 dark:border-white/10 dark:bg-white/[0.03]'
                        }`}
                      >
                        <span className={active ? 'text-brand-700 dark:text-brand-300' : 'text-neutral-400'}>
                          {c.value === 'PASSENGER' ? <Car size={18} /> : <Truck size={18} />}
                        </span>
                        <span className="min-w-0">
                          <span className="block text-xs font-semibold text-neutral-900 dark:text-neutral-100">{c.label}</span>
                          <span className="block truncate text-2xs text-neutral-500 dark:text-neutral-400">{c.hint}</span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </fieldset>

              <fieldset>
                <legend className="mb-1.5 text-xs font-semibold text-neutral-600 dark:text-neutral-300">Penggunaan kendaraan</legend>
                <div className="flex flex-wrap gap-1.5">
                  {UW_USE_CATEGORIES.map(u => (
                    <button
                      key={u.value}
                      type="button"
                      aria-pressed={value.useCategory === u.value}
                      onClick={() => set('useCategory', u.value)}
                      className={chip(value.useCategory === u.value)}
                    >
                      {u.value === 'CORPORATE' && <Briefcase size={12} />}
                      {u.label}
                    </button>
                  ))}
                </div>
              </fieldset>

              <div className="space-y-2">
                <Toggle
                  checked={value.isBrandNew}
                  onChange={v => onChange({ ...value, isBrandNew: v, bstkDate: v ? value.bstkDate : '' })}
                  icon={<CalendarCheck size={16} />}
                  title="Mobil baru"
                  hint="Belum pernah dipakai, ada BSTK dari dealer"
                />
                <AnimatePresence initial={false}>
                  {value.isBrandNew && (
                    <motion.div key="bstk" {...reveal} className="overflow-hidden">
                      {onNoStnkYetChange && (
                        <div className="mb-2 pl-1 pt-1" role="group" aria-label="STNK mobil baru">
                          <p className="mb-1.5 text-xs font-semibold text-neutral-600 dark:text-neutral-300">Sudah punya STNK?</p>
                          <div className="flex flex-wrap gap-1.5">
                            <button type="button" aria-pressed={noStnkYet === true} onClick={() => onNoStnkYetChange(true)} className={chip(noStnkYet === true)}>
                              Belum, cukup BAST/BSTK
                            </button>
                            <button type="button" aria-pressed={noStnkYet === false} onClick={() => onNoStnkYetChange(false)} className={chip(noStnkYet === false)}>
                              Sudah, foto mobil wajib
                            </button>
                          </div>
                        </div>
                      )}
                      <label className="block pl-1 pt-1 text-xs font-semibold text-neutral-600 dark:text-neutral-300">
                        Tanggal BSTK (serah terima kendaraan) *
                        <input
                          type="date"
                          value={value.bstkDate}
                          max={todayIso}
                          onChange={e => set('bstkDate', e.target.value)}
                          className="mt-1.5 w-full rounded-xl border border-neutral-200 bg-white px-3 py-2.5 text-base text-neutral-900 focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-500/20 dark:border-white/10 dark:bg-white/5 dark:text-white"
                        />
                      </label>
                    </motion.div>
                  )}
                </AnimatePresence>
                <Toggle
                  checked={value.isEv}
                  onChange={v => set('isEv', v)}
                  icon={<Zap size={16} />}
                  title="Mobil listrik (EV)"
                  hint="Berlaku klausul khusus baterai dan kelistrikan"
                />
                <Toggle
                  checked={value.isSportCar}
                  onChange={v => set('isSportCar', v)}
                  icon={<Gauge size={16} />}
                  title="Mobil sport"
                  hint="Coupe/roadster performa tinggi"
                />
                <Toggle
                  checked={value.onLeasing}
                  onChange={v => onChange({ ...value, onLeasing: v, leasingCompany: v ? value.leasingCompany : '' })}
                  icon={<Landmark size={16} />}
                  title="Kendaraan kredit / leasing"
                  hint="Nama perusahaan pembiayaan dicek ke syarat asuransi"
                />
                <AnimatePresence initial={false}>
                  {value.onLeasing && (
                    <motion.div key="leasing" {...reveal} className="overflow-hidden">
                      <label className="block pl-1 pt-1 text-xs font-semibold text-neutral-600 dark:text-neutral-300">
                        Perusahaan pembiayaan *
                        <input
                          type="text"
                          value={value.leasingCompany}
                          maxLength={120}
                          onChange={e => set('leasingCompany', e.target.value)}
                          placeholder="Contoh: BCA Finance"
                          className="mt-1.5 w-full rounded-xl border border-neutral-200 bg-white px-3 py-2.5 text-base text-neutral-900 focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-500/20 dark:border-white/10 dark:bg-white/5 dark:text-white"
                        />
                      </label>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default UnderwritingProfileCard;

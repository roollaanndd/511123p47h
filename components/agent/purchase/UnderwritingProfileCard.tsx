import React from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import { Briefcase, CalendarCheck, Car, Truck, Zap, Gauge, Landmark, ShieldQuestion } from 'lucide-react';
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

interface Props {
  value: UwProfile;
  onChange: (next: UwProfile) => void;
  todayIso: string;
}

const chip = (active: boolean) =>
  `inline-flex items-center gap-1.5 rounded-full border px-3 py-2 text-xs font-semibold transition duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 ${
    active
      ? 'border-brand-600 bg-brand-600 text-white shadow-sm'
      : 'border-slate-200 bg-white/80 text-slate-700 hover:border-brand-300 dark:border-white/10 dark:bg-white/5 dark:text-slate-200'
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
    className={`flex w-full items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 ${
      checked
        ? 'border-brand-500/60 bg-brand-50/80 dark:bg-brand-500/10'
        : 'border-slate-200 bg-white/70 hover:border-brand-300 dark:border-white/10 dark:bg-white/[0.03]'
    }`}
  >
    <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${checked ? 'bg-brand-600 text-white' : 'bg-slate-100 text-slate-500 dark:bg-white/10 dark:text-slate-300'}`}>
      {icon}
    </span>
    <span className="min-w-0 flex-1">
      <span className="block text-sm font-semibold text-slate-800 dark:text-slate-100">{title}</span>
      <span className="block text-2xs leading-snug text-slate-500 dark:text-slate-400">{hint}</span>
    </span>
    <span className={`relative h-6 w-10 shrink-0 rounded-full transition-colors duration-200 ${checked ? 'bg-brand-600' : 'bg-slate-300 dark:bg-white/20'}`}>
      <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform duration-200 ${checked ? 'translate-x-[18px]' : 'translate-x-0.5'}`} />
    </span>
  </button>
);

const UnderwritingProfileCard: React.FC<Props> = ({ value, onChange, todayIso }) => {
  const reduceMotion = useReducedMotion();
  const set = <K extends keyof UwProfile>(key: K, v: UwProfile[K]) => onChange({ ...value, [key]: v });
  const reveal = reduceMotion
    ? {}
    : { initial: { opacity: 0, height: 0 }, animate: { opacity: 1, height: 'auto' }, exit: { opacity: 0, height: 0 }, transition: { duration: 0.22 } };

  return (
    <div className="space-y-4">
      <div className="flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-brand-600 to-brand-400 text-white shadow-sm">
          <ShieldQuestion size={18} />
        </span>
        <div>
          <p className="font-sora text-sm font-bold text-slate-900 dark:text-white">Profil risiko kendaraan</p>
          <p className="text-2xs leading-relaxed text-slate-500 dark:text-slate-400">
            Dipakai untuk mencocokkan syarat tiap asuransi. Isi sesuai kondisi sebenarnya.
          </p>
        </div>
      </div>

      <fieldset>
        <legend className="mb-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300">Jenis kendaraan</legend>
        <div className="grid grid-cols-2 gap-2">
          {UW_VEHICLE_CLASSES.map(c => {
            const active = value.vehicleClass === c.value;
            return (
              <button
                key={c.value}
                type="button"
                aria-pressed={active}
                onClick={() => set('vehicleClass', c.value)}
                className={`flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left transition duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 ${
                  active
                    ? 'border-brand-500 bg-brand-50/80 ring-2 ring-brand-500/15 dark:bg-brand-500/10'
                    : 'border-slate-200 bg-white/70 hover:border-brand-300 dark:border-white/10 dark:bg-white/[0.03]'
                }`}
              >
                <span className={active ? 'text-brand-700 dark:text-brand-300' : 'text-slate-400'}>
                  {c.value === 'PASSENGER' ? <Car size={18} /> : <Truck size={18} />}
                </span>
                <span className="min-w-0">
                  <span className="block text-xs font-bold text-slate-800 dark:text-slate-100">{c.label}</span>
                  <span className="block truncate text-2xs text-slate-500 dark:text-slate-400">{c.hint}</span>
                </span>
              </button>
            );
          })}
        </div>
      </fieldset>

      <fieldset>
        <legend className="mb-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300">Penggunaan kendaraan</legend>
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
              <label className="block pl-1 pt-1 text-xs font-semibold text-slate-600 dark:text-slate-300">
                Tanggal BSTK (serah terima kendaraan) *
                <input
                  type="date"
                  value={value.bstkDate}
                  max={todayIso}
                  onChange={e => set('bstkDate', e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-base text-slate-900 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 dark:border-white/10 dark:bg-white/5 dark:text-white"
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
              <label className="block pl-1 pt-1 text-xs font-semibold text-slate-600 dark:text-slate-300">
                Perusahaan pembiayaan *
                <input
                  type="text"
                  value={value.leasingCompany}
                  maxLength={120}
                  onChange={e => set('leasingCompany', e.target.value)}
                  placeholder="Contoh: BCA Finance"
                  className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-base text-slate-900 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 dark:border-white/10 dark:bg-white/5 dark:text-white"
                />
              </label>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
};

export default UnderwritingProfileCard;

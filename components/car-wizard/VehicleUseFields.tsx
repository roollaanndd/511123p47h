import React from 'react';
import { UW_USE_CATEGORIES, UW_VEHICLE_CLASSES, type UwUseCategory } from '../../supabase/functions/_shared/underwriting';
import type { UwProfile } from '../agent/purchase/UnderwritingProfileCard';
import { Field, inputCls, Section, Select } from './parts';

const Switch: React.FC<{ label: string; hint: string; checked: boolean; onChange: (v: boolean) => void }> = ({ label, hint, checked, onChange }) => (
  <button type="button" role="switch" aria-checked={checked} onClick={() => onChange(!checked)} className="flex min-h-[56px] w-full items-center justify-between gap-4 py-2 text-left">
    <span className="min-w-0">
      <span className="block text-sm font-medium text-ds-ink">{label}</span>
      <span className="block text-xs font-normal leading-normal text-ds-ink3">{hint}</span>
    </span>
    <span aria-hidden className={`relative h-6 w-10 shrink-0 rounded-full transition-colors ${checked ? 'bg-ds-green' : 'bg-neutral-300 dark:bg-white/20'}`}>
      <span className={`absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white transition-transform ${checked ? 'translate-x-4' : ''}`} />
    </span>
  </button>
);

/**
 * Isian yang dibaca aturan tiap asuransi (UwProfile). Datanya sama dengan kartu
 * profil risiko di Apps Mitra, dengan pertanyaan yang bisa dijawab pemilik mobil.
 */
const VehicleUseFields: React.FC<{ value: UwProfile; onChange: (v: UwProfile) => void; todayIso: string }> = ({ value, onChange, todayIso }) => {
  const set = (patch: Partial<UwProfile>) => onChange({ ...value, ...patch });
  return (
    <Section title="Pemakaian mobil" hint="Tiap asuransi punya syarat berbeda. Isi sesuai keadaan sebenarnya supaya klaim nanti tidak bermasalah.">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="use-category" label="Dipakai untuk apa">
          <Select value={value.useCategory} onChange={(e) => set({ useCategory: e.target.value as UwUseCategory })}>
            {UW_USE_CATEGORIES.map((u) => <option key={u.value} value={u.value}>{u.label}</option>)}
          </Select>
        </Field>
        <Field id="vehicle-class" label="Jenis kendaraan">
          <Select value={value.vehicleClass} onChange={(e) => set({ vehicleClass: e.target.value as UwProfile['vehicleClass'] })}>
            {UW_VEHICLE_CLASSES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
          </Select>
        </Field>
      </div>
      <div className="mt-4 divide-y divide-ds-border border-t border-ds-border">
        <div>
          <Switch label="Mobil baru dari dealer" hint="Belum pernah dipakai" checked={value.isBrandNew} onChange={(v) => set({ isBrandNew: v, bstkDate: v ? value.bstkDate : '' })} />
          {value.isBrandNew && (
            <div className="pb-4">
              <Field id="bstk-date" label="Tanggal serah terima dari dealer" hint="Tertulis di surat serah terima kendaraan (BSTK).">
                <input type="date" className={inputCls} value={value.bstkDate} max={todayIso} onChange={(e) => set({ bstkDate: e.target.value })} />
              </Field>
            </div>
          )}
        </div>
        <div>
          <Switch label="Masih kredit" hint="Cicilan lewat perusahaan pembiayaan (leasing)" checked={value.onLeasing} onChange={(v) => set({ onLeasing: v, leasingCompany: v ? value.leasingCompany : '' })} />
          {value.onLeasing && (
            <div className="pb-4">
              <Field id="leasing-company" label="Nama perusahaan pembiayaan">
                <input type="text" maxLength={120} placeholder="Contoh: BCA Finance" className={inputCls} value={value.leasingCompany} onChange={(e) => set({ leasingCompany: e.target.value })} />
              </Field>
            </div>
          )}
        </div>
        <Switch label="Mobil listrik" hint="Digerakkan baterai, tanpa bensin" checked={value.isEv} onChange={(v) => set({ isEv: v })} />
        <Switch label="Mobil sport" hint="Mobil dua pintu bertenaga besar" checked={value.isSportCar} onChange={(v) => set({ isSportCar: v })} />
      </div>
    </Section>
  );
};

export default VehicleUseFields;

// ClientContactFields — isian data nasabah saat Mitra menjual untuk orang lain.
// Dipakai wizard yang belum punya langkah data tertanggung (MPAR).
import React from 'react';
import { cleanPhoneInput, isValidEmail, isValidIdPhone } from '../../services/clientContactForm';

export interface ClientContactValue {
  name: string;
  phone: string;
  email: string;
  ktp: string;
}

const INPUT =
  'w-full h-12 px-4 rounded-xl border border-gray-200 bg-white text-gray-900 text-sm placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500 transition-all';

const ClientContactFields: React.FC<{
  value: ClientContactValue;
  onChange: (next: ClientContactValue) => void;
  title?: string;
}> = ({ value, onChange, title = 'Data nasabah' }) => {
  const phoneBad = value.phone.trim() !== '' && !isValidIdPhone(value.phone);
  const emailBad = !isValidEmail(value.email);
  return (
    <section className="space-y-3" aria-label={title} data-testid="client-contact-fields">
      <div>
        <p className="text-sm font-semibold text-gray-900">{title}</p>
        <p className="text-xs text-gray-500">Isi dengan data nasabah, bukan data Anda. Kontak ini dipakai untuk polis dan klaim nasabah.</p>
      </div>
      <div className="space-y-1.5">
        <label htmlFor="cc-name" className="block text-xs font-medium text-gray-600">Nama lengkap (sesuai KTP)</label>
        <input id="cc-name" className={`${INPUT} uppercase`} placeholder="Nama nasabah" autoComplete="off"
          value={value.name} onChange={(e) => onChange({ ...value, name: e.target.value.toUpperCase() })} />
      </div>
      <div className="space-y-1.5">
        <label htmlFor="cc-phone" className="block text-xs font-medium text-gray-600">Nomor HP nasabah</label>
        <input id="cc-phone" type="tel" inputMode="tel" className={INPUT} placeholder="08xxxxxxxxxx" autoComplete="off"
          aria-invalid={phoneBad} value={value.phone} onChange={(e) => onChange({ ...value, phone: cleanPhoneInput(e.target.value) })} />
        {phoneBad && <p className="text-xs text-rose-600">Nomor HP belum valid. Contoh: 081234567890.</p>}
      </div>
      <div className="space-y-1.5">
        <label htmlFor="cc-email" className="block text-xs font-medium text-gray-600">Email nasabah (opsional)</label>
        <input id="cc-email" type="email" className={INPUT} placeholder="nama@email.com" autoComplete="off"
          aria-invalid={emailBad} value={value.email} onChange={(e) => onChange({ ...value, email: e.target.value.trim() })} />
        {emailBad && <p className="text-xs text-rose-600">Format email belum benar.</p>}
      </div>
      <div className="space-y-1.5">
        <label htmlFor="cc-ktp" className="block text-xs font-medium text-gray-600">NIK (opsional)</label>
        <input id="cc-ktp" inputMode="numeric" maxLength={16} className={INPUT} placeholder="16 digit" autoComplete="off"
          value={value.ktp} onChange={(e) => onChange({ ...value, ktp: e.target.value.replace(/\D/g, '').slice(0, 16) })} />
      </div>
    </section>
  );
};

export default ClientContactFields;

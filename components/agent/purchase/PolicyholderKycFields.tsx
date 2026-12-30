import React, { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import { IdCard, Loader2, X, CheckCircle, AlertTriangle, RefreshCw, Building2, User } from 'lucide-react';
import { extractKtpOcr, type KtpOcrResult } from '../../../services/ktpOcr';
import { OCCUPATION_OPTIONS, type HolderType, type KycErrors } from '../../../supabase/functions/_shared/insuredKyc';

/**
 * v2.35.0 — data KYC pemegang polis di langkah Nasabah wizard beli mobil.
 *
 * NIK, email, tanggal lahir dan pekerjaan wajib untuk SPPA dan pengiriman
 * e-polis; alamat wajib bila polis dikirim lewat pos. Foto KTP dibaca Pathy
 * (extractKtpOcr) untuk mengisi kolom yang masih kosong, lalu diarsipkan
 * bersama order sebagai dokumen KTP.
 *
 * v2.103.0 — pemegang polis perusahaan (PT, CV, koperasi, yayasan): NPWP badan
 * menggantikan KTP, tanpa tanggal lahir dan pekerjaan. Fotonya diarsipkan
 * sebagai dokumen NPWP. Pilihannya (HolderTypeSwitch) dipasang wizard di atas
 * nama, hanya bila server mendukungnya.
 */
export interface KycFormState {
  email: string;
  birthDate: string;
  occupation: string;
  address: string;
  city: string;
  postalCode: string;
}

export const EMPTY_KYC_FORM: KycFormState = {
  email: '',
  birthDate: '',
  occupation: '',
  address: '',
  city: '',
  postalCode: '',
};

interface Props {
  nik: string;
  onNikChange: (nik: string) => void;
  form: KycFormState;
  onChange: (patch: Partial<KycFormState>) => void;
  /** Polis dikirim lewat pos: alamat, kota dan kode pos wajib. */
  addressRequired: boolean;
  errors: KycErrors;
  ktpPreview: string | null;
  /** Foto KTP dipilih; ocr null bila pembacaan gagal. Induk yang mengisi kolom. */
  onKtpPicked: (file: File, ocr: KtpOcrResult | null) => void;
  onKtpRemove: () => void;
  inputCls: string;
  maxBirthDate: string;
  /** Jenis pemegang polis; bawaan perorangan. */
  holderType?: HolderType;
  /** NPWP badan, dipakai bila holderType perusahaan. */
  npwp?: string;
  onNpwpChange?: (npwp: string) => void;
}

type FieldKey = 'nik' | 'npwp' | 'email' | 'birth_date' | 'occupation' | 'address' | 'city' | 'postal_code';

const labelCls = 'block text-[13px] leading-[18px] font-medium text-neutral-600 dark:text-neutral-300 mb-1.5';

const readAsDataUrl = (file: File) => new Promise<string>((resolve, reject) => {
  const r = new FileReader();
  r.onload = () => resolve(String(r.result ?? ''));
  r.onerror = () => reject(r.error ?? new Error('Gagal membaca foto'));
  r.readAsDataURL(file);
});

const PolicyholderKycFields: React.FC<Props> = ({
  nik, onNikChange, form, onChange, addressRequired, errors,
  ktpPreview, onKtpPicked, onKtpRemove, inputCls, maxBirthDate,
  holderType = 'PERSONAL', npwp = '', onNpwpChange,
}) => {
  const company = holderType === 'COMPANY';
  const reduceMotion = useReducedMotion();
  const [touched, setTouched] = useState<Partial<Record<FieldKey, boolean>>>({});
  const [scanning, setScanning] = useState(false);
  const [ocrNote, setOcrNote] = useState<{ tone: 'ok' | 'warn'; text: string } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const touch = (k: FieldKey) => () => setTouched((t) => (t[k] ? t : { ...t, [k]: true }));
  // Pesan salah tampil setelah kolom ditinggalkan, supaya tidak memarahi saat mengetik.
  const errorFor = (k: FieldKey): string | undefined => (touched[k] ? errors[k] : undefined);
  const fieldCls = (k: FieldKey) =>
    `${inputCls}${errorFor(k) ? ' border-rose-400 focus:ring-rose-400 dark:border-rose-500/60' : ''}`;
  const ErrorText: React.FC<{ k: FieldKey }> = ({ k }) => {
    const msg = errorFor(k);
    return msg ? <p role="alert" className="mt-1 text-2xs font-medium text-rose-600 dark:text-rose-400">{msg}</p> : null;
  };

  const handleKtpFile = async (file: File) => {
    if (company) {
      // NPWP tidak dibaca otomatis: fotonya disimpan, nomornya diketik.
      onKtpPicked(file, null);
      setOcrNote({ tone: 'ok', text: 'Foto NPWP tersimpan untuk SPPA. Ketik nomor NPWP di bawah.' });
      return;
    }
    setScanning(true);
    setOcrNote(null);
    try {
      const dataUrl = await readAsDataUrl(file);
      const ocr = await extractKtpOcr(dataUrl);
      onKtpPicked(file, ocr.status === 'UNCLEAR' ? null : ocr);
      setOcrNote(
        ocr.status === 'OK'
          ? { tone: 'ok', text: 'Nama, NIK dan alamat terbaca dari KTP. Periksa sekali lagi.' }
          : ocr.status === 'PARTIAL'
            ? { tone: 'warn', text: ocr.notes ?? 'Sebagian data KTP terbaca. Lengkapi kolom yang masih kosong.' }
            : { tone: 'warn', text: 'Foto KTP tersimpan, tetapi tulisannya belum terbaca. Isi datanya manual.' },
      );
    } catch {
      setOcrNote({ tone: 'warn', text: 'Foto KTP belum bisa dibaca. Isi datanya manual.' });
    } finally {
      setScanning(false);
    }
  };

  // Catatan baca foto KTP tidak berlaku lagi bila jenis pemegang polis berganti.
  useEffect(() => { setOcrNote(null); }, [holderType]);

  const occupationOptions = form.occupation && !OCCUPATION_OPTIONS.includes(form.occupation)
    ? [form.occupation, ...OCCUPATION_OPTIONS]
    : OCCUPATION_OPTIONS;

  return (
    <div className="space-y-4">

      {/* Foto KTP (perorangan, dibaca Pathy) atau NPWP (perusahaan), diarsipkan bersama order */}
      <div className="rounded-xl border border-neutral-200/80 dark:border-white/10 bg-neutral-50/70 dark:bg-white/[0.02] p-3">
        <div className="flex flex-wrap items-center gap-3">
          {ktpPreview ? (
            <img src={ktpPreview} alt={company ? 'Foto NPWP perusahaan' : 'Foto KTP pemegang polis'} className="h-14 w-[88px] shrink-0 rounded-lg object-cover border border-neutral-200 dark:border-white/10" />
          ) : (
            <span aria-hidden className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300">
              <IdCard size={20} strokeWidth={1.75} />
            </span>
          )}
          <div className="min-w-[10rem] flex-1">
            <p className="text-sm font-semibold text-neutral-900 dark:text-white">{company ? 'Foto NPWP perusahaan' : 'Foto KTP pemegang polis'}</p>
            <p className="text-xs text-neutral-600 dark:text-neutral-300 leading-snug">
              {company
                ? 'Pengganti KTP untuk perusahaan. Fotonya disimpan untuk SPPA.'
                : 'Nama, NIK, dan alamat terisi sendiri. Fotonya disimpan untuk SPPA.'}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <motion.button
              type="button"
              whileTap={reduceMotion ? undefined : { scale: 0.96 }}
              onClick={() => fileRef.current?.click()}
              disabled={scanning}
              className="inline-flex items-center gap-1 rounded-xl border border-neutral-200 dark:border-white/10 bg-white dark:bg-white/5 px-3 py-1.5 text-xs font-semibold text-brand-700 dark:text-brand-300 hover:border-brand-400 disabled:opacity-60 transition-colors"
            >
              {scanning
                ? <Loader2 size={13} className="animate-spin" />
                : ktpPreview ? <RefreshCw size={13} /> : <IdCard size={13} />}
              {scanning ? 'Membaca' : ktpPreview ? 'Ganti' : company ? 'Foto NPWP' : 'Foto KTP'}
            </motion.button>
            {ktpPreview && !scanning && (
              <button
                type="button"
                aria-label={company ? 'Hapus foto NPWP' : 'Hapus foto KTP'}
                onClick={() => { onKtpRemove(); setOcrNote(null); }}
                className="flex h-7 w-7 items-center justify-center rounded-full text-neutral-500 hover:bg-neutral-100 dark:hover:bg-white/10 transition-colors"
              >
                <X size={14} />
              </button>
            )}
          </div>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void handleKtpFile(file);
              e.target.value = '';
            }}
          />
        </div>
        <AnimatePresence initial={false}>
          {ocrNote && (
            <motion.p
              key={ocrNote.text}
              initial={reduceMotion ? false : { opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reduceMotion ? undefined : { opacity: 0 }}
              transition={{ duration: 0.18 }}
              className={`mt-2 flex items-start gap-1.5 text-2xs font-medium leading-snug ${ocrNote.tone === 'ok' ? 'text-brand-700 dark:text-brand-300' : 'text-amber-700 dark:text-amber-300'}`}
            >
              {ocrNote.tone === 'ok'
                ? <CheckCircle size={12} className="mt-0.5 shrink-0" />
                : <AlertTriangle size={12} className="mt-0.5 shrink-0" />}
              {ocrNote.text}
            </motion.p>
          )}
        </AnimatePresence>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {company ? (
        <div>
          <label className={labelCls} htmlFor="kyc-npwp">NPWP perusahaan</label>
          <input
            id="kyc-npwp"
            type="text"
            value={npwp}
            onChange={(e) => onNpwpChange?.(e.target.value.replace(/\D/g, '').slice(0, 16))}
            onBlur={touch('npwp')}
            className={`${fieldCls('npwp')} font-mono tabular-nums`}
            placeholder="15 atau 16 digit"
            maxLength={16}
            inputMode="numeric"
            autoComplete="off"
            aria-invalid={Boolean(errorFor('npwp'))}
          />
          <ErrorText k="npwp" />
        </div>
        ) : (
        <div>
          <label className={labelCls} htmlFor="kyc-nik">NIK (sesuai KTP)</label>
          <input
            id="kyc-nik"
            type="text"
            value={nik}
            onChange={(e) => onNikChange(e.target.value.replace(/\D/g, '').slice(0, 16))}
            onBlur={touch('nik')}
            className={`${fieldCls('nik')} font-mono tabular-nums`}
            placeholder="16 digit"
            maxLength={16}
            inputMode="numeric"
            autoComplete="off"
            aria-invalid={Boolean(errorFor('nik'))}
          />
          <ErrorText k="nik" />
        </div>
        )}
        <div>
          <label className={labelCls} htmlFor="kyc-email">Email (untuk e-polis)</label>
          <input
            id="kyc-email"
            type="email"
            value={form.email}
            onChange={(e) => onChange({ email: e.target.value.trim() })}
            onBlur={touch('email')}
            className={fieldCls('email')}
            placeholder="nama@email.com"
            inputMode="email"
            autoComplete="email"
            aria-invalid={Boolean(errorFor('email'))}
          />
          <ErrorText k="email" />
        </div>
        {!company && (<>
        <div>
          <label className={labelCls} htmlFor="kyc-birth">Tanggal lahir</label>
          <input
            id="kyc-birth"
            type="date"
            value={form.birthDate}
            max={maxBirthDate}
            onChange={(e) => onChange({ birthDate: e.target.value })}
            onBlur={touch('birth_date')}
            className={fieldCls('birth_date')}
            aria-invalid={Boolean(errorFor('birth_date'))}
          />
          <ErrorText k="birth_date" />
        </div>
        <div>
          <label className={labelCls} htmlFor="kyc-occupation">Pekerjaan</label>
          <select
            id="kyc-occupation"
            value={form.occupation}
            onChange={(e) => { onChange({ occupation: e.target.value }); touch('occupation')(); }}
            onBlur={touch('occupation')}
            className={fieldCls('occupation')}
            aria-invalid={Boolean(errorFor('occupation'))}
          >
            <option value="">Pilih pekerjaan</option>
            {occupationOptions.map((o) => <option key={o} value={o}>{o}</option>)}
          </select>
          <ErrorText k="occupation" />
        </div>
        </>)}
        <div className="sm:col-span-2">
          <label className={labelCls} htmlFor="kyc-address">
            Alamat {addressRequired ? '(untuk kirim polis)' : '(opsional)'}
          </label>
          <textarea
            id="kyc-address"
            value={form.address}
            onChange={(e) => onChange({ address: e.target.value })}
            onBlur={touch('address')}
            rows={2}
            className={`${fieldCls('address')} resize-none`}
            placeholder="Jalan, nomor, RT/RW, kelurahan, kecamatan"
            autoComplete="street-address"
            aria-invalid={Boolean(errorFor('address'))}
          />
          <ErrorText k="address" />
        </div>
        <div>
          <label className={labelCls} htmlFor="kyc-city">Kota {addressRequired ? '' : '(opsional)'}</label>
          <input
            id="kyc-city"
            type="text"
            value={form.city}
            onChange={(e) => onChange({ city: e.target.value })}
            onBlur={touch('city')}
            className={fieldCls('city')}
            placeholder="Kota / kabupaten"
            autoComplete="address-level2"
            aria-invalid={Boolean(errorFor('city'))}
          />
          <ErrorText k="city" />
        </div>
        <div>
          <label className={labelCls} htmlFor="kyc-postal">Kode pos {addressRequired ? '' : '(opsional)'}</label>
          <input
            id="kyc-postal"
            type="text"
            value={form.postalCode}
            onChange={(e) => onChange({ postalCode: e.target.value.replace(/\D/g, '').slice(0, 5) })}
            onBlur={touch('postal_code')}
            className={`${fieldCls('postal_code')} tabular-nums`}
            placeholder="5 digit"
            maxLength={5}
            inputMode="numeric"
            autoComplete="postal-code"
            aria-invalid={Boolean(errorFor('postal_code'))}
          />
          <ErrorText k="postal_code" />
        </div>
      </div>
    </div>
  );
};

export default PolicyholderKycFields;

/**
 * v2.103.0 — pilihan Perorangan / Perusahaan (PT/CV). Diletakkan paling atas di
 * data pemegang polis, sebelum nama, supaya label "Nama perusahaan" dan NPWP
 * sudah jelas sejak isian pertama.
 */
export function HolderTypeSwitch({ value, onChange }: { value: HolderType; onChange: (t: HolderType) => void }) {
  return (
    <div className="ag-segbar" role="group" aria-label="Jenis pemegang polis">
      {([
        { type: 'PERSONAL' as HolderType, label: 'Perorangan', icon: User },
        { type: 'COMPANY' as HolderType, label: 'Perusahaan (PT/CV)', icon: Building2 },
      ]).map(({ type, label, icon: Icon }) => (
        <button
          key={type}
          type="button"
          aria-pressed={value === type}
          onClick={() => { if (value !== type) onChange(type); }}
          className="ag-segbar__item ag-press flex items-center justify-center gap-2"
        >
          <Icon size={16} strokeWidth={1.9} aria-hidden="true" />
          {label}
        </button>
      ))}
    </div>
  );
}

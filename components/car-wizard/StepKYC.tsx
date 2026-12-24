import React, { useState } from 'react';
import { extractKtpOcr } from '../../services/ktpOcr';
import { REGEX } from '../../services/authService';
import { DocumentPhoto, Field, inputCls, Notice, Section } from './parts';

interface StepKYCProps {
  kycData: any;
  setKycData: React.Dispatch<React.SetStateAction<any>>;
  loading: boolean;
  setLoading: (l: boolean) => void;
  loadingType: 'KTP' | 'STNK' | 'SURVEY' | null;
  setLoadingType: (t: 'KTP' | 'STNK' | 'SURVEY' | null) => void;
}

const StepKYC: React.FC<StepKYCProps> = ({ kycData, setKycData, loading, setLoading, loadingType, setLoadingType }) => {
  // Apa yang perlu dilakukan setelah KTP dibaca (gelap, NIK tidak lengkap, layanan mati).
  const [scan, setScan] = useState<{ read: boolean; note: string | null } | null>(null);
  const [left, setLeft] = useState<Record<string, boolean>>({});
  const leave = (k: string) => () => setLeft((l) => ({ ...l, [k]: true }));

  const handleKtp = (file: File) => {
    setLoading(true);
    setLoadingType('KTP');
    setScan(null);
    const reader = new FileReader();
    reader.onload = async () => {
      const base64 = reader.result as string;
      setKycData((prev: any) => ({ ...prev, photo: base64 }));
      const res = await extractKtpOcr(base64);
      setLoading(false);
      setLoadingType(null);
      setScan({ read: Boolean(res.name || res.nik || res.address), note: res.notes ?? null });
      setKycData((prev: any) => ({
        ...prev,
        name: res.name || prev.name,
        ktp: res.nik || prev.ktp,
        address: res.address || prev.address,
      }));
    };
    reader.readAsDataURL(file);
  };

  const nikError = left.ktp && kycData.ktp && !REGEX.NIK.test(kycData.ktp) ? 'NIK harus 16 angka, sesuai KTP.' : null;
  const phoneError = left.phone && kycData.phone && !REGEX.PHONE.test(kycData.phone) ? 'Periksa lagi nomornya, contoh 081234567890.' : null;

  return (
    <>
      <Section title="Isi otomatis dari KTP">
        <DocumentPhoto
          name="KTP"
          hint="Nama, NIK, dan alamat terisi sendiri dari foto."
          preview={kycData.photo}
          busy={loading && loadingType === 'KTP'}
          onPick={handleKtp}
          onRemove={() => { setKycData({ ...kycData, photo: null }); setScan(null); }}
        />
      </Section>

      {scan && (scan.note || !scan.read
        ? <Notice tone="warn" title={scan.read ? 'KTP terbaca sebagian' : 'KTP tidak terbaca'}>{scan.note ?? 'Foto ulang, atau isi datanya di bawah.'}</Notice>
        : <Notice tone="ok" title="KTP terbaca">Periksa lagi data di bawah sebelum lanjut.</Notice>)}

      <Section title="Pemegang polis" hint="Tulis sesuai KTP. Data ini dicetak di polis dan dipakai saat klaim.">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <Field id="kyc-name" label="Nama lengkap" error={left.name && !kycData.name.trim() ? 'Nama perlu diisi untuk mengirim pengajuan.' : null}>
              <input autoComplete="name" className={`${inputCls} uppercase`} value={kycData.name} onChange={(e) => setKycData({ ...kycData, name: e.target.value.toUpperCase() })} onBlur={leave('name')} />
            </Field>
          </div>
          <Field id="kyc-nik" label="NIK" hint="16 angka di KTP." error={nikError}>
            <input inputMode="numeric" autoComplete="off" maxLength={16} className={`${inputCls} font-mono`} value={kycData.ktp} onChange={(e) => setKycData({ ...kycData, ktp: e.target.value.replace(/\D/g, '') })} onBlur={leave('ktp')} />
          </Field>
          <Field id="kyc-phone" label="Nomor HP" hint="Yang aktif di WhatsApp." error={phoneError}>
            <input type="tel" inputMode="numeric" autoComplete="tel" className={`${inputCls} tabular-nums`} value={kycData.phone} onChange={(e) => setKycData({ ...kycData, phone: e.target.value.replace(/\D/g, '') })} onBlur={leave('phone')} />
          </Field>
          <div className="sm:col-span-2">
            <Field id="kyc-email" label="Email">
              <input type="email" autoComplete="email" className={inputCls} value={kycData.email} onChange={(e) => setKycData({ ...kycData, email: e.target.value })} />
            </Field>
          </div>
          <div className="sm:col-span-2">
            <Field id="kyc-address" label="Alamat">
              <textarea rows={3} autoComplete="street-address" className={`${inputCls} !h-auto resize-none py-3 uppercase leading-normal`} value={kycData.address} onChange={(e) => setKycData({ ...kycData, address: e.target.value.toUpperCase() })} />
            </Field>
          </div>
        </div>
      </Section>
    </>
  );
};

export default StepKYC;

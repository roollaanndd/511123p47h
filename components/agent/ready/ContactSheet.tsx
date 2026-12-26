// Nama dan nomor WhatsApp mitra, ditanya sekali saat penawaran pertama dikirim
// (v2.93.0). Tanpa `name`, hanya nomornya: dipakai sebelum order dan dari
// kartu "Lengkapi akun".
import React, { useState } from 'react';
import { Language } from '../../../types';
import { partnerPhone } from '../auth/partnerDevice';
import { PartnerAlert, PartnerButton, PartnerField, PartnerSheet } from '../auth/PartnerShell';
import type { PartnerContact } from './partnerReady';

const MIN_NAME = 3;

const ContactSheet: React.FC<{
  lang: Language;
  title: string;
  lead: string;
  action: string;
  /** Ada = namanya ikut ditanya, terisi dengan yang sudah diketahui. */
  name?: string;
  /** Kembalikan false bila gagal disimpan. */
  onSubmit: (c: PartnerContact) => Promise<boolean>;
  /** Menutup tanpa melakukan apa pun. */
  onClose: () => void;
  /** Lanjut tanpa mengisi, dengan nama yang mengatakan akibatnya. Tanpa ini: "Nanti saja". */
  skip?: { label: string; run: () => void };
}> = ({ lang, title, lead, action, name, onSubmit, onClose, skip }) => {
  const t = (en: string, id: string) => (lang === Language.EN ? en : id);
  const asksName = name !== undefined;
  const [who, setWho] = useState(name ?? '');
  const [phone, setPhone] = useState('');
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const nameOk = !asksName || who.trim().length >= MIN_NAME;
  const number = partnerPhone(phone);

  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (busy) return;
    setTried(true);
    if (!nameOk || !number) {
      const form = e.currentTarget;
      window.requestAnimationFrame(() => form.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
      return;
    }
    setBusy(true);
    setFailed(false);
    const ok = await onSubmit({ name: who.trim(), phone: number });
    setBusy(false);
    if (!ok) setFailed(true);
  };

  return (
    <PartnerSheet title={title} lead={lead} onClose={onClose} closeLabel={t('Close', 'Tutup')}>
      <form className="pa__form" onSubmit={submit} noValidate>
        {asksName && (
          <PartnerField
            label={t('Your name', 'Nama Anda')} name="name" autoComplete="name" autoCapitalize="words" enterKeyHint="next"
            value={who} onChange={e => setWho(e.target.value)} bad={tried && !nameOk} hint={tried && !nameOk ? t('Write your name.', 'Tulis nama Anda.') : undefined}
          />
        )}
        <PartnerField
          label={t('WhatsApp number', 'Nomor WhatsApp')} type="tel" name="tel" autoComplete="tel" inputMode="tel" enterKeyHint="done" placeholder="0812 3456 7890"
          value={phone} onChange={e => setPhone(e.target.value)} bad={tried && !number}
          hint={tried && !number ? t('Use an Indonesian mobile number, for example 0812 3456 7890.', 'Pakai nomor HP Indonesia, misalnya 0812 3456 7890.') : undefined}
        />
        {failed && <PartnerAlert>{t('Could not save. Check your connection and try again.', 'Gagal menyimpan. Cek koneksi Anda, lalu coba lagi.')}</PartnerAlert>}
        <PartnerButton type="submit" busy={busy} busyLabel={t('Saving…', 'Sedang menyimpan…')}>{action}</PartnerButton>
      </form>
      <p className="pa__foot"><button type="button" className="pa__link" onClick={skip?.run ?? onClose}>{skip?.label ?? t('Not now', 'Nanti saja')}</button></p>
    </PartnerSheet>
  );
};

export default ContactSheet;

// Pendaftaran mitra, langkah 3 dari 3: perjanjian (v2.81.0).
//
// Muncul setelah kode email benar, untuk akun yang belum menyetujui Syarat &
// Ketentuan maupun Perjanjian Kemitraan. Dulu ini dua layar terpisah dan nomor
// KTP ditanya dua kali; sekarang satu layar dengan ringkasan empat butir.
//
// Yang tidak berubah: isi perjanjian, kalimat di kedua kotak centang, tombol
// SAYA SETUJU yang disebut Pasal 11, wajib membaca sampai akhir, dan dua
// catatan terpisah di server (S&K lalu perjanjian). Mitra yang sudah punya
// salah satunya tetap memakai layar yang lama.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Language } from '../../types';
import { getMyAgreementStatus, type SpAgentAgreement } from '../../services/supabaseService';
import TermsModal, { TERMS_POINTS, TERMS_TICK } from '../TermsModal';
import AgIcon from './ui/AgIcon';
import { AGREEMENT_CLAUSES, AGREEMENT_CONSENT, AGREEMENT_META, AGREEMENT_SUMMARY, splitHeading, splitNumber } from './agreementContent';
import { isFullName, isKtpNumber, useAgreementConsent } from './useAgreementConsent';
import { PartnerAlert, PartnerButton, PartnerField, PartnerShell } from './auth/PartnerShell';

interface Props {
  agent: any;
  lang: Language;
  /** Mencatat persetujuan S&K; sama dengan yang dipakai TermsModal. */
  onAcceptTerms: () => Promise<string | null>;
  onDone: () => void;
  /** Persetujuannya sukarela, jadi harus ada jalan keluar tanpa menyetujui. */
  onLogout: () => void;
}

const SignupAgreement: React.FC<Props> = ({ agent, lang, onAcceptTerms, onDone, onLogout }) => {
  const en = lang === Language.EN;
  const t = (e: string, id: string) => (en ? e : id);
  const key = en ? 'EN' : 'ID';
  const { accept, submitting, error, setError, done, archive, download } = useAgreementConsent({ agent, lang, onAccepted: (_: SpAgentAgreement) => onDone() });
  const [reading, setReading] = useState(false);
  const [read, setRead] = useState(false);
  const [name, setName] = useState<string>(agent?.name ?? '');
  const [ktp, setKtp] = useState('');
  const [ktpLeft, setKtpLeft] = useState(false);
  const [agreed, setAgreed] = useState(false);
  const [terms, setTerms] = useState(false);
  const [savingTerms, setSavingTerms] = useState(false);
  const termsSaved = useRef(false);
  const docRef = useRef<HTMLDivElement>(null);
  const barRef = useRef<HTMLSpanElement>(null);
  const readAt = useRef(0);
  const readButton = useRef<HTMLButtonElement>(null);

  const onScroll = useCallback(() => {
    const el = docRef.current;
    if (!el || !el.clientHeight) return;
    readAt.current = el.scrollTop;
    const room = el.scrollHeight - el.clientHeight;
    if (barRef.current) barRef.current.style.transform = `scaleX(${room > 0 ? Math.min(1, el.scrollTop / room) : 1})`;
    if (el.scrollTop >= room - 40) setRead(true);
  }, []);
  // Buka lagi: lanjut dari tempat terakhir. Di layar besar isinya bisa langsung
  // terlihat semua tanpa pernah digulir.
  useEffect(() => {
    if (!reading) return;
    const el = docRef.current;
    if (el) { el.scrollTop = readAt.current; el.focus({ preventScroll: true }); }
    onScroll();
    window.addEventListener('resize', onScroll);
    return () => window.removeEventListener('resize', onScroll);
  }, [reading, onScroll]);
  const closeReader = () => { setReading(false); window.requestAnimationFrame(() => readButton.current?.focus()); };

  const ktpOk = isKtpNumber(ktp);
  const nameOk = isFullName(name);
  const missing = [
    !read && t('read the full agreement', 'baca perjanjian lengkap'),
    !nameOk && t('your full name', 'nama lengkap'),
    !ktpOk && t('your KTP number', 'nomor KTP'),
    (!agreed || !terms) && t('the two boxes', 'dua kotak centang'),
  ].filter(Boolean) as string[];
  const busy = submitting || savingTerms;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (missing.length || busy) return;
    setError(null);
    // S&K dicatat sekali saja walau perjanjiannya harus dicoba lagi.
    if (!termsSaved.current) {
      setSavingTerms(true);
      try {
        await onAcceptTerms();
        termsSaved.current = true;
      } catch {
        setError(t('Could not save. Check your connection and try again.', 'Gagal menyimpan. Cek koneksi Anda, lalu coba lagi.'));
        return;
      } finally { setSavingTerms(false); }
    }
    await accept(name, ktp);
  };

  if (done) {
    return (
      <PartnerShell screen="selesai" title={t('Agreement recorded', 'Perjanjian tercatat')} lead={t('Your partner account is active. Next, create a 6-digit PIN to lock the app.', 'Akun mitra Anda aktif. Berikutnya, buat PIN 6 angka untuk mengunci aplikasi.')}>
        <dl className="pa__facts">
          <div><dt>{t('Agreement number', 'Nomor perjanjian')}</dt><dd>{done.agreement_no}</dd></div>
          {archive !== 'skipped' && <div role="status"><dt>{t('PDF copy', 'Salinan PDF')}</dt><dd>{archive === 'saved' ? t('Archived', 'Terarsip') : t('Archiving…', 'Sedang diarsipkan…')}</dd></div>}
        </dl>
        <PartnerButton onClick={onDone}>{t('Continue', 'Lanjut')}</PartnerButton>
        <p className="pa__foot"><button type="button" className="pa__link" onClick={() => void download()}>{t('Download the PDF', 'Unduh PDF')}</button></p>
      </PartnerShell>
    );
  }

  return (
    <>
      <PartnerShell
        screen="daftar-3" compact step={3} stepLabel={t('Step 3 of 3', 'Langkah 3 dari 3')}
        title={t('Partner agreement', 'Perjanjian mitra')} lead={t('Step 3 of 3. The four things that matter most:', 'Langkah 3 dari 3. Empat hal yang paling penting:')}
      >
        <ul className="pa__points">
          {AGREEMENT_SUMMARY.map(p => (
            <li key={p.clause}>
              <AgIcon name={p.icon} paper size={32} managedId={false} />
              <p><strong>{p[key][0]}</strong><span>{p[key][1]} <em>{t(`Clause ${p.clause}`, `Pasal ${p.clause}`)}</em></span></p>
            </li>
          ))}
        </ul>
        <p className="pa__small">{t('This summary helps you read. The full agreement is what binds.', 'Ringkasan ini membantu membaca. Yang mengikat adalah perjanjian lengkapnya.')}</p>
        <PartnerButton second ref={readButton} onClick={() => setReading(true)} data-ok={read || undefined}>
          {read && <AgIcon name="check" size={18} strokeWidth={2.6} managedId={false} />}
          {read ? t('Read to the end, open again', 'Sudah dibaca, buka lagi') : t(`Read the full agreement, ${AGREEMENT_CLAUSES.length} clauses`, `Baca perjanjian lengkap, ${AGREEMENT_CLAUSES.length} pasal`)}
        </PartnerButton>

        <form className="pa__form" onSubmit={submit} noValidate>
          <PartnerField
            label={t('Full name as on your KTP', 'Nama lengkap sesuai KTP')} autoComplete="name" autoCapitalize="words" enterKeyHint="next"
            value={name} onChange={e => setName(e.target.value)} bad={!nameOk} hint={nameOk ? undefined : t('Write your full name as on your KTP.', 'Tulis nama lengkap sesuai KTP.')}
          />
          <PartnerField
            label={t('KTP number', 'Nomor KTP')} inputMode="numeric" autoComplete="off" enterKeyHint="done" placeholder={t('16 digits', '16 angka')}
            value={ktp} onChange={e => setKtp(e.target.value.replace(/\D/g, '').slice(0, 16))} onBlur={() => setKtpLeft(true)}
            bad={ktpLeft && ktp.length > 0 && !ktpOk}
            hint={ktp.length === 0 ? undefined : ktpOk ? t('16 digits, complete', '16 angka, sudah lengkap') : t(`${ktp.length} of 16 digits`, `${ktp.length} dari 16 angka`)}
          />
          <label className="pa__check" data-off={!read || undefined}>
            <input type="checkbox" disabled={!read} checked={agreed} onChange={e => setAgreed(e.target.checked)} />
            <span>{AGREEMENT_CONSENT[key]}</span>
          </label>
          <label className="pa__check" data-off={!read || undefined}>
            <input type="checkbox" disabled={!read} checked={terms} onChange={e => setTerms(e.target.checked)} />
            <span>{TERMS_TICK[key]}</span>
          </label>
          {error && <PartnerAlert key={error}>{error}</PartnerAlert>}
          <PartnerButton type="submit" disabled={missing.length > 0} busy={busy} busyLabel={t('Saving…', 'Sedang menyimpan…')}>{t('I AGREE', 'SAYA SETUJU')}</PartnerButton>
          {missing.length > 0 && <p className="pa__small pa__small--mid">{t('Still needed: ', 'Tinggal: ')}{missing.join(', ')}.</p>}
        </form>
        <p className="pa__foot"><button type="button" className="pa__link" onClick={onLogout}>{t('Log out without agreeing', 'Keluar tanpa menyetujui')}</button></p>
      </PartnerShell>

      {reading && (
        <div className="pa pa-doc" role="dialog" aria-modal="true" aria-label={AGREEMENT_META.title} onKeyDown={e => { if (e.key === 'Escape') closeReader(); }}>
          <div className="pa-doc__bar">
            <button type="button" className="pa-doc__close" onClick={closeReader} aria-label={t('Close the agreement', 'Tutup perjanjian')}><AgIcon name="back" size={20} strokeWidth={2.2} /></button>
            <p><strong>{t('Full agreement', 'Perjanjian lengkap')}</strong><span>{t('Version', 'Versi')} {AGREEMENT_META.version}</span></p>
            <span className="pa-doc__line" aria-hidden="true"><span ref={barRef} /></span>
          </div>
          <div ref={docRef} className="pa-doc__scroll" onScroll={onScroll} tabIndex={0} role="region" aria-label={AGREEMENT_META.title}>
            <div className="pa-doc__in">
              <h2>{AGREEMENT_META.title}</h2>
              <p>
                {t(
                  `Between ${AGREEMENT_META.company.name} ("Company") and you as Mitra (Partner). Read fully before accepting.`,
                  `Antara ${AGREEMENT_META.company.name} ("Perusahaan") dan Anda sebagai Mitra. Baca seluruhnya sebelum menyetujui.`
                )}
              </p>
              {AGREEMENT_CLAUSES.map(cl => {
                const [no, title] = splitHeading(cl.heading);
                return (
                  <section key={cl.heading}>
                    <h3>{no && <span>{no}</span>} {title}</h3>
                    {cl.body.map((p, i) => {
                      const [num, text] = splitNumber(p);
                      return <p key={i} className="pa-doc__item">{num && <span>{num}</span>} <span>{text}</span></p>;
                    })}
                  </section>
                );
              })}
              <section>
                <h3><span>{t('AGENT', 'AGEN')}</span> {t('Agent Terms & Conditions', 'Syarat & Ketentuan Agen')}</h3>
                {TERMS_POINTS[key].map((p, i) => <p key={i} className="pa-doc__item"><span>{i + 1}.</span> <span>{p}</span></p>)}
              </section>
              <p className="pa-doc__end">{t('End of document', 'Akhir dokumen')}</p>
            </div>
          </div>
          <div className="pa-doc__foot">
            <PartnerButton onClick={closeReader} disabled={!read}>{read ? t('Done reading', 'Selesai membaca') : t('Scroll to the end first', 'Gulir sampai akhir dulu')}</PartnerButton>
          </div>
        </div>
      )}
    </>
  );
};

/**
 * Memilih layarnya. Satu layar gabungan hanya bila server memastikan bahwa
 * perjanjiannya berlaku dan belum ditandatangani; selain itu (gagal memeriksa,
 * tidak berlaku, atau sudah tanda tangan) S&K saja, seperti sebelumnya.
 */
const AgentSignupAgreement: React.FC<Props & { fallback: React.ReactNode }> = ({ fallback, ...props }) => {
  const [needs, setNeeds] = useState<'checking' | 'both' | 'terms'>('checking');
  useEffect(() => {
    let alive = true;
    getMyAgreementStatus()
      .then(s => { if (alive) setNeeds(!s.error && s.required && !s.agreement ? 'both' : 'terms'); })
      .catch(() => { if (alive) setNeeds('terms'); });
    return () => { alive = false; };
  }, []);
  if (needs === 'checking') return <>{fallback}</>;
  if (needs === 'terms') return <TermsModal lang={props.lang} onAccept={props.onAcceptTerms} onDone={props.onDone} />;
  return <SignupAgreement {...props} />;
};

export default AgentSignupAgreement;

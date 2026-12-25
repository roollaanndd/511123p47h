// Perjanjian Kemitraan (tampilan v2.80.0): layar baca penuh, lalu persetujuan.
//
// Isi perjanjian dan kalimat persetujuan tidak berubah; keduanya tetap dari
// agreementContent.ts dan harus sama dengan PDF. Aturannya juga tetap: tombol
// SAYA SETUJU baru aktif setelah dibaca sampai akhir, nama dan KTP terisi, dan
// kotaknya dicentang sendiri oleh mitra.
import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Language } from '../../types';
import type { SpAgentAgreement } from '../../services/supabaseService';
import { AGREEMENT_META, AGREEMENT_CLAUSES, AGREEMENT_CONSENT, splitHeading, splitNumber } from './agreementContent';
import { isFullName, isKtpNumber, useAgreementConsent } from './useAgreementConsent';
import { AgButton, AgIcon } from './ui/kit';
import { AgPaperEdge } from './ui/BukitHero';

interface Props {
  agent: any;
  lang: Language;
  onAccepted: (a: SpAgentAgreement) => void;
  /** Persetujuannya sukarela, jadi harus ada jalan keluar tanpa menyetujui. */
  onLogout?: () => void;
}

// Full-screen blocking gate. An agent cannot use the app until they read the
// agreement and submit their legal name + 16-digit KTP as electronic consent.
const AgentAgreementGate: React.FC<Props> = ({ agent, lang, onAccepted, onLogout }) => {
  const t = (en: string, id: string) => (lang === Language.EN ? en : id);
  const [fullName, setFullName] = useState<string>(agent?.name ?? '');
  const [ktp, setKtp] = useState<string>(agent?.ktp ?? '');
  const [checked, setChecked] = useState(false);
  const [scrolledEnd, setScrolledEnd] = useState(false);
  const { accept, submitting, error, done, archive, download } = useAgreementConsent({ agent, lang, onAccepted });
  const [step, setStep] = useState<'read' | 'sign'>('read');
  const [clause, setClause] = useState(0);
  const [ktpTouched, setKtpTouched] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const signRef = useRef<HTMLDivElement>(null);
  const progressRef = useRef<HTMLSpanElement>(null);
  const readAt = useRef(0);

  const ktpValid = isKtpNumber(ktp);
  const nameValid = isFullName(fullName);
  const canSubmit = checked && scrolledEnd && ktpValid && nameValid && !submitting;

  const clauseNodes = () => [...(scrollRef.current?.querySelectorAll<HTMLElement>('[data-clause]') ?? [])];
  const onScroll = useCallback(() => {
    const el = scrollRef.current;
    if (!el || !el.clientHeight) return;
    readAt.current = el.scrollTop;
    const room = el.scrollHeight - el.clientHeight;
    if (progressRef.current) progressRef.current.style.transform = `scaleX(${room > 0 ? Math.min(1, el.scrollTop / room) : 1})`;
    const atEnd = el.scrollTop >= room - 40;
    if (atEnd) setScrolledEnd(true);
    const nodes = clauseNodes();
    let at = 0;
    nodes.forEach((n, i) => { if (n.offsetTop <= el.scrollTop + el.clientHeight * 0.4) at = i; });
    setClause(atEnd ? Math.max(0, nodes.length - 1) : at);
  }, []);
  // Di layar besar seluruh isi bisa langsung terlihat tanpa pernah digulir.
  useEffect(() => {
    onScroll();
    window.addEventListener('resize', onScroll);
    return () => window.removeEventListener('resize', onScroll);
  }, [onScroll]);
  // Kembali membaca: lanjut dari tempat terakhir.
  useLayoutEffect(() => {
    if (step === 'read') { if (scrollRef.current) scrollRef.current.scrollTop = readAt.current; }
    else signRef.current?.focus({ preventScroll: true });
  }, [step]);

  const nextClause = () => {
    const el = scrollRef.current;
    if (!el) return;
    const target = clauseNodes().find(n => n.offsetTop > el.scrollTop + 24);
    const calm = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    el.scrollTo({ top: target ? target.offsetTop - 12 : el.scrollHeight, behavior: calm ? 'auto' : 'smooth' });
  };

  const handleAccept = async () => { if (canSubmit) await accept(fullName, ktp); };

  const shell = 'sp-modern-app sp-agent-premium ag-app font-sans agb-deal';

  // Success screen — agreement recorded
  if (done) {
    return (
      <div className={shell} data-step="done">
        <div className="agb-deal__done">
          <span className="agb-deal__tick" aria-hidden="true"><AgIcon name="check" paper size={104} managedId={false} /></span>
          <h1 className="agb-deal__title">{t('Agreement recorded', 'Perjanjian tercatat')}</h1>
          <p className="agb-deal__lead">{t('Your acceptance has been securely recorded.', 'Persetujuan Anda telah tersimpan dengan aman.')}</p>
          <dl className="agb-deal__facts">
            <div><dt>{t('Agreement number', 'Nomor perjanjian')}</dt><dd className="ag-num">{done.agreement_no}</dd></div>
            {archive !== 'skipped' && <div role="status"><dt>{t('PDF copy', 'Salinan PDF')}</dt><dd>{archive === 'saved' ? t('Archived', 'Terarsip') : t('Archiving…', 'Sedang diarsipkan…')}</dd></div>}
          </dl>
        </div>
        <div className="agb-deal__foot">
          <div className="agb-deal__footin space-y-2.5">
            <AgButton className="w-full" onClick={() => onAccepted(done)}>{t('Enter the app', 'Masuk aplikasi')}</AgButton>
            <AgButton className="w-full" variant="glass" icon="download" onClick={() => void download()}>{t('Download PDF', 'Unduh PDF')}</AgButton>
          </div>
        </div>
      </div>
    );
  }

  const total = AGREEMENT_CLAUSES.length;
  return (
    <div className={shell} data-step={step}>
      <header className="agb-deal__bar">
        <div className="agb-deal__barin">
          {step === 'sign' && (
            <button type="button" onClick={() => setStep('read')} className="ag-iconbtn ag-press shrink-0" aria-label={t('Back to the agreement', 'Kembali membaca perjanjian')}>
              <AgIcon name="back" size={20} strokeWidth={2} />
            </button>
          )}
          <span className="min-w-0 flex-1">
            <span className="agb-deal__eyebrow">{t(`Step ${step === 'read' ? 1 : 2} of 2`, `Langkah ${step === 'read' ? 1 : 2} dari 2`)}</span>
            <span className="agb-deal__now">{step === 'read' ? t('Read the agreement', 'Baca perjanjian') : t('Give your consent', 'Beri persetujuan')}</span>
          </span>
          {step === 'read' && onLogout
            ? <button type="button" onClick={onLogout} className="agb-deal__exit ag-press">{t('Log out', 'Keluar')}</button>
            : <span className="agb-deal__tag">{AGREEMENT_META.version}</span>}
        </div>
        <span className="agb-deal__line" aria-hidden="true"><span ref={progressRef} data-full={step === 'sign' || undefined} /></span>
      </header>

      {/* ── 1. Baca ─────────────────────────────────────────────────────── */}
      <div ref={scrollRef} onScroll={onScroll} hidden={step !== 'read'} tabIndex={0} role="region" aria-label={AGREEMENT_META.title} className="agb-deal__scroll">
        <section className="agb-hero agb-deal__hero" data-part="siang">
          <div className="agb-hero__sky">
            <span aria-hidden="true"><AgIcon name="document" paper size={72} managedId={false} /></span>
            <h1>{AGREEMENT_META.title}</h1>
            <p className="agb-deal__meta">{t('Version', 'Versi')} {AGREEMENT_META.version} · {t('Mandatory', 'Wajib disetujui')}</p>
            <p>
              {t(
                `Between ${AGREEMENT_META.company.name} ("Company") and you as Mitra (Partner). Read fully before accepting.`,
                `Antara ${AGREEMENT_META.company.name} ("Perusahaan") dan Anda sebagai Mitra. Baca seluruhnya sebelum menyetujui.`
              )}
            </p>
          </div>
          <AgPaperEdge shape={1} />
        </section>
        <div className="agb-deal__doc">
          {AGREEMENT_CLAUSES.map((cl, i) => {
            const [no, title] = splitHeading(cl.heading);
            return (
              <section key={cl.heading} data-clause={i + 1} className="agb-deal__clause">
                <h2>{no && <span>{no}</span>} {title}</h2>
                {cl.body.map((p, j) => {
                  const [num, text] = splitNumber(p);
                  return <p key={j}>{num && <span className="ag-num">{num}</span>} <span>{text}</span></p>;
                })}
              </section>
            );
          })}
          <p className="agb-deal__end">{t('End of document', 'Akhir dokumen')}</p>
        </div>
      </div>
      {step === 'read' && (
        <div className="agb-deal__foot">
          <div className="agb-deal__footin flex items-center gap-3">
            <p className="agb-deal__where" aria-hidden="true">
              <strong>{t(`Clause ${clause + 1} of ${total}`, `Pasal ${clause + 1} dari ${total}`)}</strong>
              <span>{scrolledEnd ? t('Read to the end', 'Sudah sampai akhir') : t('Read to the end first', 'Baca sampai akhir dulu')}</span>
            </p>
            {scrolledEnd
              ? <AgButton onClick={() => setStep('sign')} iconRight="chevron" className="shrink-0">{t('Continue', 'Lanjut')}</AgButton>
              : <AgButton variant="glass" onClick={nextClause} className="shrink-0">{t('Next clause', 'Pasal berikutnya')}</AgButton>}
          </div>
        </div>
      )}

      {/* ── 2. Setujui ──────────────────────────────────────────────────── */}
      {step === 'sign' && (
        <div ref={signRef} tabIndex={-1} className="agb-deal__scroll" aria-label={t('Consent', 'Persetujuan')} role="region">
          <form className="agb-deal__sign" noValidate onSubmit={e => { e.preventDefault(); void handleAccept(); }}>
            <div className="agb-deal__field">
              <label htmlFor="deal-name">{t('Full name as on your KTP', 'Nama lengkap sesuai KTP')}</label>
              <input id="deal-name" value={fullName} onChange={e => setFullName(e.target.value)} autoComplete="name" autoCapitalize="words" enterKeyHint="next" />
            </div>
            <div className="agb-deal__field">
              <label htmlFor="deal-ktp">{t('KTP number', 'Nomor KTP')}</label>
              <input
                id="deal-ktp" value={ktp} className="ag-num"
                onChange={e => setKtp(e.target.value.replace(/\D/g, '').slice(0, 16))}
                onBlur={() => setKtpTouched(true)}
                inputMode="numeric" autoComplete="off" enterKeyHint="done"
                aria-invalid={(ktpTouched && ktp.length > 0 && !ktpValid) || undefined} aria-describedby="deal-ktp-hint"
              />
              <p id="deal-ktp-hint" data-bad={(ktpTouched && ktp.length > 0 && !ktpValid) || undefined}>
                {ktpValid ? t('16 digits, complete', '16 angka, sudah lengkap') : t(`${ktp.length} of 16 digits`, `${ktp.length} dari 16 angka`)}
              </p>
            </div>

            <label className="agb-deal__consent" data-on={checked || undefined}>
              <input type="checkbox" checked={checked} onChange={e => setChecked(e.target.checked)} />
              <span>
                {t(AGREEMENT_CONSENT.EN, AGREEMENT_CONSENT.ID)}
              </span>
            </label>

            {error && <p role="alert" className="agb-deal__error"><AgIcon name="warning" size={18} managedId={false} /> <span>{error}</span></p>}

            <AgButton type="submit" className="w-full" disabled={!canSubmit} loading={submitting}>{t('I AGREE', 'SAYA SETUJU')}</AgButton>
          </form>
        </div>
      )}
    </div>
  );
};

export default AgentAgreementGate;

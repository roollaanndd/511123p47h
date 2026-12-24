// Perjanjian Kemitraan (tampilan v2.80.0): layar baca penuh, lalu persetujuan.
//
// Isi perjanjian dan kalimat persetujuan tidak berubah; keduanya tetap dari
// agreementContent.ts dan harus sama dengan PDF. Aturannya juga tetap: tombol
// SAYA SETUJU baru aktif setelah dibaca sampai akhir, nama dan KTP terisi, dan
// kotaknya dicentang sendiri oleh mitra.
import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Language } from '../../types';
import { acceptAgreement, attachAgreementPdf, getMyAgreement, SpAgentAgreement } from '../../services/supabaseService';
import { generateAgreementPDF, buildAgreementPdfBlob } from '../../services/agreementPdf';
import { uploadAgentAgreementPdfBlob } from '../../services/supabaseService';
import { AGREEMENT_META, AGREEMENT_CLAUSES } from './agreementContent';
import { AgButton, AgIcon } from './ui/kit';
import { AgPaperEdge } from './ui/BukitHero';

interface Props {
  agent: any;
  lang: Language;
  onAccepted: (a: SpAgentAgreement) => void;
  /** Persetujuannya sukarela, jadi harus ada jalan keluar tanpa menyetujui. */
  onLogout?: () => void;
}

/** "PASAL 1 — DEFINISI" ditata dua baris; kata-katanya tetap sama. */
const splitHeading = (heading: string): [string, string] => {
  const at = heading.indexOf(' — ');
  return at < 0 ? ['', heading] : [heading.slice(0, at), heading.slice(at + 3)];
};
/** Nomor ayat menggantung di kiri supaya mudah dicari. */
const splitNumber = (text: string): [string, string] => {
  const m = /^(\d+\.\d+\.)\s+/.exec(text);
  return m ? [m[1], text.slice(m[0].length)] : ['', text];
};

// Full-screen blocking gate. An agent cannot use the app until they read the
// agreement and submit their legal name + 16-digit KTP as electronic consent.
const AgentAgreementGate: React.FC<Props> = ({ agent, lang, onAccepted, onLogout }) => {
  const t = (en: string, id: string) => (lang === Language.EN ? en : id);
  const [fullName, setFullName] = useState<string>(agent?.name ?? '');
  const [ktp, setKtp] = useState<string>(agent?.ktp ?? '');
  const [checked, setChecked] = useState(false);
  const [scrolledEnd, setScrolledEnd] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<SpAgentAgreement | null>(null);
  const [archive, setArchive] = useState<'busy' | 'saved' | 'skipped'>('busy');
  const [step, setStep] = useState<'read' | 'sign'>('read');
  const [clause, setClause] = useState(0);
  const [ktpTouched, setKtpTouched] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const signRef = useRef<HTMLDivElement>(null);
  const progressRef = useRef<HTMLSpanElement>(null);
  const readAt = useRef(0);

  const ktpValid = /^[0-9]{16}$/.test(ktp);
  const nameValid = fullName.trim().length >= 3;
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

  const handleAccept = async () => {
    if (!canSubmit) return;
    setSubmitting(true);
    setError(null);
    const { rec, error } = await acceptAgreement(fullName, ktp);
    setSubmitting(false);
    if (!rec) {
      // Surface a more specific message for known recoverable cases.
      let msg = t('Failed to record agreement. Please try again.', 'Gagal menyimpan persetujuan. Coba lagi.');
      if (error?.code === '23505') {
        // unique_violation — agent already accepted this doc version: lanjut masuk otomatis.
        const existing = await getMyAgreement().catch(() => null);
        if (existing) {
          onAccepted(existing);
          return;
        }
        msg = t(
          'You have already accepted this agreement version. Reload the app to continue.',
          'Anda telah menyetujui versi perjanjian ini. Muat ulang aplikasi untuk melanjutkan.'
        );
      } else if (error?.code === '42P01') {
        // undefined_table — migration has not been applied yet
        msg = t(
          'Agreement storage is not configured yet. Please contact support.',
          'Penyimpanan perjanjian belum dikonfigurasi. Silakan hubungi dukungan.'
        );
      } else if (error?.code === '23503') {
        // foreign_key_violation — agent_id not in sp_users
        msg = t(
          'Your profile is not fully set up yet. Please log out and log back in.',
          'Profil Anda belum siap. Silakan keluar dan masuk kembali.'
        );
      } else if (error?.code === 'NO_USER') {
        msg = t(
          'Session expired. Please log out and log back in.',
          'Sesi berakhir. Silakan keluar dan masuk kembali.'
        );
      } else {
        // Jangan tampilkan detail error teknis ke klien — bisa bocor struktur DB.
        msg = t('Failed to save agreement. Please try again.', 'Gagal menyimpan perjanjian. Coba lagi.');
      }
      setError(msg);
      return;
    }
    setDone(rec);

    // Arsip PDF perjanjian (audit 28 Okt 2026): sebelumnya PDF hanya dibuat
    // ulang di browser dan tidak pernah tersimpan server-side. Kini hasil PDF
    // diunggah ke bucket privat agent-docs dan path-nya didaftarkan pada baris
    // e-consent (pdf_bucket/pdf_path) + registry sp_documents, sehingga admin
    // memiliki salinan auditable. Kegagalan arsip tidak membatalkan persetujuan
    // — admin masih bisa membangun ulang PDF dari data e-consent.
    (async () => {
      try {
        const blob = await buildAgreementPdfBlob({
          agreementNo: rec.agreement_no,
          docVersion: rec.doc_version,
          fullName: rec.full_name,
          ktpNumber: rec.ktp_number,
          acceptedAt: rec.accepted_at,
          agentEmail: agent?.email,
          agentPhone: agent?.phone,
        });
        const agentId = agent?.id ?? rec.agent_id;
        const uploaded = await uploadAgentAgreementPdfBlob(blob, agentId, rec.agreement_no);
        if (!uploaded) { console.warn('[agreement] arsip PDF gagal diunggah'); setArchive('skipped'); return; }
        const base = import.meta.env.VITE_SUPABASE_URL ?? '';
        await attachAgreementPdf(rec.id, {
          bucket: 'agent-docs',
          path: uploaded.path,
          url: `${base}/storage/v1/object/agent-docs/${uploaded.path}`,
        });
        setArchive('saved');
      } catch (e) {
        console.warn('[agreement] arsip PDF gagal:', e);
        setArchive('skipped');
      }
    })();
  };

  const handleDownload = async () => {
    const rec = done;
    if (!rec) return;
    await generateAgreementPDF({
      agreementNo: rec.agreement_no,
      docVersion: rec.doc_version,
      fullName: rec.full_name,
      ktpNumber: rec.ktp_number,
      acceptedAt: rec.accepted_at,
      agentEmail: agent?.email,
      agentPhone: agent?.phone,
    });
  };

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
            <AgButton className="w-full" variant="glass" icon="download" onClick={() => void handleDownload()}>{t('Download PDF', 'Unduh PDF')}</AgButton>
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
                {t(
                  'I have read, understood, and agree to be legally bound by this Partnership Agreement, including that data I provide is forwarded to the insurance company and that the insurance company holds final authority over acceptance and claims. My name and KTP number above serve as valid, voluntary electronic consent.',
                  'Saya telah membaca, memahami, dan menyetujui untuk terikat secara hukum pada Perjanjian Kemitraan ini, termasuk bahwa data yang saya berikan akan diteruskan kepada perusahaan asuransi dan bahwa perusahaan asuransi memegang wewenang akhir atas akseptasi dan klaim. Nama dan Nomor KTP di atas merupakan persetujuan elektronik yang sah dan sukarela.'
                )}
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

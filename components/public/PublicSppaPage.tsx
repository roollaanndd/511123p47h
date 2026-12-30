// PublicSppaPage.tsx — konfirmasi SPPA oleh nasabah (route: /sppa/:token, tanpa login).
//
// SPPA (Surat Permintaan Penutupan Asuransi) adalah permintaan nasabah kepada
// perusahaan asuransi. Agen mengisi data atas nama nasabah; di halaman ini
// nasabah membaca SPPA (baca saja), membaca Syarat & Ketentuan, mencentang
// persetujuan, mengetik namanya, lalu memilih "Saya setuju dan lanjut bayar".
// Server mencatat persetujuan (waktu, versi, sidik isi SPPA, sidik perangkat
// tersamar) lalu membuat invoice Xendit. Tanpa persetujuan ini order wizard
// agen tidak bisa ditagih. NIK, HP dan email tampil tersamar.
// Bila data order diperbaiki setelah dibayar, server menghapus persetujuan lama
// dan halaman ini meminta persetujuan sekali lagi, tanpa langkah pembayaran.
// Halaman noindex (src/seo/seo.ts, public/robots.txt).

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  AlertTriangle, Camera, Check, CheckCircle2, ExternalLink, Loader2, Lock, MessageCircle, RefreshCw, ScrollText, ShieldCheck,
} from 'lucide-react';
import {
  confirmPublicSppa,
  getPublicSppa,
  type PublicSppa,
  type PublicSppaResult,
} from '../../services/sppaConsent';
import { buildSppaModel, formatJakartaDateTime, rupiah } from '../../services/sppaPdf';
import { safeWhatsAppUrl } from '../../services/agentSecurity';
import {
  CUSTOMER_CONSENT_ITEMS,
  typedNameMatches,
  type CustomerConsentKey,
} from '../../supabase/functions/_shared/sppaConsent';
import PurchaseTermsView from '../shared/PurchaseTermsView';

interface Props {
  token: string;
}

const EASE = [0.22, 1, 0.36, 1] as const;

function useNoIndex() {
  useEffect(() => {
    const prevTitle = document.title;
    document.title = 'Konfirmasi SPPA | SurePath';
    let meta = document.querySelector<HTMLMetaElement>('meta[name="robots"]');
    const created = !meta;
    const prevContent = meta?.getAttribute('content') ?? null;
    if (!meta) {
      meta = document.createElement('meta');
      meta.setAttribute('name', 'robots');
      document.head.appendChild(meta);
    }
    meta.setAttribute('content', 'noindex, nofollow');
    return () => {
      document.title = prevTitle;
      if (created) meta?.remove();
      else if (prevContent != null) meta?.setAttribute('content', prevContent);
    };
  }, []);
}

const EMPTY_CONSENT: Record<CustomerConsentKey, boolean> = CUSTOMER_CONSENT_ITEMS.reduce(
  (acc, i) => ({ ...acc, [i.key]: false }),
  {} as Record<CustomerConsentKey, boolean>,
);

const PAID_MESSAGE = 'Order ini sudah dibayar. Polis dikirim ke email dan WhatsApp Anda setelah terbit.';

const PHOTO_STATUS_LABEL: Record<string, string> = {
  LOLOS: 'Lolos',
  DITOLAK: 'Ditolak',
  BELUM_DAPAT_DINILAI: 'Belum dapat dinilai',
};

const Card: React.FC<{ title: string; icon?: React.ReactNode; children: React.ReactNode; delay?: number }> = ({ title, icon, children, delay = 0 }) => {
  const reduce = useReducedMotion();
  return (
    <motion.section
      initial={reduce ? false : { opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, delay, ease: EASE }}
      aria-label={title}
      className="rounded-2xl border border-neutral-200 bg-white p-4 shadow-sm shadow-emerald-900/5"
    >
      <h2 className="mb-3 flex items-center gap-2 text-sm font-bold text-neutral-900">
        {icon}
        {title}
      </h2>
      {children}
    </motion.section>
  );
};

const FieldGrid: React.FC<{ fields: { label: string; value: string }[] }> = ({ fields }) => (
  <dl className="grid grid-cols-1 gap-x-4 gap-y-2 sm:grid-cols-2">
    {fields.map((f) => (
      <div key={f.label} className="min-w-0">
        <dt className="text-2xs text-neutral-500">{f.label}</dt>
        <dd className="break-words text-sm font-bold text-neutral-900">{f.value}</dd>
      </div>
    ))}
  </dl>
);

const PublicSppaPage: React.FC<Props> = ({ token }) => {
  useNoIndex();
  const reduce = useReducedMotion();
  const [result, setResult] = useState<PublicSppaResult | null>(null);
  const [consent, setConsent] = useState<Record<CustomerConsentKey, boolean>>(EMPTY_CONSENT);
  const [typedName, setTypedName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<{ message: string; reload: boolean } | null>(null);
  const [done, setDone] = useState<{ invoiceUrl: string | null; message: string } | null>(null);

  const load = useCallback(async () => {
    const r = await getPublicSppa(token);
    setResult(r);
    return r;
  }, [token]);

  useEffect(() => { void load(); }, [load]);

  const sppa: PublicSppa | null = result?.ok ? result.sppa : null;
  const model = useMemo(() => (sppa ? buildSppaModel(sppa.order) : null), [sppa]);
  const holderName = sppa?.order.vehicle_details?.insured?.name ?? sppa?.order.client_name ?? '';
  const alreadyConsented = Boolean(sppa?.consent && sppa.consent.method === 'CUSTOMER_LINK' && sppa.consent.matches_current);
  const paid = sppa?.payment_state === 'PAID';
  // Order lunas yang datanya diperbaiki setelah dibayar. Server yang memutuskan;
  // server lama tidak mengirim penandanya dan tetap dianggap selesai.
  const paidNeedsConsent = paid && Boolean(sppa?.consent_needed);
  const allChecked = CUSTOMER_CONSENT_ITEMS.every((i) => consent[i.key]);
  const nameOk = typedNameMatches(typedName, holderName);
  const canSubmit = alreadyConsented || (allChecked && nameOk);

  const reloadAll = async () => {
    setError(null);
    setDone(null);
    setConsent(EMPTY_CONSENT);
    setResult(null);
    await load();
  };

  const onSubmit = async () => {
    if (!sppa || !canSubmit || submitting) return;
    setSubmitting(true);
    setError(null);
    const r = await confirmPublicSppa({
      token,
      contentHash: sppa.content_hash,
      typedName: alreadyConsented ? '' : typedName,
      consent: alreadyConsented ? {} : consent,
    });
    setSubmitting(false);
    if (r.invoiceUrl) {
      setDone({ invoiceUrl: r.invoiceUrl, message: 'Persetujuan tersimpan. Membuka halaman pembayaran Xendit…' });
      window.location.assign(r.invoiceUrl);
      return;
    }
    if (r.consent && !r.error) {
      const msg = paidNeedsConsent
        ? 'Persetujuan Anda tersimpan. Order ini sudah dibayar, jadi tidak ada langkah lagi. Polis dikirim ke email dan WhatsApp Anda setelah terbit.'
        : r.paymentState === 'WAITING_REVIEW'
          ? 'Persetujuan Anda tersimpan. Pembayaran dibuka setelah perusahaan asuransi selesai meninjau. Agen Anda akan mengabari.'
          : r.paymentState === 'PAID'
            ? 'Persetujuan tersimpan dan order ini sudah dibayar.'
            : 'Persetujuan Anda tersimpan.';
      setDone({ invoiceUrl: null, message: msg });
      return;
    }
    // Polisnya sudah terbit, atau persetujuannya sudah tersimpan dari perangkat
    // lain, selama halaman ini terbuka: tidak ada lagi yang perlu disetujui.
    if (paidNeedsConsent && (r.code === 'CLOSED' || r.code === 'ALREADY_PAID')) {
      const fresh = await load();
      if (fresh.ok && fresh.sppa.payment_state === 'PAID') setDone({ invoiceUrl: null, message: PAID_MESSAGE });
      return;
    }
    const reload = r.code === 'SPPA_CONTENT_CHANGED' || r.code === 'TERMS_OUTDATED';
    setError({
      message: r.error ?? (r.consent
        ? 'Persetujuan tersimpan, tetapi tagihan belum bisa dibuat. Coba lagi sebentar lagi.'
        : 'Persetujuan belum terkirim. Coba lagi.'),
      reload,
    });
    if (r.consent) void load();
  };

  if (!result) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-emerald-950" role="status" aria-live="polite">
        <Loader2 className="animate-spin text-emerald-400 motion-reduce:animate-none" size={32} aria-hidden />
        <span className="sr-only">Memuat SPPA…</span>
      </div>
    );
  }

  if (result.ok === false) {
    const failure = result as Extract<PublicSppaResult, { ok: false }>;
    const retryable = failure.reason === 'NETWORK' || failure.reason === 'RATE_LIMITED';
    return (
      <div className="sp-equote-light flex min-h-screen items-center justify-center bg-emerald-950 p-6">
        <div className="w-full max-w-md space-y-4 rounded-3xl bg-white p-8 text-center">
          <img src="/logo-full.png" alt="SurePath" className="mx-auto h-10" />
          <AlertTriangle className="mx-auto text-amber-500" size={36} aria-hidden />
          <h1 className="text-lg font-bold text-emerald-950">
            {retryable ? 'SPPA belum bisa dimuat' : 'Tautan SPPA tidak berlaku'}
          </h1>
          <p className="text-sm text-neutral-600">{failure.message}</p>
          {retryable && (
            <button
              type="button"
              onClick={() => void reloadAll()}
              className="inline-flex h-12 items-center gap-2 rounded-xl bg-emerald-700 px-5 text-sm font-semibold text-white hover:bg-emerald-800"
            >
              <RefreshCw size={16} aria-hidden /> Coba lagi
            </button>
          )}
          <p className="text-2xs text-neutral-500">halo@myinsurepath.com · myinsurepath.com</p>
        </div>
      </div>
    );
  }

  const s = sppa as PublicSppa;
  const m = model!;
  const order = s.order;
  const photo = order.photo_assessment ?? null;
  const agentWa = s.agent_contact?.phone
    ? safeWhatsAppUrl(s.agent_contact.phone, `Halo, saya sudah membuka SPPA order ${m.orderNumber}. Ada data yang perlu diperbaiki: `)
    : null;
  const closed = s.payment_state === 'CLOSED';
  const finished = closed || (paid && (!paidNeedsConsent || done !== null));
  const askAgain = paidNeedsConsent && !finished;

  return (
    <div className="sp-equote-light min-h-screen bg-neutral-50">
      <header className="bg-emerald-950 text-white">
        <div className="mx-auto max-w-2xl px-4 pb-14 pt-8">
          <div className="flex items-center justify-between gap-3">
            <img src="/logo-full.png" alt="SurePath" className="sp-keep-white h-9 rounded-lg bg-white px-2 py-1" />
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1.5 text-2xs font-bold text-emerald-800">
              <Lock size={12} aria-hidden /> Tautan pribadi
            </span>
          </div>
          <p className="mt-8 text-2xs font-bold tracking-widest text-emerald-400">SPPA · SURAT PERMINTAAN PENUTUPAN ASURANSI</p>
          <h1 className="mt-2 text-2xl font-bold leading-tight">{askAgain ? 'Periksa dan setujui lagi permintaan asuransi Anda' : 'Periksa dan setujui permintaan asuransi Anda'}</h1>
          <p className="mt-2 text-sm text-emerald-100">
            {order.product_name ?? 'Asuransi Kendaraan'}{m.insurerName !== '-' ? ` · ${m.insurerName}` : ''} · Order {m.orderNumber}
          </p>
        </div>
      </header>

      <main className="mx-auto -mt-8 max-w-2xl space-y-4 px-4 pb-16">
        {askAgain && (
          <Card title="Kenapa perlu disetujui lagi?" icon={<ShieldCheck size={16} className="text-brand-700" aria-hidden />}>
            <p className="text-sm leading-relaxed text-neutral-600">
              Ada data yang diperbaiki setelah Anda membayar, jadi SPPA ini perlu Anda baca dan setujui sekali lagi.
              Pembayaran Anda sudah kami terima, dan Anda tidak perlu membayar lagi.
            </p>
          </Card>
        )}

        <Card title="Apa itu SPPA?" icon={<ScrollText size={16} className="text-brand-700" aria-hidden />}>
          <p className="text-sm leading-relaxed text-neutral-600">
            SPPA adalah permintaan Anda kepada perusahaan asuransi untuk menutup asuransi. Agen membantu mengisinya,
            tetapi Anda yang menyetujui. Perusahaan asuransi menerbitkan polis berdasarkan data di bawah ini, jadi
            pastikan semuanya benar. Data yang tidak benar dapat membuat klaim tidak dibayar.
          </p>
        </Card>

        {m.sections.map((sec, i) => (
          <Card key={sec.title} title={sec.title} delay={0.03 * (i + 1)}>
            <FieldGrid fields={sec.fields} />
          </Card>
        ))}

        <Card title="Rincian premi" delay={0.15}>
          <dl className="space-y-1.5">
            {m.premiumLines.map((l) => (
              <div key={l.label} className="flex items-start justify-between gap-3 text-sm">
                <dt className="text-neutral-600">{l.label}</dt>
                <dd className="shrink-0 font-bold tabular-nums text-neutral-900">{l.value}</dd>
              </div>
            ))}
          </dl>
          <div className="mt-3 flex items-center justify-between rounded-xl bg-emerald-50 px-3 py-2.5">
            <span className="text-sm font-bold text-emerald-900">{paid ? 'Total yang sudah Anda bayar' : 'Total yang Anda bayar'}</span>
            <span className="text-base font-bold tabular-nums text-emerald-900">{rupiah(order.total_premium)}</span>
          </div>
        </Card>

        <Card title="Pernyataan Anda" delay={0.18}>
          <ul className="space-y-2">
            {m.declarations.map((d) => (
              <li key={d.key} className="flex gap-2.5 text-sm text-neutral-700">
                {d.accepted
                  ? <CheckCircle2 size={18} className="mt-0.5 shrink-0 text-emerald-700" aria-label="Dinyatakan" />
                  : <AlertTriangle size={18} className="mt-0.5 shrink-0 text-amber-600" aria-label="Belum dinyatakan" />}
                <span>{d.text}</span>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-2xs leading-relaxed text-neutral-500">
            Pernyataan ini dicatat agen saat mengisi SPPA bersama Anda. Bila ada yang tidak sesuai, jangan setujui dan hubungi agen.
          </p>
        </Card>

        {photo && (
          <Card title="Penilaian foto kendaraan" icon={<Camera size={16} className="text-brand-700" aria-hidden />} delay={0.2}>
            <p className="text-sm text-neutral-700">
              Hasil: <strong className="text-neutral-900">{PHOTO_STATUS_LABEL[photo.status] ?? photo.status}</strong>
              {' · '}skor <strong className="tabular-nums text-neutral-900">{Math.round(photo.score)}</strong>/100
              {' '}(batas lolos {photo.threshold})
            </p>
            <p className="mt-1.5 text-2xs leading-relaxed text-neutral-500">
              Dinilai otomatis dengan bantuan AI. Hasil ini hanya indikatif dan bisa keliru; keputusan akhir ada pada perusahaan asuransi.
            </p>
          </Card>
        )}

        {(agentWa || s.agent_contact?.name) && (!paid || askAgain) && (
          <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4">
            <AlertTriangle size={18} className="mt-0.5 shrink-0 text-amber-700" aria-hidden />
            <div className="min-w-0 flex-1 text-sm text-amber-900">
              <p className="font-bold">Ada data yang salah?</p>
              <p className="mt-0.5 text-xs leading-relaxed">
                Jangan setujui dulu. Minta {s.agent_contact?.name ? `agen ${s.agent_contact.name}` : 'agen Anda'} memperbaikinya, lalu buka tautan baru.
              </p>
              {agentWa && (
                <a
                  href={agentWa}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-2 inline-flex h-10 items-center gap-1.5 rounded-xl border border-amber-300 bg-white px-3 text-xs font-bold text-amber-900"
                >
                  <MessageCircle size={14} aria-hidden /> Hubungi agen via WhatsApp
                </a>
              )}
            </div>
          </div>
        )}

        {finished ? (
          <div role="status" className="flex items-start gap-3 rounded-2xl border border-neutral-200 bg-white p-4 text-sm text-neutral-700">
            <ShieldCheck size={18} className="mt-0.5 shrink-0 text-emerald-700" aria-hidden />
            <p>{paid ? done?.message ?? PAID_MESSAGE : 'Order ini sudah ditutup. Hubungi agen Anda bila masih ingin melanjutkan.'}</p>
          </div>
        ) : (
          <Card title="Persetujuan Anda" icon={<ShieldCheck size={16} className="text-brand-700" aria-hidden />} delay={0.22}>
            {alreadyConsented && s.consent ? (
              <p className="mb-3 flex items-start gap-2 rounded-xl bg-emerald-50 px-3 py-2.5 text-sm text-emerald-900">
                <CheckCircle2 size={18} className="mt-0.5 shrink-0" aria-hidden />
                Anda sudah menyetujui SPPA ini pada {formatJakartaDateTime(s.consent.consented_at)}.
              </p>
            ) : (
              <>
                <PurchaseTermsView className="mb-3" />
                <div className="space-y-2" role="group" aria-label="Pernyataan persetujuan">
                  {CUSTOMER_CONSENT_ITEMS.map((item) => {
                    const on = consent[item.key];
                    return (
                      <label
                        key={item.key}
                        className={`flex cursor-pointer gap-3 rounded-xl border px-3 py-3 text-xs leading-relaxed transition-colors ${
                          on ? 'border-emerald-600 bg-emerald-50 text-emerald-950' : 'border-neutral-200 bg-white text-neutral-700'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={on}
                          onChange={() => setConsent((prev) => ({ ...prev, [item.key]: !prev[item.key] }))}
                          className="sr-only"
                        />
                        <span
                          aria-hidden
                          className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${
                            on ? 'border-emerald-700 bg-emerald-700 text-white' : 'border-neutral-300'
                          }`}
                        >
                          {on && <Check size={13} strokeWidth={3} />}
                        </span>
                        <span>{item.label}</span>
                      </label>
                    );
                  })}
                </div>
                <div className="mt-4">
                  <label htmlFor="sppa-typed-name" className="text-xs font-bold text-neutral-700">
                    Ketik nama lengkap Anda sebagai tanda persetujuan
                  </label>
                  <input
                    id="sppa-typed-name"
                    type="text"
                    autoComplete="name"
                    value={typedName}
                    onChange={(e) => setTypedName(e.target.value)}
                    placeholder={holderName}
                    className="mt-1.5 h-12 w-full rounded-xl border border-neutral-300 bg-white px-3 text-sm text-neutral-900 outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20"
                  />
                  <p className={`mt-1 text-2xs ${typedName && !nameOk ? 'text-amber-700' : 'text-neutral-500'}`}>
                    {typedName && !nameOk
                      ? 'Nama harus sama dengan nama pemegang polis di SPPA.'
                      : 'Sama seperti nama pemegang polis di SPPA.'}
                  </p>
                </div>
              </>
            )}

            <AnimatePresence>
              {error && (
                <motion.div
                  initial={reduce ? false : { opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={reduce ? undefined : { opacity: 0 }}
                  transition={{ duration: 0.2, ease: EASE }}
                  role="alert"
                  className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs text-rose-800"
                >
                  {error.message}
                  {error.reload && (
                    <button type="button" onClick={() => void reloadAll()} className="ml-1 font-bold underline">
                      Muat ulang SPPA
                    </button>
                  )}
                </motion.div>
              )}
            </AnimatePresence>

            {done ? (
              <div role="status" className="mt-4 rounded-xl bg-emerald-50 px-3 py-3 text-sm text-emerald-900">
                <p className="flex items-center gap-2 font-bold">
                  {done.invoiceUrl ? <Loader2 size={16} className="animate-spin motion-reduce:animate-none" aria-hidden /> : <CheckCircle2 size={16} aria-hidden />}
                  {done.message}
                </p>
                {done.invoiceUrl && (
                  <a href={done.invoiceUrl} className="mt-2 inline-flex items-center gap-1.5 text-xs font-bold underline">
                    Buka halaman pembayaran <ExternalLink size={12} aria-hidden />
                  </a>
                )}
              </div>
            ) : (
              <motion.button
                type="button"
                onClick={() => void onSubmit()}
                disabled={!canSubmit || submitting}
                whileTap={reduce || !canSubmit ? undefined : { scale: 0.97 }}
                className="mt-4 flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-emerald-700 text-sm font-bold text-white transition-colors hover:bg-emerald-800 disabled:cursor-not-allowed disabled:bg-neutral-300 disabled:text-neutral-600"
              >
                {submitting && <Loader2 size={16} className="animate-spin motion-reduce:animate-none" aria-hidden />}
                {askAgain
                  ? 'Saya setuju'
                  : alreadyConsented
                    ? `Lanjut bayar ${rupiah(order.total_premium)}`
                    : `Saya setuju dan lanjut bayar ${rupiah(order.total_premium)}`}
              </motion.button>
            )}
            <p className="mt-2 text-center text-2xs leading-relaxed text-neutral-500">
              {askAgain ? 'Tidak ada pembayaran tambahan. ' : 'Pembayaran diproses oleh Xendit. '}Jangan transfer ke rekening pribadi siapa pun.
            </p>
          </Card>
        )}

        <p className="text-center text-2xs leading-relaxed text-neutral-500">
          Tautan ini khusus untuk Anda dan berlaku sampai {formatJakartaDateTime(s.link_expires_at)}. Jangan teruskan ke orang lain.
          <br />Sidik SPPA {s.content_hash.slice(0, 12)} · S&amp;K versi {s.terms_version}
        </p>
      </main>
    </div>
  );
};

export default PublicSppaPage;

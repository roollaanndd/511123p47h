// ─────────────────────────────────────────────────────────────────────────────
// Keadaan "menunggu verifikasi" untuk portal Mitra.
//
// MASALAH YANG DIPECAHKAN (dilaporkan 30 Okt 2026)
//
// Mitra baru mendaftar, membaca perjanjian keagenan, menekan setuju — lalu
// ditolak dengan "Akun agen Anda belum diverifikasi". Gerbang perjanjian itu
// layar penuh, jadi tidak ada jalan ke mana pun: pendaftaran berhenti total.
//
// Akarnya di `_shared/trust.ts` (sudah diperbaiki): tanda tangan perjanjian
// menuntut tier terverifikasi, padahal tanda tangan itulah prasyarat
// verifikasinya. Setelah itu dibuka, mitra baru masuk aplikasi dengan
// `verified = false` — dan di situlah dua komponen di bawah bekerja.
//
// Keputusan pemilik (docs/REGISTRATION_VERIFICATION_PLAN.md §8 nomor 4):
// "dashboard terbatas (profil/materi), transaksi terkunci" — bukan terkunci
// penuh.
//
// v2.93.0: yang dikunci tinggal Dompet (agent_request_withdrawal, uang keluar).
// Layar Jual terbuka untuk menghitung dan mengirim penawaran; syarat order
// (create_policy_order) diminta di atas penawarannya, tepat sebelum order. Lihat
// ready/partnerReady.ts.
// ─────────────────────────────────────────────────────────────────────────────

import React from 'react';
import { AlertTriangle, Check, ChevronRight, Clock, CreditCard, Lock, Mail, Phone, ShieldCheck } from 'lucide-react';
import { Language } from '../../types';
import type { OnboardingChecklist, OnboardingStep, OnboardingStepId } from '../../services/agentOnboardingChecklist';

const tx = (lang: Language, en: string, id: string) => (lang === Language.EN ? en : id);

/**
 * Pita status di atas isi tab. Memakai pola notis portal Mitra yang sudah ada
 * (lihat blok `dataLoadError` di AgentPortal): kartu amber dengan token `ds-*`
 * sehingga ia ikut berganti tema tanpa varian `dark:` sendiri.
 */
export const AgentVerificationBanner: React.FC<{ lang: Language; onOpenProfile?: () => void }> = ({
  lang, onOpenProfile,
}) => (
  <div role="status" aria-live="polite"
    className="mx-4 mb-4 rounded-2xl border border-ds-amber/30 bg-ds-amber/10 p-4">
    <div className="flex items-start gap-3">
      <span aria-hidden="true"
        className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-ds-amber/15 text-ds-amber">
        <Clock size={18} />
      </span>
      <div className="min-w-0">
        <p className="text-sm font-bold text-ds-ink">
          {tx(lang, 'Your partner account is awaiting verification.', 'Akun mitra Anda sedang menunggu verifikasi.')}
        </p>
        <p className="mt-1 text-xs leading-relaxed text-ds-ink2">
          {tx(lang,
            'You can already explore the app, complete your profile and track policies. Issuing orders and withdrawing funds open once an operator approves your account.',
            'Anda sudah bisa menjelajahi aplikasi, melengkapi profil, dan memantau polis. Penerbitan order dan penarikan dana terbuka setelah operator menyetujui akun Anda.')}
        </p>
        {onOpenProfile && (
          <button type="button" onClick={onOpenProfile}
            className="mt-3 min-h-10 rounded-xl bg-brand-700 text-white hover:bg-brand-800 dark:bg-brand-400 dark:text-slate-950 px-4 py-2 text-xs font-black">
            {tx(lang, 'Complete my profile', 'Lengkapi profil saya')}
          </button>
        )}
      </div>
    </div>
  </div>
);

/**
 * Pengganti isi tab yang dikunci. Menjelaskan sebabnya, apa yang terbuka, dan
 * memberi satu langkah berikutnya — bukan layar kosong atau galat.
 */
export const AgentLockedFeature: React.FC<{
  lang: Language;
  /** Nama fitur seperti yang tertulis di bar navigasi, mis. "Dompet". */
  feature: string;
  onOpenProfile?: () => void;
}> = ({ lang, feature, onOpenProfile }) => (
  <div className="px-5 pt-6 pb-10">
    <div className="mx-auto max-w-md rounded-2xl border border-ds-border bg-ds-card p-6 text-center">
      <span aria-hidden="true"
        className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-ds-amber/15 text-ds-amber">
        <Lock size={26} />
      </span>
      <h2 className="text-base font-black text-ds-ink">
        {tx(lang, `${feature} opens after verification`, `${feature} terbuka setelah verifikasi`)}
      </h2>
      <p className="mt-2 text-xs leading-relaxed text-ds-ink2">
        {tx(lang,
          'An operator still has to approve your partner account. Until then, withdrawing commission stays closed, for your protection as much as ours.',
          'Operator masih perlu menyetujui akun mitra Anda. Sampai itu selesai, pencairan komisi tetap tertutup, demi keamanan Anda sekaligus kami.')}
      </p>

      <div className="mt-5 rounded-xl bg-slate-50 dark:bg-white/5 p-4 text-left">
        <p className="flex items-center gap-2 text-[11px] font-black uppercase tracking-widest text-brand-700 dark:text-brand-300">
          <ShieldCheck size={13} aria-hidden="true" />
          {tx(lang, 'Already available to you', 'Sudah bisa Anda pakai')}
        </p>
        <ul className="mt-2 space-y-1 text-xs font-bold text-ds-ink2">
          <li>{tx(lang, 'Dashboard and policy tracking', 'Beranda dan pemantauan polis')}</li>
          <li>{tx(lang, 'Premium simulation and draft quotes', 'Simulasi premi dan penawaran draf')}</li>
          <li>{tx(lang, 'Your profile, training material and Pathy', 'Profil, materi, dan Pathy')}</li>
        </ul>
      </div>

      {onOpenProfile && (
        <button type="button" onClick={onOpenProfile}
          className="mt-5 min-h-11 w-full rounded-xl bg-brand-700 text-white hover:bg-brand-800 dark:bg-brand-400 dark:text-slate-950 px-4 py-2.5 text-xs font-black">
          {tx(lang, 'Check verification status', 'Cek status verifikasi')}
        </button>
      )}
    </div>
  </div>
);

// ─── Kartu "Lengkapi akun" ──────────────────────────────────────────────────

const STEP_ICON: Record<OnboardingStepId, React.ElementType> = { email: Mail, phone: Phone, identity: CreditCard };

/** Nama langkah, dan kapan mitra akan ditanya kalau tidak mengisinya sekarang. */
const stepCopy = (lang: Language, id: OnboardingStepId): { title: string; when: string } => ({
  email: { title: tx(lang, 'Email verified', 'Email terverifikasi'), when: '' },
  phone: { title: tx(lang, 'WhatsApp number', 'Nomor WhatsApp'), when: tx(lang, 'when you send a quote', 'saat kirim penawaran') },
  identity: { title: tx(lang, 'KTP and agreement', 'KTP dan perjanjian'), when: tx(lang, 'before your first order', 'sebelum order pertama') },
}[id]);

/**
 * Tiga hal yang melengkapi akun mitra baru (v2.93.0). Tanpa tombol utama:
 * ajakan utama di Beranda adalah menghitung premi, dan data ini tetap ditanya
 * pada saatnya. Setiap baris yang belum selesai bisa dibuka lebih awal.
 */
export const AgentOnboardingChecklistCard: React.FC<{
  lang: Language;
  checklist: OnboardingChecklist;
  /** Membuka lembar atau layar tempat langkah itu dikerjakan. */
  onOpenStep?: (step: OnboardingStep) => void;
  /** Order sudah terbuka, tinggal pencairan yang menunggu operator. */
  canOrder?: boolean;
}> = ({ lang, checklist, onOpenStep, canOrder = false }) => {
  const { steps, done, next } = checklist;

  return (
    <section aria-labelledby="agent-onboarding-title" data-testid="agent-onboarding-checklist" className="ag-glass agb-onb mx-4 mb-4 p-5">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="agent-onboarding-title" className="agb-first__title">
          {next ? tx(lang, 'Complete your account', 'Lengkapi akun') : tx(lang, 'An operator is reviewing your account', 'Operator sedang meninjau akun Anda')}
        </h2>
        {next && <p className="agb-onb__count ag-num">{tx(lang, `${done} of ${steps.length}`, `${done} dari ${steps.length}`)}</p>}
      </div>
      {(!next || canOrder) && (
        <p className="agb-first__body">
          {canOrder
            ? tx(lang, 'You can already create orders. Withdrawals open once the operator approves your account.', 'Anda sudah bisa membuat order. Pencairan komisi terbuka setelah operator menyetujui akun Anda.')
            : tx(lang, 'We will let you know as soon as you can create orders. Quotes keep working in the meantime.', 'Kami beri tahu begitu Anda bisa membuat order. Penawaran tetap bisa dikirim sambil menunggu.')}
        </p>
      )}

      {next && (
        <ul className="agb-onb__list">
          {steps.map(step => {
            const Icon = STEP_ICON[step.id];
            const copy = stepCopy(lang, step.id);
            const isDone = step.state === 'done';
            const rejected = step.state === 'rejected';
            const hint = rejected
              ? (step.note ? tx(lang, `Operator note: ${step.note}`, `Catatan operator: ${step.note}`) : tx(lang, 'Your KTP needs another look.', 'KTP Anda perlu diperbaiki.'))
              : isDone ? tx(lang, 'Done', 'Selesai') : copy.when;
            const body = (
              <>
                <span aria-hidden="true" className="agb-today__icon" data-tone={isDone ? 'leaf' : rejected ? 'danger' : undefined}>
                  {isDone ? <Check size={18} /> : rejected ? <AlertTriangle size={18} /> : <Icon size={18} />}
                </span>
                <span className="min-w-0 flex-1 text-left">
                  <span className="agb-today__title">{copy.title}</span>
                  <span className="agb-today__hint" data-tone={rejected ? 'danger' : undefined}>{hint}</span>
                </span>
                {!isDone && onOpenStep && <ChevronRight size={18} aria-hidden="true" className="shrink-0 opacity-50" />}
              </>
            );
            return (
              <li key={step.id}>
                {!isDone && onOpenStep
                  ? <button type="button" onClick={() => onOpenStep(step)} className="agb-today__row ag-row ag-press w-full">{body}</button>
                  : <div className="agb-today__row">{body}</div>}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
};

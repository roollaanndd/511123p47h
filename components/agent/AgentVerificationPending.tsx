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
// penuh. Yang dikunci hanya dua permukaan yang aksi intinya memang DITOLAK
// server pada tier ini, supaya UI tidak pernah menjanjikan yang server tolak:
//
//   Buat   → create_policy_order (menerbitkan polis sungguhan). Sejak v2.60.0
//            terbuka begitu data KYC lengkap (perjanjian, NIK, nomor HP),
//            tanpa menunggu operator.
//   Dompet → agent_request_withdrawal (uang keluar)
//
// Beranda, Polis, Profil, notifikasi dan Pathy tetap terbuka: mitra bisa
// mengenal produk dan melengkapi profilnya selagi operator meninjau.
// ─────────────────────────────────────────────────────────────────────────────

import React, { useId, useState } from 'react';
import {
  AlertTriangle, Camera, Check, ChevronDown, ChevronRight, Clock, CreditCard, FileText, Lock, Mail, Phone, ShieldCheck,
} from 'lucide-react';
import { Language } from '../../types';
import type { OnboardingChecklist, OnboardingStepId } from '../../services/agentOnboardingChecklist';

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
  /**
   * v2.60.0 — `kyc_data`: layar Buat terkunci karena data KYC belum lengkap.
   * `operator` (bawaan): menunggu persetujuan operator, seperti Dompet.
   */
  reason?: 'kyc_data' | 'operator';
}> = ({ lang, feature, onOpenProfile, reason = 'operator' }) => (
  <div className="px-5 pt-6 pb-10">
    <div className="mx-auto max-w-md rounded-2xl border border-ds-border bg-ds-card p-6 text-center">
      <span aria-hidden="true"
        className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-ds-amber/15 text-ds-amber">
        <Lock size={26} />
      </span>
      <h2 className="text-base font-black text-ds-ink">
        {reason === 'kyc_data'
          ? tx(lang, `${feature} opens once your details are complete`, `${feature} terbuka setelah data Anda lengkap`)
          : tx(lang, `${feature} opens after verification`, `${feature} terbuka setelah verifikasi`)}
      </h2>
      <p className="mt-2 text-xs leading-relaxed text-ds-ink2">
        {reason === 'kyc_data'
          ? tx(lang,
            'Sign the partnership agreement with your ID number (NIK) and add your mobile number. Orders open right away after that, no need to wait for an operator.',
            'Tanda tangani perjanjian mitra dengan NIK dan isi nomor HP. Setelah itu order langsung terbuka, tanpa menunggu operator.')
          : tx(lang,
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

// ─── v2.38.0: daftar langkah sampai akun aktif ───────────────────────────────

const STEP_ICON: Record<OnboardingStepId, React.ElementType> = {
  email: Mail, agreement: FileText, phone: Phone, ktp: CreditCard, photo: Camera, review: ShieldCheck,
};

const stepCopy = (lang: Language, id: OnboardingStepId): { title: string; hint: string } => {
  switch (id) {
    case 'email': return {
      title: tx(lang, 'Email confirmed', 'Email terkonfirmasi'),
      hint: tx(lang, 'Your sign-in is protected.', 'Akun Anda sudah terlindungi.'),
    };
    case 'agreement': return {
      title: tx(lang, 'Partnership agreement signed', 'Perjanjian mitra ditandatangani'),
      hint: tx(lang, 'Read and accept it in the app.', 'Baca dan setujui di aplikasi.'),
    };
    case 'phone': return {
      title: tx(lang, 'Mobile number', 'Nomor HP'),
      hint: tx(lang, 'So the operator can reach you.', 'Supaya operator bisa menghubungi Anda.'),
    };
    case 'ktp': return {
      title: tx(lang, 'ID number (NIK)', 'NIK (nomor KTP)'),
      hint: tx(lang, 'Filled in when you sign the agreement. ID photos are asked later, before your first payout.', 'Diisi saat menyetujui perjanjian. Foto KTP diminta nanti, sebelum pencairan pertama.'),
    };
    case 'photo': return {
      title: tx(lang, 'Profile photo', 'Foto profil'),
      hint: tx(lang, 'Optional, but customers trust a face.', 'Opsional, tapi nasabah lebih percaya.'),
    };
    case 'review': return {
      title: tx(lang, 'Operator review', 'Tinjauan operator'),
      hint: tx(lang, 'Usually within 1 working day once the steps above are done.', 'Biasanya 1 hari kerja setelah langkah di atas lengkap.'),
    };
  }
};

/** Nama pendek untuk rel langkah, dan kalimat ajakan untuk langkah berikutnya. */
const stepShort = (lang: Language, id: OnboardingStepId): string => ({
  email: 'Email',
  agreement: tx(lang, 'Agreement', 'Perjanjian'),
  phone: tx(lang, 'Phone', 'HP'),
  ktp: 'NIK',
  photo: tx(lang, 'Photo', 'Foto'),
  review: tx(lang, 'Review', 'Tinjauan'),
}[id]);
const stepAsk = (lang: Language, id: OnboardingStepId, rejected: boolean): { title: string; action: string } => {
  switch (id) {
    case 'agreement': return { title: tx(lang, 'Sign the partnership agreement', 'Tandatangani perjanjian mitra'), action: tx(lang, 'Open the agreement', 'Buka perjanjian') };
    case 'phone': return { title: tx(lang, 'Add your mobile number', 'Isi nomor HP Anda'), action: tx(lang, 'Add my number', 'Isi nomor HP') };
    case 'ktp': return rejected
      ? { title: tx(lang, 'Your ID needs another look', 'KTP Anda perlu diperbaiki'), action: tx(lang, 'Fix my ID', 'Perbaiki KTP') }
      : { title: tx(lang, 'Add your ID number', 'Isi nomor KTP Anda'), action: tx(lang, 'Add my NIK', 'Isi NIK sekarang') };
    case 'photo': return { title: tx(lang, 'Add a profile photo', 'Tambahkan foto profil'), action: tx(lang, 'Add a photo', 'Tambah foto') };
    default: return { title: stepCopy(lang, id).title, action: tx(lang, 'Open', 'Buka') };
  }
};

/**
 * Kartu "satu langkah berikutnya" untuk mitra yang menunggu verifikasi.
 * v2.76.0: dulu enam baris langkah sekaligus dan memakan satu layar penuh.
 * Sekarang tampil langkah yang harus dikerjakan sekarang, rel kemajuan, dan
 * satu tombol. Daftar lengkapnya dibuka lewat "Lihat semua langkah".
 */
export const AgentOnboardingChecklistCard: React.FC<{
  lang: Language;
  checklist: OnboardingChecklist;
  /** Membuka layar tempat langkah itu dikerjakan (Profil untuk HP, KTP, foto). */
  onOpenStep?: (id: OnboardingStepId) => void;
  /** v2.60.0 — data KYC lengkap: order sudah terbuka, tinggal pencairan yang menunggu operator. */
  canOrder?: boolean;
}> = ({ lang, checklist, onOpenStep, canOrder = false }) => {
  const { steps, requiredDone, requiredTotal, next } = checklist;
  const [showAll, setShowAll] = useState(false);
  const listId = useId();
  const nextStep = steps.find(s => s.id === next);
  const allOwnDone = next === null || (nextStep?.optional ?? false);
  const ask = next ? stepAsk(lang, next, nextStep?.state === 'rejected') : null;
  const required = steps.filter(s => !s.optional);
  const current = required.findIndex(s => s.state !== 'done');
  const rejectedNote = nextStep?.state === 'rejected' ? nextStep.note : undefined;

  return (
    <section aria-labelledby="agent-onboarding-title" data-testid="agent-onboarding-checklist" className="ag-glass agb-onb mx-4 mb-4 p-5">
      <p className="agb-onb__eyebrow">
        {allOwnDone
          ? tx(lang, 'Your part is done', 'Bagian Anda sudah selesai')
          : tx(lang, `Step ${requiredDone + 1} of ${requiredTotal}`, `Langkah ${requiredDone + 1} dari ${requiredTotal}`)}
      </p>
      <h2 id="agent-onboarding-title" className="agb-first__title">
        {allOwnDone ? tx(lang, 'An operator is reviewing your account', 'Operator sedang meninjau akun Anda') : ask?.title}
      </h2>
      <p className="agb-first__body">
        {rejectedNote
          ? tx(lang, `Operator note: ${rejectedNote}`, `Catatan operator: ${rejectedNote}`)
          : canOrder
            ? tx(lang, 'You can already create orders. Withdrawals open once the operator approves your account.', 'Anda sudah bisa membuat order. Pencairan komisi terbuka setelah operator menyetujui akun Anda.')
            : allOwnDone
              ? tx(lang, 'We will let you know as soon as orders open.', 'Kami beri tahu begitu Anda bisa membuat order.')
              : tx(lang, 'Orders open as soon as your agreement, NIK, and mobile number are complete.', 'Order langsung terbuka begitu perjanjian, NIK, dan nomor HP lengkap.')}
      </p>

      <ol className="ag-steps__rail mt-4" aria-label={tx(lang, `${requiredDone} of ${requiredTotal} steps done`, `${requiredDone} dari ${requiredTotal} langkah selesai`)}
        style={{ ['--n' as string]: required.length, ['--done' as string]: required.length > 1 ? (current < 0 ? 1 : current / (required.length - 1)) : 0 }}>
        {required.map((step, i) => {
          const state = step.state === 'done' ? 'done' : i === current ? 'active' : 'todo';
          return (
            <li key={step.id} className="ag-steps__item" data-state={state} aria-current={state === 'active' ? 'step' : undefined}>
              <span className="ag-steps__hit">
                <span className="ag-steps__dot" aria-hidden="true">{state === 'done' && <Check size={11} strokeWidth={3.4} />}</span>
                <span className="ag-steps__label">{stepShort(lang, step.id)}</span>
              </span>
            </li>
          );
        })}
      </ol>

      {next && ask && !allOwnDone && onOpenStep && next !== 'agreement' && (
        <button type="button" onClick={() => onOpenStep(next)} className="ag-btn ag-btn--primary ag-press mt-4 w-full">{ask.action}</button>
      )}
      <button type="button" aria-expanded={showAll} aria-controls={listId} onClick={() => setShowAll(v => !v)} className="ag-btn ag-btn--quiet ag-press mt-2 w-full">
        {showAll ? tx(lang, 'Hide steps', 'Tutup langkah') : tx(lang, 'See every step', 'Lihat semua langkah')}
        <ChevronDown size={16} aria-hidden="true" className={`transition-transform duration-200 motion-reduce:transition-none ${showAll ? 'rotate-180' : ''}`} />
      </button>

      {showAll && (
        <ol id={listId} className="agb-onb__list">
          {steps.map(step => {
            const Icon = STEP_ICON[step.id];
            const copy = stepCopy(lang, step.id);
            const done = step.state === 'done';
            const rejected = step.state === 'rejected';
            const waiting = step.state === 'waiting';
            const actionable = !done && !waiting && step.id !== 'email' && step.id !== 'agreement' && !!onOpenStep;
            const body = (
              <>
                <span aria-hidden="true" className="agb-today__icon" data-tone={done ? 'leaf' : rejected ? 'danger' : undefined}>
                  {done ? <Check size={18} /> : rejected ? <AlertTriangle size={18} /> : <Icon size={18} />}
                </span>
                <span className="min-w-0 flex-1 text-left">
                  <span className="agb-today__title">
                    {copy.title}{step.optional && <span className="font-normal"> · {tx(lang, 'optional', 'opsional')}</span>}
                  </span>
                  <span className="agb-today__hint" data-tone={rejected ? 'danger' : undefined}>
                    {rejected
                      ? (step.note
                        ? tx(lang, `Please re-upload: ${step.note}`, `Mohon unggah ulang: ${step.note}`)
                        : tx(lang, 'Please re-upload a clearer photo.', 'Mohon unggah ulang foto yang lebih jelas.'))
                      : done ? tx(lang, 'Done', 'Selesai') : copy.hint}
                  </span>
                </span>
                {actionable && <ChevronRight size={18} aria-hidden="true" className="shrink-0 opacity-50" />}
              </>
            );
            return (
              <li key={step.id}>
                {actionable
                  ? <button type="button" onClick={() => onOpenStep?.(step.id)} className="agb-today__row ag-row ag-press w-full">{body}</button>
                  : <div className="agb-today__row">{body}</div>}
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
};

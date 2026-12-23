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

import React from 'react';
import {
  AlertTriangle, Camera, Check, ChevronRight, Clock, CreditCard, FileText, Lock, Mail, Phone, ShieldCheck,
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
    className="mx-5 mb-4 rounded-2xl border border-ds-amber/30 bg-ds-amber/10 p-4">
    <div className="flex items-start gap-3">
      <span aria-hidden="true"
        className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-ds-amber/15 text-ds-amber">
        <Clock size={18} />
      </span>
      <div className="min-w-0">
        <p className="text-sm font-bold text-ds-ink">
          {tx(lang, 'Your partner account is awaiting verification.', 'Akun mitra kamu sedang menunggu verifikasi.')}
        </p>
        <p className="mt-1 text-xs leading-relaxed text-ds-ink2">
          {tx(lang,
            'You can already explore the app, complete your profile and track policies. Issuing orders and withdrawing funds open once an operator approves your account.',
            'Kamu sudah bisa menjelajahi aplikasi, melengkapi profil, dan memantau polis. Penerbitan order dan penarikan dana terbuka setelah operator menyetujui akun kamu.')}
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
          ? tx(lang, `${feature} opens once your details are complete`, `${feature} terbuka setelah data kamu lengkap`)
          : tx(lang, `${feature} opens after verification`, `${feature} terbuka setelah verifikasi`)}
      </h2>
      <p className="mt-2 text-xs leading-relaxed text-ds-ink2">
        {reason === 'kyc_data'
          ? tx(lang,
            'Sign the partnership agreement with your ID number (NIK) and add your mobile number. Orders open right away after that, no need to wait for an operator.',
            'Tanda tangani perjanjian mitra dengan NIK dan isi nomor HP. Setelah itu order langsung terbuka, tanpa menunggu operator.')
          : tx(lang,
            'An operator still has to approve your partner account. Until then, withdrawing commission stays closed, for your protection as much as ours.',
            'Operator masih perlu menyetujui akun mitra kamu. Sampai itu selesai, pencairan komisi tetap tertutup, demi keamanan kamu sekaligus kami.')}
      </p>

      <div className="mt-5 rounded-xl bg-slate-50 dark:bg-white/5 p-4 text-left">
        <p className="flex items-center gap-2 text-[11px] font-black uppercase tracking-widest text-brand-700 dark:text-brand-300">
          <ShieldCheck size={13} aria-hidden="true" />
          {tx(lang, 'Already available to you', 'Sudah bisa kamu pakai')}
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
      hint: tx(lang, 'Your sign-in is protected.', 'Akun kamu sudah terlindungi.'),
    };
    case 'agreement': return {
      title: tx(lang, 'Partnership agreement signed', 'Perjanjian mitra ditandatangani'),
      hint: tx(lang, 'Read and accept it in the app.', 'Baca dan setujui di aplikasi.'),
    };
    case 'phone': return {
      title: tx(lang, 'Mobile number', 'Nomor HP'),
      hint: tx(lang, 'So the operator can reach you.', 'Supaya operator bisa menghubungi kamu.'),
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

/**
 * Pengganti `AgentVerificationBanner` untuk mitra yang menunggu verifikasi:
 * kartu yang sama warnanya, tapi menunjukkan langkah mana yang sudah dan belum,
 * dan satu tombol ke langkah berikutnya.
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
  const pct = requiredTotal > 0 ? Math.round((requiredDone / requiredTotal) * 100) : 0;
  const allOwnDone = next === null || (steps.find(s => s.id === next)?.optional ?? false);
  const nextCopy = next ? stepCopy(lang, next) : null;

  return (
    <section aria-labelledby="agent-onboarding-title" data-testid="agent-onboarding-checklist"
      className="mx-5 mb-4 rounded-2xl border border-ds-amber/30 bg-ds-amber/10 p-4">
      <div className="flex items-start gap-3">
        <span aria-hidden="true"
          className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-ds-amber/15 text-ds-amber">
          <Clock size={18} />
        </span>
        <div className="min-w-0 flex-1">
          <h2 id="agent-onboarding-title" className="text-sm font-bold text-ds-ink">
            {allOwnDone
              ? tx(lang, 'All set. The operator is reviewing your account.', 'Lengkap. Operator sedang meninjau akun kamu.')
              : tx(lang, 'A few steps until your account is active', 'Beberapa langkah lagi sampai akun kamu aktif')}
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-ds-ink2">
            {canOrder
              ? tx(lang,
                'You can already create orders. Withdrawing commission opens after the operator approves your account, and ID photos are asked before your first payout.',
                'Kamu sudah bisa membuat order. Pencairan komisi terbuka setelah operator menyetujui akun kamu, dan foto KTP diminta sebelum pencairan pertama.')
              : tx(lang,
                'Orders open once your agreement, ID number and mobile number are complete. Withdrawing funds opens after verification.',
                'Order terbuka begitu perjanjian, NIK dan nomor HP lengkap. Penarikan dana terbuka setelah verifikasi.')}
          </p>
          <div className="mt-3 flex items-center gap-2">
            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-ds-amber/20"
              role="progressbar" aria-valuemin={0} aria-valuemax={requiredTotal} aria-valuenow={requiredDone}
              aria-label={tx(lang, 'Steps completed', 'Langkah selesai')}>
              <div className="h-full rounded-full bg-ds-amber transition-[width] duration-500 motion-reduce:transition-none"
                style={{ width: `${pct}%` }} />
            </div>
            <span className="text-[11px] font-black tabular-nums text-ds-ink2">{requiredDone}/{requiredTotal}</span>
          </div>
        </div>
      </div>

      <ol className="mt-4 space-y-2">
        {steps.map(step => {
          const Icon = STEP_ICON[step.id];
          const copy = stepCopy(lang, step.id);
          const done = step.state === 'done';
          const rejected = step.state === 'rejected';
          const waiting = step.state === 'waiting';
          const actionable = !done && !waiting && step.id !== 'email' && step.id !== 'agreement' && !!onOpenStep;
          const body = (
            <>
              <span aria-hidden="true" className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                done ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                  : rejected ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                  : 'bg-ds-card text-ds-ink2'}`}>
                {done ? <Check size={16} /> : rejected ? <AlertTriangle size={16} /> : <Icon size={16} />}
              </span>
              <span className="min-w-0 flex-1">
                <span className={`block text-xs font-bold ${done ? 'text-ds-ink2' : 'text-ds-ink'}`}>
                  {copy.title}
                  {step.optional && <span className="ml-1 font-semibold text-ds-ink2">· {tx(lang, 'optional', 'opsional')}</span>}
                </span>
                <span className="block text-[11px] leading-snug text-ds-ink2">
                  {rejected
                    ? (step.note
                      ? tx(lang, `Please re-upload: ${step.note}`, `Mohon unggah ulang: ${step.note}`)
                      : tx(lang, 'Please re-upload a clearer photo.', 'Mohon unggah ulang foto yang lebih jelas.'))
                    : done ? tx(lang, 'Done', 'Selesai') : copy.hint}
                </span>
              </span>
              <span className="sr-only">
                {done ? tx(lang, 'completed', 'selesai') : rejected ? tx(lang, 'needs attention', 'perlu diperbaiki')
                  : waiting ? tx(lang, 'waiting', 'menunggu') : tx(lang, 'not done yet', 'belum')}
              </span>
              {actionable && <ChevronRight size={16} aria-hidden="true" className="shrink-0 text-ds-ink2" />}
            </>
          );
          return (
            <li key={step.id}>
              {actionable ? (
                <button type="button" onClick={() => onOpenStep?.(step.id)}
                  className="flex min-h-11 w-full items-center gap-3 rounded-xl bg-ds-card/70 px-3 py-2 text-left hover:bg-ds-card focus-visible:outline focus-visible:outline-2 focus-visible:outline-ds-amber">
                  {body}
                </button>
              ) : (
                <div className="flex min-h-11 items-center gap-3 rounded-xl px-3 py-2">{body}</div>
              )}
            </li>
          );
        })}
      </ol>

      {next && nextCopy && onOpenStep && next !== 'agreement' && (
        <button type="button" onClick={() => onOpenStep(next)}
          className="mt-3 min-h-11 w-full rounded-xl bg-brand-700 text-white hover:bg-brand-800 dark:bg-brand-400 dark:text-slate-950 px-4 py-2.5 text-xs font-black">
          {tx(lang, `Next: ${nextCopy.title}`, `Lanjut: ${nextCopy.title}`)}
        </button>
      )}
    </section>
  );
};

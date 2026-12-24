import React, { useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Check, ChevronDown, Loader2, Send, ShieldCheck, Smartphone } from 'lucide-react';
import {
  buildSppaShareMessage,
  buildSppaWhatsAppUrl,
  createSppaLink,
  recordAgentAttestation,
} from '../../../services/sppaConsent';
import { isOnlinePaymentAvailable } from '../../../services/paymentService';
import {
  AGENT_ATTESTATION_ITEMS,
  type AgentAttestationKey,
} from '../../../supabase/functions/_shared/sppaConsent';
import PurchaseTermsView from '../../shared/PurchaseTermsView';

/**
 * Serah-terima SPPA setelah order diajukan (langkah Bayar di wizard agen).
 *
 * Jalur utama: agen mengirim tautan /sppa/:token ke WhatsApp nasabah. Nasabah
 * membaca SPPA + Syarat & Ketentuan dan menyetujui sendiri. Server menolak
 * membuat tagihan tanpa persetujuan ini.
 *
 * Cadangan: nasabah membayar di HP agen. Agen wajib mengisi atestasi terpisah
 * (tersimpan bersama kode agen) sebelum invoice dibuat. Atestasi lebih lemah
 * dari persetujuan nasabah, jadi tetap disarankan mengirim tautan SPPA.
 */
interface Props {
  orderId: string;
  orderNumber: string;
  clientName: string;
  clientPhone: string;
  vehicleLabel: string;
  /** true = order menunggu tinjauan; pembayaran belum dibuka. */
  waitingReview?: boolean;
  /** Dipanggil setelah atestasi tersimpan. Kosong = pembayaran online belum aktif. */
  onPayOnDevice?: () => Promise<void>;
  payLoading?: boolean;
  payError?: string;
}

const EASE = [0.22, 1, 0.36, 1] as const;

const EMPTY_ATTEST: Record<AgentAttestationKey, boolean> = AGENT_ATTESTATION_ITEMS.reduce(
  (acc, i) => ({ ...acc, [i.key]: false }),
  {} as Record<AgentAttestationKey, boolean>,
);

const SppaHandoffPanel: React.FC<Props> = ({
  orderId, orderNumber, clientName, clientPhone, vehicleLabel, waitingReview = false,
  onPayOnDevice, payLoading = false, payError = '',
}) => {
  const reduceMotion = useReducedMotion();
  const [sharing, setSharing] = useState(false);
  const [shareError, setShareError] = useState('');
  const [shared, setShared] = useState(false);
  const [attestOpen, setAttestOpen] = useState(false);
  const [attest, setAttest] = useState(EMPTY_ATTEST);
  const [attestSaving, setAttestSaving] = useState(false);
  const [attestError, setAttestError] = useState('');

  const allAttested = AGENT_ATTESTATION_ITEMS.every((i) => attest[i.key]);

  const handleShareSppa = async () => {
    if (!orderId || sharing) return;
    setSharing(true);
    setShareError('');
    const [{ link, error }, onlinePayment] = await Promise.all([createSppaLink(orderId), isOnlinePaymentAvailable()]);
    setSharing(false);
    if (!link) {
      setShareError(error ?? 'Tautan SPPA gagal dibuat. Coba lagi.');
      return;
    }
    const message = buildSppaShareMessage({ clientName, orderNumber, vehicle: vehicleLabel, url: link.url, onlinePayment });
    const wa = buildSppaWhatsAppUrl(clientPhone, message) ?? `https://wa.me/?text=${encodeURIComponent(message)}`;
    window.open(wa, '_blank', 'noopener,noreferrer');
    setShared(true);
  };

  const handleAttestAndPay = async () => {
    if (!allAttested || attestSaving || !onPayOnDevice) return;
    setAttestSaving(true);
    setAttestError('');
    const res = await recordAgentAttestation({ orderId, attestation: attest });
    if (!res.ok) {
      setAttestSaving(false);
      setAttestError(res.error ?? 'Atestasi gagal disimpan. Coba lagi.');
      return;
    }
    await onPayOnDevice();
    setAttestSaving(false);
  };

  return (
    <div className="flex flex-col gap-2 text-left">
      <div className="rounded-xl border border-brand-200 bg-brand-50/70 px-3.5 py-3 dark:border-brand-500/30 dark:bg-brand-500/10">
        <p className="flex items-center gap-1.5 text-xs font-semibold text-brand-800 dark:text-brand-200">
          <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden /> Nasabah menyetujui SPPA sebelum bayar
        </p>
        <p className="mt-1 text-2xs leading-relaxed text-brand-800/85 dark:text-brand-200/80">
          {waitingReview
            ? 'Kirim SPPA sekarang agar nasabah bisa membaca dan menyetujuinya. Pengajuan tetap diperiksa dulu.'
            : onPayOnDevice
              ? 'Nasabah membuka tautan, membaca SPPA dan Syarat & Ketentuan, menyetujuinya, lalu membayar di halaman resmi.'
              : 'Nasabah membuka tautan, membaca SPPA dan Syarat & Ketentuan, lalu menyetujuinya sendiri.'}
        </p>
      </div>

      <button
        type="button"
        onClick={() => void handleShareSppa()}
        disabled={sharing}
        className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-700 px-5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-emerald-800 disabled:opacity-40 dark:bg-emerald-400 dark:text-neutral-950 dark:hover:bg-emerald-300"
      >
        {sharing
          ? <><Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden />Menyiapkan tautan SPPA…</>
          : <><Send className="h-3.5 w-3.5" aria-hidden />{shared ? 'Kirim ulang SPPA via WA' : 'Kirim SPPA ke nasabah via WA'}</>}
      </button>
      {shareError && <p role="alert" className="text-xs text-rose-600 dark:text-rose-400">{shareError}</p>}
      {shared && !shareError && (
        <p role="status" className="text-2xs text-neutral-500 dark:text-neutral-400">
          Tautan SPPA berlaku 7 hari. Anda mendapat notifikasi saat nasabah menyetujui.
        </p>
      )}

      {!waitingReview && onPayOnDevice && (
        <>
          <button
            type="button"
            onClick={() => setAttestOpen((v) => !v)}
            aria-expanded={attestOpen}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-neutral-100 px-5 py-2.5 text-xs font-semibold text-neutral-800 transition-colors hover:bg-neutral-200 dark:bg-white/10 dark:text-neutral-200 dark:hover:bg-white/20"
          >
            <Smartphone className="h-3.5 w-3.5" aria-hidden /> Nasabah bayar di HP saya
            <ChevronDown className={`h-3.5 w-3.5 transition-transform ${attestOpen ? 'rotate-180' : ''}`} aria-hidden />
          </button>
          <AnimatePresence initial={false}>
            {attestOpen && (
              <motion.div
                key="attest"
                initial={reduceMotion ? false : { opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={reduceMotion ? undefined : { opacity: 0, height: 0 }}
                transition={{ duration: 0.24, ease: EASE }}
                className="overflow-hidden"
              >
                <div className="space-y-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3 dark:border-amber-500/30 dark:bg-amber-900/20">
                  <p className="text-2xs leading-relaxed text-amber-800 dark:text-amber-200">
                    Pakai jalur ini hanya bila nasabah ada di dekat Anda dan sudah membaca SPPA serta Syarat & Ketentuan
                    di layar ini. Atestasi dicatat atas kode agen Anda dan bisa diperiksa perusahaan asuransi.
                  </p>
                  <PurchaseTermsView />
                  <div className="space-y-1.5" role="group" aria-label="Atestasi agen">
                    {AGENT_ATTESTATION_ITEMS.map((item) => {
                      const on = attest[item.key];
                      return (
                        <button
                          key={item.key}
                          type="button"
                          role="checkbox"
                          aria-checked={on}
                          onClick={() => setAttest((p) => ({ ...p, [item.key]: !p[item.key] }))}
                          className={`flex w-full items-start gap-2.5 rounded-xl border px-3 py-2.5 text-left text-xs leading-relaxed transition-colors ${
                            on
                              ? 'border-brand-500 bg-white text-brand-800 dark:border-brand-500/50 dark:bg-brand-500/15 dark:text-brand-200'
                              : 'border-neutral-200 bg-white text-neutral-700 dark:border-white/10 dark:bg-white/5 dark:text-neutral-200'
                          }`}
                        >
                          <span
                            aria-hidden
                            className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${
                              on ? 'border-brand-600 bg-brand-600 text-white' : 'border-neutral-300 dark:border-white/20'
                            }`}
                          >
                            {on && <Check size={13} strokeWidth={3} />}
                          </span>
                          <span>{item.label}</span>
                        </button>
                      );
                    })}
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleAttestAndPay()}
                    disabled={!allAttested || attestSaving || payLoading}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-700 px-5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-emerald-800 disabled:opacity-40 dark:bg-emerald-400 dark:text-neutral-950 dark:hover:bg-emerald-300"
                  >
                    {(attestSaving || payLoading) && <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden />}
                    Simpan atestasi dan buka pembayaran
                  </button>
                  {(attestError || payError) && (
                    <p role="alert" className="text-xs text-rose-600 dark:text-rose-400">{attestError || payError}</p>
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </>
      )}
    </div>
  );
};

export default SppaHandoffPanel;

// Lembar unggah foto verifikasi Mitra (v2.44.0).
//
// Dibuka dari Dompet: sebelum pencairan pertama (wajib) atau dari pengingat
// setelah transaksi pertama. Tiga foto: KTP, selfie dengan KTP, buku tabungan.
// Kamera langsung terbuka di ponsel (`capture`), foto dikecilkan di perangkat,
// dan tiap slot menunjukkan statusnya sendiri.
//
// v2.81.0: alamat tidak lagi ditanya saat mendaftar. Kalau profilnya masih
// kosong, kolomnya muncul di sini, hanya sebelum pencairan pertama.

import React, { useEffect, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { AgBottomSheet, AgButton, AgChip } from './ui/kit';
import AgIcon from './ui/AgIcon';
import { Spinner } from '../ui';
import { useHaptic } from '../ui/useHaptic';
import {
  AGENT_KYC_GUIDE, getAgentKycStatus, getMyAddress, saveMyAddress, uploadAgentKycPhoto,
  type AgentKycDocType, type AgentKycDocView,
} from '../../services/agentKyc';

const MIN_ADDRESS = 10;
const ORDER: AgentKycDocType[] = ['ktp', 'selfie_ktp', 'buku_tabungan'];

interface Props {
  open: boolean;
  onClose: () => void;
  /** Dipanggil saat ketiga foto sudah ada (mis. untuk melanjutkan pencairan). */
  onComplete?: () => void;
  /** Kalimat pembuka di bawah judul; berbeda untuk pencairan dan pengingat. */
  reason?: 'withdrawal' | 'reminder';
}

function chipFor(doc: AgentKycDocView | undefined) {
  if (!doc?.present && doc?.status !== 'REJECTED') return { tone: 'mute' as const, text: 'Belum ada' };
  if (doc.status === 'REJECTED') return { tone: 'danger' as const, text: 'Perlu diulang' };
  if (doc.status === 'APPROVED') return { tone: 'green' as const, text: 'Disetujui' };
  return { tone: 'spark' as const, text: 'Terkirim' };
}

const AgentKycSheet: React.FC<Props> = ({ open, onClose, onComplete, reason = 'reminder' }) => {
  const reduce = useReducedMotion();
  const haptic = useHaptic();
  const [docs, setDocs] = useState<AgentKycDocView[] | null>(null);
  const [busy, setBusy] = useState<AgentKycDocType | null>(null);
  const [err, setErr] = useState<{ type: AgentKycDocType; text: string } | null>(null);
  const [loadErr, setLoadErr] = useState(false);
  const [askAddress, setAskAddress] = useState(false);
  const [address, setAddress] = useState('');
  const [saving, setSaving] = useState(false);
  const [addressErr, setAddressErr] = useState(false);
  const inputs = useRef<Partial<Record<AgentKycDocType, HTMLInputElement | null>>>({});

  useEffect(() => {
    if (!open) return;
    let alive = true;
    setLoadErr(false);
    getAgentKycStatus().then(s => {
      if (!alive) return;
      if (s) setDocs(s.docs); else setLoadErr(true);
    });
    if (reason === 'withdrawal') void getMyAddress().then(a => { if (alive) setAskAddress(a === ''); });
    return () => { alive = false; };
  }, [open, reason]);

  const byType = (t: AgentKycDocType) => docs?.find(d => d.type === t);
  const doneCount = ORDER.filter(t => byType(t)?.present).length;
  const complete = docs !== null && doneCount === ORDER.length;
  const addressOk = !askAddress || address.trim().length >= MIN_ADDRESS;

  const finish = async () => {
    if (askAddress) {
      setSaving(true);
      setAddressErr(false);
      const ok = await saveMyAddress(address).catch(() => false);
      setSaving(false);
      if (!ok) { haptic.error(); setAddressErr(true); return; }
      setAskAddress(false);
    }
    haptic.success();
    if (onComplete) onComplete(); else onClose();
  };

  const pick = (t: AgentKycDocType) => {
    haptic.tap();
    setErr(null);
    inputs.current[t]?.click();
  };

  const onFile = async (t: AgentKycDocType, file: File | undefined) => {
    if (!file) return;
    setBusy(t);
    setErr(null);
    const res = await uploadAgentKycPhoto(t, file);
    setBusy(null);
    if (res.ok === false) {
      haptic.error();
      setErr({ type: t, text: res.error });
      return;
    }
    haptic.success();
    setDocs(res.state.docs);
  };

  const subtitle = reason === 'withdrawal'
    ? askAddress ? 'Komisi pertama bisa dicairkan setelah tiga foto dan alamat Anda lengkap.' : 'Komisi pertama bisa dicairkan setelah tiga foto ini lengkap.'
    : 'Lengkapi sekarang supaya pencairan komisi tidak tertahan nanti.';

  return (
    <AgBottomSheet open={open} onClose={onClose} title="Verifikasi foto" subtitle={subtitle}>
      <div className="space-y-4 px-4 pb-4">
        {/* Kemajuan */}
        <div>
          <div className="flex items-center justify-between text-2xs font-bold text-ds-ink3">
            <span>{doneCount} dari 3 foto</span>
            <span>Disimpan aman, hanya untuk tim SurePath</span>
          </div>
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-ds-card2" aria-hidden>
            <motion.div
              className="h-full rounded-full bg-brand-500"
              initial={false}
              animate={{ width: `${(doneCount / 3) * 100}%` }}
              transition={reduce ? { duration: 0 } : { type: 'spring', stiffness: 220, damping: 28 }}
            />
          </div>
        </div>

        {loadErr && (
          <p role="alert" className="text-xs font-bold text-ds-red">
            Status foto tidak bisa dimuat. Periksa koneksi, lalu buka lagi lembar ini.
          </p>
        )}

        {ORDER.map((t, i) => {
          const doc = byType(t);
          const chip = chipFor(doc);
          const guide = AGENT_KYC_GUIDE[t];
          const isBusy = busy === t;
          const rejected = doc?.status === 'REJECTED';
          return (
            <motion.div
              key={t}
              initial={reduce ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: reduce ? 0 : i * 0.05, duration: 0.22 }}
              className={`rounded-2xl border p-4 ${rejected ? 'border-ds-red/40 bg-ds-red/5' : 'border-ds-border bg-ds-card'}`}
            >
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300">
                  <AgIcon name={t === 'buku_tabungan' ? 'bank' : 'camera'} size={20} />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-bold text-ds-ink">{guide.title}</p>
                    <AgChip tone={chip.tone}>{chip.text}</AgChip>
                  </div>
                  <p className="mt-1 text-2xs leading-relaxed text-ds-ink3">{guide.hint}</p>
                  {rejected && doc?.reject_reason && (
                    <p className="mt-2 text-2xs font-bold text-ds-red">Alasan: {doc.reject_reason}</p>
                  )}
                  {err?.type === t && <p role="alert" className="mt-2 text-2xs font-bold text-ds-red">{err.text}</p>}
                </div>
              </div>
              <input
                ref={el => { inputs.current[t] = el; }}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                capture={t === 'selfie_ktp' ? 'user' : 'environment'}
                className="hidden"
                onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; void onFile(t, f); }}
              />
              <div className="mt-3">
                {isBusy ? (
                  <div role="status" className="flex h-10 items-center justify-center gap-2 rounded-xl bg-ds-card2 text-xs font-bold text-ds-ink2">
                    <Spinner size={16} label="Mengunggah" /> Mengunggah…
                  </div>
                ) : (
                  <AgButton
                    size="sm"
                    variant={doc?.present ? 'glass' : 'primary'}
                    icon="camera"
                    disabled={busy !== null || docs === null}
                    onClick={() => pick(t)}
                    className="w-full"
                  >
                    {doc?.present ? 'Ganti foto' : rejected ? 'Unggah ulang' : 'Ambil foto'}
                  </AgButton>
                )}
              </div>
            </motion.div>
          );
        })}

        {askAddress && (
          <div className="rounded-2xl border border-ds-border bg-ds-card p-4">
            <label htmlFor="agent-kyc-address" className="text-sm font-bold text-ds-ink">Alamat tinggal</label>
            <p className="mt-1 text-2xs leading-relaxed text-ds-ink3">Untuk data pencairan komisi. Bisa diubah nanti di Profil.</p>
            <textarea
              id="agent-kyc-address"
              rows={2}
              maxLength={500}
              autoComplete="street-address"
              value={address}
              onChange={e => setAddress(e.target.value)}
              placeholder="Jalan, nomor rumah, kecamatan, kota"
              className="mt-3 w-full resize-none rounded-xl border border-ds-border bg-ds-card px-4 py-3 text-base text-ds-ink focus:outline-none focus:ring-2 focus:ring-brand-500"
            />
            {addressErr && <p role="alert" className="mt-2 text-2xs font-bold text-ds-red">Alamat belum tersimpan. Periksa koneksi, lalu coba lagi.</p>}
          </div>
        )}

        <AgButton
          variant="primary"
          disabled={!complete || !addressOk || busy !== null || saving}
          onClick={() => void finish()}
          className="w-full"
        >
          {saving ? 'Menyimpan…' : reason === 'withdrawal' ? 'Lanjutkan pencairan' : 'Selesai'}
        </AgButton>
      </div>
    </AgBottomSheet>
  );
};

export default AgentKycSheet;

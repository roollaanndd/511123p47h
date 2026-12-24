import React, { useEffect, useState } from 'react';
import AdminModal from './shared/AdminModal';
import { Button } from '../ui/Button';
import { formatIDR } from '../car-wizard/WizardUI';
import type { SpClaim } from '../../services/dbTypes';

// Konfirmasi sebelum status klaim diubah (DSK-04). Dulu satu pilihan di daftar
// langsung mengirim Setuju/Tolak/Dibayar tanpa nominal atau alasan.
//
// Server (admin_update_claim) hanya menerima status dan catatan, jadi nominal
// dan nomor referensi ditulis ke catatan. Siapa yang berwenang memutus klaim
// tidak diubah di sini; teksnya sengaja netral ("ubah status").

export type ClaimDecision = 'APPROVED' | 'REJECTED' | 'PAID';

const COPY: Record<ClaimDecision, { title: string; status: string; confirm: string }> = {
  APPROVED: { title: 'Ubah status klaim menjadi Disetujui?', status: 'Disetujui', confirm: 'Simpan: Disetujui' },
  REJECTED: { title: 'Ubah status klaim menjadi Ditolak?', status: 'Ditolak', confirm: 'Simpan: Ditolak' },
  PAID: { title: 'Tandai klaim sudah dibayarkan?', status: 'Dibayarkan', confirm: 'Simpan: Dibayarkan' },
};

/** "Rp 1.250.000" → 1250000; kosong → 0. */
export const parseAmount = (s: string): number => Number(s.replace(/\D/g, '')) || 0;

export function buildDecisionNote(decision: ClaimDecision, v: { amount: number; reference: string; note: string }): string {
  const money = `Rp ${v.amount.toLocaleString('id-ID')}`;
  const parts = decision === 'REJECTED'
    ? [`Alasan: ${v.note.trim()}`]
    : [
        `${decision === 'APPROVED' ? 'Nominal disetujui' : 'Nominal dibayarkan'}: ${money}`,
        v.reference.trim() && `Referensi: ${v.reference.trim()}`,
        v.note.trim() && `Catatan: ${v.note.trim()}`,
      ];
  return parts.filter(Boolean).join('. ');
}

/** Pesan kesalahan isian, atau null bila boleh disimpan. */
export function decisionError(decision: ClaimDecision, v: { amount: number; reference: string; note: string }): string | null {
  if (decision === 'REJECTED') {
    return v.note.trim().length >= 10 ? null : 'Tulis alasan penolakan, minimal 10 huruf.';
  }
  if (v.amount <= 0) return decision === 'APPROVED' ? 'Isi nominal yang disetujui.' : 'Isi nominal yang dibayarkan.';
  if (decision === 'PAID' && !v.reference.trim()) return 'Isi nomor referensi pembayaran.';
  return null;
}

const field = 'w-full rounded-xl border border-ds-border bg-ds-card2 px-4 py-3 text-sm text-ds-ink focus:outline-none focus:border-emerald-600';

export const ClaimDecisionDialog: React.FC<{
  claim: SpClaim;
  decision: ClaimDecision;
  onClose: () => void;
  /** Mengembalikan pesan galat, atau null bila tersimpan. */
  onConfirm: (note: string, amount: number) => Promise<string | null>;
}> = ({ claim, decision, onClose, onConfirm }) => {
  const [amountText, setAmountText] = useState('');
  const [reference, setReference] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  // Pesan lama hilang begitu isian diubah.
  useEffect(() => { setError(null); }, [amountText, reference, note]);
  const [busy, setBusy] = useState(false);
  const copy = COPY[decision];

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const v = { amount: parseAmount(amountText), reference, note };
    const invalid = decisionError(decision, v);
    if (invalid) { setError(invalid); return; }
    setError(null);
    setBusy(true);
    const failed = await onConfirm(buildDecisionNote(decision, v), v.amount);
    setBusy(false);
    if (failed) setError(failed);
  };

  return (
    <AdminModal onClose={onClose} title={copy.title} size="md" dismissible={!busy}
      footer={(
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose} disabled={busy}>Batal</Button>
          <Button type="submit" form="claim-decision-form" variant={decision === 'REJECTED' ? 'danger' : 'primary'} loading={busy}>{copy.confirm}</Button>
        </div>
      )}
    >
      <form id="claim-decision-form" onSubmit={submit} className="space-y-4" noValidate>
        <dl className="divide-y divide-ds-border rounded-2xl border border-ds-border px-4 text-sm">
          {[
            ['Nomor klaim', claim.claim_number ?? claim.id.slice(0, 8)],
            ['Pengaju', claim.client_name ?? 'Nama tidak tercatat'],
            ['Nomor polis', claim.policy_number ?? 'Tidak tercatat'],
            ['Perkiraan kerugian', claim.amount_estimated ? formatIDR(claim.amount_estimated) : 'Tidak tercatat'],
            ...(claim.amount_approved ? [['Nominal disetujui', formatIDR(claim.amount_approved)]] : []),
          ].map(([k, val]) => (
            <div key={k} className="flex justify-between gap-4 py-2.5">
              <dt className="text-ds-ink3">{k}</dt>
              <dd className="text-right font-semibold text-ds-ink">{val}</dd>
            </div>
          ))}
        </dl>

        {decision !== 'REJECTED' && (
          <>
            <label className="block space-y-1.5">
              <span className="text-sm font-semibold text-ds-ink">{decision === 'APPROVED' ? 'Nominal disetujui' : 'Nominal dibayarkan'}</span>
              <input
                autoFocus inputMode="numeric" className={field} placeholder="Rp 0"
                value={amountText}
                onChange={e => { const n = parseAmount(e.target.value); setAmountText(n ? `Rp ${n.toLocaleString('id-ID')}` : ''); }}
              />
            </label>
            <label className="block space-y-1.5">
              <span className="text-sm font-semibold text-ds-ink">
                {decision === 'APPROVED' ? 'Nomor surat atau referensi (bila ada)' : 'Nomor referensi pembayaran'}
              </span>
              <input className={field} maxLength={120} value={reference} onChange={e => setReference(e.target.value)} />
            </label>
          </>
        )}
        <label className="block space-y-1.5">
          <span className="text-sm font-semibold text-ds-ink">{decision === 'REJECTED' ? 'Alasan penolakan' : 'Catatan (bila perlu)'}</span>
          <textarea
            autoFocus={decision === 'REJECTED'} rows={3} maxLength={1000} className={field}
            value={note} onChange={e => setNote(e.target.value)}
          />
        </label>

        <p className="text-xs leading-relaxed text-ds-ink3">
          Status dan isian ini langsung dikirim ke pengaju klaim sebagai notifikasi.
          {claim.adjuster_notes ? ' Catatan lama pada klaim ini akan diganti.' : ''}
        </p>
        {error && <p role="alert" className="text-sm font-medium text-rose-700 dark:text-rose-300">{error}</p>}
      </form>
    </AdminModal>
  );
};

export default ClaimDecisionDialog;

// Tinjauan foto verifikasi Mitra untuk operator (v2.44.0).
//
// Mitra mengunggah sendiri foto KTP, selfie dengan KTP dan buku tabungan
// sebelum pencairan pertama. Panel ini menampilkan ketiganya dengan tautan
// bertanda tangan 5 menit, dan tombol Terima / Tolak per foto. Penolakan wajib
// beralasan; Mitra mendapat notifikasi dengan alasannya.

import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, XCircle, Eye, FileText } from 'lucide-react';
import { useToast } from '../ui';
import {
  getStaffAgentKyc, reviewAgentKycDoc,
  type AgentKycDocType, type StaffAgentKyc,
} from '../../services/agentKyc';

interface Props {
  agentId: string;
  onOpenImage: (url: string) => void;
  styles: { text: string; muted: string; border: string; inset: string };
}

const STATUS_LABEL: Record<string, string> = {
  SUBMITTED: 'Menunggu tinjauan',
  APPROVED: 'Diterima',
  REJECTED: 'Ditolak',
};

const AgentKycReviewPanel: React.FC<Props> = ({ agentId, onOpenImage, styles }) => {
  const toast = useToast();
  const [data, setData] = useState<StaffAgentKyc | null>(null);
  const [loading, setLoading] = useState(true);
  const [rejecting, setRejecting] = useState<AgentKycDocType | null>(null);
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setData(await getStaffAgentKyc(agentId));
    setLoading(false);
  }, [agentId]);

  useEffect(() => { void load(); }, [load]);

  const decide = async (doc: AgentKycDocType, decision: 'APPROVED' | 'REJECTED') => {
    setSaving(true);
    const res = await reviewAgentKycDoc({ agent_id: agentId, doc_type: doc, decision, reason: decision === 'REJECTED' ? reason.trim() : undefined });
    setSaving(false);
    if (!res.ok) { toast.error(res.error ?? 'Gagal menyimpan'); return; }
    toast.success(decision === 'APPROVED' ? 'Foto diterima' : 'Foto ditolak, Mitra diberi tahu');
    setRejecting(null);
    setReason('');
    void load();
  };

  if (loading) {
    return <div className={`h-20 rounded-xl animate-pulse ${styles.inset}`} aria-label="Memuat foto verifikasi" />;
  }
  if (!data) {
    return <p className={`text-xs ${styles.muted}`}>Foto verifikasi tidak bisa dimuat.</p>;
  }

  return (
    <div className="space-y-2">
      <p className={`text-2xs ${styles.muted}`}>
        {data.complete
          ? 'Ketiga foto sudah ada. Mitra bisa mencairkan komisi.'
          : `${data.missing.length} dari 3 foto belum ada. Pencairan komisi tertahan sampai lengkap.`}
      </p>
      {data.docs.map(doc => {
        const url = data.urls[doc.type] ?? null;
        const legacy = doc.type === 'ktp' && data.legacy_ktp;
        const isRejecting = rejecting === doc.type;
        return (
          <div key={doc.type} className={`rounded-xl border p-3 ${styles.border} ${styles.inset}`}>
            <div className="flex items-center gap-3">
              {url ? (
                <button type="button" onClick={() => onOpenImage(url)} className="adm-press shrink-0 overflow-hidden rounded-lg">
                  <img src={url} alt={doc.label} className="h-14 w-14 object-cover" />
                </button>
              ) : (
                <span className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-lg border ${styles.border}`}>
                  <FileText size={18} className={styles.muted} />
                </span>
              )}
              <div className="min-w-0 flex-1">
                <p className={`text-xs font-bold ${styles.text}`}>{doc.label}</p>
                <p className={`text-2xs ${styles.muted}`}>
                  {legacy ? 'Foto lama dari Profil (lihat Dokumen Upload)'
                    : doc.status ? STATUS_LABEL[doc.status] : 'Belum diunggah'}
                  {doc.uploaded_at ? ` · ${new Date(doc.uploaded_at).toLocaleString('id-ID')}` : ''}
                </p>
                {doc.status === 'REJECTED' && doc.reject_reason && (
                  <p className="text-2xs font-bold text-red-500">Alasan: {doc.reject_reason}</p>
                )}
              </div>
              {url && <Eye size={12} className={styles.muted} />}
            </div>

            {url && data.can_review && doc.status !== 'APPROVED' && !isRejecting && (
              <div className="mt-2 flex gap-2">
                <button type="button" disabled={saving} onClick={() => void decide(doc.type, 'APPROVED')}
                  className="adm-press flex flex-1 items-center justify-center gap-1 rounded-lg bg-emerald-600 py-2 text-2xs font-black text-white disabled:opacity-50">
                  <CheckCircle2 size={12} /> Terima
                </button>
                <button type="button" disabled={saving} onClick={() => { setRejecting(doc.type); setReason(''); }}
                  className="adm-press flex flex-1 items-center justify-center gap-1 rounded-lg border border-red-500/40 py-2 text-2xs font-black text-red-500 disabled:opacity-50">
                  <XCircle size={12} /> Tolak
                </button>
              </div>
            )}

            {isRejecting && (
              <div className="mt-2 space-y-2">
                <textarea
                  value={reason}
                  onChange={e => setReason(e.target.value)}
                  rows={2}
                  maxLength={300}
                  placeholder="Alasan, mis. foto buram atau nama tidak sama dengan KTP"
                  className={`w-full rounded-lg border bg-transparent p-2 text-xs ${styles.border} ${styles.text}`}
                />
                <div className="flex gap-2">
                  <button type="button" onClick={() => setRejecting(null)}
                    className={`adm-press flex-1 rounded-lg border py-2 text-2xs font-black ${styles.border} ${styles.text}`}>
                    Batal
                  </button>
                  <button type="button" disabled={saving || reason.trim().length < 5} onClick={() => void decide(doc.type, 'REJECTED')}
                    className="adm-press flex-1 rounded-lg bg-red-600 py-2 text-2xs font-black text-white disabled:opacity-50">
                    Kirim penolakan
                  </button>
                </div>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
};

export default AgentKycReviewPanel;

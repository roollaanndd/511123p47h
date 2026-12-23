import React, { useMemo, useState } from 'react';
import { EmptyState, useHaptic } from '../../ui';
import { INTENT_LABEL, type ReplyIntent } from '../../../services/wacrmCollectionMessages';
import { useWacrmDemo } from '../WacrmDemoStore';
import { toIsoDate, type DebtorStatus } from '../demoData';
import { SectionTitle, StatusBadge } from '../shared';

const INTENT_TONE: Record<ReplyIntent, string> = {
  sudah_bayar: 'bg-ds-green-tint text-ds-green',
  janji_bayar: 'bg-ds-blue-lt text-jade-700',
  minta_keringanan: 'bg-ds-amber-lt text-ds-amber',
  salah_nomor: 'bg-ds-red-lt text-ds-red',
  berhenti: 'bg-ds-red-lt text-ds-red',
  tanya: 'bg-ds-card2 text-ds-ink2',
  lainnya: 'bg-ds-card2 text-ds-ink2',
};

/** Saran langkah per maksud balasan. Status hanya berubah setelah petugas memilih. */
const SUGGESTION: Record<ReplyIntent, { text: string; action?: { label: string; status: DebtorStatus } }> = {
  sudah_bayar: { text: 'Cocokkan dengan data pembayaran sebelum ditandai lunas.', action: { label: 'Tandai sudah bayar', status: 'paid' } },
  janji_bayar: { text: 'Catat janji bayar; pengingat ditahan sampai tanggal janji lewat.', action: { label: 'Catat janji bayar', status: 'promise' } },
  minta_keringanan: { text: 'Teruskan ke petugas untuk opsi restrukturisasi. Pengingat otomatis dihentikan.', action: { label: 'Teruskan ke petugas', status: 'relief' } },
  salah_nomor: { text: 'Hentikan pengiriman ke nomor ini dan minta cabang memperbarui kontak.', action: { label: 'Tandai salah nomor', status: 'wrong_number' } },
  berhenti: { text: 'Hormati permintaan berhenti. Penagihan lanjut lewat saluran lain.', action: { label: 'Hentikan WhatsApp', status: 'optout' } },
  tanya: { text: 'Jawab pertanyaan, misalnya nomor rekening virtual atau jumlah tagihan.' },
  lainnya: { text: 'Baca dan tindak lanjuti secara manual.' },
};

const fmtTime = (iso: string) => new Date(iso).toLocaleString('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

const InboxView: React.FC = () => {
  const { replies, debtors, setStatus, today } = useWacrmDemo();
  // Demo: janji bayar dicatat 3 hari ke depan. Produksi: petugas memilih tanggal.
  const promiseIso = toIsoDate(new Date(today.getFullYear(), today.getMonth(), today.getDate() + 3));
  const haptic = useHaptic();
  const [filter, setFilter] = useState<ReplyIntent | 'all'>('all');
  const byId = useMemo(() => new Map(debtors.map((d) => [d.id, d])), [debtors]);
  const counts = useMemo(() => {
    const c: Partial<Record<ReplyIntent, number>> = {};
    for (const r of replies) c[r.intent] = (c[r.intent] ?? 0) + 1;
    return c;
  }, [replies]);
  const shown = replies.filter((r) => filter === 'all' || r.intent === filter);
  const intents = (Object.keys(INTENT_LABEL) as ReplyIntent[]).filter((i) => counts[i]);

  return (
    <div className="space-y-5">
      <SectionTitle
        title="Balasan debitur"
        description="Setiap balasan diberi label otomatis supaya petugas tahu mana yang perlu ditangani dulu. Perubahan status tetap dipilih petugas."
      />

      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => setFilter('all')} className={`rounded-full px-3 py-1.5 text-xs font-bold ${filter === 'all' ? 'bg-brand-700 text-white' : 'bg-ds-card2 text-ds-ink2'}`}>
          Semua ({replies.length})
        </button>
        {intents.map((i) => (
          <button key={i} type="button" onClick={() => { haptic.selection(); setFilter(i); }} className={`rounded-full px-3 py-1.5 text-xs font-bold ${filter === i ? 'bg-brand-700 text-white' : 'bg-ds-card2 text-ds-ink2'}`}>
            {INTENT_LABEL[i]} ({counts[i]})
          </button>
        ))}
      </div>

      {shown.length === 0 ? (
        <EmptyState pose="search" title="Belum ada balasan" description="Balasan debitur muncul di sini setelah pengingat terkirim." />
      ) : (
        <ul className="space-y-3">
          {shown.map((r) => {
            const d = byId.get(r.debtorId);
            const s = SUGGESTION[r.intent];
            const applied = d && s.action && d.status === s.action.status;
            return (
              <li key={r.id} className="rounded-2xl border border-ds-border bg-ds-card p-4 shadow-ds-card">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-semibold text-ds-ink">{d?.debtorName ?? 'Debitur'}</p>
                    <p className="text-2xs text-ds-ink3">{d?.contractNo} · {fmtTime(r.at)}</p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className={`rounded-full px-2 py-0.5 text-2xs font-bold ${INTENT_TONE[r.intent]}`}>{INTENT_LABEL[r.intent]}</span>
                    {d && <StatusBadge status={d.status} />}
                  </div>
                </div>
                <p className="mt-3 rounded-xl rounded-tl-sm bg-ds-card2 px-3 py-2 text-sm text-ds-ink">{r.text}</p>
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs text-ds-ink3">{s.text}</p>
                  {d && s.action && (
                    <button
                      type="button" disabled={applied}
                      onClick={() => { haptic.tap(); setStatus(d.id, s.action!.status, s.action!.status === 'promise' ? promiseIso : undefined); }}
                      className="rounded-lg border border-ds-border px-3 py-1.5 text-xs font-bold text-ds-ink transition-colors hover:border-brand-700/50 disabled:cursor-default disabled:opacity-50"
                    >
                      {applied ? 'Sudah dicatat' : s.action.label}
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
};

export default InboxView;

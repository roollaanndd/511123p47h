// Penolakan dan perbaikan order di aplikasi Operator: lembar alasan penolakan,
// giliran siapa sekarang, dan riwayat perbaikan mitra. Aturannya sama dengan
// Meja kerja Admin (services/berkasAdmin.ts) dan server (_shared/orderRevision.ts).
import React, { useState } from 'react';
import {
  ALASAN_TOLAK_ORDER, isiPerbaikan, orderMitra, perluPerbaikan, riwayatPerbaikan, type OrderDiperiksa, type PerluPerbaikan,
} from '../../services/berkasAdmin';
import { appendTemplate } from '../../services/insurerOrderQueue';
import { MAX_REVISIONS, MIN_REASON_LENGTH, cleanReason, reasonOk } from '../../supabase/functions/_shared/orderRevision';
import { tanggalJam } from '../shared/meja/format';

/** Kelas lembar detail milik OperatorOrders, supaya terang dan gelapnya sama. */
export interface SheetStyles { bg: string; text: string; muted: string; border: string; inset: string }

const pihakOf = (o: OrderDiperiksa) => (orderMitra(o) ? 'mitra' : 'nasabah');

/* ── Lembar alasan penolakan ─────────────────────────────────────────────── */

export const RejectOrderModal: React.FC<{
  order: OrderDiperiksa & { order_number?: string | null; id: string };
  busy: boolean;
  onClose: () => void;
  onReject: (reason: string) => void;
  styles: SheetStyles;
}> = ({ order, busy, onClose, onReject, styles }) => {
  const [reason, setReason] = useState('');
  const pilih = (kalimat: string) => setReason((v) => (
    v.includes(kalimat) ? v.replace(kalimat, '').replace(/\s{2,}/g, ' ').trim() : appendTemplate(v, kalimat)
  ));
  return (
    <div className="fixed inset-0 z-[70] bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-4">
      <div
        role="dialog" aria-modal="true" aria-labelledby="tolak-order-judul"
        className={`w-full sm:max-w-md max-h-[88svh] overflow-y-auto ${styles.bg} ${styles.text} rounded-2xl border ${styles.border} shadow-2xl p-5 space-y-4`}
      >
        <div>
          <h3 id="tolak-order-judul" className="text-base font-bold mb-1">Tolak order ini?</h3>
          <p className={`text-xs leading-relaxed ${styles.muted}`}>
            Order <span className="font-mono font-bold">{order.order_number ?? order.id.slice(0, 8)}</span>, {order.client_name}.{' '}
            {orderMitra(order)
              ? 'Mitra membaca kalimat yang sama, lalu bisa memperbaiki order ini dan mengirimnya lagi.'
              : 'Nasabah membaca kalimat yang sama.'}
          </p>
        </div>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Kalimat siap pakai">
          {ALASAN_TOLAK_ORDER.map((kalimat) => {
            const ada = reason.includes(kalimat);
            return (
              <button
                key={kalimat} type="button" aria-pressed={ada} disabled={busy} onClick={() => pilih(kalimat)}
                className={`adm-press min-h-[44px] rounded-xl border px-3 py-2 text-left text-xs font-semibold transition-colors ${
                  ada ? 'border-emerald-600 bg-emerald-50 text-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200' : `${styles.border} ${styles.inset}`
                }`}
              >
                {kalimat}
              </button>
            );
          })}
        </div>
        <label className="block text-xs font-bold">
          Alasan penolakan
          <textarea
            autoFocus rows={3} maxLength={1000} value={reason} disabled={busy}
            onChange={(e) => setReason(e.target.value)}
            placeholder={`Paling sedikit ${MIN_REASON_LENGTH} huruf, misalnya: foto nomor rangka buram`}
            className={`mt-1.5 w-full px-4 py-3 rounded-xl border ${styles.border} ${styles.bg} ${styles.text} text-sm font-normal focus:outline-none focus:ring-2 focus:ring-emerald-500`}
          />
        </label>
        <div className="flex gap-2">
          <button
            type="button" onClick={onClose} disabled={busy}
            className={`adm-press min-h-[44px] flex-1 py-2.5 rounded-xl text-sm font-bold border ${styles.border} ${styles.muted}`}
          >
            Batal
          </button>
          <button
            type="button" onClick={() => onReject(cleanReason(reason))} disabled={busy || !reasonOk(reason)} aria-busy={busy || undefined}
            className="adm-press min-h-[44px] flex-1 py-2.5 rounded-xl text-sm font-bold bg-rose-600 hover:bg-rose-700 text-white transition-colors disabled:opacity-50"
          >
            {busy ? 'Menyimpan…' : 'Tolak order'}
          </button>
        </div>
      </div>
    </div>
  );
};

/* ── Giliran dan riwayat perbaikan ───────────────────────────────────────── */

const Kutipan: React.FC<{ judul: string; isi: string; styles: SheetStyles }> = ({ judul, isi, styles }) => (
  <div>
    <p className={`text-2xs font-bold ${styles.muted}`}>{judul}</p>
    <p className={`mt-0.5 text-xs leading-relaxed whitespace-pre-line break-words ${styles.text}`}>{isi}</p>
  </div>
);

/** Yang diminta asuransi atau alasan penolakannya, satu kalimat per baris. */
const isiPutusan = (c: { diminta: string | null; alasan: string }) => [c.diminta, c.alasan].filter(Boolean).join('\n') || 'Alasannya tidak tercatat.';

const judulGiliran = (p: PerluPerbaikan): string => {
  if (!p.ditolak) return `Sekarang giliran ${p.pihak}`;
  return p.pihak === 'mitra' && !p.habis ? 'Ditolak, sekarang giliran mitra' : 'Ditolak';
};

export const OrderRevisionPanel: React.FC<{ order: OrderDiperiksa; styles: SheetStyles }> = ({ order, styles }) => {
  const perlu = perluPerbaikan(order);
  const riwayat = riwayatPerbaikan(order);
  if (!perlu && !riwayat.length) return null;
  const pihak = pihakOf(order);
  return (
    <div className="space-y-3">
      {perlu && (
        <section aria-label="Giliran sekarang" className={`rounded-2xl p-4 space-y-2.5 ${styles.inset}`}>
          <h4 className={`text-sm font-bold ${styles.text}`}>
            {judulGiliran(perlu)}
          </h4>
          <p className={`text-xs leading-relaxed ${styles.muted}`}>
            {perlu.pemutus} {perlu.ditolak ? 'menolak order ini' : 'meminta tambahan'}{perlu.sejak ? ` pada ${tanggalJam(perlu.sejak)}` : ''}.
            {perlu.pihak === 'mitra' && (perlu.habis
              ? ` Mitra sudah ${MAX_REVISIONS} kali mengirim ulang, jadi tidak bisa mengirim lagi dari aplikasi. Hubungi mitranya.`
              : ' Setelah diperbaiki dan dikirim ulang, statusnya menjadi Pending.')}
          </p>
          <Kutipan judul={perlu.ditolak ? `Alasan yang dibaca ${perlu.pihak}` : 'Yang diminta'} isi={isiPutusan(perlu)} styles={styles} />
        </section>
      )}
      {riwayat.length > 0 && (
        <section aria-label="Riwayat perbaikan">
          <h4 className={`mb-2 text-sm font-bold ${styles.text}`}>Riwayat perbaikan</h4>
          <ol className="space-y-2">
            {riwayat.map((c) => (
              <li key={`${c.no}:${c.pada}`} className={`rounded-xl border p-3 space-y-2 ${styles.border}`}>
                <p className={`text-xs font-bold ${styles.text}`}>Perbaikan ke-{c.no}, {tanggalJam(c.pada)}</p>
                <Kutipan judul={`${c.pemutus} ${c.ditolak ? 'menolak karena' : 'meminta'}`} isi={isiPutusan(c)} styles={styles} />
                <Kutipan judul="Yang diperbaiki" isi={isiPerbaikan(c)} styles={styles} />
                {c.catatan && <Kutipan judul={`Catatan ${pihak}`} isi={c.catatan} styles={styles} />}
              </li>
            ))}
          </ol>
        </section>
      )}
    </div>
  );
};

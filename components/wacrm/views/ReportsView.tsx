import React, { useMemo } from 'react';
import { formatIDR } from '../../../src/i18n';
import { BUCKET_LABEL, type DpdBucket } from '../../../services/wacrmCollectionImport';
import { useWacrmDemo } from '../WacrmDemoStore';
import { bucketOf } from '../demoData';
import { SectionTitle, StatTile } from '../shared';

const BUCKETS: DpdBucket[] = ['current', 'b1_30', 'b31_60', 'b61_90', 'b90p'];
const pct = (a: number, b: number) => (b > 0 ? `${Math.round((a / b) * 100)}%` : '0%');

const ReportsView: React.FC = () => {
  const { debtors, replies, sends } = useWacrmDemo();

  const r = useMemo(() => {
    const sent = sends.length;
    const read = sends.filter((s) => s.status === 'read').length;
    const replied = new Set(replies.map((x) => x.debtorId)).size;
    const promise = debtors.filter((d) => d.status === 'promise');
    const paid = debtors.filter((d) => d.status === 'paid');
    const amount = (list: typeof debtors) => list.reduce((s, d) => s + d.installmentAmount + d.penaltyAmount, 0);
    const reminded = new Set(sends.map((s) => s.debtorId));
    const rows = BUCKETS.map((b) => {
      const inB = debtors.filter((d) => bucketOf(d) === b);
      return {
        bucket: b,
        total: inB.length,
        reminded: inB.filter((d) => reminded.has(d.id)).length,
        promise: inB.filter((d) => d.status === 'promise').length,
        paid: inB.filter((d) => d.status === 'paid').length,
      };
    });
    return { sent, read, replied, promiseCount: promise.length, promiseAmount: amount(promise), paidCount: paid.length, paidAmount: amount(paid), rows };
  }, [debtors, replies, sends]);

  const funnel = [
    { label: 'Terkirim', value: r.sent },
    { label: 'Dibaca', value: r.read },
    { label: 'Dibalas', value: r.replied },
    { label: 'Janji bayar', value: r.promiseCount },
    { label: 'Sudah bayar', value: r.paidCount },
  ];
  const max = Math.max(1, ...funnel.map((f) => f.value));

  return (
    <div className="space-y-6">
      <SectionTitle
        title="Laporan"
        description="Angka dari simulasi di demo ini. Versi produksi memakai status kirim dari WhatsApp dan data pembayaran dari sistem perusahaan pembiayaan."
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label="Pesan terkirim" value={String(r.sent)} hint={`${pct(r.read, r.sent)} dibaca`} />
        <StatTile label="Debitur membalas" value={String(r.replied)} hint="Dari kotak masuk" />
        <StatTile label="Janji bayar" value={String(r.promiseCount)} hint={formatIDR(r.promiseAmount)} tone="warn" />
        <StatTile label="Sudah bayar" value={String(r.paidCount)} hint={formatIDR(r.paidAmount)} tone="good" />
      </div>

      <section className="rounded-2xl border border-ds-border bg-ds-card p-5 shadow-ds-card">
        <h3 className="text-sm font-extrabold">Dari pesan sampai pembayaran</h3>
        {r.sent === 0 && <p className="mt-1 text-2xs text-ds-ink3">Jalankan simulasi di menu Pengingat agar baris pertama terisi.</p>}
        <ul className="mt-4 space-y-3">
          {funnel.map((f) => (
            <li key={f.label} className="grid grid-cols-[96px_1fr_40px] items-center gap-3">
              <span className="text-xs font-semibold text-ds-ink2">{f.label}</span>
              <span className="h-3 overflow-hidden rounded-full bg-ds-card2">
                <span className="block h-full rounded-full bg-brand-700" style={{ width: `${(f.value / max) * 100}%` }} />
              </span>
              <span className="text-right text-xs font-bold tabular-nums">{f.value}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="overflow-hidden rounded-2xl border border-ds-border bg-ds-card shadow-ds-card">
        <h3 className="border-b border-ds-border px-4 py-3 text-sm font-extrabold">Per kelompok tunggakan</h3>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[480px] text-sm">
            <thead className="bg-ds-card2 text-left text-xs text-ds-ink3">
              <tr>
                <th className="px-4 py-2.5 font-semibold">Kelompok</th>
                <th className="px-4 py-2.5 text-right font-semibold">Debitur</th>
                <th className="px-4 py-2.5 text-right font-semibold">Diingatkan</th>
                <th className="px-4 py-2.5 text-right font-semibold">Janji bayar</th>
                <th className="px-4 py-2.5 text-right font-semibold">Sudah bayar</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ds-border tabular-nums">
              {r.rows.map((row) => (
                <tr key={row.bucket}>
                  <td className="px-4 py-2.5 font-semibold text-ds-ink">{BUCKET_LABEL[row.bucket]}</td>
                  <td className="px-4 py-2.5 text-right">{row.total}</td>
                  <td className="px-4 py-2.5 text-right">{row.reminded}</td>
                  <td className="px-4 py-2.5 text-right">{row.promise}</td>
                  <td className="px-4 py-2.5 text-right">{row.paid}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};

export default ReportsView;

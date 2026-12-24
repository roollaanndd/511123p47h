import React, { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { EmptyState } from '../../ui';
import { formatIDR } from '../../../src/i18n';
import { BUCKET_LABEL, type DpdBucket } from '../../../services/wacrmCollectionImport';
import { formatDueDateId } from '../../../services/wacrmCollectionMessages';
import { useWacrmDemo } from '../WacrmDemoStore';
import { bucketOf, type DebtorStatus } from '../demoData';
import { BucketBadge, SectionTitle, STATUS_LABEL, StatusBadge } from '../shared';

const BUCKETS: Array<DpdBucket | 'all'> = ['all', 'current', 'b1_30', 'b31_60', 'b61_90', 'b90p'];
const STATUSES: Array<DebtorStatus | 'all'> = ['all', 'open', 'promise', 'relief', 'paid', 'optout', 'wrong_number'];

const maskPhone = (p: string) => (p.length > 7 ? `${p.slice(0, 6)}****${p.slice(-3)}` : p);

const DebtorsView: React.FC = () => {
  const { debtors } = useWacrmDemo();
  const [q, setQ] = useState('');
  const [bucket, setBucket] = useState<DpdBucket | 'all'>('all');
  const [status, setStatus] = useState<DebtorStatus | 'all'>('all');

  const rows = useMemo(() => {
    const term = q.trim().toLowerCase();
    return debtors
      .filter((d) => bucket === 'all' || bucketOf(d) === bucket)
      .filter((d) => status === 'all' || d.status === status)
      .filter((d) => !term || d.debtorName.toLowerCase().includes(term) || d.contractNo.toLowerCase().includes(term) || d.branch.toLowerCase().includes(term))
      .sort((a, b) => b.dpd - a.dpd);
  }, [debtors, q, bucket, status]);

  const selectClass = 'h-10 rounded-xl border border-ds-border bg-ds-card px-3 text-sm text-ds-ink focus:outline-none focus:ring-2 focus:ring-brand-700/30';

  return (
    <div className="space-y-5">
      <SectionTitle title="Debitur" description={`${debtors.length} kontrak. Nomor WhatsApp disamarkan di daftar.`} />

      <div className="flex flex-col gap-2 sm:flex-row">
        <label className="relative flex-1">
          <span className="sr-only">Cari debitur</span>
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-ds-ink3" />
          <input
            value={q} onChange={(e) => setQ(e.target.value)}
            placeholder="Cari nama, no. kontrak, atau cabang"
            className="h-10 w-full rounded-xl border border-ds-border bg-ds-card pl-9 pr-3 text-sm text-ds-ink focus:outline-none focus:ring-2 focus:ring-brand-700/30"
          />
        </label>
        <select aria-label="Kelompok tunggakan" value={bucket} onChange={(e) => setBucket(e.target.value as DpdBucket | 'all')} className={selectClass}>
          {BUCKETS.map((b) => <option key={b} value={b}>{b === 'all' ? 'Semua tunggakan' : BUCKET_LABEL[b]}</option>)}
        </select>
        <select aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value as DebtorStatus | 'all')} className={selectClass}>
          {STATUSES.map((s) => <option key={s} value={s}>{s === 'all' ? 'Semua status' : STATUS_LABEL[s]}</option>)}
        </select>
      </div>

      {rows.length === 0 ? (
        <EmptyState pose="search" title="Tidak ada debitur yang cocok" description="Ubah kata kunci atau filter." />
      ) : (
        <>
          {/* Desktop: tabel */}
          <div className="hidden overflow-hidden rounded-2xl border border-ds-border bg-ds-card shadow-ds-card md:block">
            <table className="w-full text-sm">
              <thead className="bg-ds-card2 text-left text-xs text-ds-ink3">
                <tr>
                  <th className="px-4 py-3 font-semibold">Debitur</th>
                  <th className="px-4 py-3 font-semibold">Jatuh tempo</th>
                  <th className="px-4 py-3 text-right font-semibold">Angsuran + denda</th>
                  <th className="px-4 py-3 font-semibold">Tunggakan</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ds-border">
                {rows.map((d) => (
                  <tr key={d.id}>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-ds-ink">{d.debtorName}</p>
                      <p className="text-2xs text-ds-ink3">{d.contractNo} · {d.branch} · {maskPhone(d.phone)}</p>
                    </td>
                    <td className="px-4 py-3 text-ds-ink2">{formatDueDateId(d.dueDate)}</td>
                    <td className="px-4 py-3 text-right tabular-nums text-ds-ink">{formatIDR(d.installmentAmount + d.penaltyAmount)}</td>
                    <td className="px-4 py-3"><BucketBadge bucket={bucketOf(d)} /></td>
                    <td className="px-4 py-3"><StatusBadge status={d.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile: kartu */}
          <ul className="space-y-2 md:hidden">
            {rows.map((d) => (
              <li key={d.id} className="rounded-2xl border border-ds-border bg-ds-card p-4 shadow-ds-card">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-ds-ink">{d.debtorName}</p>
                    <p className="text-2xs text-ds-ink3">{d.contractNo} · {d.branch}</p>
                  </div>
                  <StatusBadge status={d.status} />
                </div>
                <div className="mt-3 flex items-center justify-between gap-2">
                  <BucketBadge bucket={bucketOf(d)} />
                  <span className="text-sm font-bold tabular-nums text-ds-ink">{formatIDR(d.installmentAmount + d.penaltyAmount)}</span>
                </div>
                <p className="mt-1 text-2xs text-ds-ink3">Jatuh tempo {formatDueDateId(d.dueDate)}</p>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
};

export default DebtorsView;

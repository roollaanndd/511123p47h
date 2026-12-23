import React, { useMemo } from 'react';
import { ArrowRight, FileSpreadsheet, Inbox, MessageCircle, BarChart3 } from 'lucide-react';
import { Button } from '../../ui';
import { formatIDR, formatIDRCompact } from '../../../src/i18n';
import { BUCKET_LABEL, type DpdBucket } from '../../../services/wacrmCollectionImport';
import { useWacrmDemo } from '../WacrmDemoStore';
import { bucketOf, toIsoDate } from '../demoData';
import { buildPlan } from '../logic';
import { SectionTitle, StatTile } from '../shared';
import type { WacrmMenu } from '../WacrmPortal';

const BUCKETS: DpdBucket[] = ['current', 'b1_30', 'b31_60', 'b61_90', 'b90p'];
const BAR_TONE: Record<DpdBucket, string> = {
  current: 'bg-brand-700', b1_30: 'bg-ds-amber', b31_60: 'bg-ds-amber', b61_90: 'bg-ds-red', b90p: 'bg-ds-red',
};

const STEPS: Array<{ menu: WacrmMenu; icon: React.ComponentType<{ size?: number }>; title: string; text: string }> = [
  { menu: 'impor', icon: FileSpreadsheet, title: 'Impor file Excel', text: 'Unggah data debitur apa adanya. AI memetakan kolom dan menandai baris yang bermasalah.' },
  { menu: 'pengingat', icon: MessageCircle, title: 'Cek pengingat hari ini', text: 'Sistem memilih siapa yang diingatkan, melewati yang sudah bayar atau minta berhenti.' },
  { menu: 'kotak-masuk', icon: Inbox, title: 'Baca balasan debitur', text: 'Balasan dikelompokkan: sudah bayar, janji bayar, minta keringanan, salah nomor.' },
  { menu: 'laporan', icon: BarChart3, title: 'Lihat hasilnya', text: 'Pesan terkirim, dibaca, dibalas, dan janji bayar per kelompok tunggakan.' },
];

const OverviewView: React.FC<{ go: (m: WacrmMenu) => void }> = ({ go }) => {
  const { debtors, replies, templates, today, sends } = useWacrmDemo();
  const todayIso = toIsoDate(today);

  const stats = useMemo(() => {
    const active = debtors.filter((d) => d.status !== 'paid');
    const overdue = active.filter((d) => d.dpd > 0);
    const arrears = overdue.reduce((s, d) => s + d.installmentAmount + d.penaltyAmount, 0);
    const byBucket = Object.fromEntries(BUCKETS.map((b) => [b, { count: 0, amount: 0 }])) as Record<DpdBucket, { count: number; amount: number }>;
    for (const d of active) {
      const b = bucketOf(d);
      byBucket[b].count += 1;
      byBucket[b].amount += d.installmentAmount + d.penaltyAmount;
    }
    const sentIds = new Set(sends.filter((s) => s.at.slice(0, 10) === new Date().toISOString().slice(0, 10)).map((s) => s.debtorId));
    const plan = buildPlan(debtors, templates, today, todayIso, sentIds);
    return {
      activeCount: active.length,
      overdueCount: overdue.length,
      arrears,
      byBucket,
      toSend: plan.filter((p) => !p.skip).length,
      skipped: plan.filter((p) => p.skip).length,
      promises: debtors.filter((d) => d.status === 'promise').length,
    };
  }, [debtors, templates, today, todayIso, sends]);

  const maxCount = Math.max(1, ...BUCKETS.map((b) => stats.byBucket[b].count));

  return (
    <div className="space-y-6">
      <SectionTitle
        title="Ringkasan penagihan"
        description="Gambaran portofolio hari ini dan pengingat WhatsApp yang siap dijalankan."
        action={<Button size="sm" onClick={() => go('pengingat')} rightIcon={<ArrowRight size={14} />}>Buka pengingat hari ini</Button>}
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label="Debitur aktif" value={String(stats.activeCount)} hint={`${stats.overdueCount} menunggak`} />
        <StatTile label="Total tunggakan" value={formatIDRCompact(stats.arrears)} hint="Angsuran + denda" tone="danger" />
        <StatTile label="Pengingat hari ini" value={String(stats.toSend)} hint={`${stats.skipped} dilewati otomatis`} tone="good" />
        <StatTile label="Janji bayar" value={String(stats.promises)} hint={`${replies.length} balasan masuk`} tone="warn" />
      </div>

      <section className="rounded-2xl border border-ds-border bg-ds-card p-5 shadow-ds-card">
        <h3 className="text-sm font-extrabold">Debitur per kelompok tunggakan</h3>
        <ul className="mt-4 space-y-3">
          {BUCKETS.map((b) => (
            <li key={b} className="grid grid-cols-[110px_1fr_auto] items-center gap-3 sm:grid-cols-[140px_1fr_auto]">
              <span className="text-xs font-semibold text-ds-ink2">{BUCKET_LABEL[b]}</span>
              <span className="h-2.5 overflow-hidden rounded-full bg-ds-card2">
                <span className={`block h-full rounded-full ${BAR_TONE[b]}`} style={{ width: `${(stats.byBucket[b].count / maxCount) * 100}%` }} />
              </span>
              <span className="text-right text-xs tabular-nums text-ds-ink2">
                <strong className="text-ds-ink">{stats.byBucket[b].count}</strong> · {formatIDR(stats.byBucket[b].amount)}
              </span>
            </li>
          ))}
        </ul>
      </section>

      <section>
        <h3 className="text-sm font-extrabold">Alur demo</h3>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          {STEPS.map(({ menu, icon: Icon, title, text }, i) => (
            <button
              key={menu} type="button" onClick={() => go(menu)}
              className="flex items-start gap-3 rounded-2xl border border-ds-border bg-ds-card p-4 text-left shadow-ds-card transition-colors hover:border-brand-700/40"
            >
              <span className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl bg-ds-green-tint text-ds-green"><Icon size={18} /></span>
              <span>
                <span className="block text-2xs font-bold text-ds-ink3">Langkah {i + 1}</span>
                <span className="block text-sm font-bold text-ds-ink">{title}</span>
                <span className="mt-0.5 block text-xs text-ds-ink3">{text}</span>
              </span>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
};

export default OverviewView;

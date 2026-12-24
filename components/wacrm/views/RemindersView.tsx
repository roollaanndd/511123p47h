import React, { useMemo, useState } from 'react';
import { Clock, RotateCcw, Send, ShieldCheck } from 'lucide-react';
import { Button, useHaptic } from '../../ui';
import {
  isWithinCollectionHours, lintCollectionMessage, renderTemplate, STAGES, TEMPLATE_VARIABLES, type ReminderStage,
} from '../../../services/wacrmCollectionMessages';
import { useWacrmDemo } from '../WacrmDemoStore';
import { toIsoDate } from '../demoData';
import { buildPlan, jakartaClock, SKIP_LABEL } from '../logic';
import { SectionTitle, WaPhonePreview } from '../shared';

const STAGE_HINT: Record<ReminderStage, string> = {
  'H-7': '7 hari sebelum jatuh tempo',
  'H-3': '3 hari sebelum',
  'H-1': '1 hari sebelum',
  H0: 'Hari jatuh tempo',
  'H+1': '1 hari lewat',
  'H+3': '3 hari lewat',
  'H+7': '7 hari lewat',
};

const RemindersView: React.FC = () => {
  const { debtors, templates, today, sends, simulateSends, updateTemplate, resetTemplate } = useWacrmDemo();
  const haptic = useHaptic();
  const [stage, setStage] = useState<ReminderStage>('H-3');
  const [done, setDone] = useState<number | null>(null);
  const todayIso = toIsoDate(today);
  const clock = jakartaClock();
  const inWindow = isWithinCollectionHours(clock.hour, clock.weekday);

  const sentToday = useMemo(() => new Set(sends.filter((s) => toIsoDate(new Date(s.at)) === todayIso).map((s) => s.debtorId)), [sends, todayIso]);
  const plan = useMemo(() => buildPlan(debtors, templates, today, todayIso, sentToday), [debtors, templates, today, todayIso, sentToday]);
  const ready = plan.filter((p) => !p.skip);
  const skipped = plan.filter((p) => p.skip);
  const countByStage = (s: ReminderStage) => plan.filter((p) => p.stage === s && !p.skip).length;

  const tpl = templates.find((t) => t.stage === stage);
  const sampleDebtor = plan.find((p) => p.stage === stage)?.debtor ?? debtors[0];
  const lint = tpl ? lintCollectionMessage(tpl.body) : [];

  const run = () => {
    const n = simulateSends(ready.map((p) => ({ debtorId: p.debtor.id, stage: p.stage, body: p.body })));
    setDone(n);
    haptic.success();
  };

  return (
    <div className="space-y-5">
      <SectionTitle
        title="Pengingat WhatsApp hari ini"
        description="Sistem menyusun daftar kirim dari tanggal jatuh tempo, lalu melewati debitur yang sudah bayar, minta berhenti, atau punya janji bayar."
      />

      <div className={`flex flex-wrap items-center gap-3 rounded-2xl border p-4 ${inWindow ? 'border-ds-border bg-ds-green-tint' : 'border-transparent bg-ds-amber-lt'}`}>
        <Clock size={18} className={inWindow ? 'text-ds-green' : 'text-ds-amber'} />
        <p className="flex-1 text-sm text-ds-ink">
          Sekarang {clock.label}. {inWindow
            ? 'Masih dalam jam penagihan (Senin sampai Sabtu, 08.00 sampai 20.00).'
            : 'Di luar jam penagihan. Pada versi produksi, pesan antre sampai jam 08.00 hari kerja berikutnya.'}
        </p>
        <span className="inline-flex items-center gap-1 text-2xs font-semibold text-ds-ink3"><ShieldCheck size={14} /> Aturan POJK 22/2023</span>
      </div>

      <div className="grid gap-5 lg:grid-cols-[1fr_320px]">
        <section className="space-y-4">
          <div className="rounded-2xl border border-ds-border bg-ds-card p-4 shadow-ds-card">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-sm font-extrabold text-ds-ink">{ready.length} pesan siap dikirim</p>
                <p className="text-2xs text-ds-ink3">{skipped.length} debitur dilewati otomatis</p>
              </div>
              <Button leftIcon={<Send size={14} />} disabled={ready.length === 0} onClick={run}>Simulasikan kirim</Button>
            </div>
            {done !== null && (
              <p className="mt-3 rounded-xl bg-ds-card2 px-3 py-2 text-xs text-ds-ink2">
                {done} pesan disimulasikan. Tidak ada WhatsApp yang benar-benar terkirim. Lihat hasilnya di Laporan.
              </p>
            )}
            <div className="mt-4 grid grid-cols-4 gap-2 sm:grid-cols-7">
              {STAGES.map((s) => (
                <button
                  key={s} type="button" onClick={() => { haptic.selection(); setStage(s); }}
                  className={`rounded-xl border px-2 py-2 text-center transition-colors ${stage === s ? 'border-brand-700 bg-ds-green-tint' : 'border-ds-border bg-ds-card hover:border-brand-700/40'}`}
                >
                  <span className="block text-xs font-extrabold text-ds-ink">{s}</span>
                  <span className="block text-2xs text-ds-ink3">{countByStage(s)} pesan</span>
                </button>
              ))}
            </div>
          </div>

          {tpl && (
            <div className="rounded-2xl border border-ds-border bg-ds-card p-4 shadow-ds-card">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-extrabold text-ds-ink">Template {stage}</p>
                  <p className="text-2xs text-ds-ink3">{STAGE_HINT[stage]}. Kategori Utility di WhatsApp Business.</p>
                </div>
                <button type="button" onClick={() => resetTemplate(tpl.id)} className="inline-flex items-center gap-1 text-xs font-semibold text-ds-ink3 hover:text-ds-ink">
                  <RotateCcw size={12} /> Kembalikan
                </button>
              </div>
              <label className="sr-only" htmlFor="wacrm-tpl">Isi template</label>
              <textarea
                id="wacrm-tpl" value={tpl.body} onChange={(e) => updateTemplate(tpl.id, e.target.value)}
                rows={7} className="mt-3 w-full rounded-xl border border-ds-border bg-ds-card p-3 text-sm leading-relaxed text-ds-ink focus:outline-none focus:ring-2 focus:ring-brand-700/30"
              />
              <p className="mt-1 text-2xs text-ds-ink3">Variabel: {TEMPLATE_VARIABLES.join(' ')}</p>
              {lint.length > 0 && (
                <ul className="mt-2 space-y-1">
                  {lint.map((m) => <li key={m} className="rounded-lg bg-ds-red-lt px-3 py-1.5 text-xs text-ds-red">{m}</li>)}
                </ul>
              )}
            </div>
          )}

          <div className="rounded-2xl border border-ds-border bg-ds-card shadow-ds-card">
            <p className="border-b border-ds-border px-4 py-3 text-sm font-extrabold">Daftar kirim {stage}</p>
            <ul className="max-h-80 divide-y divide-ds-border overflow-y-auto">
              {plan.filter((p) => p.stage === stage).map((p) => (
                <li key={p.debtor.id} className="flex items-center justify-between gap-2 px-4 py-2.5">
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-semibold text-ds-ink">{p.debtor.debtorName}</span>
                    <span className="block text-2xs text-ds-ink3">{p.debtor.contractNo}</span>
                  </span>
                  {p.skip
                    ? <span className="rounded-full bg-ds-card2 px-2 py-0.5 text-2xs font-bold text-ds-ink3">Dilewati: {SKIP_LABEL[p.skip]}</span>
                    : <span className="rounded-full bg-ds-green-tint px-2 py-0.5 text-2xs font-bold text-ds-green">Siap kirim</span>}
                </li>
              ))}
              {plan.filter((p) => p.stage === stage).length === 0 && (
                <li className="px-4 py-6 text-center text-xs text-ds-ink3">Tidak ada debitur di tahap {stage} hari ini.</li>
              )}
            </ul>
          </div>
        </section>

        <aside className="space-y-2 lg:sticky lg:top-4 lg:self-start">
          <p className="text-center text-2xs font-semibold text-ds-ink3">Pratinjau di WhatsApp debitur</p>
          <WaPhonePreview sender="Perusahaan pembiayaan (contoh)" body={tpl && sampleDebtor ? renderTemplate(tpl.body, sampleDebtor) : ''} />
        </aside>
      </div>
    </div>
  );
};

export default RemindersView;

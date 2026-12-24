// Aturan sebelum kirim untuk Pathy Coll. Polanya diadaptasi dari proyek MIT
// suryapamungkas/penagihan-piutang (gerbang pra-kirim), ditulis ulang untuk
// data multifinance. Murni fungsi, supaya bisa diuji dan diaudit.
import { planTodaysReminders, renderTemplate, type MessageTemplate, type ReminderStage, STAGES } from '../../services/wacrmCollectionMessages';
import type { DemoDebtor } from './demoData';

export type SkipReason = 'paid' | 'optout' | 'wrong_number' | 'relief' | 'promise' | 'sent_today';

export const SKIP_LABEL: Record<SkipReason, string> = {
  paid: 'Sudah bayar',
  optout: 'Minta berhenti dihubungi',
  wrong_number: 'Nomor salah',
  relief: 'Minta keringanan, ditangani petugas',
  promise: 'Ada janji bayar yang belum lewat',
  sent_today: 'Sudah dikirimi hari ini',
};

export function skipReason(d: DemoDebtor, todayIso: string, sentToday: Set<string>): SkipReason | null {
  if (d.status === 'paid') return 'paid';
  if (d.status === 'optout') return 'optout';
  if (d.status === 'wrong_number') return 'wrong_number';
  if (d.status === 'relief') return 'relief';
  if (d.status === 'promise' && d.promiseDate && d.promiseDate >= todayIso) return 'promise';
  if (sentToday.has(d.id)) return 'sent_today';
  return null;
}

export interface PlannedMessage {
  debtor: DemoDebtor;
  stage: ReminderStage;
  body: string;
  skip: SkipReason | null;
}

export function buildPlan(
  debtors: DemoDebtor[],
  templates: MessageTemplate[],
  today: Date,
  todayIso: string,
  sentToday: Set<string>,
): PlannedMessage[] {
  const grouped = planTodaysReminders(debtors, today);
  const byStage = new Map(templates.map((t) => [t.stage, t]));
  const out: PlannedMessage[] = [];
  for (const stage of STAGES) {
    const tpl = byStage.get(stage);
    for (const d of grouped[stage]) {
      out.push({
        debtor: d,
        stage,
        body: tpl ? renderTemplate(tpl.body, d) : '',
        skip: skipReason(d, todayIso, sentToday),
      });
    }
  }
  return out;
}

/** Jam dan hari sekarang di zona Jakarta (WIB). Debitur WITA/WIT menyusul. */
export function jakartaClock(now = new Date()): { hour: number; weekday: number; label: string } {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Jakarta', hour: 'numeric', hour12: false, weekday: 'short', minute: '2-digit',
  }).formatToParts(now);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '';
  const hour = Number(get('hour')) % 24;
  const weekday = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(get('weekday'));
  return { hour, weekday, label: `${String(hour).padStart(2, '0')}.${get('minute')} WIB` };
}

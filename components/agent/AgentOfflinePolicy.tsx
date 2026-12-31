// Polis yang ditutup di luar aplikasi, dilihat mitra: hanya dicatat tim SurePath,
// tetapi komisi, koin, dan produksinya sama dengan order biasa. Mitra tidak
// melihat catatan internal, bukti bayar, atau komisi SurePath.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { Language } from '../../types';
import {
  drawnEvents, getMyOfflinePolicy, listMyOfflinePolicies, offlineDocumentUrl, offlineEventText, offlineEventTextEn, type OfflineCase, type OfflineStatus,
} from '../../services/offlinePolicies';
import { PRODUCT_LINES } from '../../supabase/functions/_shared/offlinePolicy';
import { formatIDR } from '../car-wizard/WizardUI';
import ModuleIcon from '../shared/ModuleIcon';
import { AgBottomSheet, AgButton, AgChip, AgListSkeleton, AgLoadError } from './ui/kit';

type T = (en: string, id: string) => string;
const pakai = (lang: Language): T => (en, id) => (lang === Language.EN ? en : id);
const tgl = (iso: string | null | undefined, jam = false): string => {
  const d = new Date(String(iso ?? '').length === 10 ? `${iso}T00:00:00` : iso ?? '');
  return Number.isNaN(d.getTime()) ? '-' : d.toLocaleString('id-ID', { day: 'numeric', month: 'short', year: 'numeric', ...(jam ? { hour: '2-digit', minute: '2-digit' } : {}) });
};
const kalimat = (e: unknown, umum: string) => (e instanceof Error && e.message ? e.message : umum);

/** Tanda bahwa polis ini tidak dibuat mitra di aplikasi. */
export const DicatatSurePath: React.FC<{ lang: Language }> = ({ lang }) => <AgChip tone="mute" icon="document">{pakai(lang)('Recorded by SurePath', 'Dicatat SurePath')}</AgChip>;

const STATUS: Partial<Record<OfflineStatus, { en: string; id: string; tone: 'spark' | 'mute' }>> = {
  SUBMITTED: { en: 'Being checked', id: 'Sedang diperiksa', tone: 'spark' }, CANCELLED: { en: 'Cancelled', id: 'Dibatalkan', tone: 'mute' },
};

/** Satu kalimat: di mana komisinya sekarang. */
function kabarKomisi(c: OfflineCase, t: T): { judul: string; isi: string } {
  const sisa = Math.max(0, c.total_premium - c.paid_total);
  if (c.status === 'CANCELLED') return { judul: t('This record was cancelled', 'Catatan ini dibatalkan'), isi: c.cancel_reason ?? '' };
  if (!c.order) return { judul: t('SurePath is checking this policy', 'Tim SurePath sedang memeriksa polis ini'), isi: t('Commission and coins show here once it is approved.', 'Komisi dan koinnya tampil di sini setelah disetujui.') };
  if (c.order.commission_credited_at) {
    const ditarik = c.drawn.parts.reduce((n, p) => n + p.amount, 0);
    return { judul: t('In your wallet', 'Sudah masuk dompet'), isi: ditarik > 0 ? t(`${formatIDR(ditarik)} withdrawn, ${formatIDR(c.drawn.left)} left.`, `${formatIDR(ditarik)} sudah ditarik, ${formatIDR(c.drawn.left)} masih di dompet.`) : t('Ready to withdraw from your wallet.', 'Bisa ditarik dari Dompet kapan saja.') };
  }
  if (c.order.earnings_hold) return { judul: t('Waiting for the insurer', 'Menunggu komisi dari asuransi'), isi: t('The client paid the insurer directly. Your commission arrives once the insurer pays SurePath.', 'Nasabah membayar langsung ke asuransi. Komisi Anda masuk setelah asuransi membayar SurePath.') };
  return { judul: t('Waiting for the premium', 'Menunggu premi lunas'), isi: c.pending_total > 0 ? t('A payment is being confirmed.', 'Pembayaran nasabah sedang dipastikan tim SurePath.') : t(`${formatIDR(sisa)} left to pay.`, `Kurang ${formatIDR(sisa)} lagi.`) };
}

/** Lembar rincian satu polis manual, dari order atau dari catatan yang belum disetujui. */
export const OfflinePolicySheet: React.FC<{
  sumber: { id?: string; order_id?: string; judul: string } | null; lang: Language; onClose: () => void; refreshTick?: number;
  /** Tombol unduh dan bagikan e-polis yang sama dengan order biasa. */
  aksi?: React.ReactNode;
}> = ({ sumber, lang, onClose, refreshTick = 0, aksi }) => {
  const t = pakai(lang);
  const [c, setC] = useState<OfflineCase | null>(null);
  const [galat, setGalat] = useState('');
  const [sibuk, setSibuk] = useState(false);
  const kunci = sumber?.order_id ?? sumber?.id ?? null;
  const ref = useRef(sumber); ref.current = sumber;
  const muat = useCallback(async () => {
    const s = ref.current;
    if (!s) return;
    try { setC(await getMyOfflinePolicy(s.order_id ? { order_id: s.order_id } : { id: s.id })); setGalat(''); } catch (e) { setGalat(kalimat(e, 'Rincian polis belum bisa dimuat.')); }
  }, []);
  useEffect(() => { setC(null); setGalat(''); }, [kunci]);
  useEffect(() => { void muat(); }, [kunci, refreshTick, muat]);

  const linimasa = useMemo(() => (c ? [
    ...c.events.map((e) => ({ id: `e${e.id}`, urut: e.id, at: e.at, tgl: e.occurred_on, teks: lang === Language.EN ? offlineEventTextEn(e) : offlineEventText(e), catatan: e.note, penting: ['APPROVED', 'PREMIUM_PAID', 'EARNINGS_CREDITED', 'CANCELLED'].includes(e.kind) })),
    ...drawnEvents(c.drawn.parts, lang === Language.EN).map((d) => ({ id: d.id, urut: Number.MAX_SAFE_INTEGER, at: d.at, tgl: null as string | null, teks: d.text, catatan: null as string | null, penting: true })),
  ].sort((a, b) => Date.parse(b.at) - Date.parse(a.at) || b.urut - a.urut) : []), [c, lang]);

  const bukaBerkas = async (id: string) => {
    const w = window.open('', '_blank');
    if (w) w.opener = null;
    setSibuk(true);
    try { const { url } = await offlineDocumentUrl(id); if (w) w.location.replace(url); else window.location.assign(url); } catch (e) { w?.close(); setGalat(kalimat(e, 'Berkas belum bisa dibuka.')); } finally { setSibuk(false); }
  };
  const kabar = c ? kabarKomisi(c, t) : null;
  const persen = c && c.total_premium > 0 ? Math.min(100, Math.round((c.paid_total / c.total_premium) * 100)) : 0;
  const polis = c?.documents.find((d) => d.kind === 'POLICY');
  const bagianCls = 'rounded-2xl p-4';
  const redup = { color: 'var(--ag-ink2)' };
  return (
    <AgBottomSheet open={!!sumber} onClose={onClose} title={sumber?.judul} subtitle={c ? [PRODUCT_LINES[c.product_line].label, c.insurer_name].filter(Boolean).join(', ') : undefined}>
      {!c ? (galat ? <AgLoadError title={t('Could not load this policy', 'Polis ini belum bisa dimuat')} body={galat} retryLabel={t('Try again', 'Coba lagi')} onRetry={() => void muat()} /> : <AgListSkeleton rows={3} label={t('Loading policy', 'Memuat polis')} />) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <DicatatSurePath lang={lang} />
            {STATUS[c.status] && <AgChip tone={STATUS[c.status]!.tone}>{t(STATUS[c.status]!.en, STATUS[c.status]!.id)}</AgChip>}
          </div>

          {/* Yang paling dicari mitra: komisinya berapa dan sudah di mana. */}
          <section className="rounded-3xl border border-brand-500/20 bg-brand-500/[0.07] p-5 dark:bg-brand-500/10" aria-label={t('Your earnings', 'Komisi dan koin Anda')}>
            {c.commission_amount != null && (
              <div className="mb-4 flex items-end justify-between gap-4">
                <div><p className="text-xs font-semibold" style={redup}>{t('Commission', 'Komisi')}</p><p className="ag-num mt-1 text-2xl font-bold tabular-nums text-ds-ink">{formatIDR(c.commission_amount)}</p></div>
                <div className="text-right"><p className="text-xs font-semibold" style={redup}>{t('Coins', 'Koin')}</p><p className="ag-num mt-1 text-lg font-bold tabular-nums text-ds-ink">{Number(c.coin_reward ?? 0).toLocaleString('id-ID')}</p></div>
              </div>
            )}
            <p className="text-sm font-bold text-ds-ink">{kabar!.judul}</p>
            {kabar!.isi && <p className="mt-1 text-[13px] leading-5" style={redup}>{kabar!.isi}</p>}
          </section>

          {c.total_premium > 0 && c.order && (
            <section className={bagianCls} style={{ background: 'var(--ag-surface2)' }} aria-label={t('Premium', 'Premi')}>
              <div className="flex items-baseline justify-between gap-3"><p className="text-xs font-bold" style={redup}>{t('Premium', 'Premi')}</p><p className="ag-num text-sm font-bold tabular-nums">{formatIDR(c.total_premium)}</p></div>
              <div className="mt-3 h-2 overflow-hidden rounded-full bg-black/10 dark:bg-white/10" role="progressbar" aria-label={t('Premium paid', 'Premi yang sudah masuk')} aria-valuemin={0} aria-valuemax={100} aria-valuenow={persen}><i className="block h-full rounded-full bg-brand-500" style={{ width: `${persen}%` }} /></div>
              {c.payments.filter((p) => p.status !== 'VOID').map((p) => (
                <div key={p.id} className="mt-3 flex items-start justify-between gap-3 text-[13px]">
                  <span className="min-w-0"><b className="block font-semibold text-ds-ink">{tgl(p.paid_at)}</b><span style={redup}>{p.payee === 'INSURER' ? t('Paid to the insurer', 'Dibayar langsung ke asuransi') : t('Paid to SurePath', 'Dibayar ke SurePath')}</span></span>
                  <span className="shrink-0 text-right"><b className="ag-num block font-semibold tabular-nums text-ds-ink">{formatIDR(p.amount)}</b><span style={redup}>{p.status === 'PAID' ? t('Confirmed', 'Diterima') : p.status === 'PENDING' ? t('Being confirmed', 'Sedang dipastikan') : t('Not received', 'Belum masuk')}</span></span>
                </div>
              ))}
            </section>
          )}

          <dl className="space-y-0">
            {([[t('Policy number', 'Nomor polis'), c.policy_number], [PRODUCT_LINES[c.product_line].objek, c.object_name], [t('Sum insured', 'Nilai pertanggungan'), c.sum_insured ? formatIDR(c.sum_insured) : null],
              [t('Policy period', 'Periode polis'), c.start_date ? (c.end_date ? `${tgl(c.start_date)} s/d ${tgl(c.end_date)}` : t(`From ${tgl(c.start_date)}`, `Mulai ${tgl(c.start_date)}`)) : null], [t('Order number', 'Nomor order'), c.order?.order_number]] as Array<[string, string | null | undefined]>)
              .filter(([, v]) => !!v).map(([k, v]) => <div key={k} className="flex justify-between gap-4 border-b border-black/5 py-3 dark:border-white/10"><dt className="text-[13px]" style={redup}>{k}</dt><dd className="min-w-0 break-words text-right text-[13px] font-semibold text-ds-ink">{v}</dd></div>)}
          </dl>

          {aksi}
          {polis && !c.order?.policy_document_url && <AgButton variant="glass" icon="document" loading={sibuk} className="w-full" onClick={() => void bukaBerkas(polis.id)}>{t('View policy', 'Lihat polis')}</AgButton>}
          {galat && <p role="alert" className="text-[13px] font-semibold text-rose-700 dark:text-rose-300">{galat}</p>}

          <section aria-label={t('What has happened', 'Yang sudah terjadi')} className={bagianCls} style={{ background: 'var(--ag-surface2)' }}>
            <p className="mb-3 text-xs font-bold" style={redup}>{t('What has happened', 'Yang sudah terjadi')}</p>
            <ol>
              {linimasa.map((e, i) => (
                <li key={e.id} className="relative flex gap-3 pb-4 last:pb-0">
                  {i < linimasa.length - 1 && <span aria-hidden className="absolute bottom-0 left-[5px] top-4 w-0.5 bg-black/10 dark:bg-white/10" />}
                  <span aria-hidden className={`relative mt-1 h-3 w-3 shrink-0 rounded-full ${e.penting ? 'bg-brand-500' : 'bg-black/20 dark:bg-white/25'}`} />
                  <div className="min-w-0"><p className="text-[13px] font-semibold leading-5 text-ds-ink">{e.teks}</p>{e.catatan && <p className="text-[13px] leading-5" style={redup}>{e.catatan}</p>}<p className="mt-0.5 text-2xs tabular-nums" style={redup}>{e.tgl ? tgl(e.tgl) : tgl(e.at, true)}</p></div>
                </li>
              ))}
            </ol>
          </section>
        </div>
      )}
    </AgBottomSheet>
  );
};

/** Polis manual yang dicatat tim SurePath dan masih diperiksa, jadi belum menjadi order. */
export const OfflinePending: React.FC<{ lang: Language; refreshTick?: number }> = ({ lang, refreshTick = 0 }) => {
  const t = pakai(lang);
  const [isi, setIsi] = useState<OfflineCase[]>([]);
  const [buka, setBuka] = useState<OfflineCase | null>(null);
  // Gagal dimuat tidak mengganggu daftar order; server lama belum mengenal menu ini.
  const muat = useCallback(() => { listMyOfflinePolicies().then(setIsi).catch(() => { /* daftar order tetap jalan */ }); }, []);
  useEffect(() => { muat(); }, [muat, refreshTick]);
  const rows = isi.filter((r) => !r.order_id && r.status !== 'CANCELLED');
  if (!rows.length) return null;
  return (
    <section className="mb-4 space-y-3" aria-label={t('Closed outside the app', 'Ditutup di luar aplikasi')}>
      {rows.map((r) => (
        <button key={r.id} type="button" onClick={() => setBuka(r)} className="ag-press flex w-full items-start gap-3 rounded-[20px] border border-slate-100 bg-white p-4 text-left shadow-sm dark:border-white/10 dark:bg-white/5">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-slate-100 dark:bg-white/10"><ModuleIcon id="policy" size={30} /></span>
          <span className="min-w-0 flex-1"><b className="block truncate text-sm">{r.client_name}</b><span className="mb-2 block truncate text-xs font-normal text-ds-ink2">{[PRODUCT_LINES[r.product_line].label, r.policy_number].filter(Boolean).join(' · ')}</span>{STATUS[r.status] && <AgChip tone={STATUS[r.status]!.tone}>{t(STATUS[r.status]!.en, STATUS[r.status]!.id)}</AgChip>}</span>
          <ChevronRight size={14} className="shrink-0 text-slate-400" aria-hidden />
        </button>
      ))}
      <OfflinePolicySheet sumber={buka ? { id: buka.id, judul: buka.client_name } : null} lang={lang} onClose={() => { setBuka(null); muat(); }} refreshTick={refreshTick} />
    </section>
  );
};

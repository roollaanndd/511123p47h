// components/admin/AdminEmailCrmView.tsx — Email CRM (Resend), v2.11.0.
//
// Satu tempat bagi admin inti untuk:
//   1. Ringkasan  — kuota kirim hari ini, tombol jeda darurat, batas harian.
//   2. Template   — semua email otomatis (selamat datang, persetujuan polis,
//                   pembayaran, reset PIN, dll): ubah teks, pilih desain kartu,
//                   pratinjau langsung, email uji, nyalakan/matikan, kembalikan
//                   ke bawaan.
//   3. Kampanye   — pengumuman ke segmen pengguna (dengan konfirmasi + kuota).
//   4. Riwayat    — setiap email yang dikirim/gagal/ditahan.
//
// Seluruh data lewat data-gateway (`admin_email_*`, admin inti saja). Pratinjau
// dirender server dengan renderer yang sama dengan pengiriman asli, lalu
// ditampilkan di iframe ber-sandbox tanpa izin apa pun (tanpa skrip).

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Mail, Send, RefreshCw, Loader2, Lock, RotateCcw, Save, PauseCircle, PlayCircle,
  CheckCircle2, AlertTriangle, Users, Megaphone, History, LayoutTemplate, Gauge,
} from 'lucide-react';
import { callGateway } from '../../services/db';
import { useToast } from '../ui';

type Tab = 'overview' | 'templates' | 'campaign' | 'log';

interface TemplateVar { key: string; label: string; sample: string }
/** Desain kartu dari server (supabase/functions/_shared/emailDesigns.ts). */
interface EmailDesign { key: string; name: string; usedFor: string; image: string }
interface TemplateText {
  subject: string; preheader: string; eyebrow: string; heading: string; intro: string;
  body: string[]; callout: string; ctaLabel: string; note: string;
}
interface TemplateRow {
  key: string; name: string; description: string; audience: string; category: string;
  trigger: string; locked: boolean; vars: TemplateVar[]; hasToken: boolean; hasCta: boolean;
  rows: string[]; defaults: TemplateText; text: TemplateText; customized: boolean; enabled: boolean;
  /** Email tentang satu pengajuan: server menambahkan penandanya di belakang subjek. */
  submission?: boolean;
  /** Pilihan Admin; '' = otomatis. Server lama tidak mengirimnya. */
  design?: string;
}
/** Teks dan desain disimpan bersama. */
type Draft = TemplateText & { design: string };
interface Stats {
  sentToday: number; dailyCap: number; paused: boolean; sent30: number; failed30: number;
  logReady: boolean; planDailyLimit: number; planMonthlyLimit: number;
}
interface Overview { templates: TemplateRow[]; designs?: EmailDesign[]; stats: Stats; limits: Record<string, number>; segments: Record<string, string> }
interface LogRow {
  id: string; template_key: string; to_email: string; subject: string | null;
  status: 'SENT' | 'FAILED' | 'SKIPPED'; error: string | null; campaign: string | null; created_at: string;
}

const TABS: Array<{ id: Tab; label: string; icon: React.ComponentType<{ size?: number }> }> = [
  { id: 'overview', label: 'Ringkasan', icon: Gauge },
  { id: 'templates', label: 'Template', icon: LayoutTemplate },
  { id: 'campaign', label: 'Pengumuman', icon: Megaphone },
  { id: 'log', label: 'Riwayat', icon: History },
];

const FIELD = 'w-full rounded-xl border border-ds-border bg-ds-card px-3 py-2 text-sm text-ds-ink placeholder:text-ds-ink3 focus:outline-none focus:ring-2 focus:ring-ds-green/40';
const BTN = 'inline-flex items-center justify-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition disabled:opacity-50';
const BTN_PRIMARY = `${BTN} bg-ds-green text-white hover:opacity-90`;
const BTN_GHOST = `${BTN} border border-ds-border bg-ds-card2 text-ds-ink hover:opacity-90`;

function fmtTime(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleString('id-ID', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
}

const STATUS_STYLE: Record<LogRow['status'], string> = {
  SENT: 'bg-ds-green-tint text-ds-green',
  FAILED: 'bg-red-500/10 text-ds-red',
  SKIPPED: 'bg-amber-500/10 text-ds-amber',
};
const STATUS_LABEL: Record<LogRow['status'], string> = { SENT: 'Terkirim', FAILED: 'Gagal', SKIPPED: 'Ditahan' };

const AdminEmailCrmView: React.FC = () => {
  const [tab, setTab] = useState<Tab>('overview');
  const [ov, setOv] = useState<Overview | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const load = useCallback(async () => {
    setLoading(true); setLoadError('');
    const res = await callGateway('admin_email_overview');
    if (res.error) setLoadError(res.error); else setOv(res.data as Overview);
    setLoading(false);
  }, []);
  useEffect(() => { void load(); }, [load]);

  return (
    <div className="space-y-5 pb-10">
      <div className="rounded-2xl border border-ds-border bg-ds-card p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3.5">
            <div className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-2xl bg-ds-green-tint">
              <Mail size={20} className="text-ds-green" />
            </div>
            <div>
              <h2 className="text-base font-black text-ds-ink">Email otomatis</h2>
              <p className="mt-1 max-w-2xl text-xs text-ds-ink2">
                Ubah isinya, nyalakan atau matikan, kirim pengumuman, dan lihat riwayatnya.
              </p>
            </div>
          </div>
          <button type="button" onClick={() => void load()} className={BTN_GHOST} disabled={loading}>
            <RefreshCw size={13} className={loading ? 'animate-spin' : ''} /> Muat ulang
          </button>
        </div>
      </div>

      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Bagian email">
        {TABS.map(({ id, label, icon: Icon }) => (
          <button
            key={id} type="button" role="tab" aria-selected={tab === id}
            onClick={() => setTab(id)}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold transition ${
              tab === id ? 'bg-ds-green text-white' : 'border border-ds-border bg-ds-card text-ds-ink2 hover:text-ds-ink'
            }`}
          >
            <Icon size={14} /> {label}
          </button>
        ))}
      </div>

      {loading && !ov && (
        <div className="flex items-center gap-2 rounded-2xl border border-ds-border bg-ds-card p-6 text-sm text-ds-ink2">
          <Loader2 size={16} className="animate-spin" /> Memuat…
        </div>
      )}
      {loadError && (
        <div className="rounded-2xl border border-ds-border bg-ds-card p-5 text-sm text-ds-red" role="alert">
          <AlertTriangle size={15} className="mr-1.5 inline" /> {loadError}
        </div>
      )}

      {ov && tab === 'overview' && <OverviewTab ov={ov} reload={load} />}
      {ov && tab === 'templates' && <TemplatesTab ov={ov} reload={load} />}
      {ov && tab === 'campaign' && <CampaignTab ov={ov} reload={load} />}
      {ov && tab === 'log' && <LogTab ov={ov} />}
    </div>
  );
};

// ── Ringkasan ───────────────────────────────────────────────────────────────

const OverviewTab: React.FC<{ ov: Overview; reload: () => Promise<void> }> = ({ ov, reload }) => {
  const toast = useToast();
  const s = ov.stats;
  const [cap, setCap] = useState(String(s.dailyCap));
  const [busy, setBusy] = useState(false);
  const pct = Math.min(100, Math.round((s.sentToday / Math.max(1, s.planDailyLimit)) * 100));

  const save = async (patch: { paused?: boolean; dailyCap?: number }) => {
    setBusy(true);
    const res = await callGateway('admin_email_set_global', patch);
    setBusy(false);
    if (res.error) { toast.error(res.error); return; }
    toast.success('Pengaturan tersimpan.');
    await reload();
  };

  const active = ov.templates.filter((t) => t.enabled).length;
  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
      <div className="space-y-4 lg:col-span-7">
        <div className="rounded-2xl border border-ds-border bg-ds-card p-5">
          <h3 className="text-sm font-black text-ds-ink">Kuota kirim hari ini</h3>
          <p className="mt-1 text-xs text-ds-ink2">
            Paket kirim email saat ini dibatasi {s.planDailyLimit} email per hari dan {s.planMonthlyLimit.toLocaleString('id-ID')} per bulan. Email yang masuk ke alamat SurePath ikut dihitung.
          </p>
          <div className="mt-4 flex items-end justify-between">
            <div className="text-3xl font-black text-ds-ink">{s.sentToday}<span className="text-base font-bold text-ds-ink3"> / {s.planDailyLimit}</span></div>
            <div className="text-xs text-ds-ink2">Batas aman SurePath: <b className="text-ds-ink">{s.dailyCap}</b></div>
          </div>
          <div className="mt-3 h-2 overflow-hidden rounded-full bg-ds-card2" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
            <div className={`h-full rounded-full ${pct >= 90 ? 'bg-ds-red' : 'bg-ds-green'}`} style={{ width: `${pct}%` }} />
          </div>
          {!s.logReady && (
            <p className="mt-3 rounded-xl bg-amber-500/10 p-3 text-xs text-ds-amber">
              Riwayat email belum aktif di server, jadi kuota dan riwayat belum terhitung. Tim teknis perlu mengaktifkannya dulu.
            </p>
          )}
        </div>

        <div className="grid grid-cols-3 gap-3">
          {[
            { label: 'Template aktif', value: `${active}/${ov.templates.length}` },
            { label: 'Terkirim 30 hari', value: s.sent30.toLocaleString('id-ID') },
            { label: 'Gagal 30 hari', value: s.failed30.toLocaleString('id-ID') },
          ].map((k) => (
            <div key={k.label} className="rounded-2xl border border-ds-border bg-ds-card p-4">
              <div className="text-xl font-black text-ds-ink">{k.value}</div>
              <div className="mt-0.5 text-[11px] text-ds-ink2">{k.label}</div>
            </div>
          ))}
        </div>
      </div>

      <div className="space-y-4 lg:col-span-5">
        <div className="rounded-2xl border border-ds-border bg-ds-card p-5">
          <h3 className="text-sm font-black text-ds-ink">Jeda pengiriman</h3>
          <p className="mt-1 text-xs text-ds-ink2">
            Menghentikan semua email otomatis dan pengumuman. Kode keamanan, seperti reset PIN dan kode masuk asuransi, tetap terkirim.
          </p>
          <button
            type="button" disabled={busy}
            onClick={() => void save({ paused: !s.paused })}
            className={`${s.paused ? BTN_PRIMARY : BTN_GHOST} mt-3`}
          >
            {s.paused ? <><PlayCircle size={14} /> Lanjutkan pengiriman</> : <><PauseCircle size={14} /> Jeda semua email</>}
          </button>
          {s.paused && <p className="mt-2 text-xs font-bold text-ds-amber">Pengiriman sedang dijeda.</p>}
        </div>

        <div className="rounded-2xl border border-ds-border bg-ds-card p-5">
          <h3 className="text-sm font-black text-ds-ink">Batas kirim harian</h3>
          <p className="mt-1 text-xs text-ds-ink2">Email otomatis ditahan bila batas ini tercapai. Sisakan ruang di bawah {s.planDailyLimit} untuk kode keamanan.</p>
          <div className="mt-3 flex gap-2">
            <input
              type="number" min={1} max={3000} value={cap} onChange={(e) => setCap(e.target.value)}
              className={`${FIELD} max-w-[8rem]`} aria-label="Batas kirim harian"
            />
            <button type="button" disabled={busy} className={BTN_PRIMARY} onClick={() => void save({ dailyCap: Number(cap) })}>
              <Save size={13} /> Simpan
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

// ── Pilihan desain ──────────────────────────────────────────────────────────

/** Kartu mana yang dipakai. "Otomatis" mengikuti jenis email atau kata di subjeknya. */
const DesignPicker: React.FC<{
  designs: EmailDesign[]; value: string; autoKey?: string; autoHint: string; onChange: (key: string) => void;
}> = ({ designs, value, autoKey, autoHint, onChange }) => {
  const auto = designs.find((d) => d.key === autoKey);
  const options = [{ key: '', name: 'Otomatis', usedFor: autoHint, image: auto?.image ?? '' }, ...designs];
  const current = options.find((o) => o.key === value) ?? options[0];
  return (
    <fieldset>
      <legend className="mb-1.5 text-[11px] font-bold text-ds-ink2">Desain kartu</legend>
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
        {options.map((o) => (
          <label key={o.key || 'otomatis'} title={o.usedFor}
            className={`relative cursor-pointer overflow-hidden rounded-xl border-2 bg-ds-card transition focus-within:ring-2 focus-within:ring-ds-green/40 ${o.key === value ? 'border-ds-green' : 'border-ds-border hover:border-ds-ink3'}`}>
            <input type="radio" name="desain-email" className="sr-only" checked={o.key === value} onChange={() => onChange(o.key)} />
            {o.image
              ? <img src={o.image} alt="" loading="lazy" width={600} height={340} className="block aspect-[600/340] w-full object-cover" />
              : <span className="flex aspect-[600/340] items-center justify-center bg-ds-card2 text-ds-ink3" aria-hidden="true"><LayoutTemplate size={18} /></span>}
            <span className="block truncate px-2 py-1.5 text-[11px] font-bold text-ds-ink">{o.name}</span>
          </label>
        ))}
      </div>
      <p className="mt-1.5 text-[11px] text-ds-ink3">{current.usedFor}.{!value && auto ? ` Sekarang: ${auto.name}.` : ''}</p>
    </fieldset>
  );
};

// ── Template ────────────────────────────────────────────────────────────────

const draftOf = (t: TemplateRow): Draft => ({ ...t.text, body: [...t.text.body], design: t.design ?? '' });

const TemplatesTab: React.FC<{ ov: Overview; reload: () => Promise<void> }> = ({ ov, reload }) => {
  const toast = useToast();
  const [selKey, setSelKey] = useState(ov.templates[0]?.key ?? '');
  const tpl = useMemo(() => ov.templates.find((t) => t.key === selKey) ?? ov.templates[0], [ov.templates, selKey]);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [preview, setPreview] = useState<{ subject: string; html: string; design?: string } | null>(null);
  const [previewing, setPreviewing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [testTo, setTestTo] = useState('');
  const reqId = useRef(0);

  useEffect(() => { if (tpl) setDraft(draftOf(tpl)); }, [tpl?.key, tpl?.text, tpl?.design]); // eslint-disable-line react-hooks/exhaustive-deps

  // Pratinjau langsung (ditunda 450 ms setelah berhenti mengetik).
  useEffect(() => {
    if (!tpl || !draft) return undefined;
    const id = ++reqId.current;
    setPreviewing(true);
    const t = setTimeout(async () => {
      const res = await callGateway('admin_email_preview', { key: tpl.key, override: draft });
      if (id !== reqId.current) return;
      setPreviewing(false);
      if (!res.error) setPreview(res.data as { subject: string; html: string; design?: string });
    }, 450);
    return () => clearTimeout(t);
  }, [tpl, draft]);

  if (!tpl || !draft) return null;
  const dirty = JSON.stringify(draft) !== JSON.stringify(draftOf(tpl));
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setDraft({ ...draft, [k]: v });

  const save = async () => {
    setBusy(true);
    const res = await callGateway('admin_email_save_template', { key: tpl.key, override: draft });
    setBusy(false);
    if (res.error) { toast.error(res.error); return; }
    toast.success('Tersimpan. Email berikutnya memakai isi baru.');
    await reload();
  };
  const reset = async () => {
    setBusy(true);
    const res = await callGateway('admin_email_reset_template', { key: tpl.key });
    setBusy(false);
    if (res.error) { toast.error(res.error); return; }
    toast.success('Dikembalikan ke isi bawaan.');
    await reload();
  };
  const toggle = async () => {
    setBusy(true);
    const res = await callGateway('admin_email_save_template', { key: tpl.key, override: { enabled: !tpl.enabled } });
    setBusy(false);
    if (res.error) { toast.error(res.error); return; }
    toast.success(tpl.enabled ? 'Email ini dimatikan.' : 'Email ini dinyalakan.');
    await reload();
  };
  const sendTest = async () => {
    setBusy(true);
    const res = await callGateway('admin_email_send_test', { key: tpl.key, to: testTo.trim() || undefined, override: draft });
    setBusy(false);
    if (res.error) { toast.error(res.error); return; }
    toast.success(`Email uji terkirim ke ${(res.data as { to: string }).to}.`);
  };

  const L = ov.limits;
  return (
    <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
      {/* Daftar */}
      <div className="rounded-2xl border border-ds-border bg-ds-card p-2 xl:col-span-3">
        <ul className="max-h-[70vh] space-y-0.5 overflow-y-auto" aria-label="Daftar email">
          {ov.templates.map((t) => (
            <li key={t.key}>
              <button
                type="button" onClick={() => setSelKey(t.key)}
                className={`w-full rounded-xl px-3 py-2.5 text-left transition ${t.key === tpl.key ? 'bg-ds-green-tint' : 'hover:bg-ds-card2'}`}
              >
                <div className="flex items-center gap-1.5">
                  <span className="truncate text-xs font-bold text-ds-ink">{t.name}</span>
                  {t.locked && <Lock size={11} className="flex-shrink-0 text-ds-ink3" aria-label="Terkunci" />}
                </div>
                <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-ds-ink3">
                  <span>{t.audience} · {t.category}</span>
                  {!t.enabled && <span className="rounded bg-amber-500/15 px-1.5 text-ds-amber">Mati</span>}
                  {t.customized && <span className="rounded bg-ds-card2 px-1.5">Diubah</span>}
                </div>
              </button>
            </li>
          ))}
        </ul>
      </div>

      {/* Editor */}
      <div className="space-y-4 xl:col-span-5">
        <div className="rounded-2xl border border-ds-border bg-ds-card p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="text-sm font-black text-ds-ink">{tpl.name}</h3>
              <p className="mt-1 text-xs text-ds-ink2">{tpl.description}</p>
              <p className="mt-1 text-[11px] text-ds-ink3">Dikirim: {tpl.trigger}</p>
            </div>
            {tpl.locked ? (
              <span className="inline-flex flex-shrink-0 items-center gap-1 rounded-full bg-ds-card2 px-2.5 py-1 text-[11px] font-bold text-ds-ink2">
                <Lock size={11} /> Selalu aktif
              </span>
            ) : (
              <button
                type="button" role="switch" aria-checked={tpl.enabled} aria-label="Nyalakan email ini" disabled={busy}
                onClick={() => void toggle()}
                className="mj-saklar"
              />
            )}
          </div>
        </div>

        <div className="space-y-3 rounded-2xl border border-ds-border bg-ds-card p-5">
          {ov.designs?.length ? (
            <DesignPicker designs={ov.designs} value={draft.design} autoKey={draft.design ? undefined : preview?.design}
              autoHint="Mengikuti jenis emailnya" onChange={(k) => set('design', k)} />
          ) : null}
          <div>
            <Field label="Subjek" max={L.subject} value={draft.subject} onChange={(v) => set('subject', v)} />
            {tpl.submission && <p className="mt-1 text-[11px] text-ds-ink3">Nama tertanggung, plat, dan nomor order ditambahkan otomatis di belakang subjek.</p>}
          </div>
          <Field label="Pratinjau di kotak masuk" max={L.preheader} value={draft.preheader} onChange={(v) => set('preheader', v)} />
          <Field label="Label kecil di atas judul" max={L.eyebrow} value={draft.eyebrow} onChange={(v) => set('eyebrow', v)} />
          <Field label="Judul" max={L.heading} value={draft.heading} onChange={(v) => set('heading', v)} />
          <Field label="Kalimat pembuka" max={L.intro} value={draft.intro} onChange={(v) => set('intro', v)} multiline />
          {draft.body.map((p, i) => (
            <div key={i} className="flex gap-2">
              <div className="flex-1">
                <Field label={`Paragraf ${i + 1}`} max={L.body} value={p} multiline
                  onChange={(v) => set('body', draft.body.map((x, j) => (j === i ? v : x)))} />
              </div>
              <button type="button" className="mt-6 self-start text-[11px] font-bold text-ds-red"
                onClick={() => set('body', draft.body.filter((_, j) => j !== i))}>Hapus</button>
            </div>
          ))}
          {draft.body.length < 6 && (
            <button type="button" className={BTN_GHOST} onClick={() => set('body', [...draft.body, ''])}>+ Tambah paragraf</button>
          )}
          <Field label="Kotak sorotan (opsional)" max={L.callout} value={draft.callout} onChange={(v) => set('callout', v)} multiline />
          {tpl.hasCta && <Field label="Teks tombol (kosongkan untuk tanpa tombol)" max={L.ctaLabel} value={draft.ctaLabel} onChange={(v) => set('ctaLabel', v)} />}
          <Field label="Catatan kecil di bawah (opsional)" max={L.note} value={draft.note} onChange={(v) => set('note', v)} multiline />

          <div className="rounded-xl bg-ds-card2 p-3 text-[11px] text-ds-ink2">
            <div className="mb-1 font-bold text-ds-ink">Isian otomatis yang bisa dipakai</div>
            <div className="flex flex-wrap gap-1.5">
              {tpl.vars.map((v) => (
                <span key={v.key} title={`${v.label} · contoh: ${v.sample}`} className="rounded bg-ds-card px-1.5 py-0.5 font-mono">{`{{${v.key}}}`}</span>
              ))}
            </div>
            <div className="mt-1.5">Tulis <span className="font-mono">**tebal**</span> untuk menebalkan. Kode, tabel data, dan tautan tombol diatur sistem.</div>
          </div>

          <div className="flex flex-wrap gap-2 pt-1">
            <button type="button" disabled={busy || !dirty} className={BTN_PRIMARY} onClick={() => void save()}>
              {busy ? <Loader2 size={13} className="animate-spin" /> : <Save size={13} />} Simpan
            </button>
            <button type="button" disabled={busy || (!tpl.customized && !dirty)} className={BTN_GHOST}
              onClick={() => (dirty && !tpl.customized ? setDraft(draftOf(tpl)) : void reset())}>
              <RotateCcw size={13} /> Kembalikan bawaan
            </button>
          </div>
        </div>
      </div>

      {/* Pratinjau */}
      <div className="space-y-4 xl:col-span-4">
        <div className="rounded-2xl border border-ds-border bg-ds-card p-4">
          <div className="mb-2 flex items-center justify-between">
            <h3 className="text-sm font-black text-ds-ink">Pratinjau</h3>
            {previewing && <Loader2 size={13} className="animate-spin text-ds-ink3" />}
          </div>
          <div className="mb-2 truncate rounded-lg bg-ds-card2 px-3 py-2 text-xs text-ds-ink">
            <span className="text-ds-ink3">Subjek: </span>{preview?.subject ?? '…'}
          </div>
          <iframe
            title="Pratinjau email" sandbox="" srcDoc={preview?.html ?? ''}
            className="h-[560px] w-full rounded-xl border border-ds-border bg-white"
          />
          <p className="mt-2 text-[11px] text-ds-ink3">Memakai data contoh, dan mengikuti yang sedang Anda ketik.</p>
        </div>

        <div className="rounded-2xl border border-ds-border bg-ds-card p-4">
          <h3 className="text-sm font-black text-ds-ink">Kirim email uji</h3>
          <p className="mt-1 text-xs text-ds-ink2">Mengirim draf ini ke alamat di bawah (kosong = email Anda). Subjek diberi awalan [Uji] dan dihitung ke kuota harian.</p>
          <div className="mt-2 flex gap-2">
            <input type="email" value={testTo} onChange={(e) => setTestTo(e.target.value)} placeholder="email@contoh.com" className={FIELD} aria-label="Alamat email uji" />
            <button type="button" disabled={busy} className={BTN_PRIMARY} onClick={() => void sendTest()}><Send size={13} /> Kirim</button>
          </div>
        </div>
      </div>
    </div>
  );
};

const Field: React.FC<{ label: string; value: string; max: number; onChange: (v: string) => void; multiline?: boolean }> = ({ label, value, max, onChange, multiline }) => (
  <label className="block">
    <span className="mb-1 flex items-center justify-between text-[11px] font-bold text-ds-ink2">
      {label}<span className="font-normal text-ds-ink3">{value.length}/{max}</span>
    </span>
    {multiline
      ? <textarea className={FIELD} rows={3} maxLength={max} value={value} onChange={(e) => onChange(e.target.value)} />
      : <input className={FIELD} maxLength={max} value={value} onChange={(e) => onChange(e.target.value)} />}
  </label>
);

// ── Kampanye ────────────────────────────────────────────────────────────────

const CampaignTab: React.FC<{ ov: Overview; reload: () => Promise<void> }> = ({ ov, reload }) => {
  const toast = useToast();
  const [aud, setAud] = useState<{ counts: Record<string, number>; labels: Record<string, string>; remainingToday: number; dailyCap: number } | null>(null);
  const [segment, setSegment] = useState('AGENTS_VERIFIED');
  const [name, setName] = useState('');
  const [f, setF] = useState({ subject: '', heading: '', intro: '', body: '', ctaLabel: '', ctaUrl: '', note: '', design: '' });
  const [phase, setPhase] = useState<'edit' | 'confirm' | 'sending' | 'done'>('edit');
  const [progress, setProgress] = useState({ sent: 0, failed: 0, total: 0 });
  const [err, setErr] = useState('');

  useEffect(() => {
    void callGateway('admin_email_audiences').then((r) => { if (!r.error) setAud(r.data); });
  }, []);

  const count = aud?.counts[segment] ?? 0;
  const valid = name.trim() && f.subject.trim() && f.heading.trim() && f.intro.trim();
  const payload = () => ({
    segment, name: name.trim(), subject: f.subject, heading: f.heading, intro: f.intro,
    body: f.body.split(/\n{2,}/).map((x) => x.trim()).filter(Boolean),
    ctaLabel: f.ctaLabel, ctaUrl: f.ctaUrl.trim(), note: f.note, design: f.design,
  });

  const check = async () => {
    setErr('');
    const res = await callGateway('admin_email_send_campaign', { ...payload(), dryRun: true });
    if (res.error) { setErr(res.error); return; }
    setPhase('confirm');
  };
  const send = async () => {
    setPhase('sending'); setErr('');
    let offset = 0; let sent = 0; let failed = 0; let total = count;
    // Dikirim per batch kecil; setiap panggilan aman diulang (Idempotency-Key Resend).
    for (let guard = 0; guard < 200; guard++) {
      const res = await callGateway('admin_email_send_campaign', { ...payload(), confirm: true, offset });
      if (res.error) { setErr(res.error); break; }
      const d = res.data as { sent: number; failed: number; total: number; nextOffset: number | null; done: boolean };
      sent += d.sent; failed += d.failed; total = d.total;
      setProgress({ sent, failed, total });
      if (d.nextOffset == null) break;
      offset = d.nextOffset;
    }
    setPhase('done');
    toast.success(`Pengumuman selesai: ${sent} terkirim, ${failed} gagal.`);
    await reload();
  };

  if (phase === 'sending' || phase === 'done') {
    return (
      <div className="rounded-2xl border border-ds-border bg-ds-card p-6">
        <h3 className="text-sm font-black text-ds-ink">{phase === 'sending' ? 'Mengirim pengumuman…' : 'Pengumuman selesai'}</h3>
        <p className="mt-2 text-sm text-ds-ink2">
          {progress.sent} terkirim · {progress.failed} gagal · dari {progress.total || count} penerima
        </p>
        {err && <p className="mt-2 text-sm text-ds-red" role="alert">{err}</p>}
        {phase === 'sending' && <p className="mt-3 flex items-center gap-2 text-xs text-ds-ink3"><Loader2 size={14} className="animate-spin" /> Jangan tutup halaman ini sampai selesai.</p>}
        {phase === 'done' && <button type="button" className={`${BTN_GHOST} mt-4`} onClick={() => { setPhase('edit'); setProgress({ sent: 0, failed: 0, total: 0 }); }}>Tulis pengumuman baru</button>}
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
      <div className="space-y-3 rounded-2xl border border-ds-border bg-ds-card p-5 xl:col-span-7">
        <h3 className="text-sm font-black text-ds-ink">Tulis pengumuman</h3>
        <Field label="Nama pengumuman (untuk riwayat)" max={80} value={name} onChange={setName} />
        {ov.designs?.length ? (
          <DesignPicker designs={ov.designs} value={f.design} autoHint="Mengikuti kata di subjeknya" onChange={(k) => setF({ ...f, design: k })} />
        ) : null}
        <Field label="Subjek" max={ov.limits.subject} value={f.subject} onChange={(v) => setF({ ...f, subject: v })} />
        <Field label="Judul" max={ov.limits.heading} value={f.heading} onChange={(v) => setF({ ...f, heading: v })} />
        <Field label="Kalimat pembuka" max={ov.limits.intro} value={f.intro} onChange={(v) => setF({ ...f, intro: v })} multiline />
        <Field label="Isi (pisahkan paragraf dengan baris kosong)" max={ov.limits.body * 3} value={f.body} onChange={(v) => setF({ ...f, body: v })} multiline />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Teks tombol (opsional)" max={ov.limits.ctaLabel} value={f.ctaLabel} onChange={(v) => setF({ ...f, ctaLabel: v })} />
          <Field label="Tautan tombol (https, myinsurepath.com)" max={300} value={f.ctaUrl} onChange={(v) => setF({ ...f, ctaUrl: v })} />
        </div>
        <Field label="Catatan kecil (opsional)" max={ov.limits.note} value={f.note} onChange={(v) => setF({ ...f, note: v })} multiline />
        <p className="text-[11px] text-ds-ink3">Gunakan <span className="font-mono">{'{{nama}}'}</span> untuk nama depan penerima.</p>
      </div>

      <div className="space-y-4 xl:col-span-5">
        <div className="rounded-2xl border border-ds-border bg-ds-card p-5">
          <h3 className="flex items-center gap-2 text-sm font-black text-ds-ink"><Users size={15} /> Penerima</h3>
          <select className={`${FIELD} mt-3`} value={segment} onChange={(e) => setSegment(e.target.value)} aria-label="Kelompok penerima">
            {Object.entries(ov.segments).map(([k, label]) => (
              <option key={k} value={k}>{label} ({aud?.counts[k] ?? '…'})</option>
            ))}
          </select>
          <p className="mt-3 text-xs text-ds-ink2">
            Sisa kuota hari ini: <b className="text-ds-ink">{aud?.remainingToday ?? '…'}</b> dari batas {aud?.dailyCap ?? ov.stats.dailyCap}.
            {aud && count > aud.remainingToday && <span className="ml-1 font-bold text-ds-red">Penerimanya melebihi kuota. Pilih kelompok yang lebih kecil.</span>}
          </p>
          <p className="mt-2 text-[11px] text-ds-ink3">
            Pengumuman ini hanya sampai ke pemilik akun SurePath, dan isinya kabar layanan. Jangan mengirim promosi ke semua nasabah.
          </p>
        </div>

        {err && <p className="rounded-xl bg-red-500/10 p-3 text-xs text-ds-red" role="alert">{err}</p>}

        {phase === 'confirm' ? (
          <div className="rounded-2xl border border-ds-green bg-ds-green-tint p-5">
            <p className="flex items-start gap-2 text-sm font-bold text-ds-ink"><CheckCircle2 size={16} className="mt-0.5 text-ds-green" />
              Kirim “{f.subject}” ke {count} penerima ({ov.segments[segment]})? Tindakan ini tidak dapat dibatalkan.</p>
            <div className="mt-3 flex gap-2">
              <button type="button" className={BTN_PRIMARY} onClick={() => void send()}><Send size={13} /> Ya, kirim sekarang</button>
              <button type="button" className={BTN_GHOST} onClick={() => setPhase('edit')}>Batal</button>
            </div>
          </div>
        ) : (
          <button type="button" disabled={!valid || count === 0} className={`${BTN_PRIMARY} w-full`} onClick={() => void check()}>
            <Megaphone size={14} /> Periksa lalu kirim
          </button>
        )}
        <p className="text-[11px] text-ds-ink3">Kirim email uji dari bagian Template dulu untuk melihat hasil akhirnya.</p>
      </div>
    </div>
  );
};

// ── Riwayat ─────────────────────────────────────────────────────────────────

const LogTab: React.FC<{ ov: Overview }> = ({ ov }) => {
  const [rows, setRows] = useState<LogRow[]>([]);
  const [status, setStatus] = useState('');
  const [tplKey, setTplKey] = useState('');
  const [loading, setLoading] = useState(true);
  const [ready, setReady] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true); setError('');
    const res = await callGateway('admin_email_log', { status: status || undefined, template_key: tplKey || undefined, limit: 100 });
    if (res.error) setError(res.error);
    else { setRows((res.data?.rows ?? []) as LogRow[]); setReady(res.data?.logReady !== false); }
    setLoading(false);
  }, [status, tplKey]);
  useEffect(() => { void load(); }, [load]);

  const nameOf = (k: string) => ov.templates.find((t) => t.key === k)?.name ?? k;
  return (
    <div className="rounded-2xl border border-ds-border bg-ds-card p-5">
      <div className="mb-4 flex flex-wrap gap-2">
        <select className={`${FIELD} max-w-[11rem]`} value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Saring status">
          <option value="">Semua status</option><option value="SENT">Terkirim</option><option value="FAILED">Gagal</option><option value="SKIPPED">Ditahan</option>
        </select>
        <select className={`${FIELD} max-w-[16rem]`} value={tplKey} onChange={(e) => setTplKey(e.target.value)} aria-label="Saring template">
          <option value="">Semua template</option>
          {ov.templates.map((t) => <option key={t.key} value={t.key}>{t.name}</option>)}
        </select>
        <button type="button" className={BTN_GHOST} onClick={() => void load()}><RefreshCw size={13} className={loading ? 'animate-spin' : ''} /> Muat ulang</button>
      </div>
      {error && <p className="text-sm text-ds-red" role="alert">{error}</p>}
      {!ready && <p className="rounded-xl bg-amber-500/10 p-3 text-xs text-ds-amber">Riwayat email belum aktif di server. Tim teknis perlu mengaktifkannya dulu.</p>}
      {ready && !loading && rows.length === 0 && <p className="py-8 text-center text-sm text-ds-ink3">Belum ada email tercatat.</p>}
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="text-ds-ink3"><tr><th className="py-2 pr-3 font-bold">Waktu</th><th className="pr-3 font-bold">Template</th><th className="pr-3 font-bold">Penerima</th><th className="pr-3 font-bold">Subjek</th><th className="font-bold">Status</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="border-t border-ds-border align-top">
                <td className="whitespace-nowrap py-2 pr-3 text-ds-ink2">{fmtTime(r.created_at)}</td>
                <td className="pr-3 text-ds-ink">{nameOf(r.template_key)}{r.campaign && <div className="text-[11px] text-ds-ink3">{r.campaign}</div>}</td>
                <td className="pr-3 text-ds-ink2">{r.to_email}</td>
                <td className="max-w-[18rem] truncate pr-3 text-ds-ink2" title={r.subject ?? ''}>{r.subject}</td>
                <td>
                  <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${STATUS_STYLE[r.status]}`}>{STATUS_LABEL[r.status]}</span>
                  {r.error && <div className="mt-0.5 max-w-[14rem] text-[11px] text-ds-ink3">{r.error}</div>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default AdminEmailCrmView;

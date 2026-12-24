// InsurerClaims.tsx — menu Klaim di portal Insurer (v2.43.0).
//
// Sebelumnya hanya daftar polis aktif karena insurer belum punya API klaim.
// Kini klaim nasabah atas polis asuransi ini tampil lengkap: kronologi, foto,
// nilai estimasi, kode agen (tanpa data agen lain), dan keputusan asuransi
// (tinjau atau minta dokumen, setujui dengan nilai, tolak dengan alasan).
// Pembayaran klaim tetap diproses tim keuangan SurePath.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  ArrowLeft, Calendar, Camera, Check, CheckCircle2, ClipboardList, FileSearch, ImageOff, Loader2, MapPin,
  Search, ShieldCheck, X, XCircle,
} from 'lucide-react';
import { Language } from '../../types';
import { useToast, useHaptic, OverlayPortal } from '../ui';
import { GlassSkeletonList } from '../shared/glass';
import { AgentEmpty } from '../agent/AgentArt';
import InsurerHero from './InsurerHero';
import AgentCodeChip from './AgentCodeChip';
import {
  CLAIM_REASON_TEMPLATES, OPEN_CLAIM_STATUSES, claimStatusMeta, decideInsurerClaim, filterInsurerClaims, fmtRupiah,
  getInsurerClaimPhotos, listInsurerClaims, parseRupiahInput,
  type ClaimFilter, type ClaimTone, type InsurerClaim, type InsurerClaimAction,
} from '../../services/insurerClaims';

interface Props {
  authToken: string;
  lang: Language;
  refreshTick: number;
}

const TONE: Record<ClaimTone, string> = {
  new: 'bg-sky-50 text-sky-800 ring-sky-600/20 dark:bg-sky-950/40 dark:text-sky-300',
  review: 'bg-amber-50 text-amber-800 ring-amber-600/20 dark:bg-amber-950/40 dark:text-amber-300',
  ok: 'bg-emerald-50 text-emerald-800 ring-emerald-600/20 dark:bg-emerald-950/40 dark:text-emerald-300',
  bad: 'bg-rose-50 text-rose-800 ring-rose-600/20 dark:bg-rose-950/40 dark:text-rose-300',
  paid: 'bg-violet-50 text-violet-800 ring-violet-600/20 dark:bg-violet-950/40 dark:text-violet-300',
};

const fmtDate = (iso: string | null | undefined) => {
  if (!iso) return '-';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
};

const StatusPill: React.FC<{ status: string }> = ({ status }) => {
  const m = claimStatusMeta(status);
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-2xs font-bold ring-1 ring-inset whitespace-nowrap ${TONE[m.tone]}`}>
      {m.label}
    </span>
  );
};

const FILTERS: Array<{ id: ClaimFilter; label: string }> = [
  { id: 'open', label: 'Perlu keputusan' },
  { id: 'done', label: 'Selesai' },
  { id: 'all', label: 'Semua' },
];

const InsurerClaims: React.FC<Props> = ({ authToken, refreshTick }) => {
  const toast = useToast();
  const reduce = useReducedMotion();
  const [claims, setClaims] = useState<InsurerClaim[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [filter, setFilter] = useState<ClaimFilter>('open');
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setLoadError(null);
    try {
      setClaims(await listInsurerClaims(authToken));
    } catch (e: any) {
      setLoadError(e?.message ?? 'Gagal memuat klaim.');
    } finally {
      if (!silent) setLoading(false);
    }
  }, [authToken]);

  useEffect(() => {
    void load();
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void load(true);
    }, 60_000);
    return () => window.clearInterval(timer);
  }, [load, refreshTick]);

  const counts = useMemo(() => {
    const open = claims.filter((c) => OPEN_CLAIM_STATUSES.includes(c.status)).length;
    return { open, done: claims.length - open, all: claims.length } as Record<ClaimFilter, number>;
  }, [claims]);

  const kpi = useMemo(() => ({
    fresh: claims.filter((c) => c.status === 'SUBMITTED').length,
    review: claims.filter((c) => c.status === 'UNDER_REVIEW').length,
    approvedTotal: claims
      .filter((c) => c.status === 'APPROVED' || c.status === 'PAID')
      .reduce((s, c) => s + (c.amount_approved ?? 0), 0),
  }), [claims]);

  const visible = useMemo(() => filterInsurerClaims(claims, filter, query), [claims, filter, query]);
  const selected = claims.find((c) => c.id === selectedId) ?? null;

  const onDecided = (id: string, patch: Partial<InsurerClaim>) => {
    setClaims((prev) => prev.map((c) => (c.id === id ? { ...c, ...patch } : c)));
  };

  if (loading && claims.length === 0) {
    return (
      <div className="px-5 pt-5">
        <GlassSkeletonList rows={4} label="Memuat daftar klaim…" />
      </div>
    );
  }

  return (
    <div className="px-5 pt-5 space-y-4 pb-4">
      <InsurerHero
        eyebrow="Manajemen Klaim"
        title="Klaim Polis"
        description="Klaim nasabah atas polis Anda. Tinjau kronologi dan foto, lalu setujui atau tolak."
      />

      <div className="grid grid-cols-3 gap-2">
        {[
          { label: 'Baru', value: String(kpi.fresh), tone: 'text-sky-700 dark:text-sky-300' },
          { label: 'Ditinjau', value: String(kpi.review), tone: 'text-amber-700 dark:text-amber-300' },
          { label: 'Nilai disetujui', value: kpi.approvedTotal > 0 ? fmtRupiah(kpi.approvedTotal) : '-', tone: 'text-emerald-700 dark:text-emerald-300' },
        ].map((k) => (
          <div key={k.label} className="rounded-2xl border border-ds-border bg-ds-card p-3 shadow-ds-sm min-w-0">
            <p className="text-2xs font-bold uppercase tracking-wider text-ds-ink3 truncate">{k.label}</p>
            <p className={`mt-1 text-base font-black tabular-nums truncate ${k.tone}`}>{k.value}</p>
          </div>
        ))}
      </div>

      <div role="tablist" aria-label="Saring klaim" className="flex gap-1 rounded-2xl bg-ds-card2 p-1">
        {FILTERS.map((f) => {
          const active = filter === f.id;
          return (
            <button
              key={f.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setFilter(f.id)}
              className={`relative flex-1 rounded-xl px-2 py-2 text-xs font-bold transition-colors ${active ? 'text-ds-ink' : 'text-ds-ink3 hover:text-ds-ink2'}`}
            >
              {active && (
                <motion.span
                  layoutId="insurer-claims-filter"
                  transition={reduce ? { duration: 0 } : { type: 'spring', stiffness: 500, damping: 38 }}
                  className="absolute inset-0 rounded-xl bg-ds-card shadow-ds-sm"
                />
              )}
              <span className="relative">{f.label} <span className="tabular-nums text-ds-ink3">{counts[f.id]}</span></span>
            </button>
          );
        })}
      </div>

      <div className="relative">
        <Search size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-ds-ink3 pointer-events-none" />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Cari no. klaim, polis, nasabah, kode agen…"
          aria-label="Cari klaim"
          className="w-full pl-9 pr-9 py-2.5 rounded-2xl bg-ds-card border border-ds-border text-sm text-ds-ink placeholder-ds-ink3 outline-none focus:border-ds-admin-forest transition-colors"
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery('')}
            aria-label="Hapus pencarian"
            className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-full text-ds-ink3 hover:text-ds-ink hover:bg-ds-card2 transition-colors"
          >
            <X size={14} />
          </button>
        )}
      </div>

      {loadError ? (
        <div className="rounded-2xl border border-rose-200 dark:border-rose-500/30 bg-rose-50/80 dark:bg-rose-500/10 p-4">
          <p className="text-sm font-bold text-rose-900 dark:text-rose-200">Klaim belum bisa dimuat</p>
          <p className="text-xs text-rose-800 dark:text-rose-300 mt-1">{loadError}</p>
          <button type="button" onClick={() => void load()} className="mt-3 rounded-xl bg-rose-600 px-3 py-1.5 text-xs font-bold text-white">
            Coba lagi
          </button>
        </div>
      ) : visible.length === 0 ? (
        <AgentEmpty
          title={claims.length === 0 ? 'Belum ada klaim' : filter === 'open' && !query ? 'Tidak ada klaim yang menunggu' : 'Tidak ada klaim yang cocok'}
          desc={claims.length === 0
            ? 'Klaim yang diajukan nasabah atas polis Anda akan muncul di sini.'
            : 'Ubah saringan atau kata pencarian untuk melihat klaim lain.'}
        />
      ) : (
        <ul className="space-y-3">
          <AnimatePresence initial={false}>
            {visible.map((c, i) => (
              <motion.li
                key={c.id}
                layout={!reduce}
                initial={reduce ? false : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={reduce ? { opacity: 0 } : { opacity: 0, y: -6 }}
                transition={{ duration: 0.18, delay: reduce ? 0 : Math.min(i, 6) * 0.03 }}
              >
                <button
                  type="button"
                  onClick={() => setSelectedId(c.id)}
                  className="w-full text-left p-4 rounded-[1.5rem] border border-ds-border bg-ds-card shadow-ds-sm hover:border-ds-green/40 hover:shadow-ds-md active:scale-[0.99] transition-all"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs font-mono text-ds-ink3">{c.claim_number ?? c.id.slice(0, 8)}</p>
                      <p className="text-sm font-bold text-ds-ink mt-0.5 truncate">{c.client_name ?? 'Nasabah'}</p>
                      <p className="text-xs text-ds-ink2 mt-0.5 truncate">
                        {c.policy?.product_name ?? c.product_type ?? c.claim_type ?? 'Klaim'}
                        {c.policy?.policy_number ? ` · ${c.policy.policy_number}` : ''}
                      </p>
                    </div>
                    <div className="flex flex-col items-end gap-1.5 shrink-0">
                      <StatusPill status={c.status} />
                      <AgentCodeChip order={c} />
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-x-3 mt-3 pt-3 border-t border-ds-border text-xs">
                    <div className="min-w-0">
                      <p className="text-2xs font-bold uppercase tracking-wider text-ds-ink3">Kejadian</p>
                      <p className="text-ds-ink2 mt-0.5 truncate">{fmtDate(c.incident_date)}</p>
                    </div>
                    <div className="min-w-0">
                      <p className="text-2xs font-bold uppercase tracking-wider text-ds-ink3">{c.amount_approved ? 'Disetujui' : 'Estimasi'}</p>
                      <p className="text-ds-ink2 mt-0.5 tabular-nums truncate">{fmtRupiah(c.amount_approved ?? c.amount_estimated)}</p>
                    </div>
                    <div className="min-w-0">
                      <p className="text-2xs font-bold uppercase tracking-wider text-ds-ink3">Foto</p>
                      <p className="text-ds-ink2 mt-0.5 tabular-nums">{c.photo_count}</p>
                    </div>
                  </div>
                </button>
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
      )}

      <AnimatePresence>
        {selected && (
          <ClaimSheet
            key={selected.id}
            claim={selected}
            authToken={authToken}
            onClose={() => setSelectedId(null)}
            onDecided={(patch) => onDecided(selected.id, patch)}
            toastSuccess={(m) => toast.success(m)}
          />
        )}
      </AnimatePresence>
    </div>
  );
};

// ── Lembar detail dan keputusan ─────────────────────────────────────────────

const ACTION_COPY: Record<InsurerClaimAction, { title: string; button: string; icon: React.ReactNode }> = {
  REVIEW: { title: 'Tinjau atau minta dokumen', button: 'Simpan', icon: <FileSearch size={16} /> },
  APPROVE: { title: 'Setujui klaim', button: 'Setujui klaim', icon: <CheckCircle2 size={16} /> },
  REJECT: { title: 'Tolak klaim', button: 'Tolak klaim', icon: <XCircle size={16} /> },
};

const ClaimSheet: React.FC<{
  claim: InsurerClaim;
  authToken: string;
  onClose: () => void;
  onDecided: (patch: Partial<InsurerClaim>) => void;
  toastSuccess: (m: string) => void;
}> = ({ claim, authToken, onClose, onDecided, toastSuccess }) => {
  const reduce = useReducedMotion();
  const haptic = useHaptic();
  const [mode, setMode] = useState<InsurerClaimAction | null>(null);
  const [notes, setNotes] = useState('');
  const [amount, setAmount] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [photos, setPhotos] = useState<Array<{ index: number; signed_url: string | null }> | null>(null);
  const [photoError, setPhotoError] = useState(false);
  const [lightbox, setLightbox] = useState<string | null>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const open = OPEN_CLAIM_STATUSES.includes(claim.status);

  useEffect(() => { closeRef.current?.focus(); }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (lightbox) setLightbox(null);
      else if (mode) setMode(null);
      else onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [lightbox, mode, onClose]);

  useEffect(() => {
    if (claim.photo_count === 0) { setPhotos([]); return; }
    let alive = true;
    getInsurerClaimPhotos(authToken, claim.id)
      .then((p) => { if (alive) setPhotos(p); })
      .catch(() => { if (alive) { setPhotos([]); setPhotoError(true); } });
    return () => { alive = false; };
  }, [authToken, claim.id, claim.photo_count]);

  const startMode = (m: InsurerClaimAction) => {
    setMode(m);
    setError(null);
    setNotes('');
    setAmount(m === 'APPROVE' && claim.amount_estimated ? Math.round(claim.amount_estimated).toLocaleString('id-ID') : '');
  };

  const parsedAmount = parseRupiahInput(amount);
  const canSubmit = !busy && (
    mode === 'APPROVE' ? parsedAmount !== null
      : mode === 'REJECT' ? notes.trim().length >= 10
        : mode === 'REVIEW' ? (claim.status === 'SUBMITTED' || notes.trim().length > 0)
          : false
  );

  const submit = async () => {
    if (!mode || !canSubmit) return;
    setBusy(true);
    setError(null);
    try {
      const r = await decideInsurerClaim(authToken, claim.id, mode, { notes, amount_approved: mode === 'APPROVE' ? parsedAmount : null });
      haptic.success();
      onDecided({
        status: r.status,
        amount_approved: r.amount_approved ?? claim.amount_approved,
        adjuster_notes: r.adjuster_notes ?? claim.adjuster_notes,
        updated_at: new Date().toISOString(),
      });
      toastSuccess(mode === 'APPROVE' ? 'Klaim disetujui. Nasabah dan SurePath sudah diberi tahu.'
        : mode === 'REJECT' ? 'Klaim ditolak. Nasabah sudah diberi tahu.'
          : notes.trim() ? 'Permintaan dokumen terkirim ke nasabah.' : 'Klaim masuk peninjauan.');
      setMode(null);
    } catch (e: any) {
      haptic.error();
      setError(e?.message ?? 'Keputusan belum tersimpan.');
    } finally {
      setBusy(false);
    }
  };

  const tpl = mode === 'REJECT' ? CLAIM_REASON_TEMPLATES.REJECT : mode === 'REVIEW' ? CLAIM_REASON_TEMPLATES.REVIEW : [];
  const sumInsured = claim.policy?.sum_insured ?? null;
  const overSum = mode === 'APPROVE' && parsedAmount !== null && sumInsured !== null && parsedAmount > sumInsured;

  return (
    <OverlayPortal>
    <motion.div
      className="fixed inset-0 z-50 flex items-end sm:items-center sm:justify-center"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: reduce ? 0 : 0.18 }}
    >
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} aria-hidden="true" />
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-labelledby="insurer-claim-title"
        className="relative w-full sm:max-w-lg bg-white dark:bg-ds-card rounded-t-3xl sm:rounded-3xl shadow-2xl max-h-[92dvh] overflow-y-auto"
        initial={reduce ? { opacity: 0 } : { y: '100%' }}
        animate={reduce ? { opacity: 1 } : { y: 0 }}
        exit={reduce ? { opacity: 0 } : { y: '100%' }}
        transition={reduce ? { duration: 0 } : { type: 'spring', stiffness: 420, damping: 40 }}
      >
        <div className="sticky top-0 z-10 bg-white dark:bg-ds-card pt-3 pb-2">
          <div className="w-12 h-1 bg-neutral-300 dark:bg-neutral-600 rounded-full mx-auto mb-3 sm:hidden" />
          <div className="flex items-center justify-between gap-2 px-5">
            <div className="flex items-center gap-2 min-w-0">
              {mode && (
                <button
                  type="button"
                  onClick={() => setMode(null)}
                  aria-label="Kembali ke detail"
                  className="w-8 h-8 rounded-full bg-neutral-50 dark:bg-ds-card2 text-neutral-500 dark:text-neutral-400 flex items-center justify-center shrink-0"
                >
                  <ArrowLeft size={16} />
                </button>
              )}
              <h3 id="insurer-claim-title" className="text-lg font-bold truncate text-neutral-900 dark:text-white">
                {mode ? ACTION_COPY[mode].title : 'Detail klaim'}
              </h3>
            </div>
            <button
              ref={closeRef}
              type="button"
              aria-label="Tutup"
              onClick={onClose}
              className="w-8 h-8 rounded-full bg-neutral-50 dark:bg-ds-card2 text-neutral-500 dark:text-neutral-400 flex items-center justify-center shrink-0"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        <div className="px-5 pb-8 space-y-4">
          <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-ds-card2 p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-mono text-neutral-500 dark:text-neutral-400">{claim.claim_number ?? claim.id.slice(0, 8)}</p>
                <p className="text-base font-bold text-neutral-900 dark:text-white mt-0.5 truncate">{claim.client_name ?? 'Nasabah'}</p>
                <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">Diajukan {fmtDate(claim.created_at)}</p>
              </div>
              <div className="flex flex-col items-end gap-1.5 shrink-0">
                <StatusPill status={claim.status} />
                <AgentCodeChip order={claim} />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3 mt-3 pt-3 border-t border-black/5 dark:border-white/10 text-xs">
              <div>
                <p className="text-2xs font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">Estimasi kerugian</p>
                <p className="font-bold tabular-nums text-neutral-900 dark:text-white mt-0.5">{fmtRupiah(claim.amount_estimated)}</p>
              </div>
              <div>
                <p className="text-2xs font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">Nilai disetujui</p>
                <p className="font-bold tabular-nums text-neutral-900 dark:text-white mt-0.5">{fmtRupiah(claim.amount_approved)}</p>
              </div>
            </div>
          </div>

          {mode ? (
            <div className="space-y-3">
              {mode === 'APPROVE' && (
                <label className="block">
                  <span className="text-xs font-bold text-neutral-700 dark:text-neutral-300">Nilai klaim yang disetujui</span>
                  <div className="mt-1 flex items-center rounded-2xl border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-ds-card2 focus-within:border-emerald-600">
                    <span className="pl-3 text-sm font-bold text-neutral-500">Rp</span>
                    <input
                      inputMode="numeric"
                      autoFocus
                      value={amount}
                      onChange={(e) => {
                        const n = parseRupiahInput(e.target.value);
                        setAmount(n === null ? '' : n.toLocaleString('id-ID'));
                      }}
                      aria-label="Nilai klaim yang disetujui"
                      className="w-full bg-transparent px-2 py-2.5 text-sm font-bold tabular-nums text-neutral-900 dark:text-white outline-none"
                    />
                  </div>
                  <span className="mt-1 block text-2xs text-neutral-500 dark:text-neutral-400">
                    Estimasi nasabah {fmtRupiah(claim.amount_estimated)}{sumInsured !== null ? ` · Nilai pertanggungan ${fmtRupiah(sumInsured)}` : ''}
                  </span>
                  {overSum && (
                    <span className="mt-1 block text-2xs font-semibold text-amber-700 dark:text-amber-300">
                      Nilai ini melebihi nilai pertanggungan polis. Pastikan sudah sesuai.
                    </span>
                  )}
                </label>
              )}

              {tpl.length > 0 && (
                <div>
                  <p className="text-xs font-bold text-neutral-700 dark:text-neutral-300">{mode === 'REJECT' ? 'Alasan cepat' : 'Permintaan cepat'}</p>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {tpl.map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => setNotes((n) => (n.trim() ? `${n.trim()} ${t}` : t))}
                        className="rounded-full border border-neutral-200 dark:border-neutral-700 px-2.5 py-1 text-2xs font-semibold text-left text-neutral-700 dark:text-neutral-300 hover:border-emerald-600"
                      >
                        {t}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <label className="block">
                <span className="text-xs font-bold text-neutral-700 dark:text-neutral-300">
                  {mode === 'REJECT' ? 'Alasan penolakan (wajib)' : mode === 'REVIEW' ? 'Dokumen yang diminta (opsional)' : 'Catatan untuk nasabah (opsional)'}
                </span>
                <textarea
                  value={notes}
                  onChange={(e) => setNotes(e.target.value.slice(0, 2000))}
                  rows={3}
                  className="mt-1 w-full rounded-2xl border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-ds-card2 px-3 py-2.5 text-sm text-neutral-900 dark:text-white outline-none focus:border-emerald-600"
                />
                <span className="mt-1 block text-2xs text-neutral-500 dark:text-neutral-400">
                  Catatan ini terkirim ke nasabah dan Mitra pengaju lewat notifikasi.
                </span>
              </label>

              {error && <p role="alert" className="text-xs font-semibold text-rose-700 dark:text-rose-300">{error}</p>}

              <button
                type="button"
                disabled={!canSubmit}
                onClick={() => void submit()}
                className={`w-full rounded-2xl px-4 py-3 text-sm font-bold text-white flex items-center justify-center gap-2 transition-opacity disabled:opacity-40 ${mode === 'REJECT' ? 'bg-rose-600' : mode === 'APPROVE' ? 'bg-emerald-700' : 'bg-neutral-900 dark:bg-white dark:text-neutral-900'}`}
              >
                {busy ? <Loader2 size={16} className="animate-spin" /> : ACTION_COPY[mode].icon}
                {ACTION_COPY[mode].button}
              </button>
              {mode === 'APPROVE' && (
                <p className="text-2xs text-center text-neutral-500 dark:text-neutral-400">
                  Pembayaran klaim diproses tim keuangan SurePath setelah disetujui.
                </p>
              )}
            </div>
          ) : (
            <>
              {claim.policy && (
                <Section icon={<ShieldCheck size={14} />} title="Polis">
                  <Row label="No. polis" value={claim.policy.policy_number ?? '-'} mono />
                  {claim.policy.order_number && <Row label="No. order" value={claim.policy.order_number} mono />}
                  {claim.policy.product_name && <Row label="Produk" value={claim.policy.product_name} />}
                  {claim.policy.coverage_type && <Row label="Jaminan" value={claim.policy.coverage_type} />}
                  {claim.policy.sum_insured != null && <Row label="Nilai pertanggungan" value={fmtRupiah(claim.policy.sum_insured)} />}
                  {(claim.policy.start_date || claim.policy.end_date) && (
                    <Row label="Masa berlaku" value={`${fmtDate(claim.policy.start_date)} s.d. ${fmtDate(claim.policy.end_date)}`} />
                  )}
                </Section>
              )}

              <Section icon={<ClipboardList size={14} />} title="Kejadian">
                <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-neutral-600 dark:text-neutral-300">
                  <span className="inline-flex items-center gap-1"><Calendar size={12} /> {fmtDate(claim.incident_date)}</span>
                  {claim.location && <span className="inline-flex items-center gap-1"><MapPin size={12} /> {claim.location}</span>}
                </div>
                <p className="mt-2 text-sm leading-relaxed text-neutral-800 dark:text-neutral-200 whitespace-pre-line">
                  {claim.chronology ?? 'Nasabah belum menulis kronologi.'}
                </p>
              </Section>

              <Section icon={<Camera size={14} />} title={`Foto (${claim.photo_count})`}>
                {claim.photo_count === 0 ? (
                  <p className="text-xs text-neutral-500 dark:text-neutral-400">Tidak ada foto. Anda bisa memintanya lewat Tinjau.</p>
                ) : photos === null ? (
                  <div className="grid grid-cols-3 gap-2">
                    {Array.from({ length: Math.min(claim.photo_count, 6) }).map((_, i) => (
                      <div key={i} className="aspect-square rounded-xl bg-neutral-200/70 dark:bg-neutral-800 animate-pulse" />
                    ))}
                  </div>
                ) : (
                  <>
                    <div className="grid grid-cols-3 gap-2">
                      {photos.map((p) => (
                        p.signed_url ? (
                          <button
                            key={p.index}
                            type="button"
                            onClick={() => setLightbox(p.signed_url)}
                            aria-label={`Perbesar foto ${p.index}`}
                            className="aspect-square overflow-hidden rounded-xl bg-neutral-100 dark:bg-neutral-800"
                          >
                            <img src={p.signed_url} alt={`Foto klaim ${p.index}`} loading="lazy" className="h-full w-full object-cover" />
                          </button>
                        ) : (
                          <div key={p.index} className="aspect-square rounded-xl bg-neutral-100 dark:bg-neutral-800 flex flex-col items-center justify-center text-neutral-400 text-2xs gap-1">
                            <ImageOff size={16} /> Tidak tersedia
                          </div>
                        )
                      ))}
                    </div>
                    {photoError && <p className="mt-2 text-2xs text-rose-700 dark:text-rose-300">Foto belum bisa dimuat. Tutup lalu buka lagi klaim ini.</p>}
                  </>
                )}
              </Section>

              {claim.adjuster_notes && (
                <Section icon={<FileSearch size={14} />} title="Catatan terakhir">
                  <p className="text-sm text-neutral-800 dark:text-neutral-200 whitespace-pre-line">{claim.adjuster_notes}</p>
                </Section>
              )}

              {open ? (
                <div className="grid grid-cols-3 gap-2 pt-1">
                  <button type="button" onClick={() => startMode('REVIEW')} className="rounded-2xl border border-neutral-200 dark:border-neutral-700 px-2 py-3 text-xs font-bold text-neutral-800 dark:text-neutral-200 flex flex-col items-center gap-1">
                    <FileSearch size={16} /> {claim.status === 'SUBMITTED' ? 'Tinjau' : 'Minta dokumen'}
                  </button>
                  <button type="button" onClick={() => startMode('REJECT')} className="rounded-2xl border border-rose-200 dark:border-rose-500/30 px-2 py-3 text-xs font-bold text-rose-700 dark:text-rose-300 flex flex-col items-center gap-1">
                    <XCircle size={16} /> Tolak
                  </button>
                  <button type="button" onClick={() => startMode('APPROVE')} className="rounded-2xl bg-emerald-700 px-2 py-3 text-xs font-bold text-white flex flex-col items-center gap-1">
                    <Check size={16} /> Setujui
                  </button>
                </div>
              ) : (
                <p className="rounded-2xl bg-neutral-50 dark:bg-ds-card2 p-3 text-xs text-neutral-600 dark:text-neutral-300">
                  {claim.status === 'APPROVED'
                    ? 'Klaim sudah disetujui. Tim keuangan SurePath memproses pembayarannya.'
                    : claim.status === 'PAID'
                      ? 'Klaim sudah dibayarkan oleh SurePath.'
                      : 'Klaim sudah ditolak. Hubungi admin SurePath bila keputusan perlu diubah.'}
                </p>
              )}
            </>
          )}
        </div>
      </motion.div>

      {lightbox && (
        <div className="fixed inset-0 z-[60] bg-black/95 flex items-center justify-center p-4" onClick={() => setLightbox(null)} role="dialog" aria-label="Foto klaim">
          <img src={lightbox} alt="Foto klaim diperbesar" className="max-h-full max-w-full object-contain rounded-xl" />
          <button type="button" aria-label="Tutup foto" onClick={() => setLightbox(null)} className="absolute top-4 right-4 w-10 h-10 rounded-full bg-white/10 text-white flex items-center justify-center">
            <X size={18} />
          </button>
        </div>
      )}
    </motion.div>
    </OverlayPortal>
  );
};

const Section: React.FC<{ icon: React.ReactNode; title: string; children: React.ReactNode }> = ({ icon, title, children }) => (
  <section className="rounded-2xl border border-neutral-200 dark:border-neutral-800 p-4">
    <h4 className="flex items-center gap-1.5 text-2xs font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400 mb-2">
      {icon} {title}
    </h4>
    {children}
  </section>
);

const Row: React.FC<{ label: string; value: string; mono?: boolean }> = ({ label, value, mono }) => (
  <div className="flex items-start justify-between gap-3 py-0.5 text-xs">
    <span className="text-neutral-500 dark:text-neutral-400">{label}</span>
    <span className={`text-right text-neutral-900 dark:text-white font-semibold ${mono ? 'font-mono' : ''}`}>{value}</span>
  </div>
);

export default InsurerClaims;

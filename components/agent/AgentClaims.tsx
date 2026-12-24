// Lapor Klaim — Apps Mitra (/agapps).
//
// Mitra melaporkan klaim atas nama nasabah lalu memantaunya sampai dibayar.
// Alur pengajuan dibuat bertahap supaya tidak ada data yang tertinggal:
//   1. Pilih polis   → hanya polis yang sudah TERBIT (sp_policy_orders ISSUED)
//   2. Kejadian      → jenis, tanggal (di dalam masa polis), lokasi, kronologi
//   3. Foto bukti    → khusus kendaraan; foto diperiksa forensik oleh AI
//                      (analyze-claim-photos) sebelum klaim dikirim
//   4. Tinjau & kirim
// Aturan dan teks ada di lib/agentClaimFlow.ts (diuji di services/__tests__).

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CLAIM_STATUS_META } from '../../lib/statusMeta';
import { Language } from '../../types';
import { supabase } from '../../services/db';
import { getAgentClaims, submitClaim, analyzeClaimPhotos, type ClaimPhotoAnalysisResult } from '../../services/claims';
import { getAgentOrders } from '../../services/orders';
import { uploadClaimPhoto } from '../../services/storage';
import type { SpClaim, SpPolicyOrder } from '../../services/dbTypes';
import { formatIDR } from '../car-wizard/WizardUI';
import { AgentArtKeyframes, AgentHero, AgentEmpty } from './AgentArt';
import { AgArt } from './ui/art';
import AgIcon, { type AgIconName } from './ui/AgIcon';
import { AgBottomSheet, AgButton, AgChip, AgSearchInput, AgSegmentedTabs, AgSkeleton, type AgTabOption } from './ui/kit';
import ClaimTimeline from '../shared/ClaimTimeline';
import { SecureDocImage } from '../shared/SecureDoc';
import {
  AI_DISCLAIMER, CLAIM_TYPES, MAX_CHRONOLOGY, MAX_CLAIM_PHOTOS, MAX_CLAIM_PHOTO_BYTES, MIN_CHRONOLOGY,
  VEHICLE_CLAIM_PHOTO_GUIDE, VERDICT_COPY, authenticityScore, claimableOrders, composeChronology,
  formatDateId, formatRupiahInput, matchesOrderQuery, needsPhotos, nextStepCopy, parseRupiah, plateOf,
  productGroupOf, timeAgoId, todayLocalIso, validateIncident,
  type ClaimProductGroup, type IncidentErrors, type IncidentInput,
} from '../../lib/agentClaimFlow';

interface Props {
  agentId: string;
  lang: Language;
}

type StatusFilter = SpClaim['status'] | 'ALL';

// Nada chip per status. Peta warna bersama (lib/statusMeta) memakai biru untuk
// "Ditinjau", yang tidak dipakai di Apps Mitra (AGENT_APP_STANDARD).
const STATUS_TONE: Record<SpClaim['status'], 'green' | 'spark' | 'mute' | 'danger'> = {
  SUBMITTED: 'spark',
  UNDER_REVIEW: 'mute',
  APPROVED: 'green',
  PAID: 'green',
  REJECTED: 'danger',
  CLOSED: 'mute',
};

const statusLabel = (s: SpClaim['status']) => CLAIM_STATUS_META[s]?.label ?? s;

const GROUP_ICON: Record<ClaimProductGroup, AgIconName> = {
  VEHICLE: 'car', TRAVEL: 'travel', PA: 'health', MPAR: 'gadget', LIFE: 'health', OTHER: 'policy',
};

function iconForClaim(c: SpClaim): AgIconName {
  const p = String(c.product_type ?? c.claim_type ?? '').toUpperCase();
  if (p.includes('MOTOR')) return 'motor';
  if (p.includes('TRAVEL')) return 'travel';
  if (p.includes('MPAR') || p.includes('GADGET')) return 'gadget';
  if (p === 'PA' || p.includes('LIFE')) return 'health';
  if (p.includes('CAR') || p.includes('MOBIL') || p.includes('COMPREHENSIVE') || p.includes('TLO')) return 'car';
  return 'claims';
}

const claimTypeLabel = (code?: string) => {
  if (!code) return null;
  for (const list of Object.values(CLAIM_TYPES)) {
    const hit = list.find(o => o.code === code.toUpperCase());
    if (hit) return hit.label;
  }
  return null;
};

const FIELD = 'w-full rounded-[12px] border px-4 py-3 text-[16px] font-medium outline-none transition focus:ring-2 focus:ring-[color:var(--ag-brand-500)]';
const fieldStyle: React.CSSProperties = { background: 'var(--spc-glass-strong)', borderColor: 'var(--spc-border)', color: 'var(--spc-text)' };
const CARD = 'rounded-[16px] border';
const cardStyle: React.CSSProperties = { background: 'var(--spc-glass-strong)', borderColor: 'var(--spc-border)' };
const errorBox: React.CSSProperties = { background: 'var(--spc-danger-tint)', color: 'var(--ag-danger)' };

const Label: React.FC<{ htmlFor?: string; children: React.ReactNode; optional?: boolean }> = ({ htmlFor, children, optional }) => (
  <label htmlFor={htmlFor} className="mb-1.5 block text-[13px] font-bold" style={{ color: 'var(--spc-text)' }}>
    {children}
    {optional && <span className="ml-1 font-medium" style={{ color: 'var(--spc-text-3)' }}>(opsional)</span>}
  </label>
);

const FieldError: React.FC<{ id: string; msg?: string }> = ({ id, msg }) =>
  msg ? <p id={id} role="alert" className="mt-1.5 text-[12px] font-semibold" style={{ color: 'var(--ag-danger)' }}>{msg}</p> : null;

// ── Penanda langkah ─────────────────────────────────────────────────────────

const Stepper: React.FC<{ steps: string[]; current: number }> = ({ steps, current }) => (
  <ol className="mb-5 flex items-center gap-1.5" aria-label="Langkah pengajuan klaim">
    {steps.map((label, i) => {
      const reached = i <= current;
      const active = i === current;
      return (
        <li key={label} className="flex min-w-0 flex-1 flex-col gap-1.5" aria-current={active ? 'step' : undefined}>
          <span className="h-1.5 rounded-full" style={{ background: reached ? 'var(--ag-brand-700)' : 'var(--spc-surface-2)' }} />
          <span className="truncate text-[11px] font-bold" style={{ color: active ? 'var(--spc-text)' : 'var(--spc-text-3)' }}>
            {i + 1}. {label}
          </span>
        </li>
      );
    })}
  </ol>
);

// ── Ringkasan polis ────────────────────────────────────────────────────────

const PolicySummary: React.FC<{ order: SpPolicyOrder; compact?: boolean }> = ({ order, compact }) => {
  const group = productGroupOf(order);
  const plate = plateOf(order);
  return (
    <div className={`${CARD} flex items-start gap-3 p-3.5`} style={cardStyle}>
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px]" style={{ background: 'var(--ag-brand-100)', color: 'var(--ag-brand-700)' }}>
        <AgIcon name={GROUP_ICON[group]} size={20} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[15px] font-bold" style={{ color: 'var(--spc-text)' }}>{order.client_name || 'Nasabah'}</span>
        <span className="ag-caption block truncate">{order.product_name}{plate ? ` · ${plate}` : ''}</span>
        {!compact && (
          <span className="ag-caption mt-1 block">
            Polis {order.policy_number} · berlaku {formatDateId(order.start_date)} s.d. {formatDateId(order.end_date)}
          </span>
        )}
      </span>
    </div>
  );
};

// ── Kartu hasil analisa AI ─────────────────────────────────────────────────

type Aggregate = NonNullable<ClaimPhotoAnalysisResult['aggregate']>;
type PhotoReports = NonNullable<ClaimPhotoAnalysisResult['photoReports']>;

const AnalysisCard: React.FC<{ aggregate: Aggregate; reports: PhotoReports; authScore: number | null }> = ({ aggregate, reports, authScore }) => {
  const copy = VERDICT_COPY[aggregate.fraudVerdict] ?? VERDICT_COPY.REVIEW_REQUIRED;
  return (
    <section className={`${CARD} space-y-3 p-4`} style={cardStyle} aria-label="Hasil pemeriksaan foto">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <AgChip tone={copy.tone} icon={copy.tone === 'green' ? 'check' : 'warning'}>{copy.label}</AgChip>
          <p className="ag-caption mt-2">{copy.body}</p>
        </div>
        <div className="shrink-0 text-right">
          <p className="ag-num text-[28px] font-bold leading-none" style={{ color: 'var(--spc-text)' }}>{authScore ?? '-'}</p>
          <p className="text-[11px] font-semibold" style={{ color: 'var(--spc-text-3)' }}>skor keaslian /100</p>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <div className="rounded-[12px] p-3" style={{ background: 'var(--spc-surface-2)' }}>
          <p className="text-[11px] font-semibold" style={{ color: 'var(--spc-text-3)' }}>Tingkat kerusakan</p>
          <p className="text-[14px] font-bold" style={{ color: 'var(--spc-text)' }}>{aggregate.severity}</p>
        </div>
        <div className="rounded-[12px] p-3" style={{ background: 'var(--spc-surface-2)' }}>
          <p className="text-[11px] font-semibold" style={{ color: 'var(--spc-text-3)' }}>Perkiraan AI</p>
          <p className="ag-num text-[14px] font-bold" style={{ color: 'var(--spc-text)' }}>{formatIDR(aggregate.totalEstimasi)}</p>
        </div>
      </div>
      {aggregate.flagSummary.length > 0 && (
        <ul className="space-y-1">
          {aggregate.flagSummary.slice(0, 5).map(f => (
            <li key={f} className="flex gap-2 text-[12px] font-medium" style={{ color: 'var(--spc-text-2)' }}>
              <AgIcon name="warning" size={14} /> <span>{f}</span>
            </li>
          ))}
        </ul>
      )}
      {reports.length > 0 && (
        <p className="ag-caption">{reports.filter(r => r.verdict === 'CLEAN').length} dari {reports.length} foto lolos pemeriksaan per foto.</p>
      )}
      <p className="text-[11px] font-medium leading-snug" style={{ color: 'var(--spc-text-3)' }}>{AI_DISCLAIMER}</p>
    </section>
  );
};

// ── Sheet pengajuan klaim ──────────────────────────────────────────────────

type Step = 'policy' | 'incident' | 'photos' | 'review';

interface SubmitSheetProps {
  open: boolean;
  agentId: string;
  onClose: () => void;
  onSubmitted: (claim: SpClaim) => void;
}

const EMPTY_INCIDENT: IncidentInput = { claimType: '', date: '', location: '', chronology: '', estimate: '' };
const STEP_LABEL: Record<Step, string> = { policy: 'Polis', incident: 'Kejadian', photos: 'Foto', review: 'Kirim' };

const SubmitClaimSheet: React.FC<SubmitSheetProps> = ({ open, agentId, onClose, onSubmitted }) => {
  const today = todayLocalIso();
  const [step, setStep] = useState<Step>('policy');
  const [orders, setOrders] = useState<SpPolicyOrder[] | null>(null);
  const [ordersError, setOrdersError] = useState(false);
  const [policyQuery, setPolicyQuery] = useState('');
  const [order, setOrder] = useState<SpPolicyOrder | null>(null);

  const [incident, setIncident] = useState<IncidentInput>({ ...EMPTY_INCIDENT, date: today });
  const [time, setTime] = useState('');
  const [errors, setErrors] = useState<IncidentErrors>({});

  const [photoUrls, setPhotoUrls] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [analysis, setAnalysis] = useState<ClaimPhotoAnalysisResult | null>(null);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const group: ClaimProductGroup = order ? productGroupOf(order) : 'OTHER';
  const withPhotos = needsPhotos(group);
  const steps: Step[] = withPhotos ? ['policy', 'incident', 'photos', 'review'] : ['policy', 'incident', 'review'];

  const loadOrders = useCallback(async () => {
    setOrders(null);
    setOrdersError(false);
    try {
      setOrders(claimableOrders(await getAgentOrders(agentId)));
    } catch {
      setOrdersError(true);
      setOrders([]);
    }
  }, [agentId]);

  // Mulai dari awal setiap kali sheet dibuka.
  useEffect(() => {
    if (!open) return;
    setStep('policy');
    setOrder(null);
    setPolicyQuery('');
    setIncident({ ...EMPTY_INCIDENT, date: todayLocalIso() });
    setTime('');
    setErrors({});
    setPhotoUrls([]);
    setAnalysis(null);
    setPhotoError(null);
    setSubmitError(null);
    void loadOrders();
  }, [open, loadOrders]);

  const visibleOrders = useMemo(() => (orders ?? []).filter(o => matchesOrderQuery(o, policyQuery)), [orders, policyQuery]);

  const setField = <K extends keyof IncidentInput>(key: K, value: IncidentInput[K]) => {
    setIncident(prev => ({ ...prev, [key]: value }));
    if (errors[key]) setErrors(prev => ({ ...prev, [key]: undefined }));
  };

  const goIncidentNext = () => {
    const found = validateIncident(incident, order, today);
    setErrors(found);
    if (Object.values(found).some(Boolean)) return;
    setStep(withPhotos ? 'photos' : 'review');
  };

  const handlePickPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) { setPhotoError('File harus berupa foto.'); return; }
    if (file.size > MAX_CLAIM_PHOTO_BYTES) { setPhotoError('Foto terlalu besar, maksimal 12 MB.'); return; }
    if (photoUrls.length >= MAX_CLAIM_PHOTOS) return;
    setPhotoError(null);
    setUploading(true);
    try {
      // Folder pertama wajib id akun yang sedang masuk: analyze-claim-photos
      // menolak foto di folder milik akun lain.
      const { data } = await supabase.auth.getUser();
      const uid = data.user?.id;
      if (!uid) { setPhotoError('Sesi berakhir. Silakan masuk kembali.'); return; }
      const url = await uploadClaimPhoto(file, uid, photoUrls.length);
      if (!url) { setPhotoError('Foto gagal diunggah. Coba lagi.'); return; }
      setPhotoUrls(prev => [...prev, url]);
      setAnalysis(null); // foto berubah, hasil analisa lama tidak berlaku
    } finally {
      setUploading(false);
    }
  };

  const removePhoto = (i: number) => {
    setPhotoUrls(prev => prev.filter((_, idx) => idx !== i));
    setAnalysis(null);
  };

  const runAnalysis = async () => {
    if (photoUrls.length === 0) return;
    setAnalyzing(true);
    setPhotoError(null);
    const res = await analyzeClaimPhotos(photoUrls);
    setAnalyzing(false);
    if (!res.success || !res.aggregate || !res.analysisId) {
      setAnalysis(null);
      setPhotoError(res.error || 'Pemeriksaan foto gagal. Coba lagi sebentar lagi.');
      return;
    }
    setAnalysis(res);
  };

  const submit = async () => {
    if (!order) return;
    setSubmitting(true);
    setSubmitError(null);
    const result = await submitClaim({
      agent_id: agentId,
      policy_id: order.id,
      policy_number: order.policy_number ?? '',
      client_name: order.client_name,
      product_type: order.vehicle_type ?? order.coverage_type ?? order.product_code,
      claim_type: incident.claimType,
      date: incident.date,
      incident_date: incident.date,
      location: incident.location.trim(),
      chronology: composeChronology(incident.chronology, time),
      amount_estimated: parseRupiah(incident.estimate) ?? undefined,
      status: 'SUBMITTED',
      ...(withPhotos && analysis?.analysisId ? { analysis_id: analysis.analysisId, photos: photoUrls } : {}),
    });
    setSubmitting(false);
    if (!result) {
      setSubmitError('Klaim belum terkirim. Periksa koneksi lalu coba lagi.');
      return;
    }
    onSubmitted(result);
  };

  const stepIndex = steps.indexOf(step);
  const back = () => setStep(steps[Math.max(0, stepIndex - 1)]);
  const agg = analysis?.aggregate;
  const authScore = authenticityScore(agg?.fraudScore);

  return (
    <AgBottomSheet open={open} onClose={onClose} title="Lapor klaim baru" subtitle="Diisi atas nama nasabah" maxHeightClass="max-h-[92dvh]">
      <Stepper steps={steps.map(s => STEP_LABEL[s])} current={stepIndex} />

      {/* 1 ── Pilih polis */}
      {step === 'policy' && (
        <div className="space-y-3">
          <p className="ag-body">Pilih polis nasabah yang mengalami kejadian. Hanya polis yang sudah terbit yang bisa diklaim.</p>
          <AgSearchInput value={policyQuery} onChange={setPolicyQuery} placeholder="Cari nama, nomor polis, atau pelat" />
          {orders === null ? (
            <div className="space-y-2.5" aria-busy="true">
              {[0, 1, 2].map(i => <AgSkeleton key={i} className="h-[76px] w-full rounded-[16px]" />)}
            </div>
          ) : ordersError ? (
            <div className={`${CARD} p-4`} style={cardStyle}>
              <p className="text-[14px] font-bold" style={{ color: 'var(--spc-text)' }}>Daftar polis belum bisa dimuat</p>
              <p className="ag-caption mt-1">Periksa koneksi internet, lalu coba lagi.</p>
              <AgButton variant="quiet" size="sm" className="mt-3" onClick={() => void loadOrders()}>Coba lagi</AgButton>
            </div>
          ) : visibleOrders.length === 0 ? (
            <AgentEmpty
              art={<AgArt name="hero-claims" width={120} className="ag-empty-art" />}
              title={policyQuery ? 'Polis tidak ditemukan' : 'Belum ada polis yang terbit'}
              desc={policyQuery
                ? 'Coba kata kunci lain, misalnya nomor polis atau pelat kendaraan.'
                : 'Klaim bisa dilaporkan setelah polis nasabah terbit. Pesanan yang masih diproses belum bisa diklaim.'}
            />
          ) : (
            <ul className="space-y-2.5">
              {visibleOrders.map(o => (
                <li key={o.id}>
                  <button
                    type="button"
                    className="ag-press w-full text-left"
                    onClick={() => { setOrder(o); setIncident(prev => ({ ...prev, claimType: '' })); setStep('incident'); }}
                  >
                    <PolicySummary order={o} />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* 2 ── Kejadian */}
      {step === 'incident' && order && (
        <div className="space-y-4">
          <PolicySummary order={order} />

          <fieldset>
            <legend className="mb-1.5 block text-[13px] font-bold" style={{ color: 'var(--spc-text)' }}>Jenis kejadian</legend>
            <div className="flex flex-wrap gap-2" role="radiogroup" aria-describedby={errors.claimType ? 'err-type' : undefined}>
              {CLAIM_TYPES[group].map(opt => {
                const on = incident.claimType === opt.code;
                return (
                  <button
                    key={opt.code}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    onClick={() => setField('claimType', opt.code)}
                    className="ag-press rounded-full border px-3.5 py-2 text-[13px] font-bold"
                    style={on
                      ? { background: 'var(--ag-brand-700)', borderColor: 'var(--ag-brand-700)', color: '#FFFFFF' }
                      : { background: 'var(--spc-glass-strong)', borderColor: 'var(--spc-border)', color: 'var(--spc-text)' }}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
            <FieldError id="err-type" msg={errors.claimType} />
          </fieldset>

          <div>
            <div className="grid grid-cols-[1fr_7.5rem] gap-3">
              <div>
                <Label htmlFor="claim-date">Tanggal kejadian</Label>
                <input
                  id="claim-date" type="date" className={FIELD} style={fieldStyle}
                  max={today}
                  min={order.start_date ? String(order.start_date).slice(0, 10) : undefined}
                  value={incident.date}
                  onChange={e => setField('date', e.target.value)}
                  aria-invalid={!!errors.date} aria-describedby={errors.date ? 'err-date' : undefined}
                />
              </div>
              <div>
                <Label htmlFor="claim-time" optional>Jam</Label>
                <input id="claim-time" type="time" className={FIELD} style={fieldStyle} value={time} onChange={e => setTime(e.target.value)} />
              </div>
            </div>
            <FieldError id="err-date" msg={errors.date} />
          </div>

          <div>
            <Label htmlFor="claim-location">Lokasi kejadian</Label>
            <input
              id="claim-location" type="text" className={FIELD} style={fieldStyle} maxLength={200}
              placeholder="Contoh: Jl. Sudirman depan Plaza Senayan, Jakarta"
              value={incident.location}
              onChange={e => setField('location', e.target.value)}
              aria-invalid={!!errors.location} aria-describedby={errors.location ? 'err-loc' : undefined}
            />
            <FieldError id="err-loc" msg={errors.location} />
          </div>

          <div>
            <Label htmlFor="claim-chrono">Kronologi</Label>
            <textarea
              id="claim-chrono" rows={5} className={`${FIELD} resize-none`} style={fieldStyle} maxLength={MAX_CHRONOLOGY}
              placeholder="Ceritakan apa yang terjadi, siapa yang terlibat, dan kondisi setelahnya."
              value={incident.chronology}
              onChange={e => setField('chronology', e.target.value)}
              aria-invalid={!!errors.chronology}
              aria-describedby={errors.chronology ? 'err-chrono chrono-count' : 'chrono-count'}
            />
            <div className="mt-1 flex items-start justify-between gap-3">
              <FieldError id="err-chrono" msg={errors.chronology} />
              <span
                id="chrono-count"
                className="ag-num ml-auto text-[11px] font-semibold"
                style={{ color: incident.chronology.trim().length < MIN_CHRONOLOGY ? 'var(--spc-text-3)' : 'var(--ag-brand-700)' }}
              >
                {incident.chronology.trim().length < MIN_CHRONOLOGY
                  ? `Minimal ${MIN_CHRONOLOGY} karakter (${incident.chronology.trim().length})`
                  : `${incident.chronology.trim().length}/${MAX_CHRONOLOGY}`}
              </span>
            </div>
          </div>

          <div>
            <Label htmlFor="claim-est" optional>Perkiraan kerugian</Label>
            <div className="relative">
              <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-[16px] font-bold" style={{ color: 'var(--spc-text-3)' }}>Rp</span>
              <input
                id="claim-est" inputMode="numeric" className={`${FIELD} ag-num pl-11`} style={fieldStyle}
                placeholder="0"
                value={incident.estimate}
                onChange={e => setField('estimate', formatRupiahInput(e.target.value))}
                aria-invalid={!!errors.estimate} aria-describedby={errors.estimate ? 'err-est' : undefined}
              />
            </div>
            <FieldError id="err-est" msg={errors.estimate} />
          </div>

          <div className="flex gap-2.5 pt-1">
            <AgButton variant="quiet" onClick={back}>Kembali</AgButton>
            <AgButton variant="primary" className="flex-1" iconRight="chevron" onClick={goIncidentNext}>Lanjut</AgButton>
          </div>
        </div>
      )}

      {/* 3 ── Foto bukti (kendaraan) */}
      {step === 'photos' && order && (
        <div className="space-y-4">
          <div>
            <p className="text-[15px] font-bold" style={{ color: 'var(--spc-text)' }}>Foto bukti kerusakan</p>
            <p className="ag-caption mt-1">
              Ambil foto langsung dari kamera, tanpa filter atau suntingan. Minimal 1 foto, maksimal {MAX_CLAIM_PHOTOS}.
            </p>
          </div>

          <ul className="grid grid-cols-2 gap-2.5">
            {VEHICLE_CLAIM_PHOTO_GUIDE.map((slot, i) => {
              const url = photoUrls[i];
              const isNext = i === photoUrls.length;
              return (
                <li key={slot.label} className={`${CARD} relative overflow-hidden`} style={cardStyle}>
                  {url ? (
                    <>
                      <SecureDocImage url={url} alt={slot.label} className="aspect-[4/3] w-full object-cover" />
                      <button
                        type="button"
                        onClick={() => removePhoto(i)}
                        disabled={analyzing}
                        aria-label={`Hapus foto ${slot.label}`}
                        className="absolute right-2 top-2 flex h-8 w-8 items-center justify-center rounded-full"
                        style={{ background: 'rgba(21, 32, 26, 0.72)', color: '#FFFFFF' }}
                      >
                        <AgIcon name="close" size={16} />
                      </button>
                      <p className="truncate px-3 py-2 text-[12px] font-bold" style={{ color: 'var(--spc-text)' }}>{slot.label}</p>
                    </>
                  ) : (
                    <button
                      type="button"
                      disabled={!isNext || uploading || analyzing}
                      onClick={() => fileRef.current?.click()}
                      className="flex aspect-[4/3] w-full flex-col items-center justify-center gap-1 px-2 text-center disabled:opacity-45"
                    >
                      {uploading && isNext ? (
                        <span
                          className="h-6 w-6 animate-spin rounded-full border-2 motion-reduce:animate-none"
                          style={{ borderColor: 'var(--ag-brand-100)', borderTopColor: 'var(--ag-brand-700)' }}
                        />
                      ) : (
                        <AgIcon name="camera" size={22} />
                      )}
                      <span className="text-[12px] font-bold" style={{ color: 'var(--spc-text)' }}>{slot.label}</span>
                      <span className="text-[11px] font-medium" style={{ color: 'var(--spc-text-3)' }}>{slot.hint}</span>
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
          <input ref={fileRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={e => void handlePickPhoto(e)} />

          {photoError && <p role="alert" className="rounded-[12px] p-3 text-[13px] font-semibold" style={errorBox}>{photoError}</p>}

          {!agg ? (
            <AgButton
              variant="primary" className="w-full" icon="spark"
              disabled={photoUrls.length === 0 || uploading} loading={analyzing}
              onClick={() => void runAnalysis()}
            >
              {analyzing ? 'Memeriksa foto…' : 'Periksa foto dengan AI'}
            </AgButton>
          ) : (
            <AnalysisCard aggregate={agg} reports={analysis?.photoReports ?? []} authScore={authScore} />
          )}

          <div className="flex gap-2.5 pt-1">
            <AgButton variant="quiet" onClick={back} disabled={analyzing}>Kembali</AgButton>
            <AgButton variant="primary" className="flex-1" iconRight="chevron" disabled={!agg} onClick={() => setStep('review')}>Lanjut</AgButton>
          </div>
          {!agg && photoUrls.length > 0 && !analyzing && (
            <p className="ag-caption text-center">Foto perlu diperiksa dulu sebelum klaim dikirim.</p>
          )}
        </div>
      )}

      {/* 4 ── Tinjau & kirim */}
      {step === 'review' && order && (
        <div className="space-y-4">
          <PolicySummary order={order} compact />
          <dl className={`${CARD} divide-y`} style={cardStyle}>
            {[
              ['Jenis kejadian', claimTypeLabel(incident.claimType) ?? incident.claimType],
              ['Tanggal', `${formatDateId(incident.date)}${time ? `, sekitar ${time}` : ''}`],
              ['Lokasi', incident.location.trim()],
              ['Perkiraan kerugian', incident.estimate ? `Rp ${incident.estimate}` : 'Tidak diisi'],
              ...(withPhotos ? [['Foto bukti', `${photoUrls.length} foto · keaslian ${authScore ?? '-'}/100`]] : []),
            ].map(([k, v]) => (
              <div key={k} className="flex items-start justify-between gap-3 px-4 py-3" style={{ borderColor: 'var(--spc-border)' }}>
                <dt className="ag-caption shrink-0">{k}</dt>
                <dd className="text-right text-[14px] font-bold" style={{ color: 'var(--spc-text)' }}>{v}</dd>
              </div>
            ))}
          </dl>
          <div>
            <p className="mb-1 text-[13px] font-bold" style={{ color: 'var(--spc-text)' }}>Kronologi</p>
            <p className="ag-body whitespace-pre-line">{composeChronology(incident.chronology, time)}</p>
          </div>
          <p className="ag-caption rounded-[12px] p-3" style={{ background: 'var(--spc-surface-2)' }}>
            Pastikan data sesuai keterangan nasabah. Klaim diperiksa tim klaim SurePath dan perusahaan asuransi. Keterangan yang tidak benar bisa membuat klaim ditolak.
          </p>
          {submitError && <p role="alert" className="rounded-[12px] p-3 text-[13px] font-semibold" style={errorBox}>{submitError}</p>}
          <div className="flex gap-2.5 pt-1">
            <AgButton variant="quiet" onClick={back} disabled={submitting}>Kembali</AgButton>
            <AgButton variant="primary" className="flex-1" loading={submitting} disabled={submitting} onClick={() => void submit()}>
              {submitting ? 'Mengirim…' : 'Kirim klaim'}
            </AgButton>
          </div>
        </div>
      )}
    </AgBottomSheet>
  );
};

// ── Detail klaim ───────────────────────────────────────────────────────────

const ClaimDetail: React.FC<{ claim: SpClaim | null; lang: Language; onClose: () => void }> = ({ claim, lang, onClose }) => {
  const photos = (claim?.photo_urls?.length ? claim.photo_urls : (claim?.photos ?? [])) as string[];
  const auth = authenticityScore(claim?.ai_fraud_score);
  const verdict = claim?.ai_fraud_verdict ? VERDICT_COPY[claim.ai_fraud_verdict] : null;
  return (
    <AgBottomSheet
      open={!!claim}
      onClose={onClose}
      title={claim?.claim_number ?? 'Detail klaim'}
      subtitle={claim?.client_name ?? undefined}
      maxHeightClass="max-h-[88dvh]"
    >
      {claim && (
        <div className="space-y-5">
          <div className="flex items-center gap-2">
            <AgChip tone={STATUS_TONE[claim.status]}>{statusLabel(claim.status)}</AgChip>
            <span className="ag-caption">Diajukan {timeAgoId(claim.created_at).toLowerCase()}</span>
          </div>

          <ClaimTimeline status={claim.status} createdAt={claim.created_at} updatedAt={claim.updated_at} lang={lang} variant="full" />

          <p className="ag-body rounded-[12px] p-3" style={{ background: 'var(--ag-brand-100)', color: 'var(--ag-brand-900)' }}>
            {nextStepCopy(claim.status)}
          </p>

          <dl className={`${CARD} divide-y`} style={cardStyle}>
            {[
              ['Polis', claim.policy_number ?? '-'],
              ['Jenis kejadian', claimTypeLabel(claim.claim_type) ?? claim.claim_type ?? '-'],
              ['Tanggal kejadian', formatDateId(claim.incident_date ?? claim.date)],
              ['Lokasi', claim.location ?? '-'],
              ['Perkiraan kerugian', claim.amount_estimated ? formatIDR(claim.amount_estimated) : '-'],
              ...(claim.amount_approved ? [['Disetujui', formatIDR(claim.amount_approved)]] : []),
            ].map(([k, v]) => (
              <div key={k} className="flex items-start justify-between gap-3 px-4 py-3" style={{ borderColor: 'var(--spc-border)' }}>
                <dt className="ag-caption shrink-0">{k}</dt>
                <dd className="ag-num text-right text-[14px] font-bold" style={{ color: 'var(--spc-text)' }}>{v}</dd>
              </div>
            ))}
          </dl>

          {(claim.chronology || claim.description) && (
            <div>
              <p className="mb-1 text-[13px] font-bold" style={{ color: 'var(--spc-text)' }}>Kronologi</p>
              <p className="ag-body whitespace-pre-line">{claim.chronology || claim.description}</p>
            </div>
          )}

          {photos.length > 0 && (
            <div>
              <p className="mb-2 text-[13px] font-bold" style={{ color: 'var(--spc-text)' }}>Foto bukti</p>
              <div className="grid grid-cols-3 gap-2">
                {photos.slice(0, MAX_CLAIM_PHOTOS).map((u, i) => (
                  <SecureDocImage key={u} url={u} alt={`Foto bukti ${i + 1}`} className="aspect-square w-full rounded-[12px] object-cover" />
                ))}
              </div>
            </div>
          )}

          {verdict && (
            <div className={`${CARD} p-4`} style={cardStyle}>
              <div className="flex items-center justify-between gap-3">
                <AgChip tone={verdict.tone} icon={verdict.tone === 'green' ? 'check' : 'warning'}>{verdict.label}</AgChip>
                {auth !== null && <span className="ag-num text-[14px] font-bold" style={{ color: 'var(--spc-text)' }}>Keaslian {auth}/100</span>}
              </div>
              <p className="mt-2 text-[11px] font-medium leading-snug" style={{ color: 'var(--spc-text-3)' }}>{AI_DISCLAIMER}</p>
            </div>
          )}

          {claim.adjuster_notes && (
            <div className="rounded-[12px] p-4" style={{ background: 'var(--spc-surface-2)' }}>
              <p className="mb-1 text-[13px] font-bold" style={{ color: 'var(--spc-text)' }}>Catatan tim klaim</p>
              <p className="ag-body">{claim.adjuster_notes}</p>
            </div>
          )}
        </div>
      )}
    </AgBottomSheet>
  );
};

// ── Layar utama ────────────────────────────────────────────────────────────

const AgentClaims: React.FC<Props> = ({ agentId, lang }) => {
  const [claims, setClaims] = useState<SpClaim[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [filter, setFilter] = useState<StatusFilter>('ALL');
  const [search, setSearch] = useState('');
  const [showSubmit, setShowSubmit] = useState(false);
  const [selected, setSelected] = useState<SpClaim | null>(null);
  const [justSent, setJustSent] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(false);
    try {
      setClaims(await getAgentClaims(agentId));
    } catch {
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  }, [agentId]);

  useEffect(() => { void load(); }, [load]);

  const countOf = useCallback((s: SpClaim['status'][]) => claims.filter(c => s.includes(c.status)).length, [claims]);

  const filterOptions: Array<AgTabOption<StatusFilter>> = useMemo(() => [
    { id: 'ALL', label: 'Semua', count: claims.length },
    { id: 'SUBMITTED', label: 'Diajukan', count: countOf(['SUBMITTED']) },
    { id: 'UNDER_REVIEW', label: 'Ditinjau', count: countOf(['UNDER_REVIEW']) },
    { id: 'APPROVED', label: 'Disetujui', count: countOf(['APPROVED']) },
    { id: 'PAID', label: 'Dibayar', count: countOf(['PAID']) },
    { id: 'REJECTED', label: 'Ditolak', count: countOf(['REJECTED']) },
  ], [claims.length, countOf]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return claims.filter(c => {
      if (filter !== 'ALL' && c.status !== filter) return false;
      if (!q) return true;
      return [c.client_name, c.claim_number, c.policy_number].some(v => String(v ?? '').toLowerCase().includes(q));
    });
  }, [claims, filter, search]);

  return (
    <div className="px-4 pb-6 pt-4">
      <AgentArtKeyframes />
      <AgentHero
        title="Lapor Klaim"
        subtitle="Laporkan kejadian nasabah dan pantau sampai dibayar."
        art={<AgArt name="hero-claims" width={148} className="ag-herocard__art" />}
        tone="clay"
        className="mb-4"
      >
        <AgButton variant="primary" size="sm" icon="plus" className="mt-3" onClick={() => { setJustSent(null); setShowSubmit(true); }}>
          Lapor klaim baru
        </AgButton>
      </AgentHero>

      <div className="mb-4 grid grid-cols-3 gap-2.5" role="group" aria-label="Ringkasan klaim">
        {[
          { label: 'Diproses', value: countOf(['SUBMITTED', 'UNDER_REVIEW']) },
          { label: 'Disetujui', value: countOf(['APPROVED']) },
          { label: 'Dibayar', value: countOf(['PAID']) },
        ].map(s => (
          <div key={s.label} className={`${CARD} px-3 py-3`} style={cardStyle}>
            <p className="ag-num text-[22px] font-bold leading-none" style={{ color: 'var(--spc-text)' }}>{loading ? '-' : s.value}</p>
            <p className="mt-1 text-[12px] font-semibold" style={{ color: 'var(--spc-text-3)' }}>{s.label}</p>
          </div>
        ))}
      </div>

      {justSent && (
        <div role="status" className="mb-4 flex items-start gap-2.5 rounded-[16px] p-3.5" style={{ background: 'var(--ag-brand-100)', color: 'var(--ag-brand-900)' }}>
          <AgIcon name="check" size={18} />
          <p className="text-[13px] font-semibold">Klaim {justSent} terkirim. Tim klaim akan memeriksanya dan kabarnya muncul di sini.</p>
        </div>
      )}

      <AgSearchInput value={search} onChange={setSearch} placeholder="Cari nasabah, nomor klaim, atau polis" className="mb-3" />
      <AgSegmentedTabs options={filterOptions} value={filter} onChange={setFilter} layoutId="ag-claims-filter" className="mb-4" />

      {loading ? (
        <div className="space-y-3" aria-busy="true">
          {[0, 1, 2].map(i => <AgSkeleton key={i} className="h-[92px] w-full rounded-[16px]" />)}
        </div>
      ) : loadError ? (
        <div className={`${CARD} p-5`} style={cardStyle}>
          <p className="text-[15px] font-bold" style={{ color: 'var(--spc-text)' }}>Daftar klaim belum bisa dimuat</p>
          <p className="ag-caption mt-1">Periksa koneksi internet, lalu coba lagi.</p>
          <AgButton variant="quiet" size="sm" className="mt-3" onClick={() => void load()}>Coba lagi</AgButton>
        </div>
      ) : filtered.length === 0 ? (
        <AgentEmpty
          art={<AgArt name="hero-claims" width={136} className="ag-empty-art" />}
          title={claims.length === 0 ? 'Belum ada klaim' : 'Tidak ada klaim di sini'}
          desc={claims.length === 0
            ? 'Saat nasabah mengalami kejadian, laporkan klaimnya lewat tombol Lapor klaim baru.'
            : 'Coba filter lain atau kosongkan pencarian.'}
        />
      ) : (
        <ul className="ag-stagger space-y-3">
          {filtered.map(claim => {
            const typeLabel = claimTypeLabel(claim.claim_type);
            return (
              <li key={claim.id}>
                <button
                  type="button"
                  onClick={() => setSelected(claim)}
                  className={`ag-press ${CARD} flex w-full items-start gap-3 p-4 text-left`}
                  style={cardStyle}
                >
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[12px]" style={{ background: 'var(--ag-brand-100)', color: 'var(--ag-brand-700)' }}>
                    <AgIcon name={iconForClaim(claim)} size={22} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center justify-between gap-2">
                      <span className="truncate text-[15px] font-bold" style={{ color: 'var(--spc-text)' }}>{claim.client_name ?? 'Nasabah'}</span>
                      <AgIcon name="chevron" size={16} />
                    </span>
                    <span className="ag-caption block truncate">
                      {claim.claim_number ?? claim.id.slice(0, 8)}{typeLabel ? ` · ${typeLabel}` : ''}
                    </span>
                    <span className="mt-2 flex flex-wrap items-center gap-2">
                      <AgChip tone={STATUS_TONE[claim.status]}>{statusLabel(claim.status)}</AgChip>
                      {claim.amount_estimated ? (
                        <span className="ag-num text-[12px] font-bold" style={{ color: 'var(--spc-text-2)' }}>{formatIDR(claim.amount_estimated)}</span>
                      ) : null}
                      <span className="ml-auto text-[12px] font-semibold" style={{ color: 'var(--spc-text-3)' }}>{timeAgoId(claim.created_at)}</span>
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      <SubmitClaimSheet
        open={showSubmit}
        agentId={agentId}
        onClose={() => setShowSubmit(false)}
        onSubmitted={(c) => {
          setShowSubmit(false);
          setJustSent(c.claim_number ?? 'baru');
          void load();
        }}
      />

      <ClaimDetail claim={selected} lang={lang} onClose={() => setSelected(null)} />
    </div>
  );
};

export default AgentClaims;

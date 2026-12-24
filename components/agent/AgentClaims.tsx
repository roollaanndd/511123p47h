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
import type { Language } from '../../types';
import { supabase } from '../../services/db';
import { getAgentClaims, submitClaim, analyzeClaimPhotos, type ClaimPhotoAnalysisResult } from '../../services/claims';
import { getAgentOrders } from '../../services/orders';
import { fetchMyHandler, type AgentHandler } from '../../services/marketing';
import { uploadClaimPhoto } from '../../services/storage';
import type { SpClaim, SpPolicyOrder } from '../../services/dbTypes';
import { formatIDR } from '../car-wizard/WizardUI';
import AgIcon, { type AgIconName } from './ui/AgIcon';
import { AgBottomSheet, AgButton, AgChip, AgEmpty, AgListSkeleton, AgLoadError, AgSearchInput, AgSegmentedTabs, AgSkeleton, type AgTabOption } from './ui/kit';
import { SecureDocImage } from '../shared/SecureDoc';
import {
  AI_DISCLAIMER, CLAIM_DOCUMENTS, CLAIM_TYPES, MAX_CHRONOLOGY, MAX_CLAIM_PHOTOS, MAX_CLAIM_PHOTO_BYTES, MIN_CHRONOLOGY,
  VEHICLE_CLAIM_PHOTO_GUIDE, VERDICT_COPY, authenticityScore, claimClientMessage, claimGroupOf, claimJourney, claimNote, claimTurn,
  claimableOrders, composeChronology,
  formatDateId, formatRupiahInput, isClaimOpen, matchesOrderQuery, needsPhotos, parseRupiah, plateOf,
  productGroupOf, timeAgoId, todayLocalIso, validateIncident,
  type ClaimProductGroup, type ClaimTurn, type ClaimTurnWho, type IncidentErrors, type IncidentInput,
} from '../../lib/agentClaimFlow';

interface Props {
  agentId: string;
  lang: Language;
}

type ClaimGroup = 'open' | 'done';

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
      setOrders(claimableOrders(await getAgentOrders(agentId, true)));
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
            <AgLoadError title="Daftar polis belum bisa dimuat" onRetry={() => void loadOrders()} />
          ) : visibleOrders.length === 0 ? (
            <div className="ag-glass overflow-hidden">
              {policyQuery
                ? <AgEmpty icon="search" title="Polis tidak ditemukan" body="Coba nama nasabah, nomor polis, atau pelat kendaraan lain." action={{ label: 'Kosongkan pencarian', onClick: () => setPolicyQuery('') }} />
                : <AgEmpty icon="policy" title="Belum ada polis yang terbit" body="Klaim bisa dilaporkan setelah polis nasabah terbit. Pesanan yang masih diproses belum bisa diklaim." action={{ label: 'Tutup', onClick: onClose }} />}
            </div>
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

// ── Giliran siapa ──────────────────────────────────────────────────────────

const TURN_ICON: Record<ClaimTurnWho, AgIconName> = { agent: 'profile', team: 'search', insurer: 'bank', done: 'check' };
const waLink = (text: string, phone?: string | null) => {
  const digits = String(phone ?? '').replace(/\D/g, '');
  const intl = digits.startsWith('0') ? `62${digits.slice(1)}` : digits;
  return `https://wa.me/${intl}?text=${encodeURIComponent(text)}`;
};

const TurnChip: React.FC<{ turn: ClaimTurn }> = ({ turn }) => (
  <span className="agb-turn__who" data-who={turn.who}>
    <AgIcon name={TURN_ICON[turn.who]} size={15} strokeWidth={2} managedId={false} /> {turn.label}
  </span>
);

/** Empat ruas kecil di daftar: sampai mana klaimnya. */
const JourneyDots: React.FC<{ claim: SpClaim }> = ({ claim }) => {
  const stops = claimJourney(claim);
  const off = claim.status === 'REJECTED';
  return (
    <span className="agb-dots" data-off={off || undefined} role="img" aria-label={`Tahap: ${(stops.find(s => s.state === 'now' || s.state === 'off') ?? stops[stops.length - 1]).title}`}>
      {stops.map(s => <i key={s.id} data-on={s.state === 'todo' ? undefined : s.state === 'now' ? 'now' : 'true'} />)}
    </span>
  );
};

// ── Detail klaim ───────────────────────────────────────────────────────────

const ClaimDetail: React.FC<{ claim: SpClaim | null; onClose: () => void }> = ({ claim, onClose }) => {
  const photos = (claim?.photo_urls?.length ? claim.photo_urls : (claim?.photos ?? [])) as string[];
  const auth = authenticityScore(claim?.ai_fraud_score);
  const verdict = claim?.ai_fraud_verdict ? VERDICT_COPY[claim.ai_fraud_verdict] : null;
  const turn = claim ? claimTurn(claim) : null;
  const note = claim ? claimNote(claim) : null;
  const running = !!claim && isClaimOpen(claim) && claim.status !== 'APPROVED';
  // Pendamping hanya dicari saat memang ada yang perlu ditanyakan.
  const [handler, setHandler] = useState<AgentHandler | null>(null);
  const askTeam = turn?.who === 'agent';
  useEffect(() => {
    if (!askTeam) return;
    let alive = true;
    fetchMyHandler().then(h => { if (alive) setHandler(h); }).catch(() => {});
    return () => { alive = false; };
  }, [askTeam, claim?.id]);
  return (
    <AgBottomSheet
      open={!!claim}
      onClose={onClose}
      title={claim?.client_name ?? 'Detail klaim'}
      subtitle={claim?.claim_number ?? undefined}
      maxHeightClass="max-h-[92dvh]"
    >
      {claim && turn && (
        <div className="space-y-4">
          <section className="agb-turn" aria-label="Langkah sekarang">
            <TurnChip turn={turn} />
            <h4 className="agb-turn__title">{turn.title}</h4>
            <p className="agb-turn__body">
              {claim.status === 'APPROVED' && claim.amount_approved ? `Disetujui ${formatIDR(claim.amount_approved)}. ` : ''}{turn.body}
            </p>
            {note && <p className="agb-turn__note"><b>Catatan pemeriksa</b>{note}</p>}
            <div className="mt-4 grid gap-2">
              {askTeam && handler?.phone && (
                <a className="ag-btn ag-btn--primary ag-press" target="_blank" rel="noopener noreferrer"
                  href={waLink(`Halo ${handler.name ?? ''}, saya mau menindaklanjuti klaim ${claim.claim_number ?? ''} atas nama ${claim.client_name ?? 'nasabah'}.`, handler.phone)}>
                  <AgIcon name="chat" size={18} strokeWidth={2} managedId={false} /> Hubungi {handler.name?.split(' ')[0] ?? 'pendamping'}
                </a>
              )}
              <a className={`ag-btn ag-press ${askTeam && handler?.phone ? 'ag-btn--glass' : 'ag-btn--primary'}`} target="_blank" rel="noopener noreferrer" href={waLink(claimClientMessage(claim))}>
                <AgIcon name="share" size={18} strokeWidth={2} managedId={false} /> Kabari nasabah via WA
              </a>
            </div>
          </section>

          <section className="agb-turn" aria-label="Perjalanan klaim">
            <h4 className="agb-turn__title !mt-0">Perjalanan klaim</h4>
            <ol className="agb-next">
              {claimJourney(claim).map((stop, i) => (
                <li key={stop.id} data-now={stop.state === 'now' || undefined} data-state={stop.state} aria-current={stop.state === 'now' ? 'step' : undefined}>
                  <span className="agb-next__no" aria-hidden="true">
                    {stop.state === 'done' ? <AgIcon name="check" size={14} strokeWidth={3} managedId={false} /> : stop.state === 'off' ? <AgIcon name="close" size={14} strokeWidth={3} managedId={false} /> : i + 1}
                  </span>
                  <span className="min-w-0">
                    <span className="agb-next__title">{stop.title}</span>
                    {stop.hint && <span className="agb-next__hint">{stop.hint}</span>}
                  </span>
                </li>
              ))}
            </ol>
          </section>

          {running && (
            <section className="agb-turn" aria-label="Dokumen yang biasanya diminta">
              <h4 className="agb-turn__title !mt-0">Siapkan dari sekarang</h4>
              <p className="agb-turn__body">Yang biasanya diminta. Daftarnya bisa berbeda di tiap asuransi.</p>
              <ul className="agb-docs">
                {CLAIM_DOCUMENTS[claimGroupOf(claim)].map(d => (
                  <li key={d}><AgIcon name="document" size={17} managedId={false} /> <span>{d}</span></li>
                ))}
              </ul>
            </section>
          )}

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
              <p className="mt-2 text-[12px] font-medium leading-snug" style={{ color: 'var(--spc-text-3)' }}>{AI_DISCLAIMER}</p>
            </div>
          )}
        </div>
      )}
    </AgBottomSheet>
  );
};

// ── Layar utama ────────────────────────────────────────────────────────────

const HOW_IT_WORKS = [
  { title: 'Pilih polis nasabah', hint: 'Hanya polis yang sudah terbit.' },
  { title: 'Ceritakan kejadian dan foto kerusakannya', hint: 'Foto diperiksa Pathy sebelum dikirim.' },
  { title: 'Pantau sampai dibayar', hint: 'Selalu terlihat giliran siapa yang bergerak.' },
];

const AgentClaims: React.FC<Props> = ({ agentId }) => {
  const [claims, setClaims] = useState<SpClaim[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [group, setGroup] = useState<ClaimGroup>('open');
  const [search, setSearch] = useState('');
  const [showSubmit, setShowSubmit] = useState(false);
  const [selected, setSelected] = useState<SpClaim | null>(null);
  const [justSent, setJustSent] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(false);
    try {
      const rows = await getAgentClaims(agentId, true);
      setClaims(rows);
      // Tidak ada yang berjalan: langsung tampilkan yang sudah selesai.
      if (rows.length > 0 && !rows.some(isClaimOpen)) setGroup('done');
    } catch {
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  }, [agentId]);

  useEffect(() => { void load(); }, [load]);

  const start = () => { setJustSent(null); setShowSubmit(true); };
  const running = useMemo(() => claims.filter(isClaimOpen), [claims]);
  const mine = useMemo(() => claims.filter(c => claimTurn(c).who === 'agent'), [claims]);
  const options: Array<AgTabOption<ClaimGroup>> = [
    { id: 'open', label: 'Berjalan', count: running.length },
    { id: 'done', label: 'Selesai', count: claims.length - running.length },
  ];
  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return claims.filter(c => {
      if (q) return [c.client_name, c.claim_number, c.policy_number].some(v => String(v ?? '').toLowerCase().includes(q));
      return isClaimOpen(c) === (group === 'open');
    });
  }, [claims, group, search]);
  const first = mine[0];

  return (
    <div className="mx-auto max-w-[560px] space-y-4 px-4 pb-6 pt-4">
      {justSent && (
        <div role="status" className="agb-source" data-done="true">
          <span className="agb-source__icon" aria-hidden="true"><AgIcon name="check" size={18} strokeWidth={2.4} managedId={false} /></span>
          <span className="min-w-0 flex-1">
            <span className="agb-source__title">Klaim {justSent} terkirim</span>
            <span className="agb-source__hint">Tim klaim memeriksanya dulu. Kabarnya muncul di sini.</span>
          </span>
        </div>
      )}

      {loading && claims.length === 0 ? (
        <AgListSkeleton rows={4} label="Memuat klaim…" />
      ) : loadError && claims.length === 0 ? (
        <AgLoadError title="Daftar klaim belum bisa dimuat" onRetry={() => void load()} />
      ) : claims.length === 0 ? (
        <>
          <section className="ag-glass overflow-hidden">
            <AgEmpty scene="klaim" title="Belum ada klaim" body="Saat nasabah mengalami kejadian, laporkan dari sini. Anda yang mengawalnya sampai dibayar."
              action={{ label: 'Lapor klaim baru', icon: 'plus', onClick: start }} />
          </section>
          <section className="agb-turn" aria-label="Cara lapor klaim">
            <h2 className="agb-turn__title !mt-0">Cara kerjanya</h2>
            <ol className="agb-next">
              {HOW_IT_WORKS.map((s, i) => (
                <li key={s.title}>
                  <span className="agb-next__no" aria-hidden="true">{i + 1}</span>
                  <span className="min-w-0"><span className="agb-next__title">{s.title}</span><span className="agb-next__hint">{s.hint}</span></span>
                </li>
              ))}
            </ol>
          </section>
        </>
      ) : (
        <>
          {loadError && <AgLoadError title="Kabar terbaru belum bisa dimuat" body="Yang tampil adalah daftar terakhir." onRetry={() => void load()} />}

          {first && (() => {
            const turn = claimTurn(first);
            const note = claimNote(first);
            return (
              <section className="agb-turn ag-rise" aria-label="Perlu Anda tindak lanjuti">
                <TurnChip turn={turn} />
                <h2 className="agb-turn__title">{turn.title}</h2>
                <p className="agb-turn__body">{first.client_name ?? 'Nasabah'}{first.claim_number ? `, ${first.claim_number}` : ''}{mine.length > 1 ? `. ${mine.length - 1} klaim lain juga menunggu Anda.` : ''}</p>
                {note && <p className="agb-turn__note line-clamp-3">{note}</p>}
                <AgButton className="mt-4 w-full" onClick={() => setSelected(first)}>Buka klaim ini</AgButton>
              </section>
            );
          })()}

          <div className="flex items-center justify-between gap-3">
            <h2 className="ag-title">{running.length > 0 ? `${running.length} klaim berjalan` : 'Semua klaim selesai'}</h2>
            <AgButton variant="primary" size="sm" icon="plus" onClick={start}>Lapor klaim</AgButton>
          </div>

          {claims.length > 5 && <AgSearchInput value={search} onChange={setSearch} placeholder="Cari nasabah, nomor klaim, atau polis" />}
          {!search.trim() && <AgSegmentedTabs options={options} value={group} onChange={setGroup} variant="bar" layoutId="ag-claims-filter" />}

          {visible.length === 0 ? (
            <section className="ag-glass overflow-hidden">
              {search.trim()
                ? <AgEmpty icon="search" title="Klaim tidak ditemukan" body="Coba nama nasabah, nomor klaim, atau nomor polis lain." action={{ label: 'Kosongkan pencarian', onClick: () => setSearch('') }} />
                : group === 'open'
                  ? <AgEmpty icon="claims" title="Tidak ada klaim yang berjalan" action={{ label: 'Lihat yang selesai', onClick: () => setGroup('done') }} />
                  : <AgEmpty icon="claims" title="Belum ada klaim yang selesai" action={{ label: 'Lihat yang berjalan', onClick: () => setGroup('open') }} />}
            </section>
          ) : (
            <ul className="ag-stagger space-y-3">
              {visible.map(claim => {
                const typeLabel = claimTypeLabel(claim.claim_type);
                const turn = claimTurn(claim);
                const amount = claim.amount_approved || claim.amount_estimated;
                return (
                  <li key={claim.id}>
                    <button type="button" onClick={() => setSelected(claim)} className="ag-press ag-glass agb-claim">
                      <span className="agb-claim__head">
                        <span className="agb-today__icon" data-tone={claim.status === 'REJECTED' ? 'danger' : turn.who === 'agent' ? 'spark' : 'leaf'} aria-hidden="true">
                          <AgIcon name={iconForClaim(claim)} size={20} managedId={false} />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="agb-today__title">{claim.client_name ?? 'Nasabah'}</span>
                          <span className="agb-today__hint">{[typeLabel, amount ? formatIDR(amount) : null].filter(Boolean).join(' · ') || (claim.claim_number ?? '')}</span>
                        </span>
                        <AgIcon name="chevron" size={16} className="shrink-0 opacity-50" />
                      </span>
                      <span className="agb-claim__turn" data-who={turn.who}>
                        <span className="min-w-0"><b>{turn.who === 'done' ? turn.title : turn.label}</b>, {timeAgoId(claim.updated_at ?? claim.created_at).replace(/^[A-Z]/, c => c.toLowerCase())}</span>
                        <JourneyDots claim={claim} />
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}

      <SubmitClaimSheet
        open={showSubmit}
        agentId={agentId}
        onClose={() => setShowSubmit(false)}
        onSubmitted={(c) => {
          setShowSubmit(false);
          setJustSent(c.claim_number ?? 'baru');
          setGroup('open');
          void load();
        }}
      />

      <ClaimDetail claim={selected} onClose={() => setSelected(null)} />
    </div>
  );
};

export default AgentClaims;

import React, { useState, useEffect, useMemo } from 'react';
import { Plus, ChevronRight } from 'lucide-react';
import { CLAIM_STATUS_META } from '../../lib/statusMeta';
import { Language } from '../../types';
import {
  getAgentClaims, submitClaim, getAgentPolicies,
  type SpClaim, type SpPolicy,
} from '../../services/supabaseService';
import { formatIDR } from '../car-wizard/WizardUI';
import { AgentArtKeyframes, AgentHero, AgentEmpty } from './AgentArt';
import { AgArt } from './ui/art';
import { AgBottomSheet, AgButton, AgSearchInput, AgSegmentedTabs, type AgTabOption } from './ui/kit';
import { moduleIcon } from '../shared/ModuleIcon';

interface Props {
  agentId: string;
  lang: Language;
}

type ClaimStatus = SpClaim['status'] | 'ALL';

// Label + warna + ikon dari sumber tunggal lib/statusMeta (v2.8.7). PAID adalah
// status akhir klaim yang benar (allowlist admin_update_claim) dan CLOSED kini
// dipetakan di peta bersama, bukan hanya di sini.
const STATUS_META = Object.fromEntries(
  Object.entries(CLAIM_STATUS_META).map(([k, m]) => [k, { label: m.labelEn, labelId: m.label, color: m.badgeClass, Icon: m.Icon }]),
) as Record<SpClaim['status'], { label: string; labelId: string; color: string; Icon: any }>;

const PRODUCT_ICONS: Record<string, any> = { CAR: moduleIcon('car_protection'), TRAVEL: moduleIcon('travel_safe'), PA: moduleIcon('personal_safety'), MPAR: moduleIcon('item_shield') };

function timeAgo(iso?: string): string {
  if (!iso) return '-';
  const diff = Date.now() - new Date(iso).getTime();
  const d = Math.floor(diff / 86400000);
  if (d === 0) return 'Today';
  if (d === 1) return 'Yesterday';
  return `${d}d ago`;
}

// ── Submit Claim Sheet ──────────────────────────────────────────────────────

interface SubmitSheetProps {
  open: boolean;
  agentId: string;
  policies: SpPolicy[];
  lang: Language;
  onClose: () => void;
  onSubmitted: () => void;
}

const SubmitClaimSheet: React.FC<SubmitSheetProps> = ({ open, agentId, policies, lang, onClose, onSubmitted }) => {
  const t = (en: string, id: string) => lang === Language.EN ? en : id;
  const todayIso = new Date().toISOString().split('T')[0];

  const [policyId, setPolicyId] = useState('');
  const [date, setDate] = useState(todayIso);
  const [location, setLocation] = useState('');
  const [chronology, setChronology] = useState('');
  const [estimated, setEstimated] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const selectedPolicy = policies.find(p => p.id === policyId);

  const handleSubmit = async () => {
    setError('');
    if (!policyId || !date || !location.trim() || !chronology.trim()) {
      setError(t('Please fill all required fields.', 'Mohon lengkapi semua field wajib.'));
      return;
    }
    if (date > todayIso) {
      setError(t('Incident date cannot be in the future.', 'Tanggal kejadian tidak boleh di masa depan.'));
      return;
    }
    const estNum = estimated ? Number(estimated) : undefined;
    if (estNum !== undefined && (!Number.isFinite(estNum) || estNum < 0)) {
      setError(t('Estimated loss must be 0 or greater.', 'Estimasi kerugian tidak boleh bernilai negatif.'));
      return;
    }
    setSaving(true);
    const result = await submitClaim({
      agent_id: agentId,
      policy_id: policyId,
      client_name: selectedPolicy?.client_name ?? '',
      policy_number: selectedPolicy?.policy_number ?? '',
      product_type: selectedPolicy?.type ?? '',
      date,
      location: location.trim(),
      chronology: chronology.trim(),
      status: 'SUBMITTED',
      amount_estimated: estNum,
    });
    setSaving(false);
    if (!result) {
      setError(t('Failed to submit claim. Please try again.', 'Gagal mengajukan klaim. Silakan coba lagi.'));
      return;
    }
    onSubmitted();
  };

  return (
    <AgBottomSheet
      open={open}
      onClose={onClose}
      title={t('File New Claim', 'Ajukan Klaim Baru')}
      maxHeightClass="max-h-[90dvh]"
    >
      <div className="space-y-4 font-sora">
        {error && (
          <div role="alert" className="p-3 bg-ds-red-lt text-ds-red text-xs font-bold rounded-2xl">
            {error}
          </div>
        )}

        {/* Policy select */}
        <div>
          <label className="text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5 block">
            {t('Policy *', 'Polis *')}
          </label>
          <select
            value={policyId}
            onChange={e => setPolicyId(e.target.value)}
            className="w-full px-4 py-3 bg-slate-50 dark:bg-white/5 rounded-xl text-base font-medium border border-slate-200 dark:border-white/10 focus:outline-none focus:ring-2 focus:ring-brand-500"
          >
            <option value="">{t('Select a policy…', 'Pilih polis…')}</option>
            {policies.filter(p => p.status === 'ACTIVE').map(p => (
              <option key={p.id} value={p.id}>
                {p.policy_number ?? p.id.slice(0, 8)} — {p.client_name} ({p.type})
              </option>
            ))}
          </select>
        </div>

        {/* Incident date */}
        <div>
          <label className="text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5 block">
            {t('Incident Date *', 'Tanggal Kejadian *')}
          </label>
          <input
            type="date"
            max={todayIso}
            value={date}
            onChange={e => setDate(e.target.value)}
            className="w-full px-4 py-3 bg-slate-50 dark:bg-white/5 rounded-xl text-base font-medium border border-slate-200 dark:border-white/10 focus:outline-none focus:ring-2 focus:ring-brand-500"
          />
        </div>

        {/* Location */}
        <div>
          <label className="text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5 block">
            {t('Location *', 'Lokasi Kejadian *')}
          </label>
          <input
            type="text"
            value={location}
            onChange={e => setLocation(e.target.value)}
            placeholder={t('e.g. Jl. Sudirman, Jakarta', 'cth: Jl. Sudirman, Jakarta')}
            className="w-full px-4 py-3 bg-slate-50 dark:bg-white/5 rounded-xl text-base font-medium border border-slate-200 dark:border-white/10 focus:outline-none focus:ring-2 focus:ring-brand-500"
          />
        </div>

        {/* Chronology */}
        <div>
          <label className="text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5 block">
            {t('Incident Description *', 'Kronologi Kejadian *')}
          </label>
          <textarea
            value={chronology}
            onChange={e => setChronology(e.target.value)}
            rows={4}
            placeholder={t('Describe what happened…', 'Jelaskan kronologi kejadian…')}
            className="w-full px-4 py-3 bg-slate-50 dark:bg-white/5 rounded-xl text-base font-medium border border-slate-200 dark:border-white/10 focus:outline-none focus:ring-2 focus:ring-brand-500 resize-none"
          />
        </div>

        {/* Estimated amount */}
        <div>
          <label className="text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5 block">
            {t('Estimated Loss (IDR)', 'Estimasi Kerugian (IDR)')}
          </label>
          <input
            type="number"
            min={0}
            value={estimated}
            onChange={e => setEstimated(e.target.value)}
            placeholder="0"
            className="w-full px-4 py-3 bg-slate-50 dark:bg-white/5 rounded-xl text-base font-medium border border-slate-200 dark:border-white/10 focus:outline-none focus:ring-2 focus:ring-brand-500"
          />
        </div>

        <AgButton
          variant="primary"
          onClick={handleSubmit}
          loading={saving}
          disabled={saving}
          iconRight="chevron"
          className="w-full"
        >
          {saving ? t('Submitting…', 'Mengajukan…') : t('Submit Claim', 'Ajukan Klaim')}
        </AgButton>
      </div>
    </AgBottomSheet>
  );
};

// ── Claim Detail Sheet ──────────────────────────────────────────────────────

const ClaimDetail: React.FC<{ claim: SpClaim | null; lang: Language; onClose: () => void }> = ({ claim, lang, onClose }) => {
  const t = (en: string, id: string) => lang === Language.EN ? en : id;
  const meta = claim ? STATUS_META[claim.status] : null;

  return (
    <AgBottomSheet
      open={!!claim}
      onClose={onClose}
      title={claim?.claim_number ?? t('Claim Detail', 'Detail Klaim')}
      subtitle={claim?.client_name ?? undefined}
      maxHeightClass="max-h-[82dvh]"
    >
      {claim && meta && (
        <div className="space-y-4">
          <div className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-2xs font-bold ${meta.color}`}>
            <meta.Icon size={11} />
            {lang === Language.EN ? meta.label : meta.labelId}
          </div>

          <div className="space-y-1.5">
            {[
              [t('Client', 'Klien'), claim.client_name],
              [t('Policy', 'Polis'), claim.policy_number ?? '-'],
              [t('Product', 'Produk'), claim.product_type ?? '-'],
              [t('Date', 'Tanggal'), claim.date ?? '-'],
              [t('Location', 'Lokasi'), claim.location ?? '-'],
            ].map(([label, value]) => (
              <div key={label} className="flex justify-between items-start py-2.5 border-b border-slate-100 dark:border-white/5">
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400">{label}</span>
                <span className="text-sm font-bold text-right max-w-[60%]">{value}</span>
              </div>
            ))}
            {claim.amount_estimated ? (
              <div className="flex justify-between items-start py-2.5 border-b border-slate-100 dark:border-white/5">
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400">{t('Est. Loss', 'Est. Kerugian')}</span>
                <span className="text-sm font-bold ag-num">{formatIDR(claim.amount_estimated)}</span>
              </div>
            ) : null}
            {claim.amount_approved !== undefined && claim.amount_approved !== null && (
              <div className="flex justify-between items-start py-2.5 border-b border-slate-100 dark:border-white/5">
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400">{t('Approved', 'Disetujui')}</span>
                <span className="text-sm font-bold ag-num text-brand-700 dark:text-brand-300">{formatIDR(claim.amount_approved)}</span>
              </div>
            )}
          </div>

          {claim.chronology && (
            <div>
              <p className="text-2xs font-bold text-slate-400 mb-1.5">{t('Description', 'Kronologi')}</p>
              <p className="text-sm font-medium leading-relaxed text-slate-600 dark:text-slate-300">{claim.chronology}</p>
            </div>
          )}

          {claim.admin_notes && (
            <div className="p-4 bg-brand-50 dark:bg-brand-500/10 rounded-2xl">
              <p className="text-xs font-semibold text-brand-700 dark:text-brand-300 mb-1">{t('Admin Notes', 'Catatan Admin')}</p>
              <p className="text-sm font-medium text-ds-ink">{claim.admin_notes}</p>
            </div>
          )}
        </div>
      )}
    </AgBottomSheet>
  );
};

// ── Main ────────────────────────────────────────────────────────────────────

const AgentClaims: React.FC<Props> = ({ agentId, lang }) => {
  const t = (en: string, id: string) => lang === Language.EN ? en : id;

  const [claims, setClaims] = useState<SpClaim[]>([]);
  const [policies, setPolicies] = useState<SpPolicy[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<ClaimStatus>('ALL');
  const [search, setSearch] = useState('');
  const [showSubmit, setShowSubmit] = useState(false);
  const [selected, setSelected] = useState<SpClaim | null>(null);

  const load = async () => {
    setLoading(true);
    const [c, p] = await Promise.all([getAgentClaims(agentId), getAgentPolicies(agentId)]);
    setClaims(c);
    setPolicies(p);
    setLoading(false);
  };

  useEffect(() => { load(); }, [agentId]);

  const filterOptions: Array<AgTabOption<ClaimStatus>> = useMemo(() => [
    { id: 'ALL',          label: t('All', 'Semua'),          count: claims.length },
    { id: 'SUBMITTED',    label: t('Submitted', 'Diajukan'), count: claims.filter(c => c.status === 'SUBMITTED').length },
    { id: 'UNDER_REVIEW', label: t('In Review', 'Ditinjau'), count: claims.filter(c => c.status === 'UNDER_REVIEW').length },
    { id: 'APPROVED',     label: t('Approved', 'Disetujui'), count: claims.filter(c => c.status === 'APPROVED').length },
    { id: 'REJECTED',     label: t('Rejected', 'Ditolak'),   count: claims.filter(c => c.status === 'REJECTED').length },
  ], [claims, lang]);

  const filtered = claims.filter(c => {
    if (filter !== 'ALL' && c.status !== filter) return false;
    const q = search.trim().toLowerCase();
    if (q) {
      return (
        (c.client_name ?? '').toLowerCase().includes(q) ||
        (c.claim_number ?? '').toLowerCase().includes(q) ||
        (c.policy_number ?? '').toLowerCase().includes(q)
      );
    }
    return true;
  });

  return (
    <div className="px-4 pt-4 pb-6 font-sora">
      {/* Hero banner */}
      <AgentArtKeyframes />
      <AgentHero
        title={t('Claims', 'Klaim')}
        subtitle={`${claims.length} ${t('claims. File and track them for your clients.', 'klaim. Ajukan dan pantau atas nama klien Anda.')}`}
        art={<AgArt name="hero-claims" width={148} className="ag-herocard__art" />}
        tone="clay"
        className="mb-5"
      >
        <button
          type="button"
          onClick={() => setShowSubmit(true)}
          className="ag-btn ag-btn--primary ag-btn--sm ag-press ag-ripple mt-3"
        >
          <Plus size={14} />
          {t('File Claim', 'Ajukan Klaim')}
        </button>
      </AgentHero>

      {/* Search */}
      <AgSearchInput
        value={search}
        onChange={setSearch}
        placeholder={t('Search claims…', 'Cari klaim…')}
        className="mb-4"
      />

      {/* Animated Filter chips */}
      <AgSegmentedTabs
        options={filterOptions}
        value={filter}
        onChange={setFilter}
        layoutId="ag-claims-filter"
        className="mb-4"
      />

      {/* Claims list */}
      {loading ? (
        <div className="flex justify-center py-16">
          <div className="w-10 h-10 rounded-full border-4 border-brand-500/20 border-t-brand-500 animate-spin motion-reduce:animate-none" />
        </div>
      ) : filtered.length === 0 ? (
        <AgentEmpty
          art={<AgArt name="hero-claims" width={136} className="ag-empty-art" />}
          title={t('No claims yet', 'Belum ada klaim')}
          desc={t('File a claim on behalf of your client', 'Ajukan klaim untuk klien Anda')}
        />
      ) : (
        <div className="ag-stagger space-y-3">
          {filtered.map(claim => {
            const meta = STATUS_META[claim.status];
            const Icon = PRODUCT_ICONS[claim.product_type ?? ''] ?? moduleIcon('claims');
            return (
              <button
                key={claim.id}
                type="button"
                onClick={() => setSelected(claim)}
                className="ag-press w-full text-left bg-white dark:bg-white/5 border border-slate-100 dark:border-white/10 rounded-[20px] p-4 flex items-start gap-3 shadow-sm"
              >
                <div className="w-11 h-11 rounded-2xl bg-slate-100 dark:bg-white/10 flex items-center justify-center flex-shrink-0">
                  <Icon size={32} />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between mb-1">
                    <p className="font-bold text-sm truncate">{claim.client_name ?? '-'}</p>
                    <ChevronRight size={14} className="text-slate-400 flex-shrink-0 ml-2" />
                  </div>
                  <p className="text-2xs font-semibold text-slate-400 mb-2">
                    {claim.claim_number ?? claim.id.slice(0, 8)} · {claim.product_type ?? '-'}
                  </p>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className={`inline-flex items-center gap-1 text-2xs font-bold px-2.5 py-0.5 rounded-full ${meta.color}`}>
                      <meta.Icon size={10} />
                      {lang === Language.EN ? meta.label : meta.labelId}
                    </span>
                    {claim.amount_estimated ? (
                      <span className="text-2xs font-bold text-slate-400">
                        {formatIDR(claim.amount_estimated)}
                      </span>
                    ) : null}
                    <span className="text-2xs font-semibold text-slate-400 ml-auto">
                      {timeAgo(claim.created_at)}
                    </span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}

      <SubmitClaimSheet
        open={showSubmit}
        agentId={agentId}
        policies={policies}
        lang={lang}
        onClose={() => setShowSubmit(false)}
        onSubmitted={() => { setShowSubmit(false); void load(); }}
      />

      <ClaimDetail
        claim={selected}
        lang={lang}
        onClose={() => setSelected(null)}
      />
    </div>
  );
};

export default AgentClaims;

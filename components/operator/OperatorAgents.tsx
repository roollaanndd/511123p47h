// OperatorAgents.tsx — Agen tab. List pending agents for verification.
// Operator can inspect: profile photo, KTP document image, agreement details,
// then approve or reject. Approval sets verified=true + trust_score=85.
// Rejection sets verified=false + trust_score=50 + sends admin notification.

import React, { useEffect, useState, useCallback } from 'react';
import { CheckCircle2, XCircle, Eye, FileText, Phone, MapPin, CreditCard, Calendar, ShieldCheck, AlertCircle, Search, X } from 'lucide-react';
import { Language } from '../../types';
import { AgentArtKeyframes, SpotProfile, AgentEmpty } from '../agent/AgentArt';
import { SkeletonCard, useToast, useConfirmDialog, OverlayPortal } from '../ui';
import { useT } from '../../src/i18n';
import { listAgents, getAgentDetail, verifyAgent, rejectAgent, type OperatorAgent, type AgentDetail } from '../../services/operatorService';
import { resolveDocumentUrl } from '../../services/storage';
import { safeExternalUrl } from '../../services/opsInsurerSecurity';
import { AdminSegmentedTabs, triggerAdminRipple } from '../admin/dashboard/ui';
import ModuleIcon from '../shared/ModuleIcon';
import AgentKycReviewPanel from './AgentKycReviewPanel';
import LoadFailed, { ListOutdated } from '../shared/LoadFailed';

interface Props {
  operator: any;
  lang: Language;
  refreshTick: number;
}

const STATUS_TABS = [
  { id: 'PENDING',    label: 'Menunggu' },
  { id: 'VERIFIED',   label: 'Diverifikasi' },
  { id: 'ALL',        label: 'Semua' },
] as const;

// Explicit dark mode (matches OperatorOrders detail sheet)
const SHEET_BG = 'bg-white dark:bg-[#0F1829]';
const SHEET_TEXT = 'text-gray-900 dark:text-white';
const SHEET_TEXT_MUTED = 'text-gray-500 dark:text-gray-400';
const SHEET_BORDER = 'border-gray-200 dark:border-[#262626]';
const SHEET_INSET = 'bg-gray-50 dark:bg-[#162035]';

const OperatorAgents: React.FC<Props> = ({ lang, refreshTick }) => {
  const t = useT(lang);
  const toast = useToast();
  const confirm = useConfirmDialog();
  const [activeStatus, setActiveStatus] = useState<string>('PENDING');
  const [agents, setAgents] = useState<OperatorAgent[]>([]);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  // Saringan yang menghasilkan daftar di layar: daftar status lain bukan pengganti.
  const [rowsFor, setRowsFor] = useState<string | null>(null);
  const [selected, setSelected] = useState<OperatorAgent | null>(null);
  const [detail, setDetail] = useState<AgentDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const [resolvedKtpUrl, setResolvedKtpUrl] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadFailed(false);
    try {
      // Pass the active tab to the API so the gateway filters server-side.
      // This fixes the bug where VERIFIED and ALL tabs were always empty.
      const data = await listAgents(activeStatus as 'PENDING' | 'VERIFIED' | 'ALL');
      setAgents(data);
      setRowsFor(activeStatus);
    } catch (e: any) {
      console.error('OperatorAgents load:', e);
      setLoadFailed(true);
      toast.error(`Gagal memuat agen: ${e.message}`);
    } finally {
      setLoading(false);
    }
  }, [activeStatus, toast]);

  const listOutdated = loadFailed && agents.length > 0 && rowsFor === activeStatus;

  useEffect(() => { load(); }, [load, refreshTick]);

  // When an agent is selected, fetch full detail (agreements + all fields)
  useEffect(() => {
    if (!selected) {
      setDetail(null);
      setResolvedKtpUrl(null);
      return;
    }
    setDetailLoading(true);
    setResolvedKtpUrl(null);
    getAgentDetail(selected.id)
      .then(async (d) => {
        setDetail(d);
        // KTP document is in a private bucket — resolve to signed URL
        if (d.agent.ktp_document_url) {
          const signed = await resolveDocumentUrl(d.agent.ktp_document_url).catch(() => null);
          setResolvedKtpUrl(safeExternalUrl(signed));
        }
      })
      .catch(e => {
        toast.error(`Gagal memuat detail: ${e.message}`);
        setSelected(null);
      })
      .finally(() => setDetailLoading(false));
  }, [selected, toast]);

  const filtered = agents.filter(a => {
    if (!query.trim()) return true;
    const q = query.toLowerCase();
    return (a.name ?? '').toLowerCase().includes(q)
      || (a.email ?? '').toLowerCase().includes(q)
      || (a.agent_code ?? '').toLowerCase().includes(q);
  });

  const handleVerify = async (a: OperatorAgent) => {
    const ok = await confirm({
      title: 'Verifikasi Agen',
      description: `Setujui ${a.name} sebagai agen terverifikasi? Agen akan dapat mulai bertransaksi setelah diverifikasi.`,
      confirmLabel: 'Verifikasi',
      variant: 'primary',
    });
    if (!ok) return;
    try {
      await verifyAgent(a.id);
      toast.success(`${a.name} berhasil diverifikasi`);
      load();
      setSelected(null);
    } catch (e: any) {
      toast.error(`Gagal verifikasi: ${e.message}`);
    }
  };

  const handleReject = async (a: OperatorAgent) => {
    const ok = await confirm({
      title: 'Tolak Agen',
      description: `Tolak ${a.name}? Agen akan ditandai tidak terverifikasi dan tidak dapat bertransaksi sampai diperbaiki.`,
      confirmLabel: 'Tolak',
      variant: 'danger',
    });
    if (!ok) return;
    try {
      await rejectAgent(a.id);
      toast.info(`${a.name} ditolak`);
      load();
      setSelected(null);
    } catch (e: any) {
      toast.error(`Gagal: ${e.message}`);
    }
  };

  const safeDetailPhoto = detail ? safeExternalUrl(detail.agent.profile_photo_url) : null;

  if (loading) {
    return (
      <div className="px-5 pt-5 space-y-3">
        <SkeletonCard />
        <SkeletonCard />
        <SkeletonCard />
      </div>
    );
  }

  return (
    <div className="px-5 pt-5 space-y-4 pb-4">
      <AgentArtKeyframes />
      <section
        className="relative overflow-hidden rounded-[1.75rem] p-5 text-white shadow-ds-md"
        style={{ background: 'var(--ds-admin-hero, linear-gradient(120deg, #0f3d31, #076653))' }}
      >
        <div aria-hidden className="absolute -right-12 -top-14 h-44 w-44 rounded-full border border-white/10 pointer-events-none" />
        <div className="relative z-10 flex items-center justify-between gap-4">
          <div className="min-w-0">
            <p className="text-2xs font-black uppercase tracking-[0.22em] text-ds-admin-lime">Verifikasi KYC</p>
            <h1 className="text-xl font-black tracking-tight mt-1">Verifikasi Agen</h1>
            <p className="text-xs text-white/80 mt-1 leading-relaxed">
              {t("Ensure only trusted partners represent SurePath.", "Pastikan hanya mitra terpercaya yang mewakili SurePath.")}
            </p>
          </div>
          <div className="shrink-0 hidden sm:block">
            <SpotProfile size={68} />
          </div>
        </div>
      </section>

      <div className="relative">
        <Search size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-ds-ink3 pointer-events-none" />
        <input
          value={query}
          onChange={e => setQuery(e.target.value)}
          placeholder="Cari nama / email / kode agen…"
          aria-label="Cari agen"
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

      <AdminSegmentedTabs
        options={STATUS_TABS}
        value={activeStatus}
        onChange={setActiveStatus}
        layoutId="op-agents-tab"
        ariaLabel="Filter status agen"
        className="w-full"
      />

      {listOutdated && <ListOutdated what="Agen" onRetry={() => void load()} />}
      {loadFailed && !listOutdated ? (
        <LoadFailed what="Agen" onRetry={() => void load()} />
      ) : filtered.length === 0 ? (
        <AgentEmpty
          title="Tidak ada agen"
          desc={activeStatus === 'PENDING'
            ? 'Tidak ada agen menunggu verifikasi saat ini.'
            : 'Tidak ada agen pada kategori ini.'}
        />
      ) : (
        <div className="space-y-3">
          {filtered.map(a => {
            const safePhotoUrl = safeExternalUrl(a.profile_photo_url);
            return (
            <div key={a.id} className="p-4 rounded-[1.5rem] border border-ds-border bg-ds-card shadow-ds-sm hover:border-ds-green/40 hover:shadow-ds-md transition-all">
              <div className="flex items-start gap-3">
                {/* Avatar */}
                <div className="w-12 h-12 rounded-2xl overflow-hidden bg-ds-admin-lime-tint flex items-center justify-center shrink-0">
                  {safePhotoUrl ? (
                    <img loading="lazy" src={safePhotoUrl} alt={a.name} className="w-full h-full object-cover" />
                  ) : (
                    <span className="font-black text-ds-admin-forest">{(a.name?.charAt(0) ?? '?').toUpperCase()}</span>
                  )}
                </div>

                {/* Info */}
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-bold text-ds-ink truncate">{a.name}</p>
                  <p className="text-xs text-ds-ink3 truncate">{a.email}</p>
                  <p className="text-2xs text-ds-ink3 mt-0.5 font-mono">{a.agent_code ?? 'SP-AGT-???'}</p>
                  <div className="flex items-center gap-2 mt-2">
                    <span className={`text-2xs font-black uppercase tracking-widest px-2.5 py-0.5 rounded-full ${
                      a.verified
                        ? 'bg-emerald-50 text-ds-green dark:bg-emerald-950/30 dark:text-emerald-400'
                        : 'bg-amber-50 text-ds-amber dark:bg-amber-950/30 dark:text-amber-400'
                    }`}>
                      {a.verified ? 'Terverifikasi' : 'Menunggu'}
                    </span>
                    {a.ktp_document_url && (
                      <span className="text-2xs font-bold text-ds-ink3 flex items-center gap-0.5">
                        <FileText size={10} /> KTP
                      </span>
                    )}
                    {a.agreement && (
                      <span className="text-2xs font-bold text-ds-ink3 flex items-center gap-0.5">
                        <ShieldCheck size={10} /> Agreement
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 mt-3 pt-3 border-t border-ds-border">
                <button
                  type="button"
                  onClick={(e) => { triggerAdminRipple(e); setSelected(a); }}
                  className="adm-ripple adm-press flex-1 py-2 rounded-xl text-xs font-bold bg-ds-card2 text-ds-ink2 flex items-center justify-center gap-1"
                >
                  <Eye size={12} /> Detail
                </button>
                {!a.verified && (
                  <>
                    <button
                      type="button"
                      onClick={(e) => { triggerAdminRipple(e); void handleVerify(a); }}
                      className="adm-ripple adm-press flex-1 py-2 rounded-xl text-xs font-bold bg-ds-admin-forest text-white flex items-center justify-center gap-1"
                    >
                      <CheckCircle2 size={12} /> Verifikasi
                    </button>
                    <button
                      type="button"
                      onClick={(e) => { triggerAdminRipple(e); void handleReject(a); }}
                      className="adm-ripple adm-press flex-1 py-2 rounded-xl text-xs font-bold bg-rose-500 text-white flex items-center justify-center gap-1"
                    >
                      <XCircle size={12} /> Tolak
                    </button>
                  </>
                )}
              </div>
            </div>
            );
          })}
        </div>
      )}

      {/* Agent detail + document viewer sheet */}
      {selected && (
        <OverlayPortal>
        <div className="fixed inset-0 z-50 flex items-end" onClick={() => setSelected(null)}>
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" />
          <div
            className={`relative mx-auto w-full max-w-4xl ${SHEET_BG} rounded-t-3xl shadow-2xl max-h-[92vh] flex flex-col`}
            onClick={e => e.stopPropagation()}
          >
            {/* Drag handle + header */}
            <div className="shrink-0 pt-3 pb-2 bg-inherit">
              <div className="w-12 h-1 bg-gray-300 dark:bg-gray-600 rounded-full mx-auto mb-3" />
              <div className="flex items-center justify-between px-5">
                <h3 className={`text-lg font-black ${SHEET_TEXT}`}>Verifikasi Agen</h3>
                <button
                  onClick={() => setSelected(null)}
                  className={`w-8 h-8 rounded-full ${SHEET_INSET} ${SHEET_TEXT_MUTED} flex items-center justify-center text-lg`}
                  aria-label="Tutup"
                >✕</button>
              </div>
            </div>

            {detailLoading ? (
              <div className="px-5 py-12 flex items-center justify-center">
                <div className="w-8 h-8 rounded-full border-2 border-emerald-500/20 border-t-emerald-500 animate-spin" />
              </div>
            ) : detail ? (
              <>
                <div className="flex-1 overflow-y-auto px-5 pb-44 space-y-5">
                {/* Agent header */}
                <div className={`rounded-2xl p-4 ${SHEET_INSET}`}>
                  <div className="flex items-center gap-3">
                    <div className="w-14 h-14 rounded-2xl overflow-hidden bg-ds-admin-lime-tint flex items-center justify-center shrink-0">
                      {safeDetailPhoto ? (
                        <img loading="lazy" src={safeDetailPhoto} alt={detail.agent.name} className="w-full h-full object-cover" />
                      ) : (
                        <span className="text-xl font-black text-ds-admin-forest">
                          {(detail.agent.name?.charAt(0) ?? '?').toUpperCase()}
                        </span>
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className={`text-base font-black ${SHEET_TEXT}`}>{detail.agent.name}</p>
                      <p className={`text-xs ${SHEET_TEXT_MUTED}`}>{detail.agent.email}</p>
                      <p className={`text-2xs font-bold uppercase tracking-widest ${SHEET_TEXT_MUTED} mt-0.5`}>
                        {detail.agent.agent_code ?? 'SP-AGT-???'}
                      </p>
                    </div>
                    <span className={`text-2xs font-black uppercase tracking-widest px-2.5 py-1 rounded-full ${
                      detail.agent.verified
                        ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-400'
                        : 'bg-amber-100 text-amber-700 dark:bg-amber-950/50 dark:text-amber-400'
                    }`}>
                      {detail.agent.verified ? 'Terverifikasi' : 'Menunggu'}
                    </span>
                  </div>
                </div>

                {/* Personal info */}
                <Section icon={<ModuleIcon id="agents" size={24} />} title="Data Pribadi" sheetText={SHEET_TEXT} sheetMuted={SHEET_TEXT_MUTED} sheetBorder={SHEET_BORDER}>
                  <DetailRow label="Nama" value={detail.agent.name} sheetText={SHEET_TEXT} sheetMuted={SHEET_TEXT_MUTED} />
                  <DetailRow label="Email" value={detail.agent.email} sheetText={SHEET_TEXT} sheetMuted={SHEET_TEXT_MUTED} />
                  <DetailRow label="Telepon" value={detail.agent.phone ?? '-'} icon={<Phone size={11} />} sheetText={SHEET_TEXT} sheetMuted={SHEET_TEXT_MUTED} />
                  <DetailRow label="No. KTP" value={detail.agent.ktp ?? '-'} icon={<CreditCard size={11} />} sheetText={SHEET_TEXT} sheetMuted={SHEET_TEXT_MUTED} />
                  <DetailRow label="Alamat" value={detail.agent.address ?? '-'} icon={<MapPin size={11} />} sheetText={SHEET_TEXT} sheetMuted={SHEET_TEXT_MUTED} />
                  <DetailRow label="Trust Score" value={String(detail.agent.trust_score ?? '-')} icon={<ShieldCheck size={11} />} sheetText={SHEET_TEXT} sheetMuted={SHEET_TEXT_MUTED} />
                  <DetailRow label="Bergabung" value={new Date(detail.agent.created_at).toLocaleString('id-ID')} icon={<Calendar size={11} />} sheetText={SHEET_TEXT} sheetMuted={SHEET_TEXT_MUTED} />
                </Section>

                {/* Documents */}
                <Section icon={<ModuleIcon id="documents" size={24} />} title="Dokumen Upload" sheetText={SHEET_TEXT} sheetMuted={SHEET_TEXT_MUTED} sheetBorder={SHEET_BORDER}>
                  {/* KTP document image */}
                  {resolvedKtpUrl ? (
                    <button
                      type="button"
                      onClick={() => setLightboxUrl(resolvedKtpUrl)}
                      className={`adm-press w-full rounded-xl overflow-hidden border ${SHEET_BORDER}`}
                    >
                      <img
                        src={resolvedKtpUrl}
                        alt="Foto KTP"
                        className="w-full h-48 object-cover"
                      />
                      <div className={`px-3 py-2 flex items-center gap-2 ${SHEET_INSET}`}>
                        <FileText size={12} className={SHEET_TEXT_MUTED} />
                        <span className={`text-xs font-bold ${SHEET_TEXT}`}>Foto KTP</span>
                        <Eye size={12} className={`ml-auto ${SHEET_TEXT_MUTED}`} />
                      </div>
                    </button>
                  ) : (
                    <div className={`p-4 rounded-xl text-center text-xs ${SHEET_INSET} ${SHEET_TEXT_MUTED}`}>
                      <FileText size={24} className="mx-auto mb-2 opacity-40" />
                      KTP belum diupload oleh agen
                    </div>
                  )}

                  {/* Profile photo (smaller, optional) */}
                  {safeDetailPhoto && (
                    <button
                      type="button"
                      onClick={() => setLightboxUrl(safeDetailPhoto)}
                      className={`adm-press mt-2 w-full flex items-center gap-3 p-3 rounded-xl border ${SHEET_BORDER} ${SHEET_INSET}`}
                    >
                      <img loading="lazy" src={safeDetailPhoto} alt="Foto profil" className="w-10 h-10 rounded-full object-cover" />
                      <div className="flex-1 text-left">
                        <p className={`text-xs font-bold ${SHEET_TEXT}`}>Foto Profil</p>
                        <p className={`text-2xs ${SHEET_TEXT_MUTED}`}>Pilih untuk memperbesar</p>
                      </div>
                      <Eye size={12} className={SHEET_TEXT_MUTED} />
                    </button>
                  )}
                </Section>

                {/* v2.44.0: foto verifikasi yang diunggah Mitra sebelum pencairan */}
                <Section icon={<ModuleIcon id="documents" size={24} />} title="Foto Verifikasi Pencairan" sheetText={SHEET_TEXT} sheetMuted={SHEET_TEXT_MUTED} sheetBorder={SHEET_BORDER}>
                  <AgentKycReviewPanel
                    agentId={detail.agent.id}
                    onOpenImage={setLightboxUrl}
                    styles={{ text: SHEET_TEXT, muted: SHEET_TEXT_MUTED, border: SHEET_BORDER, inset: SHEET_INSET }}
                  />
                </Section>

                {/* Agreement */}
                {detail.agreements && detail.agreements.length > 0 ? (
                  <Section icon={<ModuleIcon id="security" size={24} />} title="Surat Perjanjian" sheetText={SHEET_TEXT} sheetMuted={SHEET_TEXT_MUTED} sheetBorder={SHEET_BORDER}>
                    {detail.agreements.map((agr, i) => (
                      <div key={agr.id} className={`p-3 ${SHEET_INSET} ${i > 0 ? 'mt-2 rounded-xl' : ''}`}>
                        <div className="flex items-center justify-between mb-1">
                          <span className={`text-xs font-black ${SHEET_TEXT}`}>{agr.agreement_no}</span>
                          <span className="text-2xs font-bold uppercase tracking-widest px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-400">
                            {agr.doc_version}
                          </span>
                        </div>
                        <DetailRow label="Nama Legal" value={agr.full_name} sheetText={SHEET_TEXT} sheetMuted={SHEET_TEXT_MUTED} />
                        <DetailRow label="KTP (di agreement)" value={agr.ktp_number} sheetText={SHEET_TEXT} sheetMuted={SHEET_TEXT_MUTED} />
                        <DetailRow label="Disetujui" value={new Date(agr.accepted_at).toLocaleString('id-ID')} sheetText={SHEET_TEXT} sheetMuted={SHEET_TEXT_MUTED} />
                        {agr.user_agent && (
                          <DetailRow label="User Agent" value={agr.user_agent.slice(0, 50) + (agr.user_agent.length > 50 ? '…' : '')} sheetText={SHEET_TEXT} sheetMuted={SHEET_TEXT_MUTED} />
                        )}
                      </div>
                    ))}
                  </Section>
                ) : (
                  <div className={`p-4 rounded-xl text-center text-xs ${SHEET_INSET} ${SHEET_TEXT_MUTED} flex items-center justify-center gap-2`}>
                    <AlertCircle size={14} />
                    <span>Agen belum menandatangani surat perjanjian</span>
                  </div>
                )}

                {/* Action buttons — moved to sticky footer */}
                </div>

                {/* Sticky footer with action buttons */}
                {!detail.agent.verified && (
                  <div className={`shrink-0 border-t ${SHEET_BORDER} ${SHEET_BG} px-5 pt-3 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))]`}>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => handleVerify(selected)}
                        className="flex-1 py-3 rounded-xl text-sm font-bold bg-emerald-500 text-white active:scale-95 transition-transform flex items-center justify-center gap-1.5 shadow-lg shadow-emerald-500/30"
                      >
                        <CheckCircle2 size={14} /> Verifikasi Agen
                      </button>
                      <button
                        onClick={() => handleReject(selected)}
                        className="flex-1 py-3 rounded-xl text-sm font-bold bg-rose-500 text-white active:scale-95 transition-transform flex items-center justify-center gap-1.5 shadow-lg shadow-rose-500/30"
                      >
                        <XCircle size={14} /> Tolak
                      </button>
                    </div>
                  </div>
                )}
                {detail.agent.verified && (
                  <div className={`shrink-0 border-t ${SHEET_BORDER} ${SHEET_BG} px-5 pt-3 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))]`}>
                    <div className="flex-1 py-3 rounded-xl text-sm font-bold bg-emerald-50 dark:bg-emerald-950/30 text-ds-green dark:text-emerald-400 flex items-center justify-center gap-1.5">
                      <CheckCircle2 size={14} /> Agen Sudah Diverifikasi
                    </div>
                  </div>
                )}
              </>
            ) : null}
          </div>
        </div>
        </OverlayPortal>
      )}

      {/* Lightbox for documents */}
      {lightboxUrl && (
        <OverlayPortal>
        <div className="fixed inset-0 z-[60] bg-black/95 flex items-center justify-center p-4" onClick={() => setLightboxUrl(null)}>
          <button className="absolute top-4 right-4 w-10 h-10 rounded-full bg-white/10 text-white text-xl flex items-center justify-center" aria-label="Tutup">✕</button>
          <img loading="lazy" src={lightboxUrl} alt="Dokumen" className="max-w-full max-h-full object-contain rounded-xl" />
        </div>
        </OverlayPortal>
      )}
    </div>
  );
};

// ── Sub-components (shared with OperatorOrders) ──────────────────────────────

const Section: React.FC<{
  icon: React.ReactNode;
  title: string;
  sheetText: string;
  sheetMuted: string;
  sheetBorder: string;
  children: React.ReactNode;
}> = ({ icon, title, sheetText, sheetMuted, sheetBorder, children }) => {
  void sheetMuted;
  return (
    <div>
      <div className="flex items-center gap-2 mb-2">
        <div className="w-8 h-8 rounded-lg bg-emerald-100 dark:bg-emerald-950/40 flex items-center justify-center text-ds-green dark:text-emerald-400">
          {icon}
        </div>
        <h4 className={`text-xs font-black uppercase tracking-widest ${sheetText}`}>{title}</h4>
      </div>
      <div className={`rounded-xl border ${sheetBorder} overflow-hidden divide-y ${sheetBorder}`}>
        {children}
      </div>
    </div>
  );
};

const DetailRow: React.FC<{
  label: string;
  value: string;
  icon?: React.ReactNode;
  sheetText: string;
  sheetMuted: string;
}> = ({ label, value, icon, sheetText, sheetMuted }) => (
  <div className="flex justify-between items-center gap-3 px-3 py-2.5 bg-white dark:bg-[#0F1829]">
    <span className={`text-2xs font-bold uppercase tracking-widest ${sheetMuted} flex items-center gap-1.5`}>
      {icon}{label}
    </span>
    <span className={`text-xs font-medium text-right break-all ${sheetText} max-w-[60%]`}>{value}</span>
  </div>
);

export default OperatorAgents;

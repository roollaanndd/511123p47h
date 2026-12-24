
import React, { useState, useEffect, useCallback } from 'react';
import { ShieldCheck, ArrowUpRight, Search, FileText, CheckCircle, Check, ShieldAlert, RefreshCw, Globe, FileDown, Upload, Plus, UserPlus, ChevronDown, Pencil, X, Clock, AlertCircle, Send, Sparkles, KeyRound, Copy, MailCheck, Trash2, MoreVertical, Loader2 } from 'lucide-react';
import { db, CustomProduct, User } from '../../db';
import {
  getAllAgents, getAllClaims, updateAgentVerification, updateAgentCommissionRate, setUserSuspended,
  updateAgentTier, getTierChangeRequests, evaluateAgentTier,
  callGateway,
  type SpUser, type SpClaim,
  getAdminWithdrawals, approveWithdrawal, rejectWithdrawal, triggerDisbursement,
  type Withdrawal,
  registerAgent,
  sendMitraPasswordReset, setMitraTempPassword,
  adminUpdateUserProfile, adminDeleteUser,
  getSecurityStats, getSessionActivityByHour,
  getAdminPayments,
} from '../../services/supabaseService';
import { useToast } from '../ui';
import { AdminEmptyState, AdminErrorBanner, AdminPageHeader, AdminStatusBadge } from './adminUI';
import { FilterBar } from './shared/FilterBar';
import { DetailDrawer } from './shared/DetailDrawer';
import AddUserWizard, { type WizardCredential } from './AddUserWizard';
import LinkInsurerModal from './LinkInsurerModal';
import { DataTable, type DataTableColumn } from './shared/DataTable';
import { ClaimDecisionDialog, type ClaimDecision } from './ClaimDecisionDialog';
import { filterAgents, countAgentStatuses, agentStatus, AGENT_STATUS_LABEL, type AgentStatusFilter, type DirectoryAgent } from './agentDirectory';
import { CLAIM_STATUS_META } from '../../lib/statusMeta';
import { safeAdminUrl } from '../../services/adminSecurity';
import { PERMISSION_MENU_IDS, defaultPermissionsFor, SP_ROLE_PERMISSIONS_KEY } from './navigation';
import { formatIDR } from '../car-wizard/WizardUI';
import { UserRole } from '../../types';
import { AdminModal } from './shared/AdminModal';
import { useTierDefinitions, getTierByCode } from '../../hooks/useTierDefinitions';
import type { BackupRecord } from '../../services/backupService';
import { listBackups, performBackup, downloadBackup, MIN_BACKUP_PASSPHRASE } from '../../services/backupService';

const Card: React.FC<{ children?: React.ReactNode, className?: string, onClick?: () => void }> = ({ children, className = "", onClick }) => (
  <div onClick={onClick} className={`p-8 bg-ds-card2 border border-ds-border rounded-[3rem] relative overflow-hidden backdrop-blur-sm group hover:border-emerald-500/30 transition-all duration-500 shadow-xl ${className}`}>
    {children}
  </div>
);

// ── User/Agent detail modal ──────────────────────────────────────────────────
import { getAdminUser } from '../../services/supabaseService';
import { SecureDocLink, SecureDocImage } from '../shared/SecureDoc';
import ModuleIcon from '../shared/ModuleIcon';

const UserDetailModal: React.FC<{ userId: string; onClose: () => void }> = ({ userId, onClose }) => {
  const [user, setUser] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [imgError, setImgError] = useState<Record<string, boolean>>({});

  useEffect(() => {
    getAdminUser(userId).then(d => { setUser(d); setLoading(false); });
  }, [userId]);

  // Refine v2.7.57: Field berbentuk kartu kecil dengan teks yang terbaca
  // (sebelumnya label 2xs + nilai text-xs di grid rapat — terasa penuh dan
  // "tidak fit", terutama di layar sempit), grid responsif 1→2 kolom.
  const Field: React.FC<{ label: string; value?: string | number | null; mono?: boolean }> = ({ label, value, mono }) => (
    <div className="min-w-0 rounded-2xl border border-ds-border bg-ds-card2 px-4 py-3">
      <p className="text-2xs font-black uppercase tracking-widest text-ds-ink3">{label}</p>
      <p className={`mt-1 text-sm font-bold text-ds-ink break-words ${mono ? 'font-mono' : ''}`}>
        {value || <span className="font-medium text-ds-ink2">—</span>}
      </p>
    </div>
  );

  const SectionTitle: React.FC<{ children: React.ReactNode }> = ({ children }) => (
    <p className="flex items-center gap-2 text-2xs font-black uppercase tracking-[0.2em] text-ds-ink3">
      <span className="inline-block h-1.5 w-1.5 rounded-full bg-emerald-500/70" />{children}
    </p>
  );

  const statusMeta = user
    ? user.is_suspended
      ? { label: 'Suspended', cls: 'bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/20' }
      : user.verified
        ? { label: 'Aktif', cls: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20' }
        : { label: 'Pending Verifikasi', cls: 'bg-amber-500/10 text-amber-800 dark:text-amber-400 border-amber-500/20' }
    : null;

  return (
    <DetailDrawer
      open
      onClose={onClose}
      title={user?.name ?? 'Detail Pengguna'}
      subtitle={user?.email}
      headerExtra={statusMeta && (
        <span className={`rounded-full border px-2.5 py-1 text-2xs font-black uppercase tracking-widest ${statusMeta.cls}`}>
          {statusMeta.label}
        </span>
      )}
    >
        {loading ? (
          <div className="flex justify-center py-16">
            <div className="w-8 h-8 rounded-full border-4 border-emerald-500/20 border-t-emerald-500 animate-spin" />
          </div>
        ) : !user ? (
          <div className="text-center py-12 text-ds-ink3 text-sm font-bold">Data tidak ditemukan.</div>
        ) : (
          <div className="space-y-7">
            {/* Dokumen */}
            <div className="space-y-3">
              <SectionTitle>Dokumen</SectionTitle>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Profile photo */}
                <div className="space-y-2">
                  <p className="text-2xs font-bold uppercase tracking-widest text-ds-ink3">Foto Profil</p>
                  {user.profile_photo_url && !imgError['profile'] ? (
                    <img
                      src={user.profile_photo_url}
                      alt="Foto profil"
                      className="h-40 w-full object-cover rounded-2xl border border-ds-border"
                      onError={() => setImgError(p => ({ ...p, profile: true }))}
                    />
                  ) : (
                    <div className="flex h-40 w-full items-center justify-center rounded-2xl border border-ds-border bg-ds-card2">
                      <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-emerald-500/10 font-black text-2xl text-ds-green">
                        {user.name?.charAt(0)?.toUpperCase() ?? '?'}
                      </div>
                    </div>
                  )}
                </div>
                {/* KTP document */}
                <div className="space-y-2">
                  <p className="text-2xs font-bold uppercase tracking-widest text-ds-ink3">Dokumen KTP</p>
                  {user.ktp_document_url ? (
                    <SecureDocLink url={user.ktp_document_url} className="block w-full">
                      <SecureDocImage
                        url={user.ktp_document_url}
                        alt="KTP"
                        className="h-40 w-full object-cover rounded-2xl border border-ds-border transition-opacity hover:opacity-80"
                      />
                    </SecureDocLink>
                  ) : (
                    <div className="flex h-40 w-full items-center justify-center rounded-2xl border border-ds-border bg-ds-card2 text-xs font-bold text-ds-ink2">
                      Belum ada dokumen
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Data pribadi */}
            <div className="space-y-3">
              <SectionTitle>Data Pribadi</SectionTitle>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Field label="Nama Lengkap" value={user.name} />
                <Field label="Email" value={user.email} mono />
                <Field label="No. Telepon" value={user.phone} mono />
                <Field label="Role" value={String(user.role ?? '').replace('_', ' ')} />
                <Field label="No. KTP" value={user.ktp} mono />
                <Field label="Alamat" value={user.address} />
                <Field label="Tanggal Daftar" value={user.created_at ? new Date(user.created_at).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : null} />
              </div>
            </div>

            {/* Data mitra */}
            {user.role === 'AGENT' && (
              <div className="space-y-3">
                <SectionTitle>Data Mitra</SectionTitle>
                <div className="rounded-2xl border border-emerald-500/20 bg-emerald-500/5 p-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <Field label="Kode Mitra" value={user.agent_code} mono />
                    <Field label="Kode Referral" value={user.referral_code} mono />
                    <Field label="Tier" value={user.tier ?? 'Standard'} />
                    <Field label="Komisi cadangan (produk tanpa tarif)" value={user.commission_rate != null ? `${(user.commission_rate * 100).toFixed(0)}%` : null} />
                    <Field label="Target Bulanan" value={user.monthly_target ? `Rp ${Number(user.monthly_target).toLocaleString('id-ID')}` : null} />
                    <Field label="Trust Score" value={user.trust_score != null ? String(user.trust_score) : null} />
                    {user.upline_id && <Field label="Upline ID" value={user.upline_id} mono />}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
    </DetailDrawer>
  );
};

// ── Claim photo-fraud detail modal ───────────────────────────────────────────

const CLAIM_FRAUD_VERDICT_META: Record<string, { label: string; color: string; Icon: any }> = {
  CLEAN:           { label: 'Foto Bersih — Tidak Ada Indikasi Fraud', color: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20', Icon: ShieldCheck },
  REVIEW_REQUIRED: { label: 'Perlu Tinjauan Manual',                  color: 'bg-amber-500/10 text-amber-800 dark:text-amber-400 border-amber-500/20',       Icon: AlertCircle },
  REJECTED:        { label: 'Risiko Fraud Tinggi',                    color: 'bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/20',          Icon: ShieldAlert },
};

const PHOTO_VERDICT_BADGE: Record<string, string> = {
  CLEAN:     'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400',
  FLAGGED:   'bg-amber-500/10 text-amber-800 dark:text-amber-400',
  HIGH_RISK: 'bg-rose-500/10 text-rose-700 dark:text-rose-300',
};

const ClaimDetailModal: React.FC<{ claim: SpClaim; claims: SpClaim[]; onClose: () => void; onSelectClaim: (c: SpClaim) => void }> = ({ claim, claims, onClose, onSelectClaim }) => {
  const photos: string[] = (claim as any).photo_urls?.length ? (claim as any).photo_urls : ((claim as any).photos ?? []);
  const reports: any[] = (claim as any).ai_photo_reports ?? [];
  const verdictMeta = claim.ai_fraud_verdict ? CLAIM_FRAUD_VERDICT_META[claim.ai_fraud_verdict] : null;

  return (
    <DetailDrawer
      open
      onClose={onClose}
      title={claim.claim_number ?? claim.id.slice(0, 8)}
      subtitle={`${claim.client_name ?? '—'} · ${claim.product_type ?? '—'}`}
      headerExtra={<AdminStatusBadge status={claim.status} map={CLAIM_STATUS_META} size="xs" />}
    >
      <div className="space-y-6">
          {verdictMeta && (
            <div className={`p-5 rounded-2xl border flex items-center gap-4 ${verdictMeta.color}`}>
              <verdictMeta.Icon size={26} className="shrink-0" />
              <div className="flex-1">
                <p className="text-xs font-black uppercase tracking-widest">{verdictMeta.label}</p>
                <p className="text-2xs font-bold opacity-70 mt-0.5">
                  Skor fraud: {claim.ai_fraud_score ?? '—'}/100
                  {claim.ai_analyzed_at ? ` · Dianalisa ${new Date(claim.ai_analyzed_at).toLocaleString('id-ID')}` : ''}
                </p>
              </div>
            </div>
          )}

          {photos.length > 0 && (
            <div className="space-y-2">
              <p className="text-2xs font-black uppercase tracking-[0.25em] text-ds-ink3">Foto ({photos.length})</p>
              <div className="grid grid-cols-3 gap-3">
                {photos.map((url: string, i: number) => {
                  const safeUrl = safeAdminUrl(url);
                  if (!safeUrl) return null;
                  return (
                    <SecureDocLink key={i} url={safeUrl} className="block w-full">
                      <SecureDocImage url={safeUrl} alt={`claim-photo-${i}`} className="w-full aspect-square object-cover rounded-2xl border border-ds-border hover:opacity-80 transition-opacity" />
                    </SecureDocLink>
                  );
                })}
              </div>
            </div>
          )}

          {reports.length > 0 && (
            <div className="space-y-2">
              <p className="text-2xs font-black uppercase tracking-[0.25em] text-ds-ink3">Laporan Forensik Per Foto</p>
              <div className="space-y-3">
                {reports.map((r: any, i: number) => {
                  const badge = PHOTO_VERDICT_BADGE[r.verdict] ?? PHOTO_VERDICT_BADGE.CLEAN;
                  const matched = r.duplicate?.isDuplicate ? claims.find(c => c.id === r.duplicate.matchedSourceId) : null;
                  return (
                    <div key={i} className="p-4 bg-ds-card2 border border-ds-border rounded-2xl space-y-2">
                      <div className="flex items-center justify-between">
                        <p className="text-2xs font-black uppercase text-ds-ink">Foto {r.photoIndex + 1}</p>
                        <span className={`px-2 py-0.5 rounded text-2xs font-black uppercase ${badge}`}>{r.verdict}</span>
                      </div>
                      <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-2xs text-ds-ink3 font-bold">
                        <span>Skor Keaslian: {r.ai?.authenticityScore ?? '—'}/100</span>
                        <span>Plat Terlihat: {r.ai?.plateVisible ? 'Ya' : 'Tidak'}</span>
                        <span>Foto Layar: {r.ai?.isScreenPhoto ? 'Ya' : 'Tidak'}</span>
                        <span>Foto Stok: {r.ai?.isStockOrDownloaded ? 'Ya' : 'Tidak'}</span>
                        <span>Metadata EXIF: {r.exif?.hasExif ? 'Ada' : 'Tidak ada'}</span>
                        {r.exif?.editingSoftware && <span className="text-rose-700 dark:text-rose-300">Software Editing: {r.exif.editingSoftware}</span>}
                      </div>
                      {r.duplicate?.isDuplicate && (
                        <div className="p-2 bg-rose-500/10 rounded-xl text-2xs font-bold text-rose-700 dark:text-rose-300 flex items-center justify-between gap-2">
                          <span>Mirip {r.duplicate.similarity}% dengan foto {r.duplicate.matchedSourceType === 'SURVEY' ? 'survei' : 'klaim'} lain{matched ? ` (${matched.claim_number ?? matched.id.slice(0, 8)})` : ''}</span>
                          {matched && (
                            <button onClick={() => onSelectClaim(matched)} className="px-2 py-1 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 shrink-0">Lihat</button>
                          )}
                        </div>
                      )}
                      {r.flagReasons?.length > 0 && (
                        <ul className="space-y-0.5">
                          {r.flagReasons.map((reason: string, ri: number) => (
                            <li key={ri} className="text-2xs text-amber-800 dark:text-amber-400">• {reason}</li>
                          ))}
                        </ul>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-x-6 gap-y-4 pt-4 border-t border-ds-border">
            <div className="space-y-0.5">
              <p className="text-2xs font-black uppercase tracking-[0.25em] text-ds-ink3">Status</p>
              <p className="text-xs font-bold text-ds-ink">{STATUS_LABEL[claim.status] ?? claim.status}</p>
            </div>
            <div className="space-y-0.5">
              <p className="text-2xs font-black uppercase tracking-[0.25em] text-ds-ink3">Estimasi</p>
              <p className="text-xs font-bold text-ds-ink">{claim.amount_estimated ? formatIDR(claim.amount_estimated) : '—'}</p>
            </div>
            <div className="space-y-0.5 col-span-2">
              <p className="text-2xs font-black uppercase tracking-[0.25em] text-ds-ink3">Kronologi</p>
              <p className="text-xs font-bold text-ds-ink leading-relaxed">{claim.chronology || '—'}</p>
            </div>
            {claim.adjuster_notes && (
              <div className="space-y-0.5 col-span-2">
                <p className="text-2xs font-semibold text-ds-ink3">Catatan keputusan</p>
                <p className="text-xs font-bold text-ds-ink leading-relaxed whitespace-pre-line">{claim.adjuster_notes}</p>
              </div>
            )}
          </div>
      </div>
    </DetailDrawer>
  );
};

export const Badge = ({ children, color = "primary" }: { children?: React.ReactNode, color?: string }) => {
  const styles: any = {
    primary: "bg-emerald-500/10 text-ds-green border-emerald-500/20",
    blue: "bg-blue-500/10 text-blue-700 dark:text-blue-300 border-blue-500/20",
    rose: "bg-rose-500/10 text-rose-700 dark:text-rose-200 border-rose-500/20",
    yellow: "bg-yellow-500/10 text-yellow-800 dark:text-yellow-300 border-yellow-500/20",
    emerald: "bg-emerald-500/10 text-ds-green border-emerald-500/20",
    indigo: "bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 border-indigo-500/20",
  };
  return (
    <span className={`px-2.5 py-1 rounded-lg text-2xs font-black uppercase tracking-widest border ${styles[color] || styles.primary}`}>
      {children}
    </span>
  );
};

const PLATFORM_PRODUCT_ICON: Record<string, string> = {
  car: 'car_protection', travel: 'travel_safe', pa: 'personal_safety', mpar: 'item_shield', 'health-ind': 'family_health',
};

const StatCard = ({ label, value, trend, iconId, color }: any) => (
  <Card>
    <div className="flex justify-between items-start mb-6">
      <div className={`w-12 h-12 rounded-2xl flex items-center justify-center shadow-inner ${color}`}>
        <ModuleIcon id={iconId} size={34} />
      </div>
      {trend && (
        <div className={`flex items-center gap-1 text-2xs font-black ${trend.startsWith('+') ? 'text-ds-green' : 'text-rose-700 dark:text-rose-200'}`}>
          {trend} <ArrowUpRight size={14} className={trend.startsWith('-') ? 'rotate-90' : ''} />
        </div>
      )}
    </div>
    <p className="text-3xl font-black tracking-tighter leading-none mb-2">{value}</p>
    <p className="text-2xs font-bold text-ds-ink3 uppercase tracking-widest">{label}</p>
  </Card>
);

// ── Partner Directory (merged from the former BizAdminView "users" menu) ────
//
// Menu cleanup 2026-10-26: the standalone "Pengguna" menu item duplicated
// "Kelola Akun" (both listing admin_list_users). This component preserves the
// one thing that view uniquely offered — the real GWP/commission leaderboard
// aggregated from sp_commissions — as a tab inside UserManagementView, so the
// canonical user screen is the single destination. Same data source
// (admin_list_users + admin_list_commissions via the data-gateway), restyled
// on ds tokens, with proper loading/empty/error states and no fabricated
// stats (the old isDashboard block claimed "Conversion Rate 18.4%" — dead
// code, deleted with it).
export const PartnerDirectorySection: React.FC = () => {
  const [rows, setRows] = useState<Array<{
    id: string; name?: string; email?: string; phone?: string; role?: string;
    totalSales: number; totalCommission: number;
  }>>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [usersRes, commRes] = await Promise.all([
        callGateway('admin_list_users', { limit: 500 }),
        callGateway('admin_list_commissions', { limit: 500 }),
      ]);
      const allUsers: any[] = (usersRes as any)?.data ?? [];
      const commissions: any[] = (commRes as any)?.data ?? [];

      const stats: Record<string, { sales: number; commission: number }> = {};
      commissions.forEach(c => {
        const aid = c.agent_id;
        if (!aid) return;
        if (!stats[aid]) stats[aid] = { sales: 0, commission: 0 };
        stats[aid].sales += c.premium_amount ?? 0;
        stats[aid].commission += c.commission_amount ?? 0;
      });

      setRows(allUsers
        .map(u => ({ ...u, totalSales: stats[u.id]?.sales || 0, totalCommission: stats[u.id]?.commission || 0 }))
        .sort((a, b) => b.totalSales - a.totalSales));
    } catch (e: any) {
      setLoadError(e?.message ?? 'Gagal memuat data partner.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const filtered = searchTerm
    ? rows.filter(u =>
        (u.name ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
        (u.email ?? '').toLowerCase().includes(searchTerm.toLowerCase()))
    : rows;
  const activeSellers = rows.filter(u => u.totalSales > 0).length;

  return (
    <div className="rounded-2xl border bg-ds-card border-ds-border shadow-ds-sm overflow-hidden">
      <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-3 p-5 border-b border-ds-border">
        <div>
          <h3 className="text-xs font-black uppercase tracking-widest text-ds-ink">Direktori Partner (Top Aktif)</h3>
          <p className="text-2xs font-bold text-ds-ink3 uppercase tracking-widest mt-1">
            {rows.length} terdaftar · {activeSellers} pernah menjual · GWP & komisi nyata dari sp_commissions
          </p>
        </div>
        <div className="relative">
          <Search size={14} className="text-ds-ink3 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Cari nama atau email…"
            className="pl-9 pr-4 py-2 bg-ds-card2 border border-ds-border rounded-xl text-xs text-ds-ink focus:outline-none focus:border-ds-green transition-all font-mono"
            value={searchTerm}
            onChange={e => setSearchTerm(e.target.value)}
          />
        </div>
      </div>

      {loadError && (
        <div className="px-5 pt-4">
          <AdminErrorBanner message={loadError} onRetry={load} retrying={loading} />
        </div>
      )}

      {loading && rows.length === 0 ? (
        <div className="flex justify-center py-14">
          <div className="w-8 h-8 rounded-full border-4 border-ds-green/20 border-t-ds-green animate-spin" />
        </div>
      ) : filtered.length === 0 ? (
        <AdminEmptyState
          illustration="clients"
          title="Tidak ada partner"
          hint="Belum ada pengguna yang cocok dengan pencarian Anda."
        />
      ) : (
        <div className="overflow-x-auto no-scrollbar">
          <table className="w-full text-left whitespace-nowrap">
            <thead>
              <tr className="border-b border-ds-border text-2xs font-black uppercase text-ds-ink3 tracking-[0.2em]">
                <th className="py-3.5 pl-5">Partner</th>
                <th className="py-3.5">Role</th>
                <th className="py-3.5">No. HP</th>
                <th className="py-3.5">Sales (GWP)</th>
                <th className="py-3.5">Komisi</th>
                <th className="py-3.5 text-right pr-5">Status</th>
              </tr>
            </thead>
            <tbody className="text-xs">
              {filtered.slice(0, 200).map((u, i) => (
                <tr key={u.id ?? i} className="border-b border-ds-border hover:bg-ds-card2 transition-colors">
                  <td className="py-3 pl-5">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-full bg-ds-green-tint text-ds-green flex items-center justify-center font-black text-xs flex-shrink-0">
                        {(u.name ?? '?')[0].toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-black text-ds-ink truncate max-w-[160px]">{u.name ?? '—'}</p>
                        <p className="text-2xs text-ds-ink3 truncate max-w-[160px]">{u.email}</p>
                      </div>
                    </div>
                  </td>
                  <td className="py-3 text-2xs font-bold uppercase tracking-wide text-ds-ink2">{u.role?.replace('_', ' ') ?? '—'}</td>
                  <td className="py-3 font-mono text-2xs text-ds-ink3">{u.phone || '—'}</td>
                  <td className="py-3 font-black text-ds-green">{formatIDR(u.totalSales || 0)}</td>
                  <td className="py-3 font-black text-ds-amber">{formatIDR(u.totalCommission || 0)}</td>
                  <td className="py-3 text-right pr-5">
                    <span className={`px-2 py-0.5 rounded-full text-2xs font-black uppercase tracking-widest border ${
                      u.totalSales > 0
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : 'bg-gray-100 text-gray-500 border-gray-200'
                    }`}>
                      {u.totalSales > 0 ? 'Active Seller' : 'Terdaftar'}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {filtered.length > 200 && (
            <div className="p-4 text-center text-xs text-ds-ink3 font-bold uppercase tracking-widest border-t border-ds-border">
              Menampilkan Top 200 dari {filtered.length} partner. Gunakan pencarian untuk lainnya.
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export const SecurityView = () => {
  const [sessionActivity, setSessionActivity] = useState<Array<{ hour: number; count: number }>>([]);
  const [secStats, setSecStats] = useState<{ failedLogins24h: number; activeSessionsCount: number; lastLoginAt: string | null; blockedEntries: Array<{ email: string; attempts: number; until: number }> } | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [stats, activity] = await Promise.all([
        getSecurityStats(),
        getSessionActivityByHour(),
      ]);
      setSecStats(stats);
      setSessionActivity(activity);
    } catch {
      setLoadError('Gagal memuat data keamanan. Coba lagi nanti.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    const interval = setInterval(load, 60000);
    return () => clearInterval(interval);
  }, [load]);

  const maxActivity = Math.max(...sessionActivity.map(s => s.count), 1);

  return (
    <div className="space-y-8 animate-fade-in relative">
       {loadError && (
         <div role="alert" className="rounded-2xl border border-red-500/30 bg-red-500/10 p-4 flex flex-wrap items-center justify-between gap-3">
           <p className="text-sm text-red-700 dark:text-red-300">Data keamanan gagal dimuat: {loadError}</p>
           <button type="button" onClick={() => void load()} disabled={loading} className="rounded-xl border border-ds-border px-3 py-2 text-xs font-bold disabled:opacity-50">
             {loading ? 'Memuat…' : 'Coba lagi'}
           </button>
         </div>
       )}
       {/* FIX 2026-10-26 (audit: fabricated data): the "Latensi Server" and
           "Uptime Server" cards rendered hardcoded "N/A" forever — dead
           metrics kept for layout. Removed instead of faking values; the grid
           now shows only what getSecurityStats actually measures. */}
       <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <StatCard
            label="Login Gagal (24 jam)"
            value={loading ? '…' : (secStats?.failedLogins24h ?? 0).toString()}
            iconId="security"
            color="bg-emerald-500/10 text-ds-green"
          />
          <StatCard
            label="Sesi Aktif (5 mnt)"
            value={loading ? '…' : (secStats?.activeSessionsCount ?? 0).toString()}
            iconId="activity_log"
            color="bg-blue-500/10 text-blue-700 dark:text-blue-300"
          />
       </div>

       <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <Card className="lg:col-span-2">
             <div className="flex justify-between items-center mb-10">
                <div className="flex items-center gap-4">
                   <div className="w-11 h-11 bg-emerald-500/10 rounded-xl flex items-center justify-center text-ds-green"><ModuleIcon id="activity_log" size={30}/></div>
                   <div>
                      <h3 className="font-black uppercase tracking-widest text-sm">Aktivitas Sesi Per Jam (24j)</h3>
                      <p className="text-2xs font-bold text-ds-ink3 uppercase tracking-[0.2em] mt-1">Berdasarkan data sp_user_sessions nyata</p>
                   </div>
                </div>
             </div>

             <div className="h-56 flex items-end gap-1 px-2 border-b border-ds-border pb-1">
                {sessionActivity.length > 0
                  ? sessionActivity.map((s, i) => {
                      const pct = (s.count / maxActivity) * 100;
                      return (
                        <div
                          key={i}
                          className="flex-1 bg-emerald-500 transition-all duration-700 rounded-t-sm"
                          style={{
                            height: `${Math.max(pct, 2)}%`,
                            opacity: 0.15 + (i / 24) * 0.85,
                            boxShadow: pct > 70 ? '0 0 15px rgba(78,154,58,0.3)' : 'none',
                          }}
                          title={`${s.hour}:00 — ${s.count} sesi`}
                        />
                      );
                    })
                  : Array(24).fill(0).map((_, i) => (
                      <div key={i} className="flex-1 bg-ds-card2 rounded-t-sm" style={{ height: '8%' }} />
                    ))
                }
             </div>
             <div className="flex justify-between mt-2 px-2">
               <span className="text-2xs text-ds-ink2">00:00</span>
               <span className="text-2xs text-ds-ink2">12:00</span>
               <span className="text-2xs text-ds-ink2">23:00</span>
             </div>
          </Card>

          <Card>
             <div className="flex items-center justify-between mb-8">
                <div className="flex items-center gap-4">
                   <div className="w-11 h-11 bg-rose-500/10 rounded-xl flex items-center justify-center text-rose-700 dark:text-rose-200"><ModuleIcon id="security" size={30}/></div>
                   <h3 className="font-black uppercase tracking-widest text-sm">Blokir Login</h3>
                </div>
                <Badge color="rose">Real Data</Badge>
             </div>
             {loading ? (
               <p className="text-xs text-ds-ink3">Memuat…</p>
             ) : secStats && secStats.blockedEntries.length > 0 ? (
               <div className="space-y-3">
                 {secStats.blockedEntries.slice(0, 5).map((entry, i) => (
                   <div key={i} className={`p-4 bg-ds-card2 border border-ds-border rounded-2xl flex items-center justify-between hover:bg-ds-card2 transition-all ${i === 0 ? 'border-emerald-500/40 bg-emerald-500/5' : ''}`}>
                     <div className="space-y-1 overflow-hidden">
                       <div className="flex items-center gap-2">
                         <Badge color="rose">RATE LIMIT</Badge>
                         <span className="text-2xs font-mono text-ds-ink3 truncate">{entry.email}</span>
                       </div>
                       <p className="text-2xs font-bold text-ds-ink3 uppercase tracking-widest">
                         {entry.attempts} percobaan · {entry.until > Date.now() ? `Diblokir ${Math.ceil((entry.until - Date.now()) / 60000)} mnt` : 'Kadaluarsa'}
                       </p>
                     </div>
                     <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${i === 0 ? 'bg-emerald-500 text-white' : 'bg-emerald-500/10 text-ds-green'}`}>
                       <Check size={16} strokeWidth={3} />
                     </div>
                   </div>
                 ))}
               </div>
             ) : (
               <div className="space-y-3">
                 <p className="text-xs text-ds-ink3 py-4 text-center">Tidak ada blokir aktif</p>
                 {secStats?.lastLoginAt && (
                   <p className="text-2xs text-ds-ink2 text-center uppercase tracking-widest">
                     Login terakhir: {new Date(secStats.lastLoginAt).toLocaleString('id-ID')}
                   </p>
                 )}
               </div>
             )}
          </Card>
       </div>
    </div>
  );
};

// ── Backup View ──────────────────────────────────────────────────────────────

const BackupView: React.FC = () => {
  // v2.71.0 — hanya manual, hanya MASTER_ADMIN (dicek oleh SettingsView dan
  // server), wajib kata sandi enkripsi. Tidak ada lagi backup otomatis.
  const [backups, setBackups] = useState<BackupRecord[]>([]);
  const [running, setRunning] = useState(false);
  const [pass, setPass] = useState('');
  const [pass2, setPass2] = useState('');
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const last = backups[0]?.created_at ? new Date(backups[0].created_at) : null;
  const passOk = pass.length >= MIN_BACKUP_PASSPHRASE && pass === pass2;

  const load = async () => {
    try {
      setBackups(await listBackups());
    } catch (e) {
      console.error('BackupView load error:', e);
      setBackups([]);
    }
  };
  useEffect(() => { load(); }, []);

  const handleRunBackup = async () => {
    if (!passOk) return;
    setRunning(true);
    setMessage(null);
    try {
      const r = await performBackup(pass);
      if (r.success) {
        setMessage({ ok: true, text: `Backup terenkripsi tersimpan (${(r.sizeBytes / 1024).toFixed(0)} KB). Simpan kata sandinya di tempat aman; tanpa itu backup tidak bisa dibuka.` });
        setPass(''); setPass2('');
        await load();
      } else {
        setMessage({ ok: false, text: `Backup gagal: ${r.error ?? 'alasan tidak diketahui'}` });
      }
    } finally {
      setRunning(false);
    }
  };

  const handleDownload = (id: number | string) => downloadBackup(id);

  return (
    <div className="rounded-2xl bg-ds-card2 border border-ds-border p-6 space-y-4">
      {/* Header row */}
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 flex items-center justify-center flex-shrink-0">
            <ModuleIcon id="security" size={30} />
          </div>
          <div>
            <p className="font-black uppercase text-sm text-ds-ink">Backup Data</p>
            <p className="text-2xs font-bold text-ds-ink3">
              Manual dan terenkripsi. Terakhir: {last ? last.toLocaleString('id-ID') : 'belum pernah'}
            </p>
          </div>
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] items-end">
        <label className="text-2xs font-bold text-ds-ink2 space-y-1">
          <span>Kata sandi enkripsi (minimal {MIN_BACKUP_PASSPHRASE} karakter)</span>
          <input type="password" autoComplete="new-password" value={pass} onChange={e => setPass(e.target.value)}
            className="w-full rounded-xl border border-ds-border bg-ds-card px-3 py-2 text-sm text-ds-ink" />
        </label>
        <label className="text-2xs font-bold text-ds-ink2 space-y-1">
          <span>Ulangi kata sandi</span>
          <input type="password" autoComplete="new-password" value={pass2} onChange={e => setPass2(e.target.value)}
            className="w-full rounded-xl border border-ds-border bg-ds-card px-3 py-2 text-sm text-ds-ink" />
        </label>
        <button
          onClick={handleRunBackup}
          disabled={running || !passOk}
          className="flex items-center justify-center gap-2 px-5 py-2.5 rounded-2xl text-xs font-bold transition-all bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-40 disabled:cursor-not-allowed"
        >
          <RefreshCw size={13} className={running ? 'animate-spin' : ''} />
          {running ? 'Membuat backup…' : 'Buat backup'}
        </button>
      </div>
      {pass2.length > 0 && pass !== pass2 && (
        <p className="text-xs font-semibold text-rose-700 dark:text-rose-300">Kedua kata sandi belum sama.</p>
      )}
      {message && (
        <p role="status" className={`text-xs font-semibold ${message.ok ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-700 dark:text-rose-300'}`}>{message.text}</p>
      )}
      <p className="text-2xs text-ds-ink3">
        Backup lama yang dibuat otomatis sebelum v2.71.0 mungkin berisi data tanpa enkripsi dan masih ada di tabel backups.
      </p>

      {/* Table */}
      {backups.length === 0 ? (
        <p className="text-center text-xs text-ds-ink2 font-bold py-6">Belum ada backup.</p>
      ) : (
        <div className="overflow-x-auto no-scrollbar">
          <table className="w-full text-left whitespace-nowrap min-w-[580px]">
            <thead>
              <tr className="border-b border-ds-border text-2xs font-black uppercase text-ds-ink3 tracking-[0.2em]">
                <th className="py-3 pr-4">Waktu</th>
                <th className="py-3 pr-4">Jenis</th>
                <th className="py-3 pr-4">Tabel</th>
                <th className="py-3 pr-4">Ukuran (KB)</th>
                <th className="py-3 pr-4">Checksum</th>
                <th className="py-3 text-right">Unduh</th>
              </tr>
            </thead>
            <tbody>
              {backups.map(b => (
                <tr key={b.id} className="border-b border-ds-border hover:bg-ds-card2 transition-colors text-xs">
                  <td className="py-3 pr-4 font-mono text-ds-ink2 text-2xs">{new Date(b.created_at).toLocaleString('id-ID')}</td>
                  <td className="py-3 pr-4">
                    <span className={`px-2 py-0.5 rounded-full text-2xs font-black uppercase tracking-widest ${b.backup_type === 'AUTO' ? 'bg-amber-500/10 text-amber-800 dark:text-amber-300' : 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'}`}>
                      {b.backup_type}
                    </span>
                  </td>
                  <td className="py-3 pr-4 text-ds-ink3 font-mono text-2xs">{b.tables_list?.length ?? 0}</td>
                  <td className="py-3 pr-4 text-ds-ink3 font-mono text-2xs">{((b.backup_size_bytes ?? 0) / 1024).toFixed(1)}</td>
                  <td className="py-3 pr-4 text-ds-ink3 font-mono text-2xs">{b.checksum ? b.checksum.slice(0, 8) : '—'}</td>
                  <td className="py-3 text-right">
                    <button
                      onClick={() => handleDownload(b.id)}
                      className="p-1.5 rounded-lg bg-ds-card2 text-ds-ink3 hover:text-emerald-400 hover:bg-ds-card2 transition-colors"
                      title="Unduh backup"
                    >
                      <FileDown size={13} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

// ── Role Permissions View (Task 1) ───────────────────────────────────────
// Matriks izin DITURUNKAN dari ADMIN_MENU_ITEMS (navigation.ts) — sumber yang
// sama dengan sidebar. Versi lama mendefinisikan daftar manual yang basi:
// memuat 4 menu yang sudah dihapus (reports/users/transactions/inventory) dan
// kehilangan 11 menu nyata, sehingga centang tidak berefek dan klik "Simpan"
// diam-diam mencabut akses menu yang tidak terdaftar di matriks.

const CONFIGURABLE_ROLES = [
  UserRole.ADMIN,
  UserRole.FINANCE,
  UserRole.INSURANCE_ADMIN,
  UserRole.FINANCE_MANAGER,
  UserRole.FINANCE_DIRECTOR,
] as const;

const MENU_IDS = PERMISSION_MENU_IDS;

const DEFAULT_PERMISSIONS: Record<string, string[]> = Object.fromEntries(
  CONFIGURABLE_ROLES.map(role => [role, defaultPermissionsFor(role)]),
);

function loadPermissions(): Record<string, string[]> {
  try {
    const raw = localStorage.getItem(SP_ROLE_PERMISSIONS_KEY);
    if (raw) return JSON.parse(raw);
  } catch { /* ignore */ }
  return { ...DEFAULT_PERMISSIONS };
}

export const RolePermissionsView: React.FC<{ currentUserRole: string }> = ({ currentUserRole }) => {
  const [perms, setPerms] = useState<Record<string, string[]>>(loadPermissions);
  const [saved, setSaved] = useState(false);

  if (currentUserRole !== UserRole.MASTER_ADMIN) {
    return (
      <div className="p-8 text-center text-ds-ink3 font-bold text-sm">
        Hanya MASTER_ADMIN yang dapat mengakses konfigurasi ini.
      </div>
    );
  }

  const toggle = (role: string, menuId: string) => {
    setPerms(prev => {
      const current = prev[role] ?? [];
      const next = current.includes(menuId)
        ? current.filter(id => id !== menuId)
        : [...current, menuId];
      return { ...prev, [role]: next };
    });
    setSaved(false);
  };

  const handleSave = () => {
    localStorage.setItem(SP_ROLE_PERMISSIONS_KEY, JSON.stringify(perms));
    // Sidebar shell membaca ulang izin secara live — tanpa reload.
    window.dispatchEvent(new Event('sp-admin-perms-changed'));
    setSaved(true);
    setTimeout(() => setSaved(false), 2500);
  };

  const handleReset = () => {
    setPerms({ ...DEFAULT_PERMISSIONS });
    localStorage.removeItem(SP_ROLE_PERMISSIONS_KEY);
    setSaved(false);
  };

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="font-black uppercase tracking-widest text-sm">Konfigurasi Akses Menu Per Role</h3>
          <p className="text-2xs font-bold text-ds-ink3 uppercase tracking-widest mt-1">Centang menu yang boleh diakses oleh setiap role</p>
        </div>
        <div className="flex gap-3">
          <button
            onClick={handleReset}
            className="px-5 py-2.5 bg-ds-card2 border border-ds-border text-ds-ink3 rounded-2xl font-black uppercase text-2xs tracking-widest hover:bg-ds-card2 transition-all"
          >
            Reset Default
          </button>
          <button
            onClick={handleSave}
            className={`px-6 py-2.5 rounded-2xl font-black uppercase text-2xs tracking-widest transition-all ${saved ? 'bg-emerald-500 text-white' : 'bg-blue-500 hover:bg-blue-600 text-white'}`}
          >
            {saved ? 'Tersimpan' : 'Simpan'}
          </button>
        </div>
      </div>

      <div className="overflow-x-auto rounded-2xl border border-ds-border">
        <table className="w-full text-left whitespace-nowrap min-w-[900px]">
          <thead>
            <tr className="border-b border-ds-border text-2xs font-black uppercase text-ds-ink3 tracking-[0.2em]">
              <th className="py-3 pl-5 pr-4 sticky left-0 bg-ds-card">Menu</th>
              {CONFIGURABLE_ROLES.map(role => (
                <th key={role} className="py-3 px-3 text-center">
                  {role.replace('_', ' ')}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {MENU_IDS.map(menu => (
              <tr key={menu.id} className="border-b border-ds-border hover:bg-ds-card2 transition-colors">
                <td className="py-2.5 pl-5 pr-4 text-2xs font-bold text-ds-ink2 sticky left-0 bg-ds-card">
                  {menu.label}
                </td>
                {CONFIGURABLE_ROLES.map(role => {
                  const checked = (perms[role] ?? []).includes(menu.id);
                  return (
                    <td key={role} className="py-2.5 px-3 text-center">
                      <label className="inline-flex items-center justify-center cursor-pointer">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggle(role, menu.id)}
                          className="w-4 h-4 rounded accent-emerald-500 cursor-pointer"
                        />
                      </label>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export const SettingsView = ({ products, setProducts, currentUserRole }: { products: any[], setProducts: any, currentUserRole?: string }) => {
  const toast = useToast();
  const [customProducts, setCustomProducts] = useState<CustomProduct[]>([]);
  const [newProduct, setNewProduct] = useState({ name: '', type: 'INSURANCE', basePremium: 100000, rate: 0.05, description: '' });

  useEffect(() => {
    db.customProducts.toArray().then(setCustomProducts).catch(e => {
      console.error('customProducts load error:', e);
      setCustomProducts([]);
    });
  }, []);

  const handleAddCustomProduct = async () => {
    if (!newProduct.name) {
      toast.error('Nama produk wajib diisi');
      return;
    }
    try {
      await db.customProducts.add({ ...newProduct, isActive: true });
      setNewProduct({ name: '', type: 'INSURANCE', basePremium: 100000, rate: 0.05, description: '' });
      const list = await db.customProducts.toArray();
      setCustomProducts(list);
      toast.success('Produk kustom ditambahkan');
    } catch (e: any) {
      console.error('handleAddCustomProduct:', e);
      toast.error(`Gagal menambah produk: ${e.message ?? e}`);
    }
  };

  const toggleProduct = (id: string) => {
    // Guard: products prop bisa belum terisi — jangan crash di klik pertama.
    const list = Array.isArray(products) ? products : [];
    setProducts(list.map((p: any) => p.id === id ? { ...p, active: !p.active } : p));
  };

  const toggleCustomProduct = async (product: CustomProduct) => {
    try {
      await db.customProducts.update(product.id!, { isActive: !product.isActive });
      const list = await db.customProducts.toArray();
      setCustomProducts(list);
    } catch (e: any) {
      console.error('toggleCustomProduct:', e);
      toast.error(`Gagal toggle produk: ${e.message ?? e}`);
    }
  };

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      toast.error('Ukuran logo maksimal 2MB');
      return;
    }
    const reader = new FileReader();
    reader.onloadend = () => {
      if (reader.error) {
        console.error('FileReader error:', reader.error);
        toast.error('Gagal membaca file. Coba lagi.');
        return;
      }
      try {
        localStorage.setItem('surepath_custom_logo', reader.result as string);
        window.dispatchEvent(new Event('logo-updated'));
        toast.success('Logo berhasil diupload');
      } catch (e: any) {
        console.error('localStorage.setItem error:', e);
        if (e?.name === 'QuotaExceededError') {
          toast.error('Storage penuh. Logo terlalu besar — gunakan < 1MB.');
        } else {
          toast.error(`Gagal simpan logo: ${e.message ?? e}`);
        }
      }
    };
    reader.onerror = () => {
      toast.error('Gagal membaca file gambar');
    };
    reader.readAsDataURL(file);
  };

  // Ensure default products is an array to fix map issue
  const safeProducts = Array.isArray(products) ? products : [];

  return (
    <div className="space-y-8 animate-fade-in pb-32">
       <div className="flex items-center gap-4 mb-6">
          <div className="w-11 h-11 bg-emerald-500/10 rounded-xl flex items-center justify-center text-ds-green"><ModuleIcon id="settings" size={30}/></div>
          <h3 className="font-black uppercase tracking-widest text-sm">Konfigurasi Sistem</h3>
       </div>

       <div className="grid gap-4">
          <Card className="flex items-center justify-between py-6">
            <div className="flex items-center gap-4">
              <div className={`w-12 h-12 rounded-xl flex items-center justify-center bg-ds-card2 text-ds-ink3`}><Upload size={24}/></div>
              <div>
                <p className="font-black uppercase text-sm">Logo Perusahaan</p>
                <p className="text-2xs font-bold text-ds-ink3 uppercase tracking-widest">Update Logo Platform (Maks 2MB)</p>
              </div>
            </div>
            <label className="cursor-pointer px-8 py-3 rounded-2xl text-2xs font-black uppercase tracking-widest transition-all bg-ds-card2 hover:bg-ds-border/40 text-ds-ink">
              Pilih File
              <input type="file" accept="image/png, image/jpeg, image/svg+xml" className="hidden" onChange={handleLogoUpload} />
            </label>
          </Card>

          {currentUserRole === UserRole.MASTER_ADMIN && <BackupView />}
       </div>

       <div className="grid gap-4 mt-8">
          {/* Dua katalog produk sempat hidup berdampingan: IndexedDB lokal di
              sini dan sp_product_configs di Katalog > Produk. Yang lokal tidak
              pernah dilihat agen, jadi admin bisa mengira sudah menambah produk
              padahal hanya di browsernya sendiri. */}
          <div className="mb-4 rounded-2xl border border-amber-500/30 bg-amber-500/10 px-4 py-3">
            <p className="text-xs font-bold text-amber-800 dark:text-amber-300">
              Katalog ini hanya tersimpan di browser ini dan tidak dipakai agen.
              Katalog yang berlaku di semua portal ada di Katalog &amp; Harga → Produk.
            </p>
          </div>
          <h3 className="font-black uppercase tracking-widest text-xs text-ds-ink3 mb-2">Tambah Produk Baru</h3>
          <Card className="p-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <input 
                type="text" 
                placeholder="Nama Produk (Cth: Asuransi Gempa)" 
                className="w-full bg-ds-card2 border border-ds-border rounded-xl px-4 py-3 text-sm text-ds-ink focus:outline-none focus:border-emerald-500 transition-all font-mono"
                value={newProduct.name}
                onChange={e => setNewProduct({...newProduct, name: e.target.value})}
              />
              <select 
                className="w-full bg-ds-card2 border border-ds-border rounded-xl px-4 py-3 text-sm text-ds-ink focus:outline-none focus:border-emerald-500 transition-all font-mono [&>option]:bg-ds-card"
                value={newProduct.type}
                onChange={e => setNewProduct({...newProduct, type: e.target.value})}
              >
                <option value="INSURANCE">Standard Insurance</option>
                <option value="SERVICES">Additional Services</option>
              </select>
              <div className="relative">
                 <span className="absolute left-4 top-1/2 -translate-y-1/2 text-sm text-ds-ink3 font-mono">Rp</span>
                 <input 
                   type="number" 
                   placeholder="Basic Premium" 
                   className="w-full bg-ds-card2 border border-ds-border rounded-xl pl-12 pr-4 py-3 text-sm text-ds-ink focus:outline-none focus:border-emerald-500 transition-all font-mono"
                   value={newProduct.basePremium}
                   onChange={e => setNewProduct({...newProduct, basePremium: Number(e.target.value)})}
                 />
              </div>
              <div className="relative">
                 <span className="absolute left-4 top-1/2 -translate-y-1/2 text-sm text-ds-ink3 font-mono">% Rate</span>
                 <input 
                   type="number" 
                   step="0.01"
                   placeholder="Multiplier Rate (e.g. 0.05)" 
                   className="w-full bg-ds-card2 border border-ds-border rounded-xl pl-20 pr-4 py-3 text-sm text-ds-ink focus:outline-none focus:border-emerald-500 transition-all font-mono"
                   value={newProduct.rate}
                   onChange={e => setNewProduct({...newProduct, rate: Number(e.target.value)})}
                 />
              </div>
              <input 
                type="text" 
                placeholder="Deskripsi Singkat" 
                className="w-full md:col-span-2 bg-ds-card2 border border-ds-border rounded-xl px-4 py-3 text-sm text-ds-ink focus:outline-none focus:border-emerald-500 transition-all font-mono"
                value={newProduct.description}
                onChange={e => setNewProduct({...newProduct, description: e.target.value})}
              />
            </div>
            <div className="mt-4 flex justify-end">
               <button 
                 onClick={handleAddCustomProduct}
                 className="flex items-center gap-2 px-8 py-3 rounded-2xl text-2xs font-black uppercase tracking-widest transition-all bg-emerald-500 text-white shadow-emerald-500/20 shadow-xl hover:bg-emerald-600 active:scale-95"
               >
                 <Plus size={16}/> SIMPAN PRODUK
               </button>
            </div>
          </Card>
       </div>

       {customProducts.length > 0 && (
         <div className="grid gap-4 mt-8">
            <h3 className="font-black uppercase tracking-widest text-xs text-ds-ink3 mb-2">Daftar Produk Tambahan</h3>
            {customProducts.map(p => (
              <Card key={p.id} className="flex items-center justify-between py-6">
                <div className="flex items-center gap-4">
                  <div className={`w-12 h-12 rounded-xl flex items-center justify-center bg-emerald-500/10 text-ds-green`}><ModuleIcon id="product" size={34}/></div>
                  <div>
                    <p className="font-black uppercase text-sm">{p.name}</p>
                    <p className="text-2xs font-bold text-ds-ink3 uppercase tracking-widest">Rate: {(p.rate || 0) * 100}% | Premium {formatIDR(p.basePremium)}</p>
                  </div>
                </div>
                <button 
                  onClick={() => toggleCustomProduct(p)}
                  className={`px-8 py-3 rounded-2xl text-2xs font-black uppercase tracking-widest transition-all shadow-xl active:scale-95 ${p.isActive ? 'bg-rose-500 text-white shadow-rose-500/20' : 'bg-emerald-500 text-white shadow-emerald-500/20'}`}
                >
                  {p.isActive ? 'Nonaktifkan' : 'Aktifkan'}
                </button>
              </Card>
            ))}
         </div>
       )}

       <div className="grid gap-4 mt-8">
          <h3 className="font-black uppercase tracking-widest text-xs text-ds-ink3 mb-2">Manajemen Modul Platform</h3>
          {safeProducts.map(p => (
            <Card key={p.id} className="flex items-center justify-between py-6">
              <div className="flex items-center gap-4">
                <div className={`w-12 h-12 rounded-xl flex items-center justify-center bg-ds-card2 ${p.color}`}><ModuleIcon id={PLATFORM_PRODUCT_ICON[p.id] || 'product'} size={34}/></div>
                <div>
                  <p className="font-black uppercase text-sm">{p.label}</p>
                  <p className="text-2xs font-bold text-ds-ink3 uppercase tracking-widest">{p.active ? 'Modul Aktif' : 'Modul Dinonaktifkan'}</p>
                </div>
              </div>
              <button
                onClick={() => toggleProduct(p.id)}
                className={`px-8 py-3 rounded-2xl text-2xs font-black uppercase tracking-widest transition-all shadow-xl active:scale-95 ${p.active ? 'bg-rose-500 text-white shadow-rose-500/20' : 'bg-emerald-500 text-white shadow-emerald-500/20'}`}
              >
                {p.active ? 'Shut Down' : 'Initialize'}
              </button>
            </Card>
          ))}
       </div>

       {/* Role Permissions sub-section — only shown to MASTER_ADMIN */}
       {currentUserRole === UserRole.MASTER_ADMIN && (
         <div className="mt-8 space-y-4">
           <h3 className="font-black uppercase tracking-widest text-xs text-ds-ink3 mb-2">Konfigurasi Akses Role</h3>
           <RolePermissionsView currentUserRole={currentUserRole} />
         </div>
       )}
    </div>
  );
};

// ── Bulk Import Modal ────────────────────────────────────────────────────────

interface BulkImportRow {
  name: string;
  email: string;
  phone: string;
  upline_code: string;
  status: 'pending' | 'success' | 'error';
  error?: string;
}

const parseCSV = (text: string): BulkImportRow[] => {
  const lines = text.trim().split('\n').filter(l => l.trim());
  return lines.map(line => {
    const [name, email, phone, upline_code] = line.split(',').map(s => s.trim().replace(/^"|"$/g, ''));
    return { name: name || '', email: email || '', phone: phone || '', upline_code: upline_code || '', status: 'pending' };
  });
};

interface BulkImportModalProps {
  onClose: () => void;
}

const BulkImportModal: React.FC<BulkImportModalProps> = ({ onClose }) => {
  const [csvText, setCsvText] = useState('');
  const [rows, setRows] = useState<BulkImportRow[]>([]);
  const [importing, setImporting] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [done, setDone] = useState(false);

  const handleParse = () => {
    if (!csvText.trim()) return;
    setRows(parseCSV(csvText));
    setProgress(null);
    setDone(false);
  };

  const handleImport = async () => {
    if (rows.length === 0) return;
    setImporting(true);
    const updated = [...rows];
    setProgress({ done: 0, total: rows.length });

    for (let i = 0; i < updated.length; i++) {
      const row = updated[i];
      if (!row.name || !row.email || !row.phone) {
        updated[i] = { ...row, status: 'error', error: 'name/email/phone wajib diisi' };
      } else {
        try {
          const result = await registerAgent({ name: row.name, email: row.email, phone: row.phone });
          if (result) {
            updated[i] = { ...row, status: 'success' };
          } else {
            updated[i] = { ...row, status: 'error', error: 'Gagal menyimpan' };
          }
        } catch (err: any) {
          updated[i] = { ...row, status: 'error', error: err?.message ?? 'Error' };
        }
      }
      setRows([...updated]);
      setProgress({ done: i + 1, total: rows.length });
    }

    setImporting(false);
    setDone(true);
  };

  const successCount = rows.filter(r => r.status === 'success').length;
  const errorCount   = rows.filter(r => r.status === 'error').length;

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center p-3 sm:p-5">
      <div className="absolute inset-0 bg-slate-900/40 dark:bg-slate-950/55 backdrop-blur-[3px]" onClick={importing ? undefined : onClose} />
      <div className="relative z-10 w-full max-w-2xl bg-white dark:bg-ds-card text-slate-900 dark:text-white border border-slate-200 dark:border-ds-border rounded-2xl sm:rounded-3xl p-5 sm:p-7 shadow-[0_24px_80px_rgba(28, 28, 28,0.22)] max-h-[92dvh] overflow-y-auto overscroll-contain no-scrollbar">
        {/* Header */}
        <div className="flex items-center justify-between mb-5">
          <h3 className="font-bold tracking-tight text-base sm:text-lg flex items-center gap-3">
            <Upload size={18} className="text-blue-500" />
            Impor Mitra dari CSV/Excel
          </h3>
          {!importing && (
            <button onClick={onClose} className="text-slate-500 hover:text-slate-900 dark:text-ds-ink3 dark:hover:text-white transition-colors p-1 -m-1 rounded-full">
              <X size={18} />
            </button>
          )}
        </div>

        {/* Instructions */}
        <p className="text-2xs font-bold text-ds-ink3 uppercase tracking-widest mb-4">
          Format kolom: name, email, phone, upline_code (opsional)
        </p>

        {/* Textarea */}
        {!done && (
          <>
            <textarea
              className="w-full bg-ds-card2 border border-ds-border rounded-xl px-4 py-3 text-xs font-mono text-ds-ink focus:outline-none focus:border-blue-500 transition-all resize-none mb-3"
              rows={6}
              placeholder={"Budi Santoso,budi@email.com,08123456789,SP-AGT-0001\nSiti Rahma,siti@email.com,08234567890,"}
              value={csvText}
              onChange={e => setCsvText(e.target.value)}
              disabled={importing}
            />
            <button
              onClick={handleParse}
              disabled={!csvText.trim() || importing}
              className="px-5 py-2.5 rounded-xl text-2xs font-black uppercase tracking-widest bg-ds-card2 text-ds-ink2 hover:bg-ds-border/40 hover:text-ds-ink transition-all disabled:opacity-40 mb-5"
            >
              Parse CSV
            </button>
          </>
        )}

        {/* Preview table */}
        {rows.length > 0 && (
          <div className="space-y-4">
            <p className="text-2xs font-black uppercase tracking-widest text-ds-ink3">
              Preview — {rows.length} baris
            </p>
            <div className="overflow-x-auto rounded-xl border border-ds-border">
              <table className="w-full text-2xs">
                <thead>
                  <tr className="text-2xs font-black uppercase tracking-widest text-ds-ink3 border-b border-ds-border">
                    <th className="py-2.5 px-3 text-left">Nama</th>
                    <th className="py-2.5 px-3 text-left">Email</th>
                    <th className="py-2.5 px-3 text-left">Phone</th>
                    <th className="py-2.5 px-3 text-left">Upline</th>
                    <th className="py-2.5 px-3 text-center">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.04]">
                  {rows.map((row, i) => (
                    <tr key={i} className="hover:bg-ds-card2">
                      <td className="py-2 px-3 text-ds-ink font-bold">{row.name || <span className="text-rose-700 dark:text-rose-300">—</span>}</td>
                      <td className="py-2 px-3 text-ds-ink3 font-mono">{row.email || <span className="text-rose-700 dark:text-rose-300">—</span>}</td>
                      <td className="py-2 px-3 text-ds-ink3 font-mono">{row.phone || <span className="text-rose-700 dark:text-rose-300">—</span>}</td>
                      <td className="py-2 px-3 text-ds-ink3">{row.upline_code || '—'}</td>
                      <td className="py-2 px-3 text-center">
                        {row.status === 'pending' && <span className="text-ds-ink3">—</span>}
                        {row.status === 'success' && <span className="text-emerald-700 dark:text-emerald-400 font-black">OK</span>}
                        {row.status === 'error' && (
                          <span className="text-rose-700 dark:text-rose-300 font-black" title={row.error}>ERR</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Progress */}
            {progress && (
              <p className="text-2xs font-bold text-ds-ink3 uppercase tracking-widest">
                {progress.done}/{progress.total} diproses
                {done && ` — ${successCount} berhasil, ${errorCount} gagal`}
              </p>
            )}

            {/* Actions */}
            <div className="flex gap-3 pt-2">
              {!done ? (
                <button
                  onClick={handleImport}
                  disabled={importing}
                  className="flex items-center gap-2 px-6 py-3 bg-blue-500 hover:bg-blue-600 text-white rounded-2xl font-black uppercase text-2xs tracking-widest shadow-xl transition-all active:scale-95 disabled:opacity-50"
                >
                  {importing ? (
                    <RefreshCw size={14} className="animate-spin" />
                  ) : (
                    <Upload size={14} />
                  )}
                  {importing ? 'Mengimpor...' : 'Import'}
                </button>
              ) : (
                <button
                  onClick={onClose}
                  className="flex items-center gap-2 px-6 py-3 bg-emerald-500 hover:bg-emerald-600 text-white rounded-2xl font-black uppercase text-2xs tracking-widest shadow-xl transition-all active:scale-95"
                >
                  <CheckCircle size={14} />
                  Selesai — {successCount}/{rows.length} berhasil
                </button>
              )}
              {!importing && !done && (
                <button
                  onClick={onClose}
                  className="px-5 py-3 bg-ds-card2 text-ds-ink3 rounded-2xl font-black uppercase text-2xs tracking-widest hover:bg-ds-card2 transition-all"
                >
                  Batal
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

// ── Agent Management View ────────────────────────────────────────────────────

// FIX 2026-10-26 (cross-app audit #1): the gateway allowlist
// (admin_update_claim) is SUBMITTED|UNDER_REVIEW|APPROVED|REJECTED|PAID —
// CLOSED was never accepted, so the old "Close" action failed silently at the
// gateway and PAID claims vanished from every filter chip. PAID is now a
// first-class status here; CLOSED stays only to render historical rows.
const STATUS_LABEL: Record<string, string> = {
  SUBMITTED: 'Diajukan', UNDER_REVIEW: 'Sedang diperiksa',
  APPROVED: 'Disetujui', REJECTED: 'Ditolak', PAID: 'Dibayarkan', CLOSED: 'Selesai',
};


// ── Kartu kredensial sekali-tampil ───────────────────────────────────────────
//
// Satu-satunya tempat kata sandi sementara pernah terlihat. Nilainya hanya ada
// di state React pemanggilnya: tidak ditulis ke sp_users, tidak ke
// sp_activity_log (dispatcher hanya menyimpan NAMA kunci parameter), dan tidak
// ke localStorage. Menutup kartu ini berarti kata sandinya hilang.
const CredentialModal: React.FC<{
  name: string;
  email: string;
  password?: string | null;
  link?: string | null;
  note: string;
  onClose: () => void;
}> = ({ name, email, password, link, note, onClose }) => {
  const [copied, setCopied] = useState(false);
  const value = password ?? link ?? '';

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch { /* klipboard ditolak browser — nilainya tetap terlihat di layar */ }
  };

  return (
    <AdminModal
      onClose={onClose}
      zIndex={210}
      tone="prominent"
      size="md"
      icon={<KeyRound size={18} className="text-amber-500" />}
      title={password ? 'Kata Sandi Sementara' : 'Tautan Setel Ulang'}
      subtitle={<><span className="font-semibold text-slate-700 dark:text-ds-ink2">{name}</span> · <span className="font-mono text-[11px]">{email}</span></>}
      footer={
        <button
          onClick={onClose}
          className="w-full py-2.5 bg-slate-100 dark:bg-ds-card2 text-slate-700 dark:text-ds-ink2 rounded-xl font-semibold text-sm hover:bg-slate-200 dark:hover:bg-white/5 transition-all"
        >
          Sudah Dicatat, Tutup
        </button>
      }
    >
      <div className="space-y-4">
        <div className="p-4 bg-slate-50 dark:bg-ds-card2 border border-slate-200 dark:border-ds-border rounded-xl">
          <p className="font-mono text-sm text-slate-900 dark:text-white break-all select-all">{value}</p>
        </div>
        <button
          onClick={copy}
          className="w-full flex items-center justify-center gap-2 py-2.5 bg-amber-500/10 text-amber-700 dark:text-amber-400 border border-amber-500/30 rounded-xl font-semibold text-sm hover:bg-amber-500 hover:text-white transition-all"
        >
          <Copy size={14} /> {copied ? 'Tersalin' : 'Salin'}
        </button>
        <div className="p-3 bg-rose-500/10 border border-rose-500/20 rounded-xl">
          <p className="text-xs text-rose-700 dark:text-rose-200 font-semibold leading-relaxed">{note}</p>
        </div>
      </div>
    </AdminModal>
  );
};

export const AgentManagementView = () => {
  const [agents, setAgents] = useState<SpUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [editRate, setEditRate] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState<string | null>(null);
  const [showBulkImport, setShowBulkImport] = useState(false);
  const [selectedAgentId, setSelectedAgentId] = useState<string | null>(null);
  const [showAddMitra, setShowAddMitra] = useState(false);
  // v2.62.0 — direktori mitra: cari, saring, panel detail.
  const [agentQuery, setAgentQuery] = useState('');
  const [agentFilter, setAgentFilter] = useState<AgentStatusFilter>('all');
  const [tierFilter, setTierFilter] = useState('');
  const [drawerAgentId, setDrawerAgentId] = useState<string | null>(null);
  // Kata sandi sementara hidup HANYA di state ini. Tidak ada di basis data dan
  // tidak ada di log, jadi menutup kartunya berarti harus disetel ulang —
  // itulah yang membuat fitur ini bukan "lihat kata sandi".
  const [credential, setCredential] = useState<
    { name: string; email: string; password?: string | null; link?: string | null; note: string } | null
  >(null);
  const [pwBusy, setPwBusy] = useState<string | null>(null);
  // FIX 2026-10-25 (audit 6-b #7): agent_id → requested tier code. The badge
  // now states WHICH tier is awaiting approval instead of a bare "pending",
  // and the initial set is seeded from the real approval queue on mount.
  const [pendingTierRequests, setPendingTierRequests] = useState<Map<string, string>>(new Map());
  const { tiers } = useTierDefinitions();
  const toast = useToast();

  // App.tsx menulis sesi ke localStorage (baris 221) dan hanya MEMBACA
  // sessionStorage sebagai cadangan. Pembacaan di sini dulu sessionStorage
  // saja, jadi perannya selalu string kosong dan pemilih tier di bawah tidak
  // pernah muncul untuk siapa pun — kegagalan yang diam, karena UI-nya cuma
  // tidak ada. Urutannya sekarang sama dengan App.tsx.
  const adminRole: string = (() => {
    try {
      const raw = localStorage.getItem('SUREPATH_SESSION') ?? sessionStorage.getItem('SUREPATH_SESSION');
      return JSON.parse(raw ?? '{}')?.role ?? '';
    } catch { return ''; }
  })();

  const canAssignTier = [UserRole.MASTER_ADMIN, UserRole.ADMIN, UserRole.FINANCE_MANAGER].includes(adminRole as UserRole);
  // Sejalan dengan CAN_MANAGE_MITRA_ACCOUNT / CAN_SET_MITRA_PASSWORD di
  // data-gateway/actions/mitraAccounts.ts. Gerbang di sini hanya kerapian
  // tampilan; yang menolak sungguhan adalah gerbang di server.
  const canManageMitraAccount = [UserRole.MASTER_ADMIN, UserRole.ADMIN].includes(adminRole as UserRole);
  const canSetMitraPassword = adminRole === UserRole.MASTER_ADMIN;

  useEffect(() => {
    getAllAgents().then(data => { setAgents(data); setLoading(false); });
    getTierChangeRequests('PENDING').then(reqs => setPendingTierRequests(new Map(reqs.map(r => [r.agent_id, (r as any).requested_tier_code ?? '']))));
  }, []);

  // Refresh helper for AddUserWizard onCreated — v2.8.5 unified flow
  // doesn't return the agent object, so we re-fetch the authoritative list.
  const reloadAgents = useCallback(async () => {
    const data = await getAllAgents();
    setAgents(data);
  }, []);

  const handleVerify = async (agentId: string, verified: boolean) => {
    setSaving(agentId);
    const ok = await updateAgentVerification(agentId, verified);
    if (ok) {
      toast.success(verified ? 'Mitra disetujui.' : 'Persetujuan mitra dicabut.');
    } else {
      // Jangan pernah mengubah UI lebih dulu: approve yang gagal dibaca admin
      // sebagai berhasil sampai daftar dimuat ulang (v2.9.20).
      toast.error(`Gagal ${verified ? 'menyetujui' : 'mencabut persetujuan'} mitra. Status tidak berubah — coba lagi.`);
    }
    // Sumber kebenaran tetap gateway — turut menyegarkan trust_score/allowed_apps
    // yang ikut ditulis admin_verify_agent, bukan hanya field `verified`.
    await reloadAgents();
    setSaving(null);
  };

  const handleRateUpdate = async (agentId: string) => {
    const rate = parseFloat(editRate[agentId] ?? '');
    if (isNaN(rate) || rate < 0 || rate > 0.5) { toast.error('Tarif harus antara 0 dan 0,5 (50%).'); return; }
    setSaving(agentId);
    const err = await updateAgentCommissionRate(agentId, rate);
    setSaving(null);
    if (err) { toast.error(`Tarif tidak tersimpan: ${err}`); return; }
    setAgents(prev => prev.map(a => a.id === agentId ? { ...a, commission_rate: rate } as SpUser : a));
    setEditRate(prev => { const n = { ...prev }; delete n[agentId]; return n; });
    toast.success('Tarif komisi tersimpan.');
  };

  const handleTierChange = async (agentId: string, tierCode: string) => {
    setSaving(agentId + '_tier');
    const result = await updateAgentTier(agentId, tierCode);
    setSaving(null);
    if (!result.success) { toast.error(result.error ?? 'Gagal mengubah tier'); return; }
    if (result.pending) {
      // Keep the requested tier visible: the select snaps back to the stored
      // tier (correct — the row has not changed), so without this map the
      // admin reads the snap-back as a failed change (audit 6-b #7).
      setPendingTierRequests(prev => new Map(prev).set(agentId, tierCode));
      toast.success('Perubahan tier menunggu persetujuan level atas');
    } else {
      setAgents(prev => prev.map(a => a.id === agentId ? { ...a, tier: tierCode } as SpUser : a));
      setPendingTierRequests(prev => { const n = new Map(prev); n.delete(agentId); return n; });
      toast.success('Tier agen diperbarui');
    }
  };

  const handleEvaluateTier = async (agentId: string) => {
    setSaving(agentId + '_tier');
    const res = await evaluateAgentTier(agentId, true);
    setSaving(null);
    if (res.error) { toast.error(res.error); return; }
    if (res.pending) {
      setPendingTierRequests(prev => new Map(prev).set(agentId, String(res.data?.requested_tier ?? '')));
      toast.success('Tier hasil evaluasi menunggu persetujuan level atas');
    } else if (res.data?.tier) {
      setAgents(prev => prev.map(a => a.id === agentId ? { ...a, tier: res.data.tier } : a));
      toast.success(`Tier diperbarui ke ${res.data.tier}`);
    } else {
      toast.success('Tier agen sudah sesuai hasil evaluasi');
    }
  };

  const handleSendReset = async (a: SpUser) => {
    setPwBusy(a.id + '_reset');
    const res = await sendMitraPasswordReset(a.id);
    setPwBusy(null);
    if (res.error) { toast.error(res.error); return; }
    if (res.recoveryLink) {
      setCredential({
        name: a.name, email: a.email, link: res.recoveryLink,
        note: 'Email setel ulang sudah dikirim. Tautan di bawah adalah cadangan bila emailnya tidak sampai — tautan ini memberi akses penuh ke akun itu, jadi kirim lewat kanal pribadi dan jangan dibagikan ulang.',
      });
    } else {
      toast.success(`Email setel ulang kata sandi dikirim ke ${a.email}`);
    }
  };

  const handleTempPassword = async (a: SpUser) => {
    const ok = window.confirm(
      `Setel kata sandi sementara untuk ${a.name}?\n\n` +
      `Kata sandi lamanya langsung tidak berlaku, dan ${a.name} wajib membuat ` +
      `kata sandi baru saat login berikutnya. Tindakan ini tercatat di jejak aktivitas.`,
    );
    if (!ok) return;
    setPwBusy(a.id + '_temp');
    const res = await setMitraTempPassword(a.id, true);
    setPwBusy(null);
    if (res.error) { toast.error(res.error); return; }
    setCredential({
      name: a.name, email: a.email, password: res.tempPassword,
      note: 'Catat sekarang — kata sandi ini tidak disimpan di mana pun dan tidak bisa ditampilkan lagi. Mitra wajib menggantinya saat login berikutnya.',
    });
  };

  if (loading) return (
    <div className="flex justify-center py-20">
      <div className="w-10 h-10 rounded-full border-4 border-emerald-500/20 border-t-emerald-500 animate-spin" />
    </div>
  );

  const TierBadge: React.FC<{ tier?: string | null }> = ({ tier }) => {
    const cfg = getTierByCode(tiers, tier);
    if (!cfg || cfg.is_default) return null;
    return (
      <span
        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-2xs font-black uppercase tracking-widest"
        style={{ background: cfg.color + '22', color: cfg.color, border: `1px solid ${cfg.color}44` }}
      >
        {cfg.emoji} {cfg.name}
      </span>
    );
  };

  const tierCounts = tiers
    .filter(tier => !tier.is_default)
    .map(tier => ({ label: tier.name, value: agents.filter(a => a.tier === tier.code).length, color: 'text-amber-800 dark:text-amber-400' }));

  // v2.62.0 — tabel yang bisa dicari dan disaring, aksi pindah ke panel detail.
  const statusCounts = countAgentStatuses(agents as DirectoryAgent[]);
  const shown = filterAgents(agents, { query: agentQuery, status: agentFilter, tier: tierFilter || null });
  const drawerAgent = drawerAgentId ? agents.find(a => a.id === drawerAgentId) ?? null : null;

  const statusTone = (st: ReturnType<typeof agentStatus>) =>
    st === 'active' ? 'bg-emerald-500/10 text-emerald-800 dark:text-emerald-300'
      : st === 'suspended' ? 'bg-rose-500/10 text-rose-700 dark:text-rose-300'
        : 'bg-amber-500/10 text-amber-800 dark:text-amber-300';

  const columns: DataTableColumn<SpUser>[] = [
    {
      id: 'name', header: 'Mitra', sortAccessor: a => a.name?.toLowerCase() ?? '',
      cell: a => (
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-emerald-500/10 text-ds-green flex items-center justify-center font-black text-xs flex-shrink-0 overflow-hidden">
            {a.profile_photo_url
              ? <img loading="lazy" src={a.profile_photo_url} alt="" className="w-full h-full object-cover" />
              : (a.name?.charAt(0) ?? '?').toUpperCase()}
          </div>
          <div className="min-w-0">
            <p className="font-bold text-sm text-ds-ink truncate">{a.name}</p>
            <p className="text-xs text-ds-ink3 truncate">{a.agent_code ?? 'Belum ada kode'} · {a.phone || a.email}</p>
          </div>
        </div>
      ),
    },
    {
      id: 'status', header: 'Status', sortAccessor: a => agentStatus(a),
      cell: a => {
        const st = agentStatus(a);
        return <span className={`inline-flex px-2 py-0.5 rounded-full text-xs font-bold ${statusTone(st)}`}>{AGENT_STATUS_LABEL[st]}</span>;
      },
    },
    { id: 'tier', header: 'Tier', sortAccessor: a => a.tier ?? '', cell: a => <TierBadge tier={a.tier ?? null} /> },
    {
      id: 'agreement', header: 'Perjanjian', sortAccessor: a => (a as any).agreement_no ?? '',
      cell: a => (a as any).agreement_no
        ? <span className="font-mono text-xs text-ds-ink2">{(a as any).agreement_no}</span>
        : <span className="text-xs text-ds-ink3">Belum tercatat</span>,
    },
    {
      id: 'rate', header: 'Tarif cadangan', align: 'right', sortAccessor: a => (a as any).commission_rate ?? 0.1,
      cell: a => <span className="font-mono text-xs">{(((a as any).commission_rate ?? 0.1) * 100).toFixed(0)}%</span>,
    },
  ];

  const renderDrawerBody = (a: SpUser) => {
    const verified = !!(a as any).verified;
    const rate = (a as any).commission_rate ?? 0.1;
    const editing = editRate[a.id] !== undefined;
    const isSavingTier = saving === a.id + '_tier';
    return (
      <div className="space-y-5">
        <dl className="grid grid-cols-2 gap-3 text-sm">
          <div><dt className="text-xs text-ds-ink3">Email</dt><dd className="font-semibold break-all">{a.email}</dd></div>
          <div><dt className="text-xs text-ds-ink3">Nomor HP</dt><dd className="font-semibold">{a.phone || '-'}</dd></div>
          <div><dt className="text-xs text-ds-ink3">Kode agen</dt><dd className="font-semibold font-mono">{a.agent_code ?? '-'}</dd></div>
          <div><dt className="text-xs text-ds-ink3">No. perjanjian</dt><dd className="font-semibold font-mono">{(a as any).agreement_no ?? 'Belum tercatat'}</dd></div>
        </dl>
        <button type="button" onClick={() => setSelectedAgentId(a.id)}
          className="text-sm font-bold text-ds-green hover:underline">
          Lihat profil lengkap dan dokumen
        </button>

        {canAssignTier && (
          <section aria-labelledby="agent-tier-h" className="space-y-2">
            <h4 id="agent-tier-h" className="text-xs font-black uppercase tracking-widest text-ds-ink3">Tier</h4>
            {pendingTierRequests.has(a.id) && (
              <p className="text-xs font-bold text-amber-800 dark:text-amber-400">
                {pendingTierRequests.get(a.id) ? `${pendingTierRequests.get(a.id)} menunggu persetujuan` : 'Menunggu persetujuan'}
              </p>
            )}
            <div className="flex items-center gap-2">
              <select
                value={a.tier ?? ''}
                disabled={isSavingTier}
                aria-label="Tier mitra"
                onChange={e => e.target.value && handleTierChange(a.id, e.target.value)}
                className="flex-1 bg-ds-card2 border border-ds-border rounded-xl px-3 py-2 text-sm text-ds-ink focus:outline-none disabled:opacity-50"
              >
                {tiers.map(tier => (
                  <option key={tier.code} value={tier.code}>{tier.emoji ? `${tier.emoji} ` : ''}{tier.name}</option>
                ))}
              </select>
              <button type="button" onClick={() => handleEvaluateTier(a.id)} disabled={isSavingTier}
                className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-ds-card2 text-ds-ink2 hover:text-ds-ink disabled:opacity-40">
                <Sparkles size={13} /> Evaluasi
              </button>
            </div>
          </section>
        )}

        <section aria-labelledby="agent-rate-h" className="space-y-2">
          <h4 id="agent-rate-h" className="text-xs font-black uppercase tracking-widest text-ds-ink3">Tarif komisi cadangan</h4>
          <p className="text-xs text-ds-ink3">Dipakai hanya untuk produk yang belum punya tarif di menu Asuransi dan Produk.</p>
          {editing ? (
            <div className="flex items-center gap-2">
              <input type="number" step="0.01" min="0" max="0.5" value={editRate[a.id]}
                aria-label="Tarif komisi cadangan, 0 sampai 0,5"
                onChange={e => setEditRate(prev => ({ ...prev, [a.id]: e.target.value }))}
                className="w-28 bg-ds-card2 border border-ds-border rounded-xl px-3 py-2 text-sm font-mono focus:outline-none focus:border-emerald-500" />
              <button type="button" disabled={saving === a.id} onClick={() => handleRateUpdate(a.id)}
                className="px-3 py-2 rounded-xl text-xs font-bold bg-emerald-600 text-white disabled:opacity-50">
                {saving === a.id ? 'Menyimpan' : 'Simpan'}
              </button>
              <button type="button" onClick={() => setEditRate(prev => { const n = { ...prev }; delete n[a.id]; return n; })}
                className="px-3 py-2 rounded-xl text-xs font-bold bg-ds-card2 text-ds-ink3">Batal</button>
            </div>
          ) : (
            <button type="button" onClick={() => setEditRate(prev => ({ ...prev, [a.id]: String(rate) }))}
              className="px-3 py-2 rounded-xl text-sm font-bold bg-ds-card2 text-ds-ink2 hover:text-ds-ink">
              {(rate * 100).toFixed(0)}% · Ubah
            </button>
          )}
        </section>

        {canManageMitraAccount && (
          <section aria-labelledby="agent-acct-h" className="space-y-2">
            <h4 id="agent-acct-h" className="text-xs font-black uppercase tracking-widest text-ds-ink3">Akun dan kata sandi</h4>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => handleSendReset(a)} disabled={pwBusy === a.id + '_reset'}
                className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-ds-card2 text-ds-ink2 hover:text-ds-ink disabled:opacity-40">
                <MailCheck size={13} /> {pwBusy === a.id + '_reset' ? 'Mengirim' : 'Kirim email setel ulang'}
              </button>
              {canSetMitraPassword && (
                <button type="button" onClick={() => handleTempPassword(a)} disabled={pwBusy === a.id + '_temp'}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-amber-500/10 text-amber-800 dark:text-amber-400 disabled:opacity-40">
                  <KeyRound size={13} /> {pwBusy === a.id + '_temp' ? 'Menyetel' : 'Kata sandi sementara'}
                </button>
              )}
            </div>
          </section>
        )}
        <p className="sr-only">{verified ? 'Mitra sudah disetujui.' : 'Mitra menunggu persetujuan.'}</p>
      </div>
    );
  };

  const drawerFooter = (a: SpUser) => {
    const verified = !!(a as any).verified;
    return (
      <button
        type="button"
        disabled={saving === a.id}
        onClick={() => {
          if (verified && !window.confirm(`Cabut persetujuan ${a.name}? Mitra tidak bisa membuat order lagi sampai disetujui ulang, kecuali data KYC-nya lengkap.`)) return;
          void handleVerify(a.id, !verified);
        }}
        className={`w-full min-h-11 px-4 py-2.5 rounded-xl text-sm font-black transition-colors disabled:opacity-50 ${
          verified ? 'bg-rose-500/10 text-rose-700 dark:text-rose-300 hover:bg-rose-500 hover:text-white' : 'bg-emerald-600 text-white hover:bg-emerald-700'
        }`}
      >
        {saving === a.id ? 'Menyimpan' : verified ? 'Cabut persetujuan' : 'Setujui mitra'}
      </button>
    );
  };

  return (
    <div className="space-y-6 animate-fade-in">
      {selectedAgentId && <UserDetailModal userId={selectedAgentId} onClose={() => setSelectedAgentId(null)} />}
      {showBulkImport && <BulkImportModal onClose={() => setShowBulkImport(false)} />}
      {/* v2.8.5 — Unified AddUserWizard menggantikan AddMitraModal lama. */}
      <AddUserWizard
        open={showAddMitra}
        callerRole={adminRole}
        defaultRole="AGENT"
        onClose={() => setShowAddMitra(false)}
        onCreated={(user, cred, docErrors) => {
          void reloadAgents();
          if (cred) setCredential(cred as WizardCredential);
          else toast.success(`Undangan dikirim ke ${user.email}`);
          if (docErrors.length > 0) {
            toast.error(`Pengguna dibuat, tapi ${docErrors.length} dokumen gagal unggah. Buka detail pengguna untuk retry.`);
          }
        }}
      />

      {credential && <CredentialModal {...credential} onClose={() => setCredential(null)} />}

      <div className="flex flex-wrap justify-end gap-3">
        <button
          onClick={() => setShowBulkImport(true)}
          className="flex items-center gap-2 px-4 py-2 bg-ds-card2 text-ds-ink2 border border-ds-border rounded-xl text-sm font-bold hover:text-ds-ink transition-colors"
        >
          <Upload size={14} />
          Impor massal
        </button>
        {canManageMitraAccount && (
          <button
            onClick={() => setShowAddMitra(true)}
            className="flex items-center gap-2 px-4 py-2 bg-emerald-600 text-white rounded-xl text-sm font-bold hover:bg-emerald-700 transition-colors active:scale-95"
          >
            <UserPlus size={14} />
            Tambah mitra
          </button>
        )}
      </div>

      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        {[
          { label: 'Total mitra', value: agents.length, color: 'text-ds-ink' },
          { label: 'Aktif', value: statusCounts.active, color: 'text-emerald-700 dark:text-emerald-400' },
          { label: 'Menunggu', value: statusCounts.pending, color: 'text-amber-800 dark:text-amber-400' },
          ...tierCounts,
        ].map(({ label, value, color }) => (
          <Card key={label} className="py-5 text-center">
            <p className={`text-2xl font-black ${color}`}>{value}</p>
            <p className="text-xs font-bold text-ds-ink3 mt-1">{label}</p>
          </Card>
        ))}
      </div>

      <FilterBar
        chips={[
          { id: 'all', label: 'Semua', count: statusCounts.all },
          { id: 'pending', label: 'Menunggu', count: statusCounts.pending },
          { id: 'active', label: 'Aktif', count: statusCounts.active },
          { id: 'suspended', label: 'Dinonaktifkan', count: statusCounts.suspended },
        ]}
        active={agentFilter}
        onActiveChange={id => setAgentFilter(id as AgentStatusFilter)}
        search={agentQuery}
        onSearchChange={setAgentQuery}
        searchPlaceholder="Cari nama, kode agen, nomor HP atau NIK"
        onRefresh={() => { void reloadAgents(); }}
        extra={tiers.length > 1 ? (
          <select value={tierFilter} onChange={e => setTierFilter(e.target.value)} aria-label="Saring tier"
            className="bg-ds-card2 border border-ds-border rounded-xl px-3 py-2 text-sm text-ds-ink focus:outline-none">
            <option value="">Semua tier</option>
            {tiers.map(t => <option key={t.code} value={t.code}>{t.name}</option>)}
          </select>
        ) : undefined}
      />

      <DataTable
        columns={columns}
        rows={shown}
        rowKey={a => a.id}
        onRowClick={a => setDrawerAgentId(a.id)}
        pageSize={25}
        emptyIcon={Search}
        emptyTitle={agents.length === 0 ? 'Belum ada mitra' : 'Tidak ada mitra yang cocok'}
        emptyHint={agents.length === 0 ? 'Tambah mitra atau impor dari berkas.' : 'Ubah kata kunci atau saringan.'}
      />

      <DetailDrawer
        open={!!drawerAgent}
        onClose={() => setDrawerAgentId(null)}
        title={drawerAgent?.name ?? ''}
        subtitle={drawerAgent ? `${drawerAgent.agent_code ?? 'Belum ada kode'}` : undefined}
        headerExtra={drawerAgent ? (
          <span className={`inline-flex px-2 py-0.5 rounded-full text-xs font-bold ${statusTone(agentStatus(drawerAgent))}`}>
            {AGENT_STATUS_LABEL[agentStatus(drawerAgent)]}
          </span>
        ) : undefined}
        footer={drawerAgent ? drawerFooter(drawerAgent) : undefined}
      >
        {drawerAgent ? renderDrawerBody(drawerAgent) : null}
      </DetailDrawer>
    </div>
  );
};

// ── Claims Admin View ────────────────────────────────────────────────────────

export const ClaimsAdminView = () => {
  const toast = useToast();
  const [claims, setClaims] = useState<SpClaim[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [filter, setFilter] = useState<string>('ALL');
  const [search, setSearch] = useState('');
  const [selectedClaim, setSelectedClaim] = useState<SpClaim | null>(null);
  const [deciding, setDeciding] = useState<{ claim: SpClaim; decision: ClaimDecision } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const data = await getAllClaims();
      setClaims(data);
    } catch (e: any) {
      setLoadError(e?.message ?? 'Gagal memuat klaim.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  // FIX 2026-10-26: handleStatus previously sent 'CLOSED' — a status the
  // gateway rejects — with no error handling at all, so an admin clicking
  // "Close" saw nothing happen. The terminal action is now PAID (claim
  // settled), with busy state + error toasts + optimistic-rollback.
  //
  // DSK-04: APPROVED/REJECTED/PAID hanya lewat ClaimDecisionDialog (nominal,
  // referensi atau alasan wajib). Mengembalikan pesan galat untuk dialog itu.
  const handleStatus = async (id: string, status: 'UNDER_REVIEW' | ClaimDecision, note?: string): Promise<string | null> => {
    setBusyId(id);
    const prevClaims = claims;
    setClaims(prev => prev.map(c => c.id === id ? { ...c, status } : c));
    try {
      const { error } = await callGateway('admin_update_claim', { claim_id: id, status, ...(note ? { adjuster_notes: note } : {}) });
      if (error) throw new Error(error);
      if (note) setClaims(prev => prev.map(c => c.id === id ? { ...c, adjuster_notes: note } : c));
      toast.success(`Status klaim menjadi ${STATUS_LABEL[status] ?? status}`);
      return null;
    } catch (e: any) {
      setClaims(prevClaims); // rollback
      const message = `Status klaim belum berubah: ${e?.message ?? e}`;
      if (!note) toast.error(message);
      return message;
    } finally {
      setBusyId(null);
    }
  };

  const needsReview = (c: SpClaim) => (c as any).ai_fraud_verdict === 'REVIEW_REQUIRED' || (c as any).ai_fraud_verdict === 'REJECTED';
  const byFilter = filter === 'ALL' ? claims : filter === 'NEEDS_REVIEW' ? claims.filter(needsReview) : claims.filter(c => c.status === filter);
  const q = search.trim().toLowerCase();
  const visible = q
    ? byFilter.filter(c =>
        (c.client_name ?? '').toLowerCase().includes(q) ||
        (c.claim_number ?? '').toLowerCase().includes(q) ||
        (c.location ?? '').toLowerCase().includes(q))
    : byFilter;
  const needsReviewCount = claims.filter(needsReview).length;

  return (
    <div className="space-y-6 animate-fade-in">
      {selectedClaim && (
        <ClaimDetailModal
          claim={selectedClaim}
          claims={claims}
          onClose={() => setSelectedClaim(null)}
          onSelectClaim={c => setSelectedClaim(c)}
        />
      )}
      {deciding && (
        <ClaimDecisionDialog
          claim={deciding.claim}
          decision={deciding.decision}
          onClose={() => setDeciding(null)}
          onConfirm={async note => {
            const failed = await handleStatus(deciding.claim.id, deciding.decision, note);
            if (!failed) setDeciding(null);
            return failed;
          }}
        />
      )}
      {loadError && <AdminErrorBanner message={loadError} onRetry={load} retrying={loading} />}
      {/* Filter — PAID chip added so a settled claim is no longer invisible. */}
      <FilterBar
        chips={['ALL', 'SUBMITTED', 'UNDER_REVIEW', 'APPROVED', 'PAID', 'REJECTED'].map(f => ({
          id: f,
          label: f === 'ALL' ? 'Semua' : STATUS_LABEL[f] ?? f,
          count: f === 'ALL' ? claims.length : claims.filter(c => c.status === f).length,
        }))}
        active={filter}
        onActiveChange={setFilter}
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder="Cari klien, no. klaim, lokasi…"
        onRefresh={load}
        refreshing={loading}
        extra={needsReviewCount > 0 ? (
          <button
            onClick={() => setFilter('NEEDS_REVIEW')}
            className={`px-4 py-2 rounded-full text-2xs font-black uppercase tracking-widest transition-all flex items-center gap-1.5 ${
              filter === 'NEEDS_REVIEW' ? 'bg-rose-500 text-white' : 'bg-rose-500/10 text-rose-700 dark:text-rose-300 hover:bg-rose-500/20'
            }`}
          >
            <ShieldAlert size={12} /> Perlu diperiksa ({needsReviewCount})
          </button>
        ) : undefined}
      />

      {loading ? (
        <div className="flex justify-center py-20">
          <div className="w-10 h-10 rounded-full border-4 border-emerald-500/20 border-t-emerald-500 animate-spin" />
        </div>
      ) : visible.length === 0 ? (
        <Card className="py-4">
          <AdminEmptyState illustration="claims" title="Tidak Ada Klaim" hint="Belum ada klaim yang cocok dengan filter saat ini." />
        </Card>
      ) : (
        <div className="space-y-3">
          {visible.map(claim => {
            const fraudVerdict = (claim as any).ai_fraud_verdict as string | undefined;
            const fraudMeta = fraudVerdict ? CLAIM_FRAUD_VERDICT_META[fraudVerdict] : null;
            return (
            <Card key={claim.id} className="py-5 cursor-pointer" onClick={() => setSelectedClaim(claim)}>
              <div className="flex flex-col md:flex-row md:items-center gap-4">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-1 flex-wrap">
                    <p className="font-black text-sm">{claim.client_name ?? '—'}</p>
                    <AdminStatusBadge status={claim.status} map={CLAIM_STATUS_META} size="xs" />
                    {fraudMeta && (
                      <span className={`px-2 py-0.5 rounded-full text-2xs font-black uppercase tracking-widest border flex items-center gap-1 ${fraudMeta.color}`}>
                        <fraudMeta.Icon size={10} /> {(claim as any).ai_fraud_score}/100
                      </span>
                    )}
                  </div>
                  <p className="text-2xs font-bold text-ds-ink3 uppercase tracking-widest">
                    {claim.claim_number ?? '-'} · {claim.product_type ?? '-'} · {claim.date ?? '-'}
                  </p>
                  {claim.location && (
                    <p className="text-xs text-ds-ink3 mt-1 truncate">{claim.location}</p>
                  )}
                  {claim.amount_estimated && (
                    <p className="text-xs font-bold text-ds-green mt-1">Est: {formatIDR(claim.amount_estimated)}</p>
                  )}
                </div>
                {/* Quick status actions — busy state + gateway-legal transitions only */}
                <div className="flex gap-2 flex-wrap flex-shrink-0" onClick={e => e.stopPropagation()}>
                  {claim.status === 'SUBMITTED' && (
                    <button
                      disabled={busyId === claim.id}
                      onClick={() => handleStatus(claim.id, 'UNDER_REVIEW')}
                      className="px-4 py-2 rounded-xl text-2xs font-black uppercase tracking-widest bg-blue-500/10 text-blue-700 dark:text-blue-300 hover:bg-blue-500 hover:text-white transition-colors disabled:opacity-40"
                    >
                      {busyId === claim.id ? '…' : 'Mulai periksa'}
                    </button>
                  )}
                  {(claim.status === 'SUBMITTED' || claim.status === 'UNDER_REVIEW') && (
                    <>
                      <button
                        disabled={busyId === claim.id}
                        onClick={() => setDeciding({ claim, decision: 'APPROVED' })}
                        className="px-4 py-2 rounded-xl text-2xs font-black uppercase tracking-widest bg-emerald-500 text-white hover:bg-emerald-600 transition-colors disabled:opacity-40"
                      >
                        {busyId === claim.id ? '…' : 'Setujui'}
                      </button>
                      <button
                        disabled={busyId === claim.id}
                        onClick={() => setDeciding({ claim, decision: 'REJECTED' })}
                        className="px-4 py-2 rounded-xl text-2xs font-black uppercase tracking-widest bg-rose-500/10 text-rose-700 dark:text-rose-200 hover:bg-rose-500 hover:text-white transition-colors disabled:opacity-40"
                      >
                        {busyId === claim.id ? '…' : 'Tolak'}
                      </button>
                    </>
                  )}
                  {/* FIX 2026-10-26: was "Close" → CLOSED, a status the gateway
                      rejects; the real terminal transition is PAID (settled). */}
                  {claim.status === 'APPROVED' && (
                    <button
                      disabled={busyId === claim.id}
                      onClick={() => setDeciding({ claim, decision: 'PAID' })}
                      className="px-4 py-2 rounded-xl text-2xs font-black uppercase tracking-widest bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 hover:bg-emerald-500 hover:text-white transition-colors disabled:opacity-40"
                    >
                      {busyId === claim.id ? '…' : 'Tandai dibayar'}
                    </button>
                  )}
                </div>
              </div>
            </Card>
            );
          })}
        </div>
      )}
    </div>
  );
};

// ── User Management View ─────────────────────────────────────────────────────

type UserWithActive = User & { isActive?: boolean };

const ROLE_FILTERS = ['All', 'MASTER_ADMIN', 'ADMIN', 'FINANCE', 'INSURANCE_ADMIN', 'AGENT', 'CUSTOMER', 'B2B_CLIENT'] as const;

const ROLE_COLOR: Record<string, string> = {
  MASTER_ADMIN: 'rose',
  ADMIN: 'primary',
  FINANCE: 'blue',
  INSURANCE_ADMIN: 'indigo',
  AGENT: 'yellow',
  CUSTOMER: 'emerald',
  B2B_CLIENT: 'indigo',
};

export const UserManagementView = () => {
  const toast = useToast();
  const [users, setUsers] = useState<UserWithActive[]>([]);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<string>('All');
  const [editRoleId, setEditRoleId] = useState<string | null>(null);
  const [editAppsId, setEditAppsId] = useState<string | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);
  // v2.7.58: credential one-shot card dipakai saat mode 'password' — mirror
  // pola AgentManagementView. Nilainya tidak disimpan di mana pun.
  const [credential, setCredential] = useState<
    { name: string; email: string; password?: string | null; link?: string | null; note: string } | null
  >(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  // Edit profil (nama/telp/alamat) & hapus — v2.9.7, melengkapi tabel yang
  // sebelumnya hanya punya toggle active/role/apps. Konfirmasi hapus memakai
  // modal custom, bukan window.confirm, supaya seragam dengan wizard.
  const [editingUser, setEditingUser] = useState<UserWithActive | null>(null);
  const [deletingUser, setDeletingUser] = useState<UserWithActive | null>(null);
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);

  // Sejajar dengan AgentManagementView — baca role caller dari sesi untuk
  // menampilkan opsi password manual hanya pada MASTER_ADMIN.
  const callerRole: string = (() => {
    try {
      const raw = localStorage.getItem('SUREPATH_SESSION') ?? sessionStorage.getItem('SUREPATH_SESSION');
      return JSON.parse(raw ?? '{}')?.role ?? '';
    } catch { return ''; }
  })();
  const callerIsMasterAdmin = callerRole === UserRole.MASTER_ADMIN;
  const canDeleteUsers = callerRole === UserRole.MASTER_ADMIN || callerRole === UserRole.ADMIN;

  // Close row menu on outside click / escape.
  useEffect(() => {
    if (!openMenuId) return;
    const onClick = () => setOpenMenuId(null);
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpenMenuId(null); };
    window.addEventListener('click', onClick);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('click', onClick);
      window.removeEventListener('keydown', onKey);
    };
  }, [openMenuId]);
  // Menu cleanup 2026-10-26: the former standalone "Pengguna" menu (BizAdminView)
  // merged in here as the "Partner Aktif" tab — one canonical user screen.
  const [dirTab, setDirTab] = useState<'accounts' | 'partners'>('accounts');

  const load = async () => {
    setLoadError(null);
    try {
      const result = await callGateway('admin_list_users', { limit: 500 });
      const rows = (result as any)?.data ?? [];
      setUsers(rows.map((u: any) => ({
        ...u,
        isActive: !u.is_suspended,
        memberSince: u.created_at,
      })));
    } catch (e: any) {
      setLoadError(e?.message ?? 'Gagal memuat data user');
    }
  };

  useEffect(() => { load(); }, []);

  const filtered = users.filter(u => {
    const matchSearch =
      u.name.toLowerCase().includes(search.toLowerCase()) ||
      u.email.toLowerCase().includes(search.toLowerCase());
    const matchRole = roleFilter === 'All' || u.role === roleFilter;
    return matchSearch && matchRole;
  });

  const handleRoleChange = async (u: UserWithActive, newRole: UserRole) => {
    if (!u.id) return;
    try {
      // v2.41.0: callGateway returns {error} instead of throwing, so the old
      // code showed success for every refused change.
      const { error } = await callGateway('admin_update_user', { user_id: u.id, role: newRole });
      setEditRoleId(null);
      if (error) { toast.error(`Gagal ganti role: ${error}`); return; }
      toast.success(`Role ${u.name} → ${newRole}`);
      load();
    } catch (e: any) {
      toast.error(`Gagal ganti role: ${e?.message ?? e}`);
      setEditRoleId(null);
    }
  };

  // ── Multi-app access toggle ─────────────────────────────────────────────
  // Toggles an app in the user's allowed_apps array. Persists to sp_users
  // via gateway. Multi-app users see the AppSelector screen on next login.
  const handleAppToggle = async (u: UserWithActive, app: string, checked: boolean) => {
    if (!u.id) return;
    const current: string[] = Array.isArray((u as any).allowed_apps) ? (u as any).allowed_apps : (u.role ? [u.role] : []);
    let next: string[];
    if (checked) {
      if (current.includes(app)) return; // already there
      next = [...current, app];
    } else {
      if (current.length <= 1) {
        toast.error('Minimal 1 app harus aktif');
        return;
      }
      next = current.filter(a => a !== app);
    }
    // Optimistic update
    setUsers(prev => prev.map(x => x.id === u.id ? { ...x, allowed_apps: next } as any : x));
    try {
      const { error } = await callGateway('admin_update_user', { user_id: u.id, allowed_apps: next });
      if (error) throw new Error(String(error));
      toast.success(`${u.name}: ${next.join(', ')}`);
    } catch (e: any) {
      toast.error(`Gagal update apps: ${e?.message ?? e}`);
      // Rollback
      setUsers(prev => prev.map(x => x.id === u.id ? { ...x, allowed_apps: current } as any : x));
    }
  };

  const handleToggleActive = async (u: UserWithActive) => {
    if (!u.id) return;
    const isActive = u.isActive !== false;
    try {
      if (isActive && !window.confirm(`Nonaktifkan ${u.name}? Akun tidak bisa masuk sampai diaktifkan lagi.`)) return;
      // v2.41.0: dedicated action. admin_update_user rejected is_suspended,
      // yet this toast used to say the account was deactivated.
      const err = await setUserSuspended(u.id, isActive);
      if (err) { toast.error(`Gagal ubah status: ${err}`); return; }
      toast.success(`${u.name} ${isActive ? 'dinonaktifkan' : 'diaktifkan'}`);
      load();
    } catch (e: any) {
      toast.error(`Gagal toggle status: ${e?.message ?? e}`);
    }
  };

  // v2.18.3 — pemulihan kata sandi staf internal non-admin (mis. admin
  // perusahaan asuransi). Sebelumnya tidak ada jalan sama sekali: gateway
  // menolak target selain AGENT. ADMIN/MASTER_ADMIN sengaja tidak termasuk —
  // daftar ini harus sama dengan RESETTABLE_INTERNAL_ROLES di mitraAccounts.ts.
  const RESETTABLE_ROLES: string[] = [
    UserRole.INSURANCE_ADMIN, UserRole.OPERATOR, UserRole.FINANCE,
    UserRole.FINANCE_MANAGER, UserRole.FINANCE_DIRECTOR,
  ];
  const [pwBusyId, setPwBusyId] = useState<string | null>(null);
  // v2.18.6 — tautkan Admin Perusahaan Asuransi ke insurer (akses Insurer App).
  const [linkingUser, setLinkingUser] = useState<UserWithActive | null>(null);

  const handleSendResetInternal = async (u: UserWithActive) => {
    setOpenMenuId(null);
    setPwBusyId(u.id);
    const res = await sendMitraPasswordReset(u.id);
    setPwBusyId(null);
    if (res.error) { toast.error(res.error); return; }
    if (res.recoveryLink) {
      setCredential({
        name: u.name, email: u.email, link: res.recoveryLink,
        note: 'Email setel ulang sudah dikirim. Tautan di bawah adalah cadangan bila emailnya tidak sampai — tautan ini memberi akses penuh ke akun itu, jadi kirim lewat kanal pribadi dan jangan dibagikan ulang.',
      });
    } else {
      toast.success(`Email setel ulang kata sandi dikirim ke ${u.email}`);
    }
  };

  const handleTempPasswordInternal = async (u: UserWithActive) => {
    setOpenMenuId(null);
    const ok = window.confirm(
      `Setel kata sandi sementara untuk ${u.name}?\n\n` +
      `Kata sandi lamanya langsung tidak berlaku, dan ${u.name} wajib membuat ` +
      `kata sandi baru saat login berikutnya. Tindakan ini tercatat di jejak aktivitas.`,
    );
    if (!ok) return;
    setPwBusyId(u.id);
    const res = await setMitraTempPassword(u.id, true);
    setPwBusyId(null);
    if (res.error) { toast.error(res.error); return; }
    setCredential({
      name: u.name, email: u.email, password: res.tempPassword,
      note: 'Catat sekarang — kata sandi ini tidak disimpan di mana pun dan tidak bisa ditampilkan lagi. Pengguna wajib menggantinya saat login berikutnya.',
    });
  };

  const handleSaveEdit = async (
    userId: string,
    updates: { name: string; phone: string; address: string },
  ): Promise<string | null> => {
    const err = await adminUpdateUserProfile(userId, updates);
    if (err) { toast.error(`Gagal simpan: ${err}`); return err; }
    toast.success('Profil diperbarui');
    setEditingUser(null);
    load();
    return null;
  };

  const handleDeleteUser = async (u: UserWithActive): Promise<void> => {
    if (!u.id) return;
    const err = await adminDeleteUser(u.id);
    if (err) { toast.error(`Gagal hapus: ${err}`); return; }
    toast.success(`${u.name} dihapus`);
    setDeletingUser(null);
    load();
  };

  // v2.7.58: AddInternalUserModal menggantikan handler lama yang memanggil
  // admin_invite_user — modal baru memakai admin_create_internal_user yang
  // mendukung mode 'password' (MASTER_ADMIN only).

  return (
    <div className="space-y-6 animate-fade-in">
      {selectedUserId && <UserDetailModal userId={selectedUserId} onClose={() => setSelectedUserId(null)} />}
      {loadError && (
        <div className="p-4 bg-rose-500/10 border border-rose-500/20 rounded-2xl text-xs text-rose-700 dark:text-rose-300 font-bold">{loadError}</div>
      )}
      {/* Tab switcher — Kelola Akun (canonical CRUD) vs Partner Aktif (the
          merged GWP/commission leaderboard from the removed "Pengguna" menu) */}
      <div className="flex gap-1 bg-ds-card2 p-1 rounded-2xl border border-ds-border w-fit">
        {([
          { id: 'accounts', label: 'Kelola Akun' },
          { id: 'partners', label: 'Partner Aktif' },
        ] as const).map(t => (
          <button
            key={t.id}
            onClick={() => setDirTab(t.id)}
            className={`px-4 py-2 rounded-xl text-2xs font-black uppercase tracking-widest transition-all ${
              dirTab === t.id ? 'bg-emerald-500 text-white shadow-md' : 'text-ds-ink3 hover:text-ds-ink'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>
      {/* Header */}
      <AdminPageHeader
        title={<>Kelola <span className="text-ds-green">User</span></>}
        subtitle={`${users.length} user terdaftar`}
        actions={
          <>
            <button
              onClick={load}
              className="flex items-center gap-2 px-4 py-3 bg-ds-card2 border border-ds-border text-ds-ink3 hover:text-ds-ink rounded-2xl font-black uppercase text-2xs tracking-widest transition-all active:scale-95"
            >
              <RefreshCw size={14} /> Refresh
            </button>
            <button
              onClick={() => setShowAddModal(true)}
              className="flex items-center gap-2 px-6 py-3 bg-emerald-500 hover:bg-emerald-600 text-white rounded-2xl font-black uppercase text-2xs tracking-widest shadow-xl transition-all active:scale-95"
            >
              <UserPlus size={16} /> Tambah Pengguna
            </button>
          </>
        }
      />

      {/* Tab body: canonical account CRUD, or the merged partner leaderboard */}
      {dirTab === 'accounts' ? (
        <>
      {/* Filters */}
      <div className="flex flex-col md:flex-row gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-ds-ink3" />
          <input
            type="text"
            placeholder="Cari nama atau email..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="w-full pl-9 pr-4 py-2.5 bg-ds-card2 border border-ds-border rounded-xl text-xs text-ds-ink font-mono focus:outline-none focus:border-emerald-500 transition-all"
          />
        </div>
        <div className="flex gap-2 flex-wrap">
          {ROLE_FILTERS.map(rf => (
            <button
              key={rf}
              onClick={() => setRoleFilter(rf)}
              className={`px-3 py-2 rounded-xl text-2xs font-black uppercase tracking-widest transition-all ${
                roleFilter === rf ? 'bg-emerald-500 text-white' : 'bg-ds-card2 text-ds-ink3 hover:bg-ds-card2'
              }`}
            >
              {rf === 'All' ? 'All' : rf.replace('_', ' ')}
            </button>
          ))}
        </div>
      </div>

      {/* Table — refine v2.7.57: email dipindah ke bawah nama (kolom hilang
          satu, tabel tidak lagi sesak) */}
      <Card className="p-0 overflow-hidden">
        <div className="overflow-x-auto no-scrollbar">
          <table className="w-full text-left whitespace-nowrap min-w-[760px]">
            <thead>
              <tr className="border-b border-ds-border text-2xs font-black uppercase text-ds-ink3 tracking-[0.2em]">
                <th className="py-4 pl-6">Nama</th>
                <th className="py-4">Role</th>
                <th className="py-4">Apps</th>
                <th className="py-4">Status</th>
                <th className="py-4">Member Sejak</th>
                <th className="py-4 text-center">T&amp;C</th>
                <th className="py-4 text-right pr-6">Aksi</th>
              </tr>
            </thead>
            <tbody className="text-xs">
              {filtered.slice(0, 100).map(u => {
                const isActive = u.isActive !== false;
                const isEditingRole = editRoleId === u.id;
                const isEditingApps = editAppsId === u.id;
                const userAllowedApps: string[] = Array.isArray((u as any).allowed_apps) ? (u as any).allowed_apps : (u.role ? [u.role] : []);
                return (
                  <tr key={u.id} className="border-b border-ds-border hover:bg-ds-card2 transition-colors">
                    <td className="py-3.5 pl-6">
                      <button
                        type="button"
                        onClick={() => setSelectedUserId(u.id)}
                        className="flex items-center gap-3 hover:opacity-80 transition-opacity text-left"
                      >
                        <div className="w-8 h-8 rounded-full bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 flex items-center justify-center font-black text-xs flex-shrink-0 overflow-hidden">
                          {(u as any).profile_photo_url ? (
                            <img loading="lazy" src={(u as any).profile_photo_url} alt={u.name} className="w-full h-full object-cover" />
                          ) : (u.name?.[0] ?? '?').toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <span className="block font-bold text-ds-ink truncate max-w-[160px]">{u.name}</span>
                          <span className="block text-2xs font-mono text-ds-ink3 truncate max-w-[200px]" title={u.email}>{u.email}</span>
                        </div>
                      </button>
                    </td>
                    <td className="py-3.5">
                      {isEditingRole ? (
                        <div className="flex items-center gap-2">
                          <select
                            defaultValue={u.role}
                            onChange={e => handleRoleChange(u, e.target.value as UserRole)}
                            className="bg-ds-card border border-ds-border rounded-lg px-2 py-1.5 text-2xs font-black uppercase text-ds-ink focus:outline-none focus:border-emerald-500 [&>option]:bg-ds-card"
                            autoFocus
                            onBlur={() => setEditRoleId(null)}
                          >
                            {Object.values(UserRole).map(r => (
                              <option key={r} value={r}>{r.replace('_', ' ')}</option>
                            ))}
                          </select>
                          <ChevronDown size={12} className="text-ds-ink3" />
                        </div>
                      ) : (
                        <div className="flex items-center gap-1.5">
                          <Badge color={ROLE_COLOR[u.role] ?? 'primary'}>{u.role.replace('_', ' ')}</Badge>
                          <button
                            onClick={() => setEditRoleId(u.id)}
                            className="p-1 text-ds-ink2 hover:text-emerald-400 transition-colors"
                            title="Edit Role"
                          >
                            <Pencil size={11} />
                          </button>
                        </div>
                      )}
                    </td>
                    <td className="py-3.5">
                      {isEditingApps ? (
                        <div className="flex flex-wrap gap-1 max-w-[220px]">
                          {['CUSTOMER', 'AGENT', 'OPERATOR', 'ADMIN'].map(app => {
                            const checked = userAllowedApps.includes(app);
                            return (
                              <label key={app} className="flex items-center gap-1 text-2xs font-bold uppercase cursor-pointer bg-ds-card2 px-1.5 py-0.5 rounded">
                                <input
                                  type="checkbox"
                                  defaultChecked={checked}
                                  onChange={e => handleAppToggle(u, app, e.target.checked)}
                                  className="w-2.5 h-2.5 accent-emerald-500"
                                />
                                {app}
                              </label>
                            );
                          })}
                          <button
                            onClick={() => setEditAppsId(null)}
                            className="text-2xs font-black text-emerald-700 dark:text-emerald-400 hover:text-emerald-300 ml-1"
                          >Done</button>
                        </div>
                      ) : (
                        <button
                          onClick={() => setEditAppsId(u.id)}
                          className="flex items-center gap-1 flex-wrap max-w-[180px] hover:opacity-80 transition-opacity"
                          title="Edit Apps Access"
                        >
                          {userAllowedApps.length === 0 ? (
                            <span className="text-2xs text-ds-ink3 italic">— none —</span>
                          ) : (
                            userAllowedApps.map(app => (
                              <span key={app} className="text-2xs font-black uppercase tracking-widest px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-700 dark:text-emerald-400">
                                {app}
                              </span>
                            ))
                          )}
                          <Pencil size={10} className="text-ds-ink2 hover:text-emerald-400 transition-colors" />
                        </button>
                      )}
                    </td>
                    <td className="py-3.5">
                      <Badge color={isActive ? 'emerald' : 'rose'}>{isActive ? 'Aktif' : 'Nonaktif'}</Badge>
                    </td>
                    <td className="py-3.5 text-2xs text-ds-ink3 font-mono">
                      {u.memberSince ? new Date(u.memberSince).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }) : '-'}
                    </td>
                    <td className="py-3.5 text-center">
                      {(u as any).tc_accepted ? (
                        <div className="flex flex-col items-center gap-0.5">
                          <span className="text-emerald-700 dark:text-emerald-400 font-black text-2xs">
                            ✓ {(u as any).tc_accepted_at ? new Date((u as any).tc_accepted_at).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: '2-digit' }) : 'Diterima'}
                          </span>
                          {(u as any).tnc_ref_number && (
                            <span className="text-2xs font-mono text-ds-ink3" title={(u as any).tnc_ref_number}>
                              {(u as any).tnc_ref_number}
                            </span>
                          )}
                        </div>
                      ) : (
                        <span className="text-ds-ink2">–</span>
                      )}
                    </td>
                    <td className="py-3.5 text-right pr-6">
                      <div className="inline-flex items-center gap-1.5 justify-end">
                        <button
                          onClick={() => handleToggleActive(u)}
                          title={isActive ? 'Nonaktifkan' : 'Aktifkan'}
                          className={`px-3 py-1.5 rounded-xl text-2xs font-black uppercase tracking-widest transition-all ${
                            isActive
                              ? 'bg-rose-500/10 text-rose-700 dark:text-rose-300 hover:bg-rose-500 hover:text-white'
                              : 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-500 hover:text-white'
                          }`}
                        >
                          {isActive ? 'Nonaktifkan' : 'Aktifkan'}
                        </button>
                        <div className="relative">
                          <button
                            onClick={(e) => { e.stopPropagation(); setOpenMenuId(openMenuId === u.id ? null : u.id); }}
                            title="Opsi lainnya"
                            aria-label="Opsi lainnya"
                            className="p-1.5 rounded-lg text-ds-ink3 hover:text-ds-ink hover:bg-ds-card2 transition-colors"
                          >
                            <MoreVertical size={14} />
                          </button>
                          {openMenuId === u.id && (
                            <div
                              onClick={(e) => e.stopPropagation()}
                              role="menu"
                              className="absolute right-0 top-9 z-30 w-48 rounded-xl border border-ds-border bg-ds-card shadow-[0_20px_50px_-20px_rgba(28, 28, 28,0.5)] backdrop-blur-xl py-1 animate-fade-in"
                            >
                              <button
                                role="menuitem"
                                onClick={() => { setEditingUser(u); setOpenMenuId(null); }}
                                className="w-full flex items-center gap-2 px-3 py-2 text-xs font-bold text-ds-ink hover:bg-emerald-500/10 hover:text-emerald-700 dark:hover:text-emerald-300 transition-colors text-left"
                              >
                                <Pencil size={12} /> Edit profil
                              </button>
                              <button
                                role="menuitem"
                                onClick={() => { setSelectedUserId(u.id); setOpenMenuId(null); }}
                                className="w-full flex items-center gap-2 px-3 py-2 text-xs font-bold text-ds-ink hover:bg-ds-card2 transition-colors text-left"
                              >
                                <FileText size={12} /> Lihat detail
                              </button>
                              {canDeleteUsers && RESETTABLE_ROLES.includes(String(u.role)) && (
                                <button
                                  role="menuitem"
                                  disabled={pwBusyId === u.id}
                                  onClick={() => handleSendResetInternal(u)}
                                  className="w-full flex items-center gap-2 px-3 py-2 text-xs font-bold text-ds-ink hover:bg-ds-card2 transition-colors text-left disabled:opacity-50"
                                >
                                  <MailCheck size={12} /> Kirim reset kata sandi
                                </button>
                              )}
                              {canDeleteUsers && String(u.role) === UserRole.INSURANCE_ADMIN && (
                                <button
                                  role="menuitem"
                                  onClick={() => { setLinkingUser(u); setOpenMenuId(null); }}
                                  className="w-full flex items-center gap-2 px-3 py-2 text-xs font-bold text-ds-ink hover:bg-ds-card2 transition-colors text-left"
                                >
                                  <Globe size={12} /> Tautkan ke asuransi
                                </button>
                              )}
                              {callerIsMasterAdmin && RESETTABLE_ROLES.includes(String(u.role)) && (
                                <button
                                  role="menuitem"
                                  disabled={pwBusyId === u.id}
                                  onClick={() => handleTempPasswordInternal(u)}
                                  className="w-full flex items-center gap-2 px-3 py-2 text-xs font-bold text-ds-ink hover:bg-ds-card2 transition-colors text-left disabled:opacity-50"
                                >
                                  <KeyRound size={12} /> Kata sandi sementara
                                </button>
                              )}
                              {canDeleteUsers && (
                                <>
                                  <div className="my-1 border-t border-ds-border" />
                                  <button
                                    role="menuitem"
                                    onClick={() => { setDeletingUser(u); setOpenMenuId(null); }}
                                    className="w-full flex items-center gap-2 px-3 py-2 text-xs font-bold text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 transition-colors text-left"
                                  >
                                    <Trash2 size={12} /> Hapus pengguna
                                  </button>
                                </>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {filtered.length > 100 && (
            <p className="text-center text-2xs text-ds-ink3 font-bold uppercase tracking-widest py-4">
              Menampilkan 100 dari {filtered.length} user. Gunakan filter/pencarian.
            </p>
          )}
          {filtered.length === 0 && (
            <p className="text-center text-[0.7rem] text-ds-ink2 font-bold py-10">Tidak ada user ditemukan.</p>
          )}
        </div>
      </Card>
        </>
      ) : (
        <PartnerDirectorySection />
      )}

      {/* v2.8.5 — Unified AddUserWizard menggantikan AddInternalUserModal.
          Default role = ADMIN (paling umum dari User Management), tapi
          operator bisa ganti role di step 0 jika sedang memilih peran lain. */}
      <AddUserWizard
        open={showAddModal}
        callerRole={callerRole}
        defaultRole={callerIsMasterAdmin ? 'ADMIN' : 'FINANCE'}
        onClose={() => setShowAddModal(false)}
        onCreated={(user, cred, docErrors) => {
          if (cred) setCredential(cred as WizardCredential);
          toast.success(`${user.name} ditambahkan sebagai ${user.role}.`);
          if (docErrors.length > 0) {
            toast.error(`${docErrors.length} dokumen gagal unggah. Buka detail pengguna untuk retry.`);
          }
          load();
        }}
      />
      {credential && <CredentialModal {...credential} onClose={() => setCredential(null)} />}

      {linkingUser && (
        <LinkInsurerModal
          user={{
            id: linkingUser.id,
            name: linkingUser.name,
            email: linkingUser.email,
            company_name: (linkingUser as { company_name?: string | null }).company_name ?? null,
          }}
          onClose={() => setLinkingUser(null)}
          onLinked={(ins) => {
            toast.success(ins
              ? `${linkingUser.name} kini bisa masuk Insurer App untuk ${ins.name}.`
              : `Tautan asuransi ${linkingUser.name} dilepas.`);
            setLinkingUser(null);
            load();
          }}
        />
      )}

      {editingUser && (
        <EditUserProfileModal
          user={editingUser}
          onClose={() => setEditingUser(null)}
          onSave={handleSaveEdit}
        />
      )}

      {deletingUser && (
        <ConfirmDeleteUserModal
          user={deletingUser}
          canDelete={canDeleteUsers}
          onClose={() => setDeletingUser(null)}
          onConfirm={() => handleDeleteUser(deletingUser)}
        />
      )}
    </div>
  );
};

/* ────────────────────────────────────────────────────────────────────────── */
/*  Edit & Delete User modals — v2.9.7                                      */
/* ────────────────────────────────────────────────────────────────────────── */

const DialogShell: React.FC<{
  onClose: () => void;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  icon?: React.ReactNode;
  tone?: 'emerald' | 'rose';
  children: React.ReactNode;
  footer?: React.ReactNode;
  busy?: boolean;
}> = ({ onClose, title, subtitle, icon, tone = 'emerald', children, footer, busy }) => {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !busy) onClose(); };
    window.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = prev; };
  }, [onClose, busy]);
  const toneBg = tone === 'rose'
    ? 'bg-rose-500/10 text-rose-600 dark:text-rose-400'
    : 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400';
  return (
    <div className="fixed inset-0 z-[220] flex items-center justify-center p-3 sm:p-5">
      {/* Glassmorphism backdrop — light blur, subtle tint — tidak gelap pekat */}
      <div
        aria-hidden
        onClick={() => !busy && onClose()}
        className="absolute inset-0 animate-fade-in"
        style={{
          background: 'linear-gradient(135deg, rgba(28, 28, 28,0.28) 0%, rgba(78,154,58,0.12) 100%)',
          backdropFilter: 'blur(14px) saturate(140%)',
          WebkitBackdropFilter: 'blur(14px) saturate(140%)',
        }}
      />
      <div
        role="dialog"
        aria-modal="true"
        className="relative z-10 w-full max-w-lg max-h-[92dvh] flex flex-col bg-white/95 dark:bg-ds-card/95 backdrop-blur-xl text-slate-900 dark:text-white rounded-2xl sm:rounded-3xl shadow-[0_28px_80px_-20px_rgba(28, 28, 28,0.45)] border border-white/40 dark:border-white/10 overflow-hidden animate-fade-up"
      >
        <header className="flex items-start justify-between gap-3 px-5 py-4 sm:px-6 sm:py-5 border-b border-slate-100 dark:border-ds-border">
          <div className="flex items-start gap-3 min-w-0">
            {icon && <div className={`flex-shrink-0 w-10 h-10 rounded-xl flex items-center justify-center ${toneBg}`}>{icon}</div>}
            <div className="min-w-0">
              <h2 className="font-black text-base sm:text-lg tracking-tight">{title}</h2>
              {subtitle && <p className="mt-0.5 text-xs text-slate-500 dark:text-ds-ink3">{subtitle}</p>}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            aria-label="Tutup"
            className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-ds-card2 text-slate-500 dark:text-ds-ink3 transition-colors disabled:opacity-40"
          >
            <X size={16} />
          </button>
        </header>
        <div className="flex-1 overflow-y-auto overscroll-contain px-5 py-4 sm:px-6 sm:py-5">
          {children}
        </div>
        {footer && (
          <footer className="flex-shrink-0 px-5 py-4 sm:px-6 sm:py-5 border-t border-slate-100 dark:border-ds-border bg-slate-50/60 dark:bg-ds-card2/40">
            {footer}
          </footer>
        )}
      </div>
    </div>
  );
};

const EditUserProfileModal: React.FC<{
  user: UserWithActive;
  onClose: () => void;
  onSave: (
    userId: string,
    updates: { name: string; phone: string; address: string },
  ) => Promise<string | null>;
}> = ({ user, onClose, onSave }) => {
  const [name, setName] = useState(user.name ?? '');
  const [phone, setPhone] = useState((user as any).phone ?? '');
  const [address, setAddress] = useState((user as any).address ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    if (!name.trim()) { setError('Nama tidak boleh kosong'); return; }
    setBusy(true);
    setError(null);
    const err = await onSave(user.id!, { name, phone, address });
    if (err) setError(err);
    setBusy(false);
  };

  const inputCls = 'w-full bg-white dark:bg-ds-card2 border border-slate-200 dark:border-ds-border rounded-xl px-3.5 py-2.5 text-sm text-slate-800 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 transition-all';

  return (
    <DialogShell
      onClose={onClose}
      busy={busy}
      icon={<Pencil size={16} />}
      title="Edit profil pengguna"
      subtitle={user.email}
      footer={
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="px-4 py-2.5 rounded-xl text-sm font-bold bg-slate-100 dark:bg-ds-card2 text-slate-700 dark:text-ds-ink2 hover:bg-slate-200 dark:hover:bg-white/5 transition-colors disabled:opacity-40"
          >
            Batal
          </button>
          <button
            type="button"
            onClick={submit}
            disabled={busy}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-bold bg-emerald-600 text-white hover:bg-emerald-700 shadow-sm transition-all active:scale-[0.97] disabled:opacity-40"
          >
            {busy ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}
            Simpan perubahan
          </button>
        </div>
      }
    >
      <div className="space-y-4">
        {error && (
          <div className="flex items-start gap-2 px-3 py-2.5 rounded-xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30">
            <AlertCircle size={14} className="text-rose-600 flex-shrink-0 mt-0.5" />
            <p className="text-xs font-bold text-rose-700 dark:text-rose-300">{error}</p>
          </div>
        )}
        <div>
          <label className="block text-xs font-bold text-slate-700 dark:text-ds-ink2 mb-1.5">
            Nama lengkap <span className="text-rose-500">*</span>
          </label>
          <input className={inputCls} value={name} onChange={e => setName(e.target.value)} placeholder="Nama lengkap" />
        </div>
        <div>
          <label className="block text-xs font-bold text-slate-700 dark:text-ds-ink2 mb-1.5">
            Nomor telepon
          </label>
          <input className={inputCls} value={phone} onChange={e => setPhone(e.target.value)} placeholder="08xx…" />
        </div>
        <div>
          <label className="block text-xs font-bold text-slate-700 dark:text-ds-ink2 mb-1.5">
            Alamat
          </label>
          <textarea
            className={`${inputCls} resize-none min-h-[72px]`}
            value={address}
            onChange={e => setAddress(e.target.value)}
            placeholder="Alamat domisili"
          />
        </div>
        <p className="text-2xs text-slate-500 dark:text-ds-ink3 leading-relaxed bg-slate-50 dark:bg-ds-card2 border border-slate-100 dark:border-ds-border p-3 rounded-xl">
          <strong>Catatan:</strong> email tidak bisa diubah dari sini. Untuk mengganti email, mitra harus login lalu mengatur ulang sendiri.
          Role &amp; app access diubah dari tabel utama.
        </p>
      </div>
    </DialogShell>
  );
};

const ConfirmDeleteUserModal: React.FC<{
  user: UserWithActive;
  canDelete: boolean;
  onClose: () => void;
  onConfirm: () => Promise<void>;
}> = ({ user, canDelete, onClose, onConfirm }) => {
  const [busy, setBusy] = useState(false);
  const [typed, setTyped] = useState('');
  const match = typed.trim().toLowerCase() === (user.email ?? '').toLowerCase();
  const handle = async () => { setBusy(true); try { await onConfirm(); } finally { setBusy(false); } };

  return (
    <DialogShell
      onClose={onClose}
      busy={busy}
      tone="rose"
      icon={<Trash2 size={16} />}
      title="Hapus pengguna?"
      subtitle={user.name}
      footer={
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="px-4 py-2.5 rounded-xl text-sm font-bold bg-slate-100 dark:bg-ds-card2 text-slate-700 dark:text-ds-ink2 hover:bg-slate-200 dark:hover:bg-white/5 transition-colors disabled:opacity-40"
          >
            Batal
          </button>
          <button
            type="button"
            onClick={handle}
            disabled={busy || !match || !canDelete}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-bold bg-rose-600 text-white hover:bg-rose-700 shadow-sm transition-all active:scale-[0.97] disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {busy ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />}
            Hapus permanen
          </button>
        </div>
      }
    >
      <div className="space-y-4">
        {!canDelete && (
          <div className="flex items-start gap-2 px-3 py-2.5 rounded-xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30">
            <ShieldAlert size={14} className="text-amber-600 flex-shrink-0 mt-0.5" />
            <p className="text-xs font-bold text-amber-800 dark:text-amber-300">Hanya MASTER_ADMIN atau ADMIN yang bisa menghapus pengguna.</p>
          </div>
        )}
        <div className="rounded-2xl bg-rose-50/60 dark:bg-rose-500/10 border border-rose-200/60 dark:border-rose-500/30 p-4">
          <p className="text-sm font-bold text-rose-900 dark:text-rose-200">
            Tindakan ini tidak bisa dibatalkan.
          </p>
          <p className="mt-1.5 text-xs text-rose-800 dark:text-rose-300 leading-relaxed">
            Akun login <span className="font-mono font-black">{user.email}</span> ({user.role})
            akan dihapus sepenuhnya dari sistem. Jejak transaksi (polis, komisi,
            pembayaran) tetap tersimpan atas ID pengguna, tapi pengguna ini
            tidak akan bisa login lagi.
          </p>
        </div>
        <div>
          <label className="block text-xs font-bold text-slate-700 dark:text-ds-ink2 mb-1.5">
            Ketik email pengguna untuk konfirmasi:
          </label>
          <input
            type="text"
            value={typed}
            onChange={e => setTyped(e.target.value)}
            placeholder={user.email}
            disabled={!canDelete}
            className="w-full bg-white dark:bg-ds-card2 border border-slate-200 dark:border-ds-border rounded-xl px-3.5 py-2.5 text-sm font-mono text-slate-800 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-rose-500 focus:ring-2 focus:ring-rose-500/20 transition-all disabled:opacity-50"
          />
          {typed.length > 0 && !match && (
            <p className="mt-1.5 text-2xs font-bold text-rose-700 dark:text-rose-300">Email belum cocok.</p>
          )}
        </div>
      </div>
    </DialogShell>
  );
};

export const PaymentsAdminView = () => {
    const [payments, setPayments] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [filter, setFilter] = useState<'ALL'|'PAID'|'PENDING'|'EXPIRED'>('ALL');

    const loadPayments = useCallback(async () => {
        setLoading(true);
        setLoadError(null);
        try {
            const data = await getAdminPayments(200, true);
            setPayments(data.map((p: any) => ({
                ...p,
                order_number: p.order_number ?? p.sp_policy_orders?.order_number,
                client_name: p.client_name ?? p.sp_policy_orders?.client_name,
                product_name: p.product_name ?? p.sp_policy_orders?.product_name,
            })));
        } catch (e: any) {
            // `if (data.length >= 0)` selalu benar: kegagalan tampil sebagai
            // tabel kosong, seolah tidak ada pembayaran. Sekarang dibedakan.
            setLoadError(e?.message ?? 'Gagal memuat pembayaran.');
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => { loadPayments(); }, [loadPayments]);

    const filtered = filter === 'ALL' ? payments : payments.filter(p => p.status === filter);
    const totalPaid    = payments.filter(p => p.status === 'PAID').reduce((s, p) => s + (p.paid_amount ?? p.amount ?? 0), 0);
    const totalPending = payments.filter(p => p.status === 'PENDING').reduce((s, p) => s + (p.amount ?? 0), 0);
    const countExpired = payments.filter(p => p.status === 'EXPIRED').length;

    const statusColor = (s: string) => ({
        PAID:    'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20',
        PENDING: 'bg-amber-500/10 text-amber-800 dark:text-amber-400 border-amber-500/20',
        EXPIRED: 'bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/20',
    }[s] ?? 'bg-slate-500/10 text-ds-ink3 border-slate-500/20');

    const fmtDate = (iso?: string) => iso ? new Date(iso).toLocaleDateString('id-ID', { day:'2-digit', month:'short', year:'2-digit' }) : '-';

    const PAYMENT_COLUMNS: DataTableColumn<any>[] = [
        { id: 'created_at', header: 'Tanggal', cell: p => <span className="whitespace-nowrap text-2xs text-ds-ink3">{fmtDate(p.created_at)}</span>, sortAccessor: p => p.created_at },
        { id: 'order_number', header: 'Order #', cell: p => <span className="font-mono text-emerald-700 dark:text-emerald-400 whitespace-nowrap text-2xs">{p.order_number ?? p.external_id?.slice(0, 14) ?? '—'}</span>, sortAccessor: p => p.order_number ?? p.external_id },
        { id: 'client_name', header: 'Klien', cell: p => <span className="font-semibold text-ds-ink whitespace-nowrap">{p.client_name ?? '—'}</span>, sortAccessor: p => p.client_name },
        { id: 'product_name', header: 'Produk', cell: p => <span className="text-ds-ink3 whitespace-nowrap">{p.product_name ?? '—'}</span>, sortAccessor: p => p.product_name },
        { id: 'amount', header: 'Jumlah', align: 'right', cell: p => <span className="font-mono text-ds-ink whitespace-nowrap">{formatIDR(p.paid_amount ?? p.amount ?? 0)}</span>, sortAccessor: p => p.paid_amount ?? p.amount ?? 0 },
        {
            id: 'status', header: 'Status', align: 'center',
            cell: p => (
                <span className={`px-2.5 py-1 rounded-lg text-2xs font-black uppercase tracking-widest border ${statusColor(p.status)}`}>
                    {p.status}
                </span>
            ),
            sortAccessor: p => p.status,
        },
        { id: 'payment_method', header: 'Metode', cell: p => <span className="text-ds-ink3 whitespace-nowrap text-2xs">{p.payment_method ?? p.payment_channel ?? '—'}</span>, sortAccessor: p => p.payment_method ?? p.payment_channel },
        { id: 'paid_at', header: 'Bayar Tgl', cell: p => <span className="text-ds-ink3 whitespace-nowrap text-2xs">{fmtDate(p.paid_at)}</span>, sortAccessor: p => p.paid_at },
        {
            id: 'invoice', header: 'Invoice',
            cell: p => {
                const safeInv = p.status === 'PENDING' ? safeAdminUrl(p.invoice_url) : null;
                return safeInv ? (
                    <a
                        href={safeInv}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={e => e.stopPropagation()}
                        className="text-2xs font-black text-amber-800 dark:text-amber-400 hover:text-amber-300 uppercase tracking-widest flex items-center gap-1"
                    >
                        <Globe size={10} /> Buka
                    </a>
                ) : <span className="text-ds-ink2">—</span>;
            },
        },
    ];

    return (
        <div className="space-y-8 animate-fade-in">
            {/* Header */}
            <div>
                <h2 className="text-2xl font-black uppercase tracking-tighter">Pembayaran <span className="text-ds-green">Xendit</span></h2>
                <p className="text-2xs font-black uppercase tracking-widest text-ds-ink3 mt-1">Semua transaksi invoice dari gateway Xendit</p>
            </div>

            {loadError && (
                <div className="flex items-center justify-between gap-3 rounded-2xl border border-rose-500/30 bg-rose-500/10 px-4 py-3">
                    <p className="text-xs font-bold text-rose-700 dark:text-rose-300">Pembayaran gagal dimuat: {loadError}</p>
                    <button onClick={loadPayments} className="text-2xs font-black uppercase tracking-widest text-rose-700 dark:text-rose-200 hover:text-ds-ink">Coba lagi</button>
                </div>
            )}

            {/* KPI Cards */}
            <div className="grid grid-cols-3 gap-4">
                <div className="bg-emerald-500/10 border border-emerald-500/20 rounded-[2rem] p-6 space-y-2">
                    <p className="text-2xs font-black uppercase tracking-widest text-ds-green">Total Terbayar</p>
                    <p className="text-2xl font-black">{formatIDR(totalPaid)}</p>
                    <p className="text-2xs text-ds-ink3">{payments.filter(p => p.status === 'PAID').length} transaksi PAID</p>
                </div>
                <div className="bg-amber-500/10 border border-amber-500/20 rounded-[2rem] p-6 space-y-2">
                    <p className="text-2xs font-black uppercase tracking-widest text-ds-amber">Invoice Pending</p>
                    <p className="text-2xl font-black">{formatIDR(totalPending)}</p>
                    <p className="text-2xs text-ds-ink3">{payments.filter(p => p.status === 'PENDING').length} invoice aktif</p>
                </div>
                <div className="bg-rose-500/10 border border-rose-500/20 rounded-[2rem] p-6 space-y-2">
                    <p className="text-2xs font-black uppercase tracking-widest text-rose-700 dark:text-rose-200">Kadaluarsa</p>
                    <p className="text-2xl font-black">{countExpired}</p>
                    <p className="text-2xs text-ds-ink3">invoice expired</p>
                </div>
            </div>

            {/* Toolbar */}
            <FilterBar
                chips={(['ALL', 'PAID', 'PENDING', 'EXPIRED'] as const).map(f => ({
                    id: f,
                    label: f === 'ALL' ? 'Semua' : f,
                    count: f === 'ALL' ? payments.length : payments.filter(p => p.status === f).length,
                }))}
                active={filter}
                onActiveChange={v => setFilter(v as typeof filter)}
                onRefresh={loadPayments}
                refreshing={loading}
            />

            {/* Table */}
            <DataTable
                columns={PAYMENT_COLUMNS}
                rows={filtered}
                rowKey={p => p.id}
                loading={loading}
                emptyIcon={FileText}
                emptyTitle="Tidak ada data pembayaran."
            />
        </div>
    );
};

export const WithdrawalsAdminView: React.FC = () => {
  const toast = useToast();
  const [withdrawals, setWithdrawals] = useState<Array<Withdrawal & { agent_name?: string; agent_email?: string }>>([]);
  const [filter, setFilter] = useState<string>('ALL');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [rejectModal, setRejectModal] = useState<{ id: string; agentName: string } | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  // FIX 2026-10-25 (audit 6-b CRITICAL #1): this read the key 'sp_admin_user',
  // which is written NOWHERE in the repo (App.tsx writes SUREPATH_SESSION).
  // adminUser.role was therefore always undefined → approvalLevelForUser()
  // always returned null → the "Setujui" button never rendered for anyone at
  // any level, and the L1/L2/L3 approval queue was reject-only. Same silent-
  // failure class the tier selector had (fixed at line ~2047 below). Read order
  // matches App.tsx: localStorage first, sessionStorage fallback.
  const adminUser: { role?: string } = (() => {
    try {
      const raw = localStorage.getItem('SUREPATH_SESSION') ?? sessionStorage.getItem('SUREPATH_SESSION');
      return JSON.parse(raw ?? '{}');
    } catch { return {}; }
  })();

  const load = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const data = await getAdminWithdrawals(200, true);
      setWithdrawals(data);
    } catch (e: any) {
      // Sebelumnya kegagalan di sini meninggalkan spinner berputar selamanya.
      setLoadError(e?.message ?? 'Gagal memuat penarikan.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  // v2.41.0: Terjadwal = disetujui tapi jadwal 24 jam belum lewat;
  // Siap Cair = disetujui dan boleh dikirim; Perlu Cek = macet di PROCESSING
  // dengan catatan rekonsiliasi dari penyedia; Gagal = ditolak Xendit (saldo
  // mitra sudah dikembalikan otomatis).
  const isScheduled = (w: Withdrawal) => w.status === 'APPROVED' && !!w.scheduled_disburse_at
    && new Date(w.scheduled_disburse_at).getTime() > Date.now();
  const matchesFilter = (w: Withdrawal, id: string = filter) => {
    switch (id) {
      case 'ALL': return true;
      case 'PENDING': return w.status.startsWith('PENDING');
      case 'READY': return w.status === 'APPROVED' && !isScheduled(w);
      case 'SCHEDULED': return isScheduled(w);
      case 'CHECK': return w.status === 'PROCESSING';
      default: return w.status === id;
    }
  };
  const filtered = withdrawals.filter(w => matchesFilter(w));

  const IDR = (n: number) => 'Rp ' + Math.abs(n).toLocaleString('id-ID');

  const approvalLevelForUser = (role: string): 1 | 2 | 3 | null => {
    if (role === 'MASTER_ADMIN' || role === 'FINANCE_DIRECTOR') return 3;
    if (role === 'FINANCE_MANAGER') return 2;
    if (role === 'FINANCE' || role === 'ADMIN') return 1;
    return null;
  };

  const canApprove = (wd: Withdrawal & { agent_name?: string }) => {
    const level = approvalLevelForUser(adminUser.role);
    if (!level) return false;
    if (wd.status === 'PENDING_L1' && level >= 1) return true;
    if (wd.status === 'PENDING_L2' && level >= 2) return true;
    if (wd.status === 'PENDING_L3' && level >= 3) return true;
    return false;
  };

  const handleApprove = async (wd: Withdrawal & { agent_name?: string }) => {
    const level = approvalLevelForUser(adminUser.role ?? '');
    if (!level) return;
    // Konfirmasi sebelum menyetujui: persetujuan final langsung memicu pencairan uang.
    if (!window.confirm(`Setujui penarikan ${IDR(wd.amount)}${wd.agent_name ? ` untuk ${wd.agent_name}` : ''}?`)) return;
    setActionLoading(wd.id);
    const res = await approveWithdrawal(wd.id, level);
    if (!res.success) {
      // Surface the failure — silent failures here hid stuck withdrawals.
      // FIX 2026-10-26: was alert() — inconsistent with the toast system.
      toast.error(res.error ?? 'Gagal menyetujui penarikan.');
      setActionLoading(null);
      return;
    }
    // v2.41.0 (audit admin, Fase 1): the next stage comes from the server's
    // answer, never from a client-side guess. The old guess called every
    // level-3 signature "APPROVED" and fired the transfer even when the server
    // had only moved the row to the next stage.
    const serverStatus = String((res as { status?: string }).status ?? '');
    if (serverStatus === 'APPROVED') {
      const due = !wd.scheduled_disburse_at || new Date(wd.scheduled_disburse_at).getTime() <= Date.now();
      if (due) {
        const disb = await triggerDisbursement(wd.id);
        if (!disb.success) toast.error(`Disetujui, namun pencairan gagal: ${disb.error ?? 'coba lagi.'}`);
        else toast.success('Penarikan disetujui dan dikirim ke Xendit.');
      } else {
        toast.success('Penarikan disetujui. Pencairan menunggu jadwal 24 jam.');
      }
    } else if (serverStatus.startsWith('PENDING_L')) {
      toast.success(`Tahap disetujui. Menunggu persetujuan ${serverStatus.replace('PENDING_', '')}.`);
    } else {
      toast.success('Persetujuan tercatat.');
    }
    await load();
    setActionLoading(null);
  };

  const handleReject = async () => {
    if (!rejectModal || !rejectReason.trim()) return;
    setActionLoading(rejectModal.id);
    try {
      // FIX audit 13 Des 2026: rejectWithdrawal mengembalikan {success:false}
      // dan tidak melempar — dulu toast sukses tetap muncul saat gagal.
      const res = await rejectWithdrawal(rejectModal.id, rejectReason.trim());
      if (!res.success) {
        toast.error(`Gagal menolak penarikan: ${res.error ?? 'coba lagi.'}`);
        return;
      }
      toast.success('Penarikan ditolak — saldo dikembalikan ke mitra.');
      setRejectModal(null);
      setRejectReason('');
      await load();
    } catch (e: any) {
      toast.error(`Gagal menolak penarikan: ${e?.message ?? e}`);
    } finally {
      setActionLoading(null);
    }
  };

  const handleDisburse = async (id: string) => {
    setActionLoading(id);
    try {
      // FIX audit 13 Des 2026: hasil pencairan dulu diabaikan (gagal = diam).
      const res = await triggerDisbursement(id);
      if (!res.success) toast.error(`Pencairan gagal: ${res.error ?? 'coba lagi.'}`);
      else toast.success('Pencairan diproses.');
      await load();
    } catch (e: any) {
      toast.error(`Pencairan gagal: ${e?.message ?? e}`);
      await load();
    } finally {
      setActionLoading(null);
    }
  };

  const statusBadge = (status: string) => {
    const map: Record<string, { cls: string; label: string }> = {
      PENDING_L1:  { cls: 'bg-amber-500/10 text-ds-amber border-amber-500/20',  label: 'Menunggu L1' },
      PENDING_L2:  { cls: 'bg-orange-500/10 text-orange-800 dark:text-orange-300 border-orange-500/20', label: 'Menunggu L2' },
      PENDING_L3:  { cls: 'bg-red-500/10 text-red-700 dark:text-red-400 border-red-500/20',        label: 'Menunggu L3' },
      APPROVED:    { cls: 'bg-teal-500/10 text-teal-800 dark:text-teal-300 border-teal-500/20',      label: 'Disetujui' },
      PROCESSING:  { cls: 'bg-amber-500/10 text-amber-800 dark:text-amber-300 border-amber-500/20', label: 'Diproses' },
      DISBURSED:   { cls: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20', label: 'Cair' },
      FAILED:      { cls: 'bg-red-500/10 text-red-700 dark:text-red-400 border-red-500/20',         label: 'Gagal' },
      REJECTED:    { cls: 'bg-red-500/10 text-red-700 dark:text-red-400 border-red-500/20',         label: 'Ditolak' },
      CANCELLED:   { cls: 'bg-gray-500/10 text-ds-ink3 border-gray-500/20',      label: 'Dibatalkan' },
    };
    return map[status] ?? { cls: 'bg-gray-500/10 text-ds-ink3', label: status };
  };

  const totalPending = withdrawals.filter(w => w.status.startsWith('PENDING')).reduce((s, w) => s + w.amount, 0);
  const totalDisbursed = withdrawals.filter(w => w.status === 'DISBURSED').reduce((s, w) => s + w.net_amount, 0);
  const countPending = withdrawals.filter(w => w.status.startsWith('PENDING')).length;

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Penarikan Dana Mitra"
        subtitle="Persetujuan berjenjang L1 / L2 / L3"
      />

      {loadError && (
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-rose-500/30 bg-rose-500/10 px-4 py-3">
          <p className="text-xs font-bold text-rose-700 dark:text-rose-300">Penarikan gagal dimuat: {loadError}</p>
          <button onClick={load} className="text-2xs font-black uppercase tracking-widest text-rose-700 dark:text-rose-200 hover:text-ds-ink">Coba lagi</button>
        </div>
      )}

      {/* KPIs */}
      <div className="grid grid-cols-3 gap-4">
        {[
          { label: 'Antrian Pending', value: countPending.toString(), sub: IDR(totalPending), color: 'text-amber-800 dark:text-amber-400' },
          { label: 'Total Dicairkan', value: IDR(totalDisbursed), sub: `${withdrawals.filter(w => w.status === 'DISBURSED').length} transaksi`, color: 'text-emerald-700 dark:text-emerald-400' },
          { label: 'Total Permintaan', value: withdrawals.length.toString(), sub: 'Semua waktu', color: 'text-ds-ink' },
        ].map(k => (
          <div key={k.label} className="bg-ds-card2 border border-ds-border rounded-2xl p-4 space-y-1">
            <p className="text-2xs font-black uppercase tracking-widest text-ds-ink3">{k.label}</p>
            <p className={`text-lg font-black ${k.color}`}>{k.value}</p>
            <p className="text-2xs text-ds-ink2">{k.sub}</p>
          </div>
        ))}
      </div>

      {/* Toolbar */}
      <FilterBar
        chips={([
          ['ALL', 'Semua'], ['PENDING', 'Menunggu'], ['READY', 'Siap Cair'], ['SCHEDULED', 'Terjadwal'],
          ['CHECK', 'Perlu Cek'], ['FAILED', 'Gagal'], ['DISBURSED', 'Cair'], ['REJECTED', 'Ditolak'],
        ] as const).map(([id, label]) => ({
          id,
          label,
          count: withdrawals.filter(w => matchesFilter(w, id)).length,
        }))}
        active={filter}
        onActiveChange={setFilter}
        onRefresh={load}
        refreshing={loading}
      />

      {/* Table */}
      <div className="space-y-3">
        {loading && <div className="text-center py-8 text-ds-ink3 text-sm">Memuat...</div>}
        {!loading && filtered.length === 0 && (
          <AdminEmptyState illustration="wallet" title="Tidak Ada Penarikan" hint="Belum ada permintaan penarikan dana yang cocok dengan filter saat ini." />
        )}
        {filtered.map(wd => {
          const { cls, label } = statusBadge(wd.status);
          const busy = actionLoading === wd.id;
          return (
            <div key={wd.id} className="bg-ds-card2 border border-ds-border rounded-2xl p-5 space-y-4">
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-sm font-black text-ds-ink">{wd.agent_name ?? 'Mitra Tidak Dikenal'}</p>
                  <p className="text-2xs text-ds-ink3">{wd.agent_email}</p>
                  <p className="text-2xs text-ds-ink3 mt-0.5">{wd.bank_code} · {wd.account_number} · {wd.account_holder_name}</p>
                </div>
                <span className={`text-2xs font-black uppercase tracking-widest px-2.5 py-1 rounded-full border whitespace-nowrap ${cls}`}>{label}</span>
              </div>
              <div className="grid grid-cols-3 gap-3 bg-ds-card2 rounded-xl p-3">
                <div>
                  <p className="text-2xs text-ds-ink3 uppercase tracking-widest">Diminta</p>
                  <p className="text-xs font-black text-ds-ink">{IDR(wd.amount)}</p>
                </div>
                <div>
                  <p className="text-2xs text-ds-ink3 uppercase tracking-widest">Biaya Xendit</p>
                  <p className="text-xs font-black text-amber-800 dark:text-amber-400">-{IDR(wd.xendit_fee)}</p>
                </div>
                <div>
                  <p className="text-2xs text-ds-ink3 uppercase tracking-widest">Diterima Mitra</p>
                  <p className="text-xs font-black text-emerald-700 dark:text-emerald-400">{IDR(wd.net_amount)}</p>
                </div>
              </div>
              {wd.scheduled_disburse_at && wd.status !== 'DISBURSED' && (
                <p className="text-2xs text-amber-800 dark:text-amber-400 bg-amber-500/10 rounded-xl px-3 py-2 flex items-center gap-2">
                  <Clock size={10} />
                  Pencairan dijadwalkan: {new Date(wd.scheduled_disburse_at).toLocaleString('id-ID')} (24 jam delay karena &gt; Rp 25 juta)
                </p>
              )}
              {wd.amount >= 25_000_000 && (
                <p className="text-2xs text-red-700 dark:text-red-400 bg-red-500/10 rounded-xl px-3 py-2 flex items-center gap-2">
                  <AlertCircle size={10} />
                  Di atas Rp 25 juta — memerlukan 3 level persetujuan
                </p>
              )}
              {wd.rejection_reason && (
                <p className="text-2xs text-red-700 dark:text-red-400">Alasan ditolak: {wd.rejection_reason}</p>
              )}
              <div className="text-2xs text-ds-ink2">
                {wd.l1_approved_at && <span>L1: {new Date(wd.l1_approved_at).toLocaleDateString('id-ID')} · </span>}
                {wd.l2_approved_at && <span>L2: {new Date(wd.l2_approved_at).toLocaleDateString('id-ID')} · </span>}
                {wd.l3_approved_at && <span>L3: {new Date(wd.l3_approved_at).toLocaleDateString('id-ID')} · </span>}
                Dibuat: {new Date(wd.created_at).toLocaleDateString('id-ID')}
              </div>
              {/* Action buttons */}
              <div className="flex gap-2 flex-wrap">
                {canApprove(wd) && (
                  <button
                    onClick={() => handleApprove(wd)}
                    disabled={busy}
                    className="flex items-center gap-2 px-4 py-2 bg-emerald-500/10 border border-emerald-500/20 text-emerald-700 dark:text-emerald-400 rounded-xl text-2xs font-black uppercase tracking-widest hover:bg-emerald-500/20 transition-all active:scale-95 disabled:opacity-40"
                  >
                    {busy ? <RefreshCw size={12} className="animate-spin" /> : <Check size={12} />}
                    Setujui
                  </button>
                )}
                {wd.status === 'APPROVED' && (
                  <button
                    onClick={() => handleDisburse(wd.id)}
                    disabled={busy || isScheduled(wd)}
                    title={isScheduled(wd) ? 'Menunggu jadwal pencairan 24 jam' : undefined}
                    className="flex items-center gap-2 px-4 py-2 bg-teal-500/10 border border-teal-500/20 text-teal-800 dark:text-teal-300 rounded-xl text-2xs font-black uppercase tracking-widest hover:bg-teal-500/20 transition-all active:scale-95 disabled:opacity-40"
                  >
                    {busy ? <RefreshCw size={12} className="animate-spin" /> : <Send size={12} />}
                    {isScheduled(wd) ? 'Terjadwal' : 'Cairkan via Xendit'}
                  </button>
                )}
                {wd.status === 'PROCESSING' && (wd as { failure_reason?: string }).failure_reason && (
                  <p className="text-2xs text-amber-800 dark:text-amber-300 bg-amber-500/10 rounded-xl px-3 py-2">
                    Perlu dicek di dasbor Xendit sebelum tindakan lain: {(wd as { failure_reason?: string }).failure_reason}
                  </p>
                )}
                {wd.status === 'FAILED' && (
                  <p className="text-2xs text-ds-ink2">Saldo sudah dikembalikan ke dompet mitra. Mitra dapat mengajukan ulang setelah data rekening diperbaiki.</p>
                )}
                {(wd.status.startsWith('PENDING') || wd.status === 'APPROVED') && (
                  <button
                    onClick={() => setRejectModal({ id: wd.id, agentName: wd.agent_name ?? 'Mitra' })}
                    disabled={busy}
                    className="flex items-center gap-2 px-4 py-2 bg-red-500/10 border border-red-500/20 text-red-700 dark:text-red-400 rounded-xl text-2xs font-black uppercase tracking-widest hover:bg-red-500/20 transition-all active:scale-95 disabled:opacity-40"
                  >
                    <X size={12} />
                    Tolak
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Reject modal */}
      {rejectModal && (
        <DetailDrawer
          open
          onClose={() => { setRejectModal(null); setRejectReason(''); }}
          title="Tolak Penarikan"
          subtitle={rejectModal.agentName}
          footer={
            <div className="flex gap-3">
              <button onClick={() => { setRejectModal(null); setRejectReason(''); }} className="flex-1 py-3 rounded-xl border border-ds-border text-ds-ink3 font-black text-xs uppercase tracking-widest">Batal</button>
              <button
                onClick={handleReject}
                disabled={!rejectReason.trim() || actionLoading === rejectModal.id}
                className="flex-1 py-3 rounded-xl bg-red-500/20 border border-red-500/30 text-red-700 dark:text-red-400 font-black text-xs uppercase tracking-widest disabled:opacity-40"
              >
                Tolak &amp; Kembalikan Dana
              </button>
            </div>
          }
        >
          <div className="space-y-4">
            <p className="text-sm text-ds-ink3">Penarikan dari {rejectModal.agentName} akan dibatalkan dan saldo dikembalikan.</p>
            <textarea
              className="w-full bg-ds-card2 border border-ds-border rounded-xl p-4 text-sm outline-none focus:border-red-500 resize-none"
              rows={3}
              placeholder="Alasan penolakan..."
              value={rejectReason}
              onChange={e => setRejectReason(e.target.value)}
            />
          </div>
        </DetailDrawer>
      )}
    </div>
  );
};

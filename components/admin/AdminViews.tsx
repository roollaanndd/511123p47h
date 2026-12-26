
import React, { useState, useEffect, useCallback } from 'react';
import { Search, FileText, CheckCircle, Check, ShieldAlert, RefreshCw, Globe, Upload, UserPlus, ChevronDown, Pencil, X, AlertCircle, Sparkles, KeyRound, Copy, MailCheck, Trash2, MoreVertical, Loader2 } from 'lucide-react';
import type { User } from '../../db';
import {
  getAllAgents, updateAgentVerification, updateAgentCommissionRate, setUserSuspended,
  updateAgentTier, getTierChangeRequests, evaluateAgentTier,
  callGateway,
  type SpUser,
  registerAgent,
  sendMitraPasswordReset, setMitraTempPassword,
  adminUpdateUserProfile, adminDeleteUser,
} from '../../services/supabaseService';
import { useToast } from '../ui';
import { AdminEmptyState, AdminErrorBanner, AdminPageHeader } from './adminUI';
import { FilterBar } from './shared/FilterBar';
import { DetailDrawer } from './shared/DetailDrawer';
import AddUserWizard, { type WizardCredential } from './AddUserWizard';
import LinkInsurerModal from './LinkInsurerModal';
import { DataTable, type DataTableColumn } from './shared/DataTable';
import { filterAgents, countAgentStatuses, agentStatus, AGENT_STATUS_LABEL, type AgentStatusFilter, type DirectoryAgent } from './agentDirectory';
import { namaPeran } from '../../lib/namaAdmin';
import { formatIDR } from '../car-wizard/WizardUI';
import { UserRole } from '../../types';
import { AdminModal } from './shared/AdminModal';
import { useTierDefinitions, getTierByCode } from '../../hooks/useTierDefinitions';

const Card: React.FC<{ children?: React.ReactNode, className?: string, onClick?: () => void }> = ({ children, className = "", onClick }) => (
  <div onClick={onClick} className={`p-8 bg-ds-card2 border border-ds-border rounded-[3rem] relative overflow-hidden backdrop-blur-sm group hover:border-emerald-500/30 transition-all duration-500 shadow-xl ${className}`}>
    {children}
  </div>
);

// ── User/Agent detail modal ──────────────────────────────────────────────────
import { getAdminUser } from '../../services/supabaseService';
import { SecureDocLink, SecureDocImage } from '../shared/SecureDoc';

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
      ? { label: 'Dinonaktifkan', cls: 'bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/20' }
      : user.verified
        ? { label: 'Aktif', cls: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20' }
        : { label: 'Menunggu persetujuan', cls: 'bg-amber-500/10 text-amber-800 dark:text-amber-400 border-amber-500/20' }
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
                  <p className="text-2xs font-bold uppercase tracking-widest text-ds-ink3">Foto profil</p>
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
                  <p className="text-2xs font-bold uppercase tracking-widest text-ds-ink3">KTP</p>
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
              <SectionTitle>Data pribadi</SectionTitle>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Field label="Nama lengkap" value={user.name} />
                <Field label="Email" value={user.email} mono />
                <Field label="Nomor HP" value={user.phone} mono />
                <Field label="Peran" value={namaPeran(user.role)} />
                <Field label="Nomor KTP" value={user.ktp} mono />
                <Field label="Alamat" value={user.address} />
                <Field label="Tanggal daftar" value={user.created_at ? new Date(user.created_at).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : null} />
              </div>
            </div>

            {/* Data mitra */}
            {user.role === 'AGENT' && (
              <div className="space-y-3">
                <SectionTitle>Data mitra</SectionTitle>
                <div className="rounded-2xl border border-emerald-500/20 bg-emerald-500/5 p-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <Field label="Kode mitra" value={user.agent_code} mono />
                    <Field label="Kode referral" value={user.referral_code} mono />
                    <Field label="Tier" value={user.tier ?? 'Standard'} />
                    <Field label="Komisi cadangan (produk tanpa tarif)" value={user.commission_rate != null ? `${(user.commission_rate * 100).toFixed(0)}%` : null} />
                    <Field label="Target bulanan" value={user.monthly_target ? `Rp ${Number(user.monthly_target).toLocaleString('id-ID')}` : null} />
                    <Field label="Skor kepercayaan" value={user.trust_score != null ? String(user.trust_score) : null} />
                    {user.upline_id && <Field label="ID upline" value={user.upline_id} mono />}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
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
      setLoadError(e?.message ?? 'Daftar mitra belum bisa dimuat.');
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
          <h3 className="text-xs font-black uppercase tracking-widest text-ds-ink">Mitra dengan penjualan terbanyak</h3>
          <p className="text-2xs font-bold text-ds-ink3 uppercase tracking-widest mt-1">
            {rows.length} terdaftar · {activeSellers} pernah menjual. Angkanya dari komisi yang tercatat.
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
          title="Tidak ada mitra"
          hint="Belum ada pengguna yang cocok dengan pencarian Anda."
        />
      ) : (
        <div className="overflow-x-auto no-scrollbar">
          <table className="w-full text-left whitespace-nowrap">
            <thead>
              <tr className="border-b border-ds-border text-2xs font-black uppercase text-ds-ink3 tracking-[0.2em]">
                <th className="py-3.5 pl-5">Mitra</th>
                <th className="py-3.5">Peran</th>
                <th className="py-3.5">Nomor HP</th>
                <th className="py-3.5">Premi terjual</th>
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
                  <td className="py-3 text-2xs font-bold uppercase tracking-wide text-ds-ink2">{namaPeran(u.role)}</td>
                  <td className="py-3 font-mono text-2xs text-ds-ink3">{u.phone || '—'}</td>
                  <td className="py-3 font-black text-ds-green">{formatIDR(u.totalSales || 0)}</td>
                  <td className="py-3 font-black text-ds-amber">{formatIDR(u.totalCommission || 0)}</td>
                  <td className="py-3 text-right pr-5">
                    <span className={`px-2 py-0.5 rounded-full text-2xs font-black uppercase tracking-widest border ${
                      u.totalSales > 0
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : 'bg-gray-100 text-gray-500 border-gray-200'
                    }`}>
                      {u.totalSales > 0 ? 'Pernah menjual' : 'Terdaftar'}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {filtered.length > 200 && (
            <div className="p-4 text-center text-xs text-ds-ink3 font-bold uppercase tracking-widest border-t border-ds-border">
              Menampilkan 200 dari {filtered.length} mitra. Cari namanya untuk yang lain.
            </div>
          )}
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
        updated[i] = { ...row, status: 'error', error: 'Nama, email, dan nomor HP wajib diisi' };
      } else {
        try {
          const result = await registerAgent({ name: row.name, email: row.email, phone: row.phone });
          if (result) {
            updated[i] = { ...row, status: 'success' };
          } else {
            updated[i] = { ...row, status: 'error', error: 'Belum tersimpan' };
          }
        } catch (err: any) {
          updated[i] = { ...row, status: 'error', error: err?.message ?? 'Gagal' };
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
            Impor mitra dari CSV
          </h3>
          {!importing && (
            <button onClick={onClose} className="text-slate-500 hover:text-slate-900 dark:text-ds-ink3 dark:hover:text-white transition-colors p-1 -m-1 rounded-full">
              <X size={18} />
            </button>
          )}
        </div>

        {/* Instructions */}
        <p className="text-2xs font-bold text-ds-ink3 uppercase tracking-widest mb-4">
          Urutan kolomnya: nama, email, nomor HP, kode upline (opsional)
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
              Baca datanya
            </button>
          </>
        )}

        {/* Preview table */}
        {rows.length > 0 && (
          <div className="space-y-4">
            <p className="text-2xs font-black uppercase tracking-widest text-ds-ink3">
              Pratinjau, {rows.length} baris
            </p>
            <div className="overflow-x-auto rounded-xl border border-ds-border">
              <table className="w-full text-2xs">
                <thead>
                  <tr className="text-2xs font-black uppercase tracking-widest text-ds-ink3 border-b border-ds-border">
                    <th className="py-2.5 px-3 text-left">Nama</th>
                    <th className="py-2.5 px-3 text-left">Email</th>
                    <th className="py-2.5 px-3 text-left">Nomor HP</th>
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
                        {row.status === 'success' && <span className="text-emerald-700 dark:text-emerald-400 font-black">Siap</span>}
                        {row.status === 'error' && (
                          <span className="text-rose-700 dark:text-rose-300 font-black" title={row.error}>Gagal</span>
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
                  {importing ? 'Memasukkan…' : 'Masukkan'}
                </button>
              ) : (
                <button
                  onClick={onClose}
                  className="flex items-center gap-2 px-6 py-3 bg-emerald-500 hover:bg-emerald-600 text-white rounded-2xl font-black uppercase text-2xs tracking-widest shadow-xl transition-all active:scale-95"
                >
                  <CheckCircle size={14} />
                  Selesai, {successCount}/{rows.length} berhasil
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
      title={password ? 'Kata sandi sementara' : 'Tautan setel ulang'}
      subtitle={<><span className="font-semibold text-slate-700 dark:text-ds-ink2">{name}</span> · <span className="font-mono text-[11px]">{email}</span></>}
      footer={
        <button
          onClick={onClose}
          className="w-full py-2.5 bg-slate-100 dark:bg-ds-card2 text-slate-700 dark:text-ds-ink2 rounded-xl font-semibold text-sm hover:bg-slate-200 dark:hover:bg-white/5 transition-all"
        >
          Sudah saya catat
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
      toast.error(`Gagal ${verified ? 'menyetujui' : 'mencabut persetujuan'} mitra. Statusnya tidak berubah. Coba lagi.`);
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
      toast.success('Tier mitra diperbarui');
    }
  };

  const handleEvaluateTier = async (agentId: string) => {
    setSaving(agentId + '_tier');
    const res = await evaluateAgentTier(agentId, true);
    setSaving(null);
    if (res.error) { toast.error(res.error); return; }
    if (res.pending) {
      setPendingTierRequests(prev => new Map(prev).set(agentId, String(res.data?.requested_tier ?? '')));
      toast.success('Tier hasil penilaian menunggu persetujuan level atas');
    } else if (res.data?.tier) {
      setAgents(prev => prev.map(a => a.id === agentId ? { ...a, tier: res.data.tier } : a));
      toast.success(`Tier diperbarui ke ${res.data.tier}`);
    } else {
      toast.success('Tier mitra sudah sesuai penilaian');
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
        note: 'Email setel ulang sudah dikirim. Pakai tautan ini hanya bila emailnya tidak sampai. Tautannya membuka akun itu sepenuhnya, jadi kirim langsung ke orangnya.',
      });
    } else {
      toast.success(`Email setel ulang kata sandi dikirim ke ${a.email}`);
    }
  };

  const handleTempPassword = async (a: SpUser) => {
    const ok = window.confirm(
      `Setel kata sandi sementara untuk ${a.name}?\n\n` +
      `Kata sandi lamanya langsung tidak berlaku, dan ${a.name} wajib membuat ` +
      `kata sandi baru saat masuk berikutnya. Tindakan ini tercatat di jejak aktivitas.`,
    );
    if (!ok) return;
    setPwBusy(a.id + '_temp');
    const res = await setMitraTempPassword(a.id, true);
    setPwBusy(null);
    if (res.error) { toast.error(res.error); return; }
    setCredential({
      name: a.name, email: a.email, password: res.tempPassword,
      note: 'Catat sekarang, karena kata sandi ini tidak bisa ditampilkan lagi. Mitra wajib menggantinya saat masuk berikutnya.',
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
          <div><dt className="text-xs text-ds-ink3">Kode mitra</dt><dd className="font-semibold font-mono">{a.agent_code ?? '-'}</dd></div>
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
                <Sparkles size={13} /> Nilai ulang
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
            toast.error(`Pengguna dibuat, tapi ${docErrors.length} dokumen belum terunggah. Unggah lagi dari detail pengguna.`);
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
        searchPlaceholder="Cari nama, kode mitra, nomor HP, atau NIK"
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

// ── User Management View ─────────────────────────────────────────────────────

type UserWithActive = User & { isActive?: boolean };

const ROLE_FILTERS = ['All', 'AGENT', 'CUSTOMER', 'B2B_CLIENT', 'INSURANCE_ADMIN', 'MARKETING', 'OPERATOR', 'FINANCE', 'FINANCE_MANAGER', 'FINANCE_DIRECTOR', 'ADMIN', 'MASTER_ADMIN'] as const;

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
      setLoadError(e?.message ?? 'Daftar pengguna belum bisa dimuat');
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
      if (error) { toast.error(`Peran belum diganti: ${error}`); return; }
      toast.success(`Peran ${u.name} sekarang ${newRole}`);
      load();
    } catch (e: any) {
      toast.error(`Peran belum diganti: ${e?.message ?? e}`);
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
        toast.error('Minimal satu aplikasi harus aktif');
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
      toast.error(`Akses belum diganti: ${e?.message ?? e}`);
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
      if (err) { toast.error(`Status belum diganti: ${err}`); return; }
      toast.success(`${u.name} ${isActive ? 'dinonaktifkan' : 'diaktifkan'}`);
      load();
    } catch (e: any) {
      toast.error(`Status belum diganti: ${e?.message ?? e}`);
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
        note: 'Email setel ulang sudah dikirim. Pakai tautan ini hanya bila emailnya tidak sampai. Tautannya membuka akun itu sepenuhnya, jadi kirim langsung ke orangnya.',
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
      `kata sandi baru saat masuk berikutnya. Tindakan ini tercatat di jejak aktivitas.`,
    );
    if (!ok) return;
    setPwBusyId(u.id);
    const res = await setMitraTempPassword(u.id, true);
    setPwBusyId(null);
    if (res.error) { toast.error(res.error); return; }
    setCredential({
      name: u.name, email: u.email, password: res.tempPassword,
      note: 'Catat sekarang, karena kata sandi ini tidak bisa ditampilkan lagi. Pengguna wajib menggantinya saat masuk berikutnya.',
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
          { id: 'accounts', label: 'Semua akun' },
          { id: 'partners', label: 'Mitra teratas' },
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
        subtitle={`${users.length} pengguna terdaftar`}
        actions={
          <>
            <button
              onClick={load}
              className="flex items-center gap-2 px-4 py-3 bg-ds-card2 border border-ds-border text-ds-ink3 hover:text-ds-ink rounded-2xl font-black uppercase text-2xs tracking-widest transition-all active:scale-95"
            >
              <RefreshCw size={14} /> Muat ulang
            </button>
            <button
              onClick={() => setShowAddModal(true)}
              className="flex items-center gap-2 px-6 py-3 bg-emerald-500 hover:bg-emerald-600 text-white rounded-2xl font-black uppercase text-2xs tracking-widest shadow-xl transition-all active:scale-95"
            >
              <UserPlus size={16} /> Tambah pengguna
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
            placeholder="Cari nama atau email"
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="w-full pl-9 pr-4 py-2.5 bg-ds-card2 border border-ds-border rounded-xl text-xs text-ds-ink font-mono focus:outline-none focus:border-emerald-500 transition-all"
          />
        </div>
        <div className="flex gap-2 flex-wrap">
          {ROLE_FILTERS.filter(rf => rf === 'All' || rf === roleFilter || users.some(u => u.role === rf)).map(rf => (
            <button
              key={rf}
              onClick={() => setRoleFilter(rf)}
              className={`px-3 py-2 rounded-xl text-2xs font-black uppercase tracking-widest transition-all ${
                roleFilter === rf ? 'bg-emerald-500 text-white' : 'bg-ds-card2 text-ds-ink3 hover:bg-ds-card2'
              }`}
            >
              {rf === 'All' ? 'Semua' : namaPeran(rf)}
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
                <th className="py-4">Peran</th>
                <th className="py-4">Aplikasi</th>
                <th className="py-4">Status</th>
                <th className="py-4">Terdaftar</th>
                <th className="py-4 text-center">Perjanjian</th>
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
                              <option key={r} value={r}>{namaPeran(r)}</option>
                            ))}
                          </select>
                          <ChevronDown size={12} className="text-ds-ink3" />
                        </div>
                      ) : (
                        <div className="flex items-center gap-1.5">
                          <Badge color={ROLE_COLOR[u.role] ?? 'primary'}>{namaPeran(u.role)}</Badge>
                          <button
                            onClick={() => setEditRoleId(u.id)}
                            className="p-1 text-ds-ink2 hover:text-emerald-400 transition-colors"
                            title="Ubah peran"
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
                          >Selesai</button>
                        </div>
                      ) : (
                        <button
                          onClick={() => setEditAppsId(u.id)}
                          className="flex items-center gap-1 flex-wrap max-w-[180px] hover:opacity-80 transition-opacity"
                          title="Ubah akses aplikasi"
                        >
                          {userAllowedApps.length === 0 ? (
                            <span className="text-2xs text-ds-ink3 italic">Tidak ada</span>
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
                                <Pencil size={12} /> Ubah profil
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
              Menampilkan 100 dari {filtered.length} pengguna. Cari namanya untuk yang lain.
            </p>
          )}
          {filtered.length === 0 && (
            <p className="text-center text-[0.7rem] text-ds-ink2 font-bold py-10">Tidak ada pengguna yang cocok.</p>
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
          toast.success(`${user.name} ditambahkan sebagai ${namaPeran(user.role)}.`);
          if (docErrors.length > 0) {
            toast.error(`${docErrors.length} dokumen belum terunggah. Unggah lagi dari detail pengguna.`);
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
              ? `${linkingUser.name} sekarang bisa masuk ke Portal Asuransi ${ins.name}.`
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
      title="Ubah profil pengguna"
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
          <strong>Catatan:</strong> emailnya hanya bisa diganti oleh pemilik akun. Peran dan akses aplikasi diubah dari daftar pengguna.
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
            <p className="text-xs font-bold text-amber-800 dark:text-amber-300">Hanya Admin yang bisa menghapus pengguna.</p>
          </div>
        )}
        <div className="rounded-2xl bg-rose-50/60 dark:bg-rose-500/10 border border-rose-200/60 dark:border-rose-500/30 p-4">
          <p className="text-sm font-bold text-rose-900 dark:text-rose-200">
            Tindakan ini tidak bisa dibatalkan.
          </p>
          <p className="mt-1.5 text-xs text-rose-800 dark:text-rose-300 leading-relaxed">
            Akun <span className="font-mono font-black">{user.email}</span> ({namaPeran(user.role)}) akan dihapus. Polis, komisi, dan pembayarannya tetap tersimpan, tetapi orang ini tidak bisa masuk lagi.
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

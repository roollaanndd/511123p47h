import React, { useState, useEffect, useRef } from 'react';
import { User, Mail, Phone, MapPin, ShieldCheck, BadgeCheck, Save, Copy, CheckCircle, Loader2, AlertCircle, Camera, FileCheck2, Download, Clock3 } from 'lucide-react';
import { Language } from '../../types';
import { APP_VERSION } from '../../src/version';
import {
  getAgentProfile, updateAgentProfile, getAgentStats, getAgentOrders,
  uploadAgentAvatar, uploadAgentKtp,
  type SpUser, type AgentStats,
} from '../../services/supabaseService';
import { formatIDR } from '../car-wizard/WizardUI';
import { formatIDRCompact } from '../../src/i18n';
import { SecureDocLink } from '../shared/SecureDoc';
import AgentHandlerCard from './AgentHandlerCard';
import { getMyAgreement, type SpAgentAgreement } from '../../services/agreements';
import { validateUpload, UPLOAD_RULES } from '../../services/uploadGuard';
import { generateAgreementPDF } from '../../services/agreementPdf';
import { useTierDefinitions, getTierByCode } from '../../hooks/useTierDefinitions';
import ChangePasswordModal from '../shared/ChangePasswordModal';
import DeleteAccountSheet from '../shared/DeleteAccountSheet';
import { AgGlass, AgSection, AgChip, AgBottomSheet, AgButton, AgTile, AgScreenSkeleton, type AgTone, type AgIconName } from './ui/kit';
import AgIcon from './ui/AgIcon';
import { maskAccountNumber } from '../../services/agentSecurity';
import { BANK_OPTIONS, bankName, loadDeviceAccounts, saveDeviceAccounts, accountKey } from '../../services/agentBankAccounts';
import { markAgentPinLocked } from '../../services/agentPin';
import '../../src/styles/agent-profile.css';
import { PATHY_OPEN_EVENT } from '../shared/PathyChat';
import { hapticsSupported, isAppleTouch, isHapticsOff, setHapticsOff, vibrate } from '../ui/haptics';

interface Props {
  agent: any;
  agentId: string;
  lang: Language;
  onLogout: () => void;
  onNavigate?: (tab: string) => void;
  stats?: AgentStats | null;
  agentTier?: string | null;
  /** Mode gelap app — menentukan varian pita hero, selaras Beranda. */
  darkMode?: boolean;
}

const inputCls =
  'w-full rounded-xl border border-ds-border bg-ds-card2 px-4 py-3 text-ds-ink text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 transition';

/** Baris daftar profil: satu bentuk untuk semua grup (ubin bernada + judul +
 *  keterangan + ekor). Mirip AgRow di kit, tetapi meneruskan `managedId` agar
 *  ikon dari Icon Manager admin tetap berlaku seperti sebelumnya. */
const ProfileRow: React.FC<{
  icon: AgIconName;
  tone?: AgTone;
  managedId?: string;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  trailing?: React.ReactNode;
  onClick?: () => void;
  danger?: boolean;
  ariaLabel?: string;
}> = ({ icon, tone, managedId, title, subtitle, trailing, onClick, danger, ariaLabel }) => {
  const body = (
    <>
      <AgTile icon={icon} size={40} tone={tone} managedId={managedId} />
      <span className="min-w-0 flex-1 text-left">
        <span className={`block truncate text-sm font-semibold ${danger ? 'ag-prof-danger' : ''}`} style={danger ? undefined : { color: 'var(--ag-ink)' }}>{title}</span>
        {subtitle && <span className="ag-caption mt-0.5 block truncate">{subtitle}</span>}
      </span>
      {trailing}
      {onClick && !trailing && !danger && <AgIcon name="chevron" size={16} strokeWidth={2} className="opacity-40" />}
    </>
  );
  return onClick
    ? <button type="button" onClick={onClick} aria-label={ariaLabel} className="ag-row ag-press w-full">{body}</button>
    : <div className="ag-row">{body}</div>;
};

/** Saklar kecil untuk baris profil. role=switch supaya pembaca layar
 *  menyebut status Aktif/Nonaktif; getarnya diatur sendiri (data-no-haptic)
 *  agar saat dimatikan tidak ikut bergetar sekali lagi. */
const HapticSwitch: React.FC<{ on: boolean; disabled?: boolean; label: string; onChange: (next: boolean) => void }> = ({ on, disabled, label, onChange }) => (
  <button
    type="button"
    role="switch"
    aria-checked={on}
    aria-label={label}
    disabled={disabled}
    data-no-haptic
    onClick={() => onChange(!on)}
    className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors duration-200 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-500/25 disabled:opacity-40 ${on ? 'bg-brand-600 dark:bg-brand-400' : 'bg-neutral-300 dark:bg-white/20'}`}
  >
    <span
      aria-hidden
      className={`inline-block h-5 w-5 rounded-full bg-white shadow-sm transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] ${on ? 'translate-x-6' : 'translate-x-1'}`}
    />
  </button>
);

const AgentProfile: React.FC<Props> = ({ agent, agentId, lang, onLogout, onNavigate, stats: statsProp, agentTier, darkMode = false }) => {
  const t = (en: string, id: string) => lang === Language.EN ? en : id;

  const [profile, setProfile] = useState<SpUser | null>(null);
  const [stats, setStats] = useState<AgentStats | null>(null);
  const [agreement, setAgreement] = useState<SpAgentAgreement | null>(null);
  const [agreementLoading, setAgreementLoading] = useState(true);
  const [activeQuotes, setActiveQuotes] = useState(0);
  const [agreementDownloading, setAgreementDownloading] = useState(false);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [copied, setCopied] = useState(false);
  const [avatarUploading, setAvatarUploading] = useState(false);
  const [ktpUploading, setKtpUploading] = useState(false);
  const [showChangePassword, setShowChangePassword] = useState(false);
  const [showDeleteAccount, setShowDeleteAccount] = useState(false);
  const [hapticsOn, setHapticsOn] = useState(() => !isHapticsOff());
  const canVibrate = hapticsSupported() || isAppleTouch();
  const avatarInputRef = useRef<HTMLInputElement>(null);
  const ktpInputRef = useRef<HTMLInputElement>(null);
  const { tiers } = useTierDefinitions();

  const [form, setForm] = useState({ name: '', phone: '', address: '' });

  interface BankAccount { bank_code: string; account_number: string; account_holder_name: string; }
  // v2.51.0: Profil dan Dompet memakai satu daftar rekening dan kode bank yang
  // sama dengan server (services/agentBankAccounts). Rekening utama = yang pertama.
  const [savedAccount, setSavedAccount] = useState<BankAccount | null>(() => loadDeviceAccounts()[0] ?? null);
  const [showBankForm, setShowBankForm] = useState(false);
  const [bankForm, setBankForm] = useState({ bank_code: '', account_number: '', account_holder_name: '' });

  const saveBankAccount = () => {
    if (!bankForm.bank_code || !bankForm.account_number || !bankForm.account_holder_name) return;
    const k = accountKey(bankForm);
    saveDeviceAccounts([bankForm, ...loadDeviceAccounts().filter(a => accountKey(a) !== k)]);
    setSavedAccount(loadDeviceAccounts()[0] ?? null);
    setShowBankForm(false);
    setBankForm({ bank_code: '', account_number: '', account_holder_name: '' });
  };

  const deleteBankAccount = () => {
    if (!savedAccount) return;
    const k = accountKey(savedAccount);
    saveDeviceAccounts(loadDeviceAccounts().filter(a => accountKey(a) !== k));
    setSavedAccount(loadDeviceAccounts()[0] ?? null);
  };

  useEffect(() => {
    if (!agentId) return;
    setAgreementLoading(true);
    Promise.all([getAgentProfile(agentId), getAgentStats(agentId), getMyAgreement()]).then(
      ([prof, st, signedAgreement]) => {
        setAgreement(signedAgreement);
        if (prof) {
          setProfile(prof);
          setForm({ name: prof.name, phone: prof.phone, address: prof.address ?? '' });
        }
        setStats(statsProp ?? st);
        setLoading(false);
        setAgreementLoading(false);
      },
    ).catch(() => {
      setLoading(false);
      setAgreementLoading(false);
    });
  }, [agentId, statsProp]);

  // Active quotes (open offers) for the Partner Card micro-stat — mirrors AgentHome.
  useEffect(() => {
    if (!agentId) return;
    getAgentOrders(agentId)
      .then(orders => setActiveQuotes(orders.filter(order =>
        ['SUBMITTED', 'UNDER_REVIEW', 'APPROVED'].includes(order.status)
      ).length))
      .catch(() => setActiveQuotes(0));
  }, [agentId]);

  const handleSave = async () => {
    if (!agentId) return;
    setSaving(true);
    const ok = await updateAgentProfile(agentId, form);
    if (ok) {
      setProfile(prev => prev ? { ...prev, ...form } : prev);
      setEditing(false);
    }
    setSaving(false);
  };

  const handleCancel = () => {
    if (profile) setForm({ name: profile.name, phone: profile.phone, address: profile.address ?? '' });
    setEditing(false);
  };

  const copyCode = () => {
    navigator.clipboard.writeText(profile?.agent_code ?? '').catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleAvatarChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    // v2.9.29 (security audit #18): tolak file terlalu besar atau MIME salah
    // SEBELUM mengalokasikan FileReader buffer + mengirim ke Supabase Storage.
    const check = validateUpload(file, UPLOAD_RULES.avatar);
    if (!check.ok) {
      alert(check.reason);
      e.target.value = '';
      return;
    }
    setAvatarUploading(true);
    const url = await new Promise<string>(res => {
      const reader = new FileReader();
      reader.onload = ev => {
        const img = new Image();
        img.onload = () => {
          const s = Math.min(1, 400 / Math.max(img.width, img.height));
          const c = document.createElement('canvas');
          c.width = Math.round(img.width * s);
          c.height = Math.round(img.height * s);
          c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
          res(c.toDataURL('image/jpeg', 0.82));
        };
        img.src = ev.target!.result as string;
      };
      reader.readAsDataURL(file);
    });
    const publicUrl = await uploadAgentAvatar(agentId, url);
    if (publicUrl) {
      setProfile(p => p ? { ...p, profile_photo_url: publicUrl } as any : p);
    }
    setAvatarUploading(false);
  };

  const handleKtpChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    // v2.9.29 (security audit #18): batas 5 MB (lihat UPLOAD_RULES.ktp).
    const check = validateUpload(file, UPLOAD_RULES.ktp);
    if (!check.ok) {
      alert(check.reason);
      e.target.value = '';
      return;
    }
    setKtpUploading(true);
    const url = await uploadAgentKtp(agentId, file);
    if (url) setProfile(p => p ? { ...p, ktp_document_url: url } as any : p);
    setKtpUploading(false);
  };

  if (loading) {
    return (
      <AgScreenSkeleton label={t('Loading profile…', 'Memuat profil…')} hero={236} rows={5} chips={false} />
    );
  }

  const initials = (profile?.name ?? agent?.name ?? 'A')
    .split(' ')
    .slice(0, 2)
    .map((w: string) => w[0])
    .join('')
    .toUpperCase();

  const tierCode = agentTier ?? (profile as any)?.tier ?? (profile as any)?.agent_tier ?? agent?.tier ?? agent?.agent_tier;
  const tierDef = getTierByCode(tiers, tierCode);

  const agentCode = profile?.agent_code ?? agent?.agent_code;
  const isVerified = !!profile?.verified;
  const photoUrl: string | undefined = (profile as any)?.profile_photo_url;
  const ktpDocUrl: string | undefined = (profile as any)?.ktp_document_url;
  const joinedAt = profile?.created_at
    ? new Date(profile.created_at).toLocaleDateString(lang === Language.EN ? 'en-GB' : 'id-ID', { day: 'numeric', month: 'short', year: 'numeric' })
    : null;
  const downlineCount: number = (profile as any)?.downline_count ?? 0;

  // Satu sumber angka (R7): kartu Kinerja di bawah adalah satu-satunya tempat
  // angka komisi/polis/klien tampil di layar ini. Uang memakai format ringkas
  // yang sama dengan Beranda (formatIDRCompact); nominal penuh di `title`.
  const monthlyTarget: number = (profile as any)?.monthly_target ?? agent?.monthly_target ?? 10000000;
  const monthCommission = stats?.totalCommissionMonth ?? 0;
  const targetPct = monthlyTarget > 0 ? Math.min((monthCommission / monthlyTarget) * 100, 100) : 0;
  const statCells: Array<{ label: string; value: string; title?: string }> = [
    { label: t('Policies', 'Polis'), value: stats ? String(stats.policiesCount) : '—' },
    { label: t('Clients', 'Klien'), value: stats ? String(stats.clientsCount) : '—' },
    { label: t('Open quotes', 'Penawaran aktif'), value: String(activeQuotes) },
    {
      label: t('Total commission', 'Total komisi'),
      value: stats ? formatIDRCompact(stats.totalCommissionAllTime, lang) : '—',
      title: stats ? formatIDR(stats.totalCommissionAllTime) : undefined,
    },
  ];

  const docs = [
    { label: t('ID number (KTP)', 'KTP'), done: !!profile?.ktp },
    { label: t('Profile photo', 'Foto Profil'), done: !!photoUrl },
    { label: t('Bank account', 'Rekening Bank'), done: !!savedAccount },
    { label: t('Admin verification', 'Verifikasi Admin'), done: isVerified },
  ];
  const docsDone = docs.filter(d => d.done).length + (ktpDocUrl ? 1 : 0);
  const docsTotal = docs.length + 1;

  const statusChip = (done: boolean) => (
    <AgChip tone={done ? 'green' : 'spark'} icon={done ? 'check' : 'history'}>
      {done ? t('Complete', 'Lengkap') : t('Missing', 'Belum')}
    </AgChip>
  );

  return (
    <div className="ag-profile min-h-screen pb-28">
      {showChangePassword && <ChangePasswordModal email={profile?.email ?? agent?.email ?? ""} lang={lang} onClose={() => setShowChangePassword(false)} />}
      {showDeleteAccount && (
        <DeleteAccountSheet
          role="AGENT"
          lang={lang}
          onClose={() => setShowDeleteAccount(false)}
          onDeleted={() => { setShowDeleteAccount(false); onLogout(); }}
        />
      )}

      {/* 1. Identitas — kartu kepala berpita hutan (sama dengan pita Beranda,
          docs/design/AGENT_VISUAL_REFRESH.md §2), membulat seperti kartu
          kepala layar lain (.ag-herocard). */}
      <section
        className="ag-profile-band ag-profile-hero ag-rise mx-4 mt-3 text-white"
        data-dark={darkMode ? 'true' : undefined}
        aria-label={t('Partner identity', 'Identitas mitra')}
      >
        <div className="relative z-10 flex items-center gap-4">
          <div className="relative shrink-0">
            <button
              type="button"
              onClick={() => avatarInputRef.current?.click()}
              aria-label={t('Change profile photo', 'Ganti foto profil')}
              className="ag-prof-avatar ag-press"
            >
              {photoUrl
                ? <img loading="lazy" src={photoUrl} alt="" className="w-full h-full object-cover" />
                : <span>{initials}</span>
              }
              {avatarUploading && (
                <div className="absolute inset-0 bg-black/50 flex items-center justify-center">
                  <div className="w-5 h-5 rounded-full border-2 border-white/20 border-t-white animate-spin motion-reduce:animate-none" />
                </div>
              )}
            </button>
            <span className="ag-prof-avatar__cam" aria-hidden="true"><Camera size={12} /></span>
            <input ref={avatarInputRef} type="file" accept="image/*" className="hidden" onChange={handleAvatarChange} />
          </div>

          <div className="min-w-0 flex-1">
            <h2 className="truncate text-[1.25rem] font-bold leading-tight tracking-[-0.02em] text-white">{profile?.name ?? agent?.name}</h2>
            <div className="mt-1.5 flex items-center gap-1.5">
              <span className="ag-prof-code">{agentCode ?? '—'}</span>
              <button
                type="button"
                onClick={copyCode}
                aria-label={t('Copy agent code', 'Salin kode agen')}
                className="ag-prof-copy ag-press"
              >
                {copied
                  ? <CheckCircle className="w-3.5 h-3.5 text-[#B9DD8A]" />
                  : <Copy className="w-3.5 h-3.5" />}
              </button>
            </div>
          </div>
        </div>

        <div className="relative z-10 mt-4 flex flex-wrap items-center gap-2">
          {isVerified ? (
            <span className="ag-prof-pill ag-prof-pill--leaf">
              <BadgeCheck className="w-3.5 h-3.5" />
              {t('Verified Partner', 'Mitra Terverifikasi')}
            </span>
          ) : (
            <span className="ag-prof-pill ag-prof-pill--sun">
              <Clock3 className="w-3.5 h-3.5" />
              {t('Pending verification', 'Menunggu verifikasi')}
            </span>
          )}
          {tierDef && !tierDef.is_default && (
            <span className="ag-prof-pill">
              <AgIcon name="medal" size={14} style={{ color: tierDef.color || undefined }} /> {tierDef.name}
            </span>
          )}
        </div>

        <dl className="ag-prof-meta relative z-10 mt-4">
          <div>
            <dt>{t('Joined', 'Bergabung')}</dt>
            <dd className="ag-num">{joinedAt ?? '—'}</dd>
          </div>
          <div>
            <dt>Downline</dt>
            <dd className="ag-num">{downlineCount}</dd>
          </div>
        </dl>
      </section>

      {/* 2. Kinerja — satu kartu angka (menggantikan strip stat, kartu mitra
          gelap, dan grid "Performa" yang menduplikasi angka yang sama). */}
      <AgSection
        title={t('Performance', 'Kinerja')}
        className="mx-4 mt-6"
        index={1}
        action={onNavigate ? { label: t('Wallet', 'Dompet'), onClick: () => onNavigate('commission') } : undefined}
      >
        <AgGlass className="p-4">
          <p className="ag-caption">{t('Commission this month', 'Komisi bulan ini')}</p>
          <p className="ag-display ag-num mt-1 text-[1.75rem]" style={{ color: 'var(--spc-text)' }} title={formatIDR(monthCommission)}>
            {stats ? formatIDRCompact(monthCommission, lang) : '—'}
          </p>
          <div className="mt-3">
            <div
              className="ag-prof-progress"
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(targetPct)}
              aria-label={t('Monthly target progress', 'Progres target bulanan')}
            >
              <span style={{ width: `${targetPct}%` }} />
            </div>
            <p className="ag-caption mt-1.5 flex justify-between gap-2">
              <span className="ag-num">{Math.round(targetPct)}% {t('of target', 'dari target')}</span>
              <span className="ag-num" title={formatIDR(monthlyTarget)}>{t('Target', 'Target')} {formatIDRCompact(monthlyTarget, lang)}</span>
            </p>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-2 sp-stagger-cards">
            {statCells.map(cell => (
              <div key={cell.label} className="ag-prof-stat">
                <p className="ag-caption truncate">{cell.label}</p>
                <p className="ag-num mt-0.5 truncate text-base font-bold" style={{ color: 'var(--spc-text)' }} title={cell.title}>{cell.value}</p>
              </div>
            ))}
          </div>
        </AgGlass>
      </AgSection>

      {/* 3. Yang perlu ditindak: dokumen, rekening penghasilan. */}
      <AgSection title={t('Documents & account', 'Status Dokumen')} className="mx-4 mt-6" index={2}>
        <AgGlass className="overflow-hidden">
          <div className="flex items-center justify-between gap-3 px-4 pt-3.5 pb-2">
            <p className="ag-caption">
              <span className="ag-num font-semibold" style={{ color: 'var(--ag-ink)' }}>{docsDone}/{docsTotal}</span> {t('complete', 'lengkap')}
            </p>
            {docsDone < docsTotal && (
              <span className="rounded-full bg-ds-amber-lt px-2.5 py-0.5 text-[11px] font-semibold text-ds-amber">
                {t('Needs action', 'Perlu dilengkapi')}
              </span>
            )}
          </div>

          {/* Foto KTP — wajib */}
          <ProfileRow
            icon="document"
            tone="clay"
            title={t('ID card photo', 'Foto KTP')}
            subtitle={ktpDocUrl ? t('Document uploaded', 'Dokumen sudah diunggah') : t('Not uploaded yet (required)', 'Belum diunggah (wajib)')}
            trailing={
              <div className="flex shrink-0 items-center gap-2">
                {ktpDocUrl && (
                  <SecureDocLink url={ktpDocUrl} className="ag-prof-link">{t('View', 'Lihat')}</SecureDocLink>
                )}
                <button
                  type="button"
                  onClick={() => ktpInputRef.current?.click()}
                  disabled={ktpUploading}
                  className={`ag-press rounded-xl px-3 py-1.5 text-xs font-semibold transition disabled:opacity-50 ${
                    ktpDocUrl
                      ? 'bg-ds-card2 border border-ds-border text-ds-ink2'
                      : 'bg-ds-red-lt text-ds-red border border-ds-red-lt'
                  }`}
                >
                  {ktpUploading ? '...' : ktpDocUrl ? t('Replace', 'Ganti') : 'Upload'}
                </button>
                <input ref={ktpInputRef} type="file" accept="image/*,application/pdf" className="hidden" onChange={handleKtpChange} />
              </div>
            }
          />
          <ProfileRow icon="profile" tone="jade" title={docs[0].label} subtitle={t('ID number on file', 'Nomor KTP tercatat')} trailing={statusChip(docs[0].done)} />
          <ProfileRow
            icon="camera"
            tone="leaf"
            title={docs[1].label}
            subtitle={docs[1].done ? t('Tap to change', 'Pilih untuk mengganti') : t('Tap to upload', 'Pilih untuk mengunggah')}
            trailing={statusChip(docs[1].done)}
            onClick={() => avatarInputRef.current?.click()}
          />
          {/* Rekening penghasilan */}
          {savedAccount ? (
            <ProfileRow
              icon="bank"
              tone="forest"
              title={<span className="ag-num">{bankName(savedAccount.bank_code)} · {maskAccountNumber(savedAccount.account_number)}</span>}
              subtitle={savedAccount.account_holder_name}
              trailing={
                <button type="button" onClick={deleteBankAccount} className="ag-press shrink-0 rounded-xl px-3 py-1.5 text-xs font-semibold ag-prof-danger">
                  {t('Remove', 'Hapus')}
                </button>
              }
            />
          ) : (
            <ProfileRow
              icon="bank"
              tone="forest"
              title={docs[2].label}
              subtitle={t('For commission payouts', 'Untuk pencairan komisi')}
              trailing={
                <button type="button" onClick={() => setShowBankForm(true)} className="ag-press shrink-0 rounded-xl px-3 py-1.5 text-xs font-semibold ag-prof-addbtn">
                  + {t('Add', 'Tambah')}
                </button>
              }
            />
          )}
          <ProfileRow icon="check" tone="forest" title={docs[3].label} subtitle={isVerified ? t('Account verified', 'Akun terverifikasi') : t('Under review by admin', 'Sedang ditinjau admin')} trailing={statusChip(docs[3].done)} />
        </AgGlass>
      </AgSection>

      {/* Bank Form Bottom Sheet */}
      <AgBottomSheet
        open={showBankForm}
        onClose={() => setShowBankForm(false)}
        title="Tambah Rekening Bank"
      >
        <div className="space-y-4">
          <div>
            <label className="text-2xs font-bold text-ds-ink3 block mb-1">Bank</label>
            <select value={bankForm.bank_code} onChange={e => setBankForm(p => ({ ...p, bank_code: e.target.value }))} className={inputCls}>
              <option value="">— Pilih Bank —</option>
              {BANK_OPTIONS.map(b => <option key={b.code} value={b.code}>{b.name}</option>)}
            </select>
          </div>
          <div>
            <label className="text-2xs font-bold text-ds-ink3 block mb-1">Nomor Rekening</label>
            <input type="text" inputMode="numeric" value={bankForm.account_number} onChange={e => setBankForm(p => ({ ...p, account_number: e.target.value.replace(/\D/g, '') }))} className={inputCls} placeholder="1234567890" />
          </div>
          <div>
            <label className="text-2xs font-bold text-ds-ink3 block mb-1">Nama Pemilik Rekening</label>
            <input type="text" value={bankForm.account_holder_name} onChange={e => setBankForm(p => ({ ...p, account_holder_name: e.target.value }))} className={inputCls} placeholder="Nama sesuai buku tabungan" />
          </div>
          <AgButton
            variant="primary"
            onClick={saveBankAccount}
            disabled={!bankForm.bank_code || bankForm.account_number.trim().length < 6 || !bankForm.account_holder_name.trim()}
            className="w-full"
          >
            Simpan Rekening
          </AgButton>
        </div>
      </AgBottomSheet>

      {/* 4. Bisnis: tier, pintasan, link rekrutmen, pendamping. */}
      {tierDef && (
        <AgSection title={t('Partner tier', 'Tier mitra')} className="mx-4 mt-6" index={3}>
          <AgGlass className="p-4">
            <section aria-label={t('Agent tier details', 'Detail tier agen')}>
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl" style={{ color: tierDef.color || 'var(--ag-ink3)', background: tierDef.color ? `${tierDef.color}18` : 'var(--spc-surface-2)' }}>
                  <AgIcon name="medal" size={22} />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="ag-caption">{t('Your partner tier', 'Tier mitra Anda')}</p>
                  <p className="truncate text-base font-bold" style={{ color: 'var(--ag-ink)' }}>{tierDef.name}</p>
                </div>
                <AgChip tone={tierDef.is_default ? 'mute' : 'green'}>
                  {tierDef.is_default ? t('Starting tier', 'Tier awal') : t('Active tier', 'Tier aktif')}
                </AgChip>
              </div>
              <div className="mt-4 grid grid-cols-3 gap-2">
                {[
                  { label: t('Coins', 'Koin'), value: tierDef.coin_bonus_rate },
                  { label: 'Override L1', value: tierDef.l1_override_rate },
                  { label: 'Override L2', value: tierDef.l2_override_rate },
                ].map(cell => (
                  <div key={cell.label} className="ag-prof-stat">
                    <p className="ag-caption truncate">{cell.label}</p>
                    <p className="ag-num mt-0.5 text-base font-bold" style={{ color: 'var(--spc-text)' }}>{Math.round((cell.value ?? 0) * 100)}%</p>
                  </div>
                ))}
              </div>
            </section>
          </AgGlass>
        </AgSection>
      )}

      {onNavigate && (
        <>
          <AgSection title={t('Business', 'Bisnis')} className="mx-4 mt-6" index={4}>
            <AgGlass className="overflow-hidden">
              {([
                { id: 'network', label: t('Agent network', 'Jaringan Agen'), icon: 'network', tone: 'leaf', managedId: 'network' },
                { id: 'leaderboard', label: t('Leaderboard', 'Papan Peringkat'), icon: 'rank', tone: 'sun', managedId: 'tier_promo' },
                { id: 'renewals', label: t('Policy renewals', 'Perpanjangan Polis'), icon: 'renewals', tone: 'sun', managedId: 'renewal' },
                { id: 'endorsements', label: t('Policy changes', 'Perubahan Polis'), icon: 'endorsements', tone: 'plum', managedId: 'endorsements' },
              ] as const).map(item => (
                <ProfileRow key={item.id} icon={item.icon} tone={item.tone} managedId={item.managedId} title={item.label} onClick={() => onNavigate(item.id)} />
              ))}
            </AgGlass>
          </AgSection>
          <AgSection title={t('Earnings', 'Penghasilan')} className="mx-4 mt-6" index={5}>
            <AgGlass className="overflow-hidden">
              {([
                { id: 'commission', label: t('Commission & history', 'Komisi & Riwayat'), icon: 'commission', tone: 'forest', managedId: 'commission' },
                { id: 'wallet', label: t('Wallet & withdrawals', 'Dompet & Penarikan'), icon: 'withdraw', tone: 'forest', managedId: 'withdraw' },
              ] as const).map(item => (
                <ProfileRow key={item.id} icon={item.icon} tone={item.tone} managedId={item.managedId} title={item.label} onClick={() => onNavigate(item.id)} />
              ))}
            </AgGlass>
          </AgSection>
        </>
      )}

      {/* Referral Link */}
      <AgSection title="Link Rekrutmen" className="mx-4 mt-6" index={6}>
        <AgGlass className="p-4 space-y-3">
          <div className="flex items-center gap-2 rounded-2xl py-1.5 pl-3.5 pr-1.5" style={{ background: 'var(--ag-surface2)', border: '1px solid var(--ag-hairline)' }}>
            <p className="text-xs font-mono flex-1 truncate" style={{ color: 'var(--ag-ink2)' }}>
              myinsurepath.com?ref={profile?.agent_code}
            </p>
            <button type="button"
              onClick={() => { navigator.clipboard.writeText(`https://myinsurepath.com?ref=${profile?.agent_code}`); }}
              className="ag-iconbtn ag-press shrink-0" aria-label="Salin link"
            >
              <AgIcon name="copy" size={16} />
            </button>
          </div>
          <p className="ag-caption">Bagikan link ini untuk merekrut agen baru di bawah kamu.</p>
        </AgGlass>
      </AgSection>

      {/* Marketing pendamping — read-only; penugasan hanya dari CMS. */}
      <div className="ag-prof-handler">
        <AgentHandlerCard />
      </div>

      {/* 5. Data pribadi */}
      <AgSection
        title={t('Personal Info', 'Informasi Pribadi')}
        className="mx-4 mt-6"
        index={7}
        action={!editing ? { label: t('Edit', 'Ubah'), onClick: () => setEditing(true) } : undefined}
      >
        <AgGlass className="overflow-hidden">
          {/* Name */}
          <div className="ag-prof-field">
            <span className="ag-prof-field__icon"><User className="w-4 h-4" /></span>
            <div className="flex-1 min-w-0">
              <p className="ag-caption mb-0.5">{t('Full Name', 'Nama Lengkap')}</p>
              {editing ? (
                <input
                  type="text"
                  value={form.name}
                  onChange={e => setForm(p => ({ ...p, name: e.target.value }))}
                  className={inputCls}
                />
              ) : (
                <p className="text-sm font-semibold text-ds-ink truncate">{profile?.name}</p>
              )}
            </div>
          </div>

          {/* Email — read-only */}
          <div className="ag-prof-field">
            <span className="ag-prof-field__icon"><Mail className="w-4 h-4" /></span>
            <div className="flex-1 min-w-0">
              <p className="ag-caption mb-0.5">{t('Email', 'Email')}</p>
              <p className="text-sm font-semibold text-ds-ink truncate">
                {profile?.email ?? agent?.email}
              </p>
            </div>
          </div>

          {/* Phone */}
          <div className="ag-prof-field">
            <span className="ag-prof-field__icon"><Phone className="w-4 h-4" /></span>
            <div className="flex-1 min-w-0">
              <p className="ag-caption mb-0.5">{t('Phone', 'Nomor HP')}</p>
              {editing ? (
                <input
                  type="tel"
                  value={form.phone}
                  onChange={e => setForm(p => ({ ...p, phone: e.target.value }))}
                  className={inputCls}
                />
              ) : (
                <p className="text-sm font-semibold text-ds-ink ag-num">
                  {profile?.phone || <span className="text-ds-ink3 font-normal">{t('Not set', 'Belum diisi')}</span>}
                </p>
              )}
            </div>
          </div>

          {/* Address */}
          <div className="ag-prof-field">
            <span className="ag-prof-field__icon"><MapPin className="w-4 h-4" /></span>
            <div className="flex-1 min-w-0">
              <p className="ag-caption mb-0.5">{t('Address', 'Alamat')}</p>
              {editing ? (
                <textarea
                  value={form.address}
                  onChange={e => setForm(p => ({ ...p, address: e.target.value }))}
                  className={`${inputCls} resize-none`}
                  rows={2}
                  placeholder={t('Your address…', 'Alamat Anda…')}
                />
              ) : (
                <p className="text-sm font-semibold text-ds-ink">
                  {profile?.address || <span className="text-ds-ink3 font-normal">{t('Not set', 'Belum diisi')}</span>}
                </p>
              )}
            </div>
          </div>

          {/* KTP — read-only (nomor dokumen: monospace diizinkan, R6) */}
          {profile?.ktp && (
            <div className="ag-prof-field">
              <span className="ag-prof-field__icon"><ShieldCheck className="w-4 h-4" /></span>
              <div className="flex-1 min-w-0">
                <p className="ag-caption mb-0.5">{t('ID Number (KTP)', 'Nomor KTP')}</p>
                <p className="text-sm font-semibold text-ds-ink font-mono tracking-widest">
                  {profile.ktp.replace(/(.{4})/g, '$1 ').trim()}
                </p>
              </div>
            </div>
          )}

          {editing && (
            <div className="flex gap-2 px-4 pb-4 pt-1">
              <AgButton variant="glass" onClick={handleCancel} className="flex-1">
                {t('Cancel', 'Batal')}
              </AgButton>
              <button
                type="button"
                onClick={handleSave}
                disabled={saving}
                className="ag-btn ag-btn--primary ag-press flex-1 disabled:opacity-50"
              >
                {saving
                  ? <Loader2 className="w-4 h-4 animate-spin" />
                  : <Save className="w-4 h-4" />}
                {t('Save', 'Simpan')}
              </button>
            </div>
          )}
        </AgGlass>
      </AgSection>

      {/* Partnership agreement — fetched from the signed agreement record for the authenticated agent. */}
      <section className="ag-rise mx-4 mt-6" style={{ ['--i' as string]: 8 }} aria-labelledby="agent-agreement-heading">
        <div className="mb-3 px-4">
          <h2 id="agent-agreement-heading" className="ag-title">{t('Partnership Agreement', 'Perjanjian Mitra')}</h2>
        </div>
        <AgGlass className="overflow-hidden">
          <div className="ag-row">
            <span className="ag-tile shrink-0" data-tone="jade" style={{ width: 40, height: 40, borderRadius: 16 }}>
              <FileCheck2 className="w-5 h-5" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold" style={{ color: 'var(--ag-ink)' }}>
                {agreement?.agreement_no || t('Partnership agreement', 'Perjanjian kemitraan')}
              </p>
              <p className="ag-caption mt-0.5 truncate">{t('Your signed agreement record', 'Catatan perjanjian yang telah disetujui')}</p>
            </div>
            {agreement && <AgChip tone="green" icon="check">{t('Recorded', 'Tercatat')}</AgChip>}
          </div>
          <div className="px-4 pb-4">
            {agreementLoading ? (
              <div className="flex items-center gap-2 text-sm text-ds-ink3"><Loader2 className="w-4 h-4 animate-spin" />{t('Loading agreement…', 'Memuat agreement…')}</div>
            ) : agreement ? (
              <>
                <div className="grid grid-cols-2 gap-2">
                  <div className="ag-prof-stat">
                    <p className="ag-caption">{t('Version', 'Versi')}</p>
                    <p className="mt-0.5 truncate text-sm font-semibold" style={{ color: 'var(--spc-text)' }}>{agreement.doc_version}</p>
                  </div>
                  <div className="ag-prof-stat">
                    <p className="ag-caption">{t('Accepted', 'Disetujui')}</p>
                    <p className="ag-num mt-0.5 truncate text-sm font-semibold" style={{ color: 'var(--spc-text)' }}>
                      {agreement.accepted_at ? new Date(agreement.accepted_at).toLocaleDateString(lang === Language.EN ? 'en-GB' : 'id-ID', { day: 'numeric', month: 'short', year: 'numeric' }) : '—'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={agreementDownloading}
                  onClick={async () => {
                    setAgreementDownloading(true);
                    try {
                      await generateAgreementPDF({
                        agreementNo: agreement.agreement_no,
                        docVersion: agreement.doc_version,
                        fullName: agreement.full_name,
                        ktpNumber: agreement.ktp_number,
                        acceptedAt: agreement.accepted_at,
                        agentEmail: profile?.email ?? agent?.email,
                        agentPhone: profile?.phone ?? agent?.phone,
                      });
                    } finally {
                      setAgreementDownloading(false);
                    }
                  }}
                  className="ag-btn ag-btn--glass ag-press mt-3 w-full disabled:opacity-50"
                >
                  {agreementDownloading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
                  {t('Download agreement PDF', 'Unduh PDF perjanjian')}
                </button>
              </>
            ) : (
              <div className="flex items-start gap-2 text-sm text-ds-ink3">
                <AlertCircle className="w-4 h-4 mt-0.5 shrink-0 text-ds-amber" />
                <span>{t('No signed agreement was found for this account. If you have already accepted it, refresh the app or contact support.', 'Agreement yang sudah ditandatangani belum ditemukan untuk akun ini. Jika sudah menyetujui, muat ulang aplikasi atau hubungi dukungan.')}</span>
              </div>
            )}
          </div>
        </AgGlass>
      </section>

      {/* 6. Keamanan & bantuan */}
      <AgSection title={t('Security & Help', 'Keamanan & Bantuan')} className="mx-4 mt-6" index={9}>
        <AgGlass className="overflow-hidden">
          <ProfileRow
            icon="lock"
            tone="jade"
            title={t('Change Password', 'Ubah Sandi')}
            subtitle={t('Update your sign-in password', 'Perbarui sandi masuk Anda')}
            onClick={() => setShowChangePassword(true)}
          />
          <ProfileRow
            icon="settings"
            tone="forest"
            title={t('Lock Portal (PIN)', 'Kunci Portal')}
            subtitle={t('Require your PIN to open again', 'Minta PIN saat dibuka lagi')}
            onClick={() => {
              if (agentId) markAgentPinLocked(agentId);
              window.location.reload();
            }}
          />
          <ProfileRow
            icon="phone"
            tone="leaf"
            title={t('Vibrate on tap', 'Getar saat menekan')}
            subtitle={canVibrate
              ? t('A light buzz on every menu and choice', 'Getar ringan di setiap menu dan pilihan')
              : t('This device does not support vibration', 'Perangkat ini tidak mendukung getar')}
            trailing={(
              <HapticSwitch
                on={canVibrate && hapticsOn}
                disabled={!canVibrate}
                label={t('Vibrate on tap', 'Getar saat menekan')}
                onChange={next => {
                  setHapticsOff(!next);
                  setHapticsOn(next);
                  if (next) vibrate('selection');
                }}
              />
            )}
          />
          <ProfileRow
            icon="help"
            tone="sun"
            title={t('Need help?', 'Butuh bantuan?')}
            subtitle={t('Ask the Pathy assistant', 'Tanya asisten Pathy')}
            onClick={() => window.dispatchEvent(new Event(PATHY_OPEN_EVENT))}
          />
        </AgGlass>
      </AgSection>

      {/* 7. Keluar — baris destruktif yang tenang */}
      <AgGlass className="mx-4 mt-4 overflow-hidden">
        <ProfileRow icon="logout" tone="clay" title={t('Sign Out', 'Keluar')} onClick={onLogout} danger />
        <ProfileRow
          icon="warning"
          tone="clay"
          title={t('Delete account', 'Hapus akun')}
          subtitle={t('Deactivate now, personal data removed within 30 days', 'Nonaktif sekarang, data pribadi dihapus dalam 30 hari')}
          onClick={() => setShowDeleteAccount(true)}
          danger
        />
      </AgGlass>
      <p className="ag-caption ag-num text-center mt-5 pb-2">
        SurePath · v{APP_VERSION}
      </p>
    </div>
  );
};

export default AgentProfile;

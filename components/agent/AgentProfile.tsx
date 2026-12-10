import React, { useState, useEffect, useRef } from 'react';
import { User, Mail, Phone, MapPin, ShieldCheck, BadgeCheck, Edit2, Save, X, LogOut, Copy, CheckCircle, Loader2, LockKeyhole, AlertCircle, Camera, Building2, FileCheck2, Download } from 'lucide-react';
import { Language } from '../../types';
import { APP_VERSION } from '../../src/version';
import {
  getAgentProfile, updateAgentProfile, getAgentStats, getAgentOrders,
  uploadAgentAvatar, uploadAgentKtp,
  type SpUser, type AgentStats,
} from '../../services/supabaseService';
import { formatIDR } from '../car-wizard/WizardUI';
import { SecureDocLink } from '../shared/SecureDoc';
import AgentHandlerCard from './AgentHandlerCard';
import AgentPartnerCard from './AgentPartnerCard';
import SuperAppBackdrop, { dayPartOf } from '../shared/superapp/SuperAppBackdrop';
import { getMyAgreement, type SpAgentAgreement } from '../../services/agreements';
import { validateUpload, UPLOAD_RULES } from '../../services/uploadGuard';
import { generateAgreementPDF } from '../../services/agreementPdf';
import { useTierDefinitions, getTierByCode } from '../../hooks/useTierDefinitions';
import ChangePasswordModal from '../shared/ChangePasswordModal';
import { moduleIcon } from '../shared/ModuleIcon';
import { AgGlass, AgSection, AgChip, AgBottomSheet, AgButton } from './ui/kit';
import AgIcon from './ui/AgIcon';
import { maskAccountNumber } from '../../services/agentSecurity';
import { markAgentPinLocked } from '../../services/agentPin';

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
  const avatarInputRef = useRef<HTMLInputElement>(null);
  const ktpInputRef = useRef<HTMLInputElement>(null);
  const { tiers } = useTierDefinitions();

  const [form, setForm] = useState({ name: '', phone: '', address: '' });

  interface BankAccount { bank_code: string; account_number: string; account_holder_name: string; }
  const BANK_STORAGE_KEY = 'SUREPATH_SAVED_BANK';
  // FIX v1.42.0: use sessionStorage instead of localStorage for bank PII.
  const BANK_STORAGE: Storage | null = typeof sessionStorage !== 'undefined' ? sessionStorage : null;
  const [savedAccount, setSavedAccount] = useState<BankAccount | null>(() => {
    try { return JSON.parse(BANK_STORAGE?.getItem(BANK_STORAGE_KEY) ?? 'null'); } catch { return null; }
  });
  const [showBankForm, setShowBankForm] = useState(false);
  const [bankForm, setBankForm] = useState({ bank_code: '', account_number: '', account_holder_name: '' });

  const INDONESIAN_BANKS = ['BCA', 'BRI', 'BNI', 'Mandiri', 'CIMB Niaga', 'BSI', 'Permata'];

  const saveBankAccount = () => {
    if (!bankForm.bank_code || !bankForm.account_number || !bankForm.account_holder_name) return;
    BANK_STORAGE?.setItem(BANK_STORAGE_KEY, JSON.stringify(bankForm));
    setSavedAccount(bankForm);
    setShowBankForm(false);
    setBankForm({ bank_code: '', account_number: '', account_holder_name: '' });
  };

  const deleteBankAccount = () => {
    BANK_STORAGE?.removeItem(BANK_STORAGE_KEY);
    setSavedAccount(null);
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
      <div className="flex flex-col items-center justify-center h-[60vh] gap-4">
        <Loader2 className="w-10 h-10 text-brand-500 animate-spin motion-reduce:animate-none" />
        <p className="text-ds-ink3 text-sm">{t('Loading profile…', 'Memuat profil…')}</p>
      </div>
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

  return (
    <div className="min-h-screen pb-28">
      {showChangePassword && <ChangePasswordModal email={profile?.email ?? agent?.email ?? ""} lang={lang} onClose={() => setShowChangePassword(false)} />}

      {/* Avatar + Name hero — pita ink netral (SurePath Clear) + adegan super app, selaras
          Beranda (SuperAppHeader). Adegan digambar sendiri (SVG inline), bukan
          foto; motifnya "jalan yang pasti" dan ikut berganti menurut jam. */}
      <div className="relative overflow-hidden px-5 pt-12 pb-7 text-center text-white"
        style={{ background: darkMode
          ? 'var(--spc-ink-950)'
          : 'var(--spc-ink-900)' }}>
        <SuperAppBackdrop part={dayPartOf(new Date().getHours())} />
        <div className="relative z-10">
        <div className="relative w-20 h-20 mx-auto mb-3">
          <button
            onClick={() => avatarInputRef.current?.click()}
            className="w-20 h-20 rounded-full flex items-center justify-center text-white font-bold text-2xl mx-auto overflow-hidden relative ring-4 ring-white/15"
            style={{ background: 'rgba(255, 255, 255, 0.14)' }}
          >
            {(profile as any)?.profile_photo_url
              ? <img loading="lazy" src={(profile as any).profile_photo_url} alt="Avatar" className="w-full h-full object-cover" />
              : <span>{initials}</span>
            }
            {avatarUploading && (
              <div className="absolute inset-0 bg-black/50 flex items-center justify-center">
                <div className="w-5 h-5 rounded-full border-2 border-white/20 border-t-white animate-spin motion-reduce:animate-none" />
              </div>
            )}
            <div className="absolute bottom-0.5 right-0.5 w-6 h-6 rounded-full bg-white flex items-center justify-center shadow">
              <Camera size={11} className="text-slate-900" />
            </div>
          </button>
          <input ref={avatarInputRef} type="file" accept="image/*" className="hidden" onChange={handleAvatarChange} />
        </div>

        <h2 className="text-lg font-black text-white">{profile?.name ?? agent?.name}</h2>

        <div className="flex items-center justify-center gap-2 mt-1.5">
          <span className="inline-flex px-3 py-1 rounded-full bg-white/10 border border-white/15 text-white/85 text-xs font-bold tracking-wider font-mono">
            {profile?.agent_code ?? agent?.agent_code}
          </span>
          <button onClick={copyCode} className="text-white/60 hover:text-white transition">
            {copied
              ? <CheckCircle className="w-3.5 h-3.5 text-brand-300" />
              : <Copy className="w-3.5 h-3.5" />}
          </button>
        </div>

        <div className="flex items-center justify-center gap-2 mt-2.5 flex-wrap">
          {profile?.verified && (
            <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-white/10 border border-white/15 text-sky-300 text-xs font-bold">
              <BadgeCheck className="w-3.5 h-3.5" />
              {t('Verified Partner', 'Mitra Terverifikasi')}
            </span>
          )}
          {tierDef && !tierDef.is_default && (
            <span
              className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-black border border-white/15 bg-white/10"
              style={{ color: tierDef.color }}
            >
              {tierDef.emoji} {tierDef.name}
            </span>
          )}
        </div>
        </div>
      </div>

      {/* Stats strip */}
      {stats && (
        <div className="flex" style={{ background: 'var(--ag-surface)', borderBottom: '1px solid var(--ag-hairline)' }}>
          {[
            { value: stats.policiesCount.toString(), label: t('Policies', 'Polis') },
            { value: formatIDR(stats.totalCommissionAllTime), label: t('Total Komisi', 'Total Komisi') },
            { value: stats.clientsCount.toString(), label: t('Clients', 'Klien') },
          ].map((item, i) => (
            <div key={i} className="flex-1 text-center px-2 py-4" style={{ borderRight: i < 2 ? '1px solid var(--ag-hairline)' : undefined }}>
              <p className="text-sm font-bold" style={{ color: 'var(--ag-ink)', fontVariantNumeric: 'tabular-nums' }}>{item.value}</p>
              <p className="ag-caption mt-0.5 uppercase tracking-widest">{item.label}</p>
            </div>
          ))}
        </div>
      )}

      {/* SurePath Partner Card — tier-driven bank card (moved off Beranda v2.7.10) */}
      {stats && (
        <div className="mx-5 mt-4">
          <AgentPartnerCard
            stats={stats}
            activeQuotesCount={activeQuotes}
            monthlyTarget={(profile as any)?.monthly_target ?? agent?.monthly_target ?? 10000000}
            lang={lang}
            tier={tierDef}
            onNavigate={onNavigate}
          />
        </div>
      )}

      {tierDef && (
        <section className="mx-5 mt-4 ag-glass rounded-2xl p-4" aria-label={t('Agent tier details', 'Detail tier agen')}>
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-xl" style={{ color: tierDef.color || '#64748b', background: `${tierDef.color || '#64748b'}18` }}>
              {tierDef.emoji || '✦'}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[10px] font-bold uppercase tracking-widest text-ds-ink3">{t('Your partner tier', 'Tier mitra Anda')}</p>
              <p className="text-base font-black text-ds-ink">{tierDef.name}</p>
            </div>
            <span className="rounded-full px-2.5 py-1 text-[10px] font-bold" style={{ color: tierDef.color || '#64748b', background: `${tierDef.color || '#64748b'}18` }}>
              {tierDef.is_default ? t('Starting tier', 'Tier awal') : t('Active tier', 'Tier aktif')}
            </span>
          </div>
          <div className="mt-3 grid grid-cols-3 gap-2">
            <div className="rounded-xl bg-ds-card2 p-2.5">
              <p className="text-[9px] font-bold uppercase tracking-wide text-ds-ink3">{t('Coin bonus', 'Bonus koin')}</p>
              <p className="mt-1 text-sm font-black text-ds-ink">{Math.round((tierDef.coin_bonus_rate ?? 0) * 100)}%</p>
            </div>
            <div className="rounded-xl bg-ds-card2 p-2.5">
              <p className="text-[9px] font-bold uppercase tracking-wide text-ds-ink3">L1</p>
              <p className="mt-1 text-sm font-black text-ds-ink">{Math.round((tierDef.l1_override_rate ?? 0) * 100)}%</p>
            </div>
            <div className="rounded-xl bg-ds-card2 p-2.5">
              <p className="text-[9px] font-bold uppercase tracking-wide text-ds-ink3">L2</p>
              <p className="mt-1 text-sm font-black text-ds-ink">{Math.round((tierDef.l2_override_rate ?? 0) * 100)}%</p>
            </div>
          </div>
        </section>
      )}

      {/* Marketing pendamping — read-only; penugasan hanya dari CMS. */}
      <AgentHandlerCard />

      {/* Referral Link */}
      <AgSection title="Link Rekrutmen" className="mx-5 mt-4" index={2}>
        <AgGlass className="p-4 space-y-3">
          <div className="flex items-center gap-2 rounded-xl p-3" style={{ background: 'var(--ag-surface2)', border: '1px solid var(--ag-hairline)' }}>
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

      {/* Partnership agreement — fetched from the signed agreement record for the authenticated agent. */}
      <section className="mx-5 mt-4 ag-glass rounded-2xl overflow-hidden" aria-labelledby="agent-agreement-heading">
        <div className="px-5 py-4 flex items-center gap-3 border-b border-ds-border">
          <div className="w-10 h-10 rounded-xl bg-slate-100 text-slate-900 dark:bg-white/10 dark:text-white flex items-center justify-center">
            <FileCheck2 className="w-5 h-5" />
          </div>
          <div className="flex-1 min-w-0">
            <h3 id="agent-agreement-heading" className="text-sm font-black text-ds-ink">{t('Partnership Agreement', 'Perjanjian Mitra')}</h3>
            <p className="text-xs text-ds-ink3 mt-0.5">{t('Your signed agreement record', 'Catatan perjanjian yang telah disetujui')}</p>
          </div>
          {agreement && <span className="text-[10px] font-black px-2.5 py-1 rounded-full bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300">{t('RECORDED', 'TERCATAT')}</span>}
        </div>
        <div className="p-5">
          {agreementLoading ? (
            <div className="flex items-center gap-2 text-sm text-ds-ink3"><Loader2 className="w-4 h-4 animate-spin" />{t('Loading agreement…', 'Memuat agreement…')}</div>
          ) : agreement ? (
            <>
              <p className="text-[10px] font-bold uppercase tracking-widest text-ds-ink3 mb-1">{t('Agreement number', 'Nomor agreement')}</p>
              <p className="font-mono text-base font-black text-ds-ink break-all">{agreement.agreement_no}</p>
              <div className="flex flex-wrap gap-x-5 gap-y-1 mt-3 text-xs text-ds-ink3">
                <span>{t('Version', 'Versi')}: {agreement.doc_version}</span>
                <span>{t('Accepted', 'Disetujui')}: {agreement.accepted_at ? new Date(agreement.accepted_at).toLocaleDateString(lang === Language.EN ? 'en-GB' : 'id-ID', { day: 'numeric', month: 'short', year: 'numeric' }) : '—'}</span>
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
                className="mt-4 w-full flex items-center justify-center gap-2 rounded-xl border border-ds-border bg-ds-card2 px-4 py-3 text-sm font-bold text-ds-ink disabled:opacity-50"
              >
                {agreementDownloading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
                {t('Download agreement PDF', 'Unduh PDF agreement')}
              </button>
            </>
          ) : (
            <div className="flex items-start gap-2 text-sm text-ds-ink3">
              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0 text-ds-amber" />
              <span>{t('No signed agreement was found for this account. If you have already accepted it, refresh the app or contact support.', 'Agreement yang sudah ditandatangani belum ditemukan untuk akun ini. Jika sudah menyetujui, muat ulang aplikasi atau hubungi dukungan.')}</span>
            </div>
          )}
        </div>
      </section>

      {/* Document Status */}
      <AgSection title="Status Dokumen" className="mx-5 mt-4" index={3}>
        <AgGlass className="overflow-hidden">
          {[
            { label: 'KTP', done: !!profile?.ktp },
            { label: 'Foto Profil', done: !!(profile as any)?.profile_photo_url },
            { label: 'Rekening Bank', done: false },
            { label: 'Verifikasi Admin', done: !!profile?.verified },
          ].map((doc, i, arr) => (
            <div key={doc.label} className="flex items-center justify-between px-5 py-3" style={i < arr.length - 1 ? { borderBottom: '1px solid var(--ag-hairline)' } : {}}>
              <span className="text-sm font-medium" style={{ color: 'var(--ag-ink)' }}>{doc.label}</span>
              <AgChip tone={doc.done ? 'green' : 'spark'} icon={doc.done ? 'check' : 'history'}>
                {doc.done ? 'Lengkap' : 'Belum'}
              </AgChip>
            </div>
          ))}
        </AgGlass>
      </AgSection>

      {/* Secondary navigation grouped by purpose */}
      {onNavigate && (
        <>
          <AgSection title={t('Bisnis', 'Bisnis')} className="mx-5 mt-5" index={4}>
            <AgGlass className="overflow-hidden">
              {[
                { id: 'network', label: t('Jaringan Agen', 'Jaringan Agen'), icon: moduleIcon('network','network') },
                { id: 'leaderboard', label: t('Papan Peringkat', 'Papan Peringkat'), icon: moduleIcon('tier_promo','trophy') },
                { id: 'renewals', label: t('Perpanjangan Polis', 'Perpanjangan Polis'), icon: moduleIcon('renewal','renewal') },
                { id: 'endorsements', label: t('Perubahan Polis', 'Perubahan Polis'), icon: moduleIcon('endorsements') },
              ].map((item, i, arr) => (
                <button key={item.id} type="button" onClick={() => onNavigate(item.id)}
                  className="ag-row ag-press w-full"
                  style={i < arr.length - 1 ? { borderBottom: '1px solid var(--ag-hairline)' } : {}}>
                  <span className="ag-tile h-10 w-10 shrink-0"><item.icon size={22} /></span>
                  <span className="flex-1 text-left text-sm font-medium" style={{ color: 'var(--ag-ink)' }}>{item.label}</span>
                  <AgIcon name="chevron" size={16} strokeWidth={2} className="opacity-40" />
                </button>
              ))}
            </AgGlass>
          </AgSection>
          <AgSection title={t('Penghasilan', 'Penghasilan')} className="mx-5 mt-4" index={5}>
            <AgGlass className="overflow-hidden">
              {[
                { id: 'commission', label: t('Komisi & Riwayat', 'Komisi & Riwayat'), icon: moduleIcon('commission') },
                { id: 'wallet', label: t('Dompet & Penarikan', 'Dompet & Penarikan'), icon: moduleIcon('withdraw','wallet') },
              ].map((item, i, arr) => (
                <button key={item.id} type="button" onClick={() => onNavigate(item.id)}
                  className="ag-row ag-press w-full"
                  style={i < arr.length - 1 ? { borderBottom: '1px solid var(--ag-hairline)' } : {}}>
                  <span className="ag-tile h-10 w-10 shrink-0"><item.icon size={22} /></span>
                  <span className="flex-1 text-left text-sm font-medium" style={{ color: 'var(--ag-ink)' }}>{item.label}</span>
                  <AgIcon name="chevron" size={16} strokeWidth={2} className="opacity-40" />
                </button>
              ))}
            </AgGlass>
          </AgSection>
        </>
      )}

      {/* Profile Info */}
      <div className="mx-5 mt-4 ag-glass rounded-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3 border-b border-ds-border">
          <span className="text-[10px] font-bold uppercase tracking-widest text-ds-ink3">
            {t('Personal Info', 'Informasi Pribadi')}
          </span>
          {!editing ? (
            <button
              onClick={() => setEditing(true)}
              className="flex items-center gap-1.5 text-xs font-bold text-brand-700 hover:text-brand-800 dark:text-brand-300 dark:hover:text-brand-200 transition"
            >
              <Edit2 className="w-3.5 h-3.5" />
              {t('Edit', 'Ubah')}
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <button
                onClick={handleCancel}
                className="p-1.5 rounded-xl bg-ds-card2 border border-ds-border text-ds-ink2 hover:text-ds-ink transition"
              >
                <X className="w-4 h-4" />
              </button>
              <button
                onClick={handleSave}
                disabled={saving}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-brand-700 text-white hover:bg-brand-800 dark:bg-brand-400 dark:text-slate-950 text-xs font-bold disabled:opacity-50 transition active:scale-95"
              >
                {saving
                  ? <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  : <Save className="w-3.5 h-3.5" />}
                {t('Save', 'Simpan')}
              </button>
            </div>
          )}
        </div>

        <div className="divide-y divide-ds-border">
          {/* Name */}
          <div className="flex items-start gap-3 px-5 py-4">
            <User className="w-4 h-4 text-ds-ink3 mt-0.5 flex-shrink-0" />
            <div className="flex-1 min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-widest text-ds-ink3 mb-1">
                {t('Full Name', 'Nama Lengkap')}
              </p>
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
          <div className="flex items-start gap-3 px-5 py-4">
            <Mail className="w-4 h-4 text-ds-ink3 mt-0.5 flex-shrink-0" />
            <div className="flex-1 min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-widest text-ds-ink3 mb-1">
                {t('Email', 'Email')}
              </p>
              <p className="text-sm font-semibold text-ds-ink truncate">
                {profile?.email ?? agent?.email}
              </p>
            </div>
          </div>

          {/* Phone */}
          <div className="flex items-start gap-3 px-5 py-4">
            <Phone className="w-4 h-4 text-ds-ink3 mt-0.5 flex-shrink-0" />
            <div className="flex-1 min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-widest text-ds-ink3 mb-1">
                {t('Phone', 'Nomor HP')}
              </p>
              {editing ? (
                <input
                  type="tel"
                  value={form.phone}
                  onChange={e => setForm(p => ({ ...p, phone: e.target.value }))}
                  className={inputCls}
                />
              ) : (
                <p className="text-sm font-semibold text-ds-ink">{profile?.phone}</p>
              )}
            </div>
          </div>

          {/* Address */}
          <div className="flex items-start gap-3 px-5 py-4">
            <MapPin className="w-4 h-4 text-ds-ink3 mt-0.5 flex-shrink-0" />
            <div className="flex-1 min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-widest text-ds-ink3 mb-1">
                {t('Address', 'Alamat')}
              </p>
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
                  {profile?.address || <span className="text-ds-ink3 font-normal italic">{t('Not set', 'Belum diisi')}</span>}
                </p>
              )}
            </div>
          </div>

          {/* KTP — read-only */}
          {profile?.ktp && (
            <div className="flex items-start gap-3 px-5 py-4">
              <ShieldCheck className="w-4 h-4 text-ds-ink3 mt-0.5 flex-shrink-0" />
              <div className="flex-1 min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-widest text-ds-ink3 mb-1">
                  {t('ID Number (KTP)', 'Nomor KTP')}
                </p>
                <p className="text-sm font-semibold text-ds-ink font-mono tracking-widest">
                  {profile.ktp.replace(/(.{4})/g, '$1 ').trim()}
                </p>
              </div>
            </div>
          )}

          {/* KTP Document Upload */}
          <div className="flex items-center justify-between px-5 py-3">
            <div>
              <p className="text-xs font-black text-ds-ink">Foto KTP</p>
              <p className="text-[10px] text-ds-ink3 font-bold">
                {(profile as any)?.ktp_document_url ? '✓ Dokumen terupload' : '⚠ Belum diupload — Wajib'}
              </p>
            </div>
            <div className="flex items-center gap-2">
              {(profile as any)?.ktp_document_url && (
                <SecureDocLink url={(profile as any).ktp_document_url}
                   className="text-[10px] font-black text-ds-blue underline">Lihat</SecureDocLink>
              )}
              <button
                onClick={() => ktpInputRef.current?.click()}
                disabled={ktpUploading}
                className={`px-3 py-1.5 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all ${
                  (profile as any)?.ktp_document_url
                    ? 'bg-ds-card2 border border-ds-border text-ds-ink3'
                    : 'bg-ds-red-lt text-ds-red border border-ds-red-lt'
                }`}
              >
                {ktpUploading ? '...' : (profile as any)?.ktp_document_url ? 'Ganti' : 'Upload'}
              </button>
              <input ref={ktpInputRef} type="file" accept="image/*,application/pdf" className="hidden" onChange={handleKtpChange} />
            </div>
          </div>
        </div>
      </div>

      {/* Info Grid */}
      <div className="mx-5 mt-4 grid grid-cols-2 gap-3 sp-stagger-cards">
        <div className="ag-glass rounded-2xl p-4">
          <p className="text-[9px] font-bold uppercase tracking-widest text-ds-ink3 mb-1">Bergabung</p>
          <p className="text-sm font-black text-ds-ink">
            {profile?.created_at ? new Date(profile.created_at).toLocaleDateString('id-ID', {day:'numeric',month:'short',year:'numeric'}) : '—'}
          </p>
        </div>
        <div className="ag-glass rounded-2xl p-4">
          <p className="text-[9px] font-bold uppercase tracking-widest text-ds-ink3 mb-1">Status</p>
          <span className={`text-xs font-black px-2.5 py-1 rounded-full ${(profile as any)?.verified ? 'bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300' : 'bg-ds-amber-lt text-ds-amber'}`}>
            {(profile as any)?.verified ? 'Terverifikasi' : 'Pending'}
          </span>
        </div>
        <div className="ag-glass rounded-2xl p-4">
          <p className="text-[9px] font-bold uppercase tracking-widest text-ds-ink3 mb-1">Kode Referral</p>
          <button
            type="button"
            onClick={() => { navigator.clipboard?.writeText(agent?.agent_code ?? profile?.agent_code ?? '').catch(() => {}); setCopied(true); setTimeout(() => setCopied(false), 2000); }}
            className="ag-press text-xs font-black text-brand-700 dark:text-brand-300 flex items-center gap-1"
          >
            {agent?.agent_code ?? profile?.agent_code ?? '—'} {copied ? '✓' : <Copy size={10} />}
          </button>
        </div>
        <div className="ag-glass rounded-2xl p-4">
          <p className="text-[9px] font-bold uppercase tracking-widest text-ds-ink3 mb-1">Downline</p>
          <p className="text-sm font-black text-ds-ink">{(profile as any)?.downline_count ?? 0}</p>
        </div>
      </div>

      {/* Performance Summary */}
      <div className="mx-5 mt-4">
        <p className="text-[10px] font-bold uppercase tracking-widest text-ds-ink3 mb-3">Performa</p>
        <div className="grid grid-cols-2 gap-3 sp-stagger-cards">
          <div className="ag-glass rounded-2xl p-4 text-center">
            <p className="text-[9px] font-bold uppercase tracking-widest text-ds-ink3 mb-1">Komisi Bulan Ini</p>
            <p className="text-base font-black text-ds-ink">
              {stats ? `Rp ${(stats.totalCommissionMonth/1000000).toFixed(1)}jt` : '—'}
            </p>
          </div>
          <div className="ag-glass rounded-2xl p-4 text-center">
            <p className="text-[9px] font-bold uppercase tracking-widest text-ds-ink3 mb-1">Total Klien</p>
            <p className="text-base font-black text-ds-ink">{stats?.clientsCount ?? '—'}</p>
          </div>
          <div className="ag-glass rounded-2xl p-4 text-center">
            <p className="text-[9px] font-bold uppercase tracking-widest text-ds-ink3 mb-1">Polis Aktif</p>
            <p className="text-base font-black text-ds-ink">{stats?.policiesCount ?? '—'}</p>
          </div>
          <div className="ag-glass rounded-2xl p-4 text-center">
            <p className="text-[9px] font-bold uppercase tracking-widest text-ds-ink3 mb-1">Total Komisi</p>
            <p className="text-base font-black text-ds-blue">
              {stats ? `Rp ${(stats.totalCommissionAllTime/1000000).toFixed(1)}jt` : '—'}
            </p>
          </div>
        </div>
      </div>

      {/* Earnings account details */}
      <div className="mx-5 mt-5">
        <p className="text-[10px] font-black uppercase tracking-widest text-ds-ink3 mb-3">{t('Earnings account', 'Rekening Penghasilan')}</p>
        {savedAccount ? (
          <div className="ag-glass rounded-2xl p-4 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <Building2 className="w-5 h-5 text-ds-blue" />
              <div>
                <p className="text-xs font-black text-ds-ink ag-num">{savedAccount.bank_code} — {maskAccountNumber(savedAccount.account_number)}</p>
                <p className="text-[10px] text-ds-ink3 font-bold">{savedAccount.account_holder_name}</p>
              </div>
            </div>
            <button type="button" onClick={deleteBankAccount} className="ag-press text-ds-red text-[10px] font-black">Hapus</button>
          </div>
        ) : (
          <button type="button" onClick={() => setShowBankForm(true)}
            className="ag-press w-full py-3 rounded-2xl border border-dashed border-ds-border bg-ds-card text-[10px] font-black uppercase tracking-widest text-ds-ink3 hover:border-brand-500 hover:text-brand-700 dark:hover:text-brand-300 transition-all">
            + Tambah Rekening Bank
          </button>
        )}
      </div>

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
              {INDONESIAN_BANKS.map(b => <option key={b} value={b}>{b}</option>)}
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

      {/* Help and settings */}
      <div className="mx-5 mt-5">
        <p className="text-[10px] font-black uppercase tracking-widest text-ds-ink3 mb-2">{t('Help & Settings', 'Bantuan & Pengaturan')}</p>
        <div className="ag-glass rounded-2xl p-4 flex items-start gap-3">
          <div className="w-9 h-9 rounded-xl bg-slate-100 text-slate-900 dark:bg-white/10 dark:text-white flex items-center justify-center shrink-0"><ShieldCheck size={17} /></div>
          <div>
            <p className="text-sm font-semibold text-ds-ink">{t('Need help?', 'Butuh bantuan?')}</p>
            <p className="text-xs leading-relaxed text-ds-ink3 mt-1">{t('Open the Pathy assistant from the floating assistant button for help with your account and workflow.', 'Buka asisten Pathy melalui tombol asisten mengambang untuk bantuan akun dan alur kerja.')}</p>
          </div>
        </div>
      </div>

      <div className="mx-5 mt-4 grid grid-cols-2 gap-2.5">
        <button
          type="button"
          onClick={() => setShowChangePassword(true)}
          className="ag-press h-12 rounded-xl border border-ds-border bg-ds-card text-ds-ink font-semibold text-xs flex items-center justify-center gap-1.5 px-3"
        >
          <LockKeyhole className="w-4 h-4 shrink-0" />
          <span className="truncate">{t('Change Password', 'Ubah Sandi')}</span>
        </button>
        <button
          type="button"
          onClick={() => {
            if (agentId) markAgentPinLocked(agentId);
            window.location.reload();
          }}
          className="ag-press h-12 rounded-xl border border-brand-200 bg-brand-50 text-brand-700 dark:border-brand-500/30 dark:bg-brand-500/15 dark:text-brand-300 font-semibold text-xs flex items-center justify-center gap-1.5 px-3"
        >
          <ShieldCheck className="w-4 h-4 shrink-0" />
          <span className="truncate">{t('Lock Portal (PIN)', 'Kunci Portal')}</span>
        </button>
      </div>

      {/* Logout */}
      <button
        type="button"
        onClick={onLogout}
        className="ag-press mx-5 mt-3 w-[calc(100%-2.5rem)] h-12 rounded-xl border border-ds-red-lt bg-ds-red-lt text-ds-red font-semibold text-sm active:bg-ds-red active:text-white transition-all flex items-center justify-center gap-2"
      >
        <LogOut className="w-4 h-4" />
        {t('Sign Out', 'Keluar')}
      </button>
      <p className="text-center text-[10px] font-bold uppercase tracking-[0.25em] text-ds-ink3 mt-4 pb-2">
        SurePath · v{APP_VERSION}
      </p>
    </div>
  );
};

export default AgentProfile;

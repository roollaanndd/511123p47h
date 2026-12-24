// InsurerProfile.tsx — Profil tab. Insurer self-service branding/brief info + logo sync + PIC + PWA + logout.

import React, { useState, useEffect, useRef } from 'react';
import {
  LogOut, Moon, Sun, Download, Shield, Smartphone, Info, ChevronRight,
  AlertTriangle, Mail, Phone, User, Upload, Save, CheckCircle2, Plus, X, Loader2, Sparkles,
} from 'lucide-react';
import { Language } from '../../types';
import { SectionLabel } from '../shared/cards';
import { SkeletonCard, useToast, useConfirmDialog } from '../ui';
import { useT } from '../../src/i18n';
import { APP_VERSION } from '../../src/version';
import {
  getInsurerDashboard,
  insurerLogout,
  updateInsurerProfile,
  uploadInsurerProfileLogo,
  type InsurerProfile as InsurerProfileData,
} from '../../services/insurerService';
import ModuleIcon from '../shared/ModuleIcon';
import { triggerAdminRipple } from '../admin/dashboard/ui';
import InsurerFaqSection from './InsurerFaqSection';

interface Props {
  authToken: string;
  lang: Language;
  onLogout: () => void;
  insurerName: string;
  darkMode: boolean;
  onToggleDark: () => void;
}

function usePwaInstall() {
  const [installEvent, setInstallEvent] = useState<any>(null);
  const [isStandalone, setIsStandalone] = useState(() =>
    typeof window !== 'undefined' &&
    (window.matchMedia('(display-mode: standalone)').matches || (window.navigator as any).standalone === true)
  );
  useEffect(() => {
    const handler = (e: any) => { e.preventDefault(); setInstallEvent(e); };
    const onInstalled = () => { setInstallEvent(null); setIsStandalone(true); };
    window.addEventListener('beforeinstallprompt', handler);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', handler);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);
  const promptInstall = async () => {
    if (!installEvent) return { ok: false, reason: 'not-available' };
    installEvent.prompt();
    const choice = await installEvent.userChoice;
    setInstallEvent(null);
    return { ok: choice?.outcome === 'accepted', reason: choice?.outcome };
  };
  return { canInstall: !!installEvent, isStandalone, promptInstall };
}

const fieldCls =
  'w-full rounded-xl border border-neutral-200 dark:border-white/15 bg-white dark:bg-ds-card2 px-3.5 py-2.5 text-sm text-neutral-900 dark:text-white placeholder:text-neutral-400 outline-none focus-visible:ring-2 focus-visible:ring-brand-600/30 focus:border-brand-600 transition-colors';

const InsurerProfile: React.FC<Props> = ({ authToken, lang, onLogout, insurerName, darkMode, onToggleDark }) => {
  const t = useT(lang);
  const toast = useToast();
  const confirm = useConfirmDialog();
  const { canInstall, isStandalone, promptInstall } = usePwaInstall();
  const [profile, setProfile] = useState<InsurerProfileData | null>(null);
  const [tokenExpiry, setTokenExpiry] = useState<string | null>(null);
  const [loadingProfile, setLoadingProfile] = useState(true);

  // Editable public profile + logo sync state
  const [description, setDescription] = useState('');
  const [bullets, setBullets] = useState<string[]>(['']);
  const [picName, setPicName] = useState('');
  const [picEmail, setPicEmail] = useState('');
  const [picPhone, setPicPhone] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const logoInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    let active = true;
    setLoadingProfile(true);
    getInsurerDashboard(authToken)
      .then(d => {
        if (!active) return;
        setProfile(d.insurer);
        setTokenExpiry(d.token_expires_at ?? null);
        setDescription(d.insurer.description ?? '');
        const incomingBullets = Array.isArray(d.insurer.highlight_bullets) ? d.insurer.highlight_bullets.filter(Boolean) : [];
        setBullets(incomingBullets.length > 0 ? incomingBullets : ['']);
        setPicName(d.insurer.pic_name ?? '');
        setPicEmail(d.insurer.pic_email ?? '');
        setPicPhone(d.insurer.pic_phone ?? '');
      })
      .catch(e => { if (active) toast.error(`Gagal memuat profil: ${e.message}`); })
      .finally(() => { if (active) setLoadingProfile(false); });
    return () => { active = false; };
  }, [authToken, toast]);

  const handleLogoSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingLogo(true);
    try {
      const publicUrl = await uploadInsurerProfileLogo(authToken, file);
      setProfile(prev => (prev ? { ...prev, logo_url: publicUrl } : prev));
      toast.success('Logo perusahaan berhasil diunggah & disinkronkan ke Agent Apps dan B2B Portal.');
    } catch (err: any) {
      toast.error(err?.message ?? 'Gagal mengunggah logo.');
    } finally {
      setUploadingLogo(false);
    }
  };

  const handleSaveProfile = async () => {
    setSavingProfile(true);
    try {
      const cleanedBullets = bullets.map(b => b.trim()).filter(Boolean).slice(0, 4);
      const updated = await updateInsurerProfile(authToken, {
        description: description.trim() || null,
        highlight_bullets: cleanedBullets,
        pic_name: picName.trim() || null,
        pic_email: picEmail.trim() || null,
        pic_phone: picPhone.trim() || null,
      });
      setProfile(updated);
      setBullets(cleanedBullets.length > 0 ? cleanedBullets : ['']);
      if (updated.pic_email_requested) {
        setPicEmail(updated.pic_email ?? '');
        toast.info('Email PIC dipakai untuk masuk, jadi perubahannya kami teruskan ke tim SurePath untuk dikonfirmasi.');
      }
      toast.success('Profil & info singkat berhasil disimpan dan langsung tersinkron ke kartu pilihan asuransi.');
    } catch (err: any) {
      toast.error(err?.message ?? 'Gagal menyimpan profil.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleBulletChange = (idx: number, val: string) => {
    setBullets(prev => prev.map((item, i) => (i === idx ? val : item)));
  };

  const handleAddBullet = () => {
    if (bullets.length >= 4) return;
    setBullets(prev => [...prev, '']);
  };

  const handleRemoveBullet = (idx: number) => {
    setBullets(prev => {
      const next = prev.filter((_, i) => i !== idx);
      return next.length > 0 ? next : [''];
    });
  };

  const handleInstall = async () => {
    const res = await promptInstall();
    if (res.ok) toast.success('Aplikasi insurer berhasil dipasang');
    else if (res.reason === 'not-available') toast.info('PWA install belum tersedia. Gunakan menu browser → Add to Home Screen.', { duration: 6000 });
  };

  const handleLogout = async () => {
    const ok = await confirm({
      title: t('Exit Insurer Portal', 'Keluar dari Insurer Portal'),
      description: 'Sesi aktif Anda akan diakhiri dan token akses langsung dicabut di server. Anda perlu masuk kembali dengan OTP atau tautan baru untuk mengakses portal.',
      confirmLabel: 'Keluar',
      variant: 'danger',
    });
    if (!ok) return;
    // FIX v2.7.56 (audit): token dihapus juga di server — logout tanpa
    // invalidasi sisi server menyisakan bearer yang masih hidup. Fire-and-forget
    // dengan catch: sesi lokal tetap berakhir walau panggilan gagal.
    insurerLogout(authToken).catch(() => {});
    sessionStorage.removeItem('SUREPATH_INSURER_TOKEN');
    sessionStorage.removeItem('SUREPATH_INSURER_NAME');
    onLogout();
  };

  if (loadingProfile && !profile) {
    return (
      <div className="px-4 sm:px-6 pt-5 space-y-4 pb-6">
        <SkeletonCard />
        <SkeletonCard />
        <SkeletonCard />
      </div>
    );
  }

  const previewBullets = bullets.map(b => b.trim()).filter(Boolean).slice(0, 3);

  return (
    <div className="px-4 sm:px-6 pt-5 space-y-6 pb-8 max-w-3xl mx-auto">
      {/* Neutral Premium Fintech Profile Header */}
      <div className="relative overflow-hidden rounded-3xl border border-neutral-200/90 dark:border-white/10 bg-white dark:bg-ds-card p-6 text-neutral-900 dark:text-white shadow-[0_8px_24px_-16px_rgba(28,28,28,0.14)]">
        <div className="flex flex-col sm:flex-row sm:items-center gap-4">
          <div className="relative shrink-0">
            <div className="w-20 h-20 rounded-2xl border border-neutral-200 dark:border-white/15 bg-neutral-50 flex items-center justify-center p-2 overflow-hidden">
              {profile?.logo_url ? (
                <img
                  src={profile.logo_url}
                  alt={profile.name}
                  className="w-full h-full object-contain"
                />
              ) : (
                <ModuleIcon id="insurers" size={44} />
              )}
            </div>
            <input
              ref={logoInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={handleLogoSelected}
              className="hidden"
            />
            <button
              type="button"
              disabled={uploadingLogo}
              onClick={() => logoInputRef.current?.click()}
              title="Unggah atau ganti logo resmi perusahaan"
              className="absolute -bottom-2 -right-2 inline-flex items-center justify-center w-8 h-8 rounded-full bg-brand-700 hover:bg-brand-800 text-white shadow-sm active:scale-[0.97] transition-transform disabled:opacity-50"
            >
              {uploadingLogo ? <Loader2 size={14} className="animate-spin" /> : <Upload size={14} />}
            </button>
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-xs font-bold text-neutral-500 dark:text-neutral-400">Mitra Asuransi Terdaftar</p>
            <h2 className="text-xl font-bold tracking-tight truncate mt-0.5 text-neutral-900 dark:text-white">
              {profile?.name ?? insurerName}
            </h2>
            {profile?.pic_name && (
              <p className="text-sm text-neutral-600 dark:text-neutral-300 truncate mt-0.5">PIC: {profile.pic_name}</p>
            )}
            <div className="flex flex-wrap items-center gap-2 mt-3">
              <span className="inline-flex items-center gap-1 bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/30 text-emerald-800 dark:text-emerald-300 px-2.5 py-0.5 rounded-full text-xs font-semibold">
                <CheckCircle2 size={12} /> Aktif
              </span>
              {profile?.logo_url ? (
                <span className="inline-flex items-center gap-1 bg-neutral-100 dark:bg-white/10 border border-neutral-200 dark:border-white/15 text-neutral-700 dark:text-neutral-200 px-2.5 py-0.5 rounded-full text-xs font-semibold">
                  Logo tersinkron ke Agent & B2B
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/30 text-amber-800 dark:text-amber-300 px-2.5 py-0.5 rounded-full text-xs font-semibold">
                  Logo belum diunggah
                </span>
              )}
              {tokenExpiry && (
                <span className="bg-neutral-100 dark:bg-white/10 border border-neutral-200 dark:border-white/15 text-neutral-600 dark:text-neutral-300 px-2.5 py-0.5 rounded-full text-xs font-semibold">
                  Sesi s/d {new Date(tokenExpiry).toLocaleDateString('id-ID')}
                </span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Profil Publik & Info Singkat (Sinkron ke Kartu Pilihan Agent & B2B) */}
      <div>
        <SectionLabel>Profil Publik & Logo (Tampil di Agent Apps & B2B)</SectionLabel>
        <div className="bg-ds-card border border-ds-border rounded-3xl shadow-[0_6px_18px_-14px_rgba(28,28,28,0.12)] p-5 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-ds-border">
            <div>
              <p className="text-sm font-bold text-ds-ink">Logo Resmi Perusahaan</p>
              <p className="text-xs text-ds-ink3 mt-0.5">
                Format PNG, JPG, atau WebP. Foto besar otomatis diperkecil. Otomatis tampil pada kartu pilihan asuransi di Agent Apps, B2B Portal, dan PDF Penawaran.
              </p>
            </div>
            <button
              type="button"
              disabled={uploadingLogo}
              onClick={() => logoInputRef.current?.click()}
              className="shrink-0 inline-flex items-center justify-center gap-2 rounded-xl border border-neutral-300 dark:border-white/15 bg-white dark:bg-ds-card2 px-4 h-12 text-xs font-bold text-neutral-800 dark:text-white hover:bg-neutral-50 dark:hover:bg-white/10 active:scale-[0.97] transition-colors disabled:opacity-50"
            >
              {uploadingLogo ? <Loader2 size={15} className="animate-spin" /> : <Upload size={15} />}
              {uploadingLogo ? 'Mengunggah...' : profile?.logo_url ? 'Ganti Logo' : 'Unggah Logo'}
            </button>
          </div>

          <div className="space-y-4">
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-bold text-ds-ink2">Info Singkat Perusahaan</label>
                <span className="text-xs text-ds-ink3 tabular-nums">{description.length}/400</span>
              </div>
              <textarea
                rows={3}
                maxLength={400}
                value={description}
                onChange={e => setDescription(e.target.value)}
                placeholder="Contoh: Jaringan 450+ bengkel rekanan nasional, persetujuan klaim cepat 2x24 jam, dan layanan derek 24 jam."
                className={fieldCls}
              />
              <p className="text-xs text-ds-ink3 mt-1">
                Ringkasan ini muncul langsung di bawah nama perusahaan saat agen atau klien B2B memilih penanggung.
              </p>
            </div>

            <div>
              <div className="flex items-center justify-between mb-2">
                <label className="text-xs font-bold text-ds-ink2">Keunggulan Utama (Maks. 4 Poin)</label>
                {bullets.length < 4 && (
                  <button
                    type="button"
                    onClick={handleAddBullet}
                    className="inline-flex items-center gap-1 text-xs font-bold text-brand-700 dark:text-emerald-400 hover:underline"
                  >
                    <Plus size={14} /> Tambah Poin
                  </button>
                )}
              </div>
              <div className="space-y-2">
                {bullets.map((bullet, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <input
                      type="text"
                      maxLength={120}
                      value={bullet}
                      onChange={e => handleBulletChange(idx, e.target.value)}
                      placeholder={`Keunggulan #${idx + 1} (mis. Bengkel resmi ATPM, klaim digital)`}
                      className={fieldCls}
                    />
                    {bullets.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveBullet(idx)}
                        aria-label="Hapus poin"
                        className="w-10 h-10 shrink-0 rounded-xl border border-neutral-200 dark:border-white/15 flex items-center justify-center text-neutral-500 hover:text-rose-600 hover:border-rose-200 transition-colors"
                      >
                        <X size={15} />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* Kontak PIC Editable */}
            <div className="pt-2 border-t border-ds-border space-y-3">
              <p className="text-xs font-bold text-ds-ink2">Kontak PIC Operasional</p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="text-xs text-ds-ink3 mb-1 block">Nama PIC</label>
                  <div className="relative">
                    <User size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400" />
                    <input
                      type="text"
                      value={picName}
                      onChange={e => setPicName(e.target.value)}
                      placeholder="Nama PIC"
                      className={`${fieldCls} pl-9`}
                    />
                  </div>
                </div>
                <div>
                  <label className="text-xs text-ds-ink3 mb-1 block">Email PIC</label>
                  <div className="relative">
                    <Mail size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400" />
                    <input
                      type="email"
                      value={picEmail}
                      onChange={e => setPicEmail(e.target.value)}
                      placeholder="underwriting@asuransi.co.id"
                      className={`${fieldCls} pl-9`}
                    />
                  </div>
                </div>
                <div>
                  <label className="text-xs text-ds-ink3 mb-1 block">Telepon / WA PIC</label>
                  <div className="relative">
                    <Phone size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400" />
                    <input
                      type="tel"
                      value={picPhone}
                      onChange={e => setPicPhone(e.target.value)}
                      placeholder="0812xxxxxxxx"
                      className={`${fieldCls} pl-9`}
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Live Card Preview */}
            <div className="rounded-2xl border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-white/[0.03] p-4 space-y-2.5">
              <p className="text-xs font-bold text-neutral-500 dark:text-neutral-400 flex items-center gap-1.5">
                <Sparkles size={13} className="text-brand-700 dark:text-emerald-400" />
                Pratinjau Kartu di Agent Apps & B2B Portal
              </p>
              <div className="rounded-2xl border border-neutral-200 dark:border-white/15 bg-white dark:bg-ds-card p-4 shadow-[0_4px_12px_-8px_rgba(28,28,28,0.10)]">
                <div className="flex items-start gap-3">
                  <div className="w-12 h-12 rounded-xl border border-neutral-200 bg-neutral-50 p-1.5 flex items-center justify-center shrink-0">
                    {profile?.logo_url ? (
                      <img src={profile.logo_url} alt={profile.name} className="w-full h-full object-contain" />
                    ) : (
                      <ModuleIcon id="insurers" size={28} />
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-bold text-neutral-900 dark:text-white truncate">
                      {profile?.name ?? insurerName}
                    </p>
                    <p className="text-xs text-neutral-600 dark:text-neutral-300 mt-1 line-clamp-2 leading-relaxed">
                      {description.trim() || 'Tambahkan info singkat perusahaan Anda agar agen & klien B2B mengenal keunggulan layanan Anda.'}
                    </p>
                  </div>
                </div>
                {previewBullets.length > 0 && (
                  <ul className="mt-3 pt-2.5 border-t border-neutral-100 dark:border-white/10 space-y-1">
                    {previewBullets.map((b, i) => (
                      <li key={i} className="text-xs text-neutral-700 dark:text-neutral-300 flex items-center gap-1.5">
                        <CheckCircle2 size={12} className="text-brand-700 dark:text-emerald-400 shrink-0" />
                        <span className="truncate">{b}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>

            <button
              type="button"
              disabled={savingProfile}
              onClick={handleSaveProfile}
              className="w-full inline-flex items-center justify-center gap-2 h-12 rounded-2xl bg-brand-700 hover:bg-brand-800 text-white text-sm font-bold shadow-[0_6px_16px_-10px_rgba(28,28,28,0.22)] active:scale-[0.97] transition-[background-color,transform] duration-200 disabled:opacity-50"
            >
              {savingProfile ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}
              {savingProfile ? 'Menyimpan & Menyinkronkan...' : 'Simpan & Sinkronkan Profil'}
            </button>
          </div>
        </div>
      </div>

      {/* Pengaturan */}
      <div>
        <SectionLabel>Pengaturan</SectionLabel>
        <div className="bg-ds-card border border-ds-border rounded-3xl shadow-ds-sm divide-y divide-ds-border overflow-hidden">
          <button
            type="button"
            onClick={(e) => { triggerAdminRipple(e); onToggleDark(); }}
            className="adm-ripple adm-press w-full flex items-center gap-3 p-4 hover:bg-ds-card2 transition-colors"
          >
            <div className="w-9 h-9 rounded-xl bg-ds-card2 flex items-center justify-center">
              {darkMode ? <Sun size={16} className="text-ds-amber" /> : <Moon size={16} className="text-ds-ink2" />}
            </div>
            <span className="flex-1 text-left text-sm font-bold text-ds-ink">{darkMode ? 'Mode Terang' : 'Mode Gelap'}</span>
            <ChevronRight size={16} className="text-ds-ink3" />
          </button>
        </div>
      </div>

      {/* PWA Install */}
      <div>
        <SectionLabel>Pasang Aplikasi (PWA)</SectionLabel>
        <div className="bg-ds-card border border-ds-border rounded-3xl shadow-ds-sm p-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-ds-admin-lime-tint flex items-center justify-center shrink-0">
              <Smartphone size={18} className="text-ds-admin-forest" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-bold text-ds-ink">{isStandalone ? 'Aplikasi sudah terpasang' : 'Pasang Insurer Portal di perangkat'}</p>
              <p className="text-xs text-ds-ink3 mt-0.5 leading-relaxed">
                {isStandalone ? 'Notifikasi aktif. Buka dari layar utama.' : 'Pasang di layar utama agar notifikasi pengajuan baru muncul di perangkat ini.'}
              </p>
              {!isStandalone && (
                <button
                  type="button"
                  onClick={(e) => { triggerAdminRipple(e); void handleInstall(); }}
                  disabled={!canInstall}
                  className="adm-ripple adm-press mt-3 w-full flex items-center justify-center gap-2 h-12 rounded-xl text-xs font-bold bg-brand-700 text-white disabled:opacity-60"
                >
                  <Download size={14} />{canInstall ? 'Pasang Sekarang' : 'Tambahkan ke Layar Utama'}
                </button>
              )}
              {!canInstall && !isStandalone && (
                <div className="mt-2 p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800">
                  <p className="text-xs text-amber-700 dark:text-amber-400 leading-relaxed flex items-start gap-1.5">
                    <AlertTriangle size={13} className="shrink-0 mt-0.5" />
                    <span>iOS Safari: tap Share → Add to Home Screen. Chrome Android: menu ⋮ → Add to Home screen.</span>
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Panduan & FAQ Insurer */}
      <InsurerFaqSection />

      {/* Info */}
      <div>
        <SectionLabel>Keamanan & Info</SectionLabel>
        <div className="bg-ds-card border border-ds-border rounded-3xl shadow-ds-sm divide-y divide-ds-border overflow-hidden">
          <div className="flex items-center gap-3 p-4">
            <div className="w-9 h-9 rounded-xl bg-ds-admin-lime-tint flex items-center justify-center"><Shield size={16} className="text-ds-admin-forest" /></div>
            <div className="flex-1">
              <p className="text-sm font-bold text-ds-ink">Sesi Aman</p>
              <p className="text-xs text-ds-ink3">Token-based auth · rolling 7-day</p>
            </div>
          </div>
          <div className="flex items-center gap-3 p-4">
            <div className="w-9 h-9 rounded-xl bg-ds-card2 flex items-center justify-center"><Info size={16} className="text-ds-ink2" /></div>
            <div className="flex-1">
              <p className="text-sm font-bold text-ds-ink">Versi Aplikasi</p>
              <p className="text-xs text-ds-ink3">v{APP_VERSION} · PT Ruang Proteksi Indonesia</p>
            </div>
          </div>
        </div>
      </div>

      {/* Logout */}
      <button
        type="button"
        onClick={(e) => { triggerAdminRipple(e); void handleLogout(); }}
        className="adm-ripple adm-press w-full flex items-center justify-center gap-2 h-12 rounded-2xl text-sm font-bold bg-rose-600 hover:bg-rose-700 text-white active:scale-[0.97] transition-colors"
      >
        <LogOut size={16} /> Keluar
      </button>

      <p className="text-center text-xs text-ds-ink3 font-semibold pt-2">
        SurePath Insurer Portal · v{APP_VERSION}
      </p>
    </div>
  );
};

export default InsurerProfile;

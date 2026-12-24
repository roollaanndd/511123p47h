// B2BProfile — corporate account details & account security center.
//
// Refinements:
//   - Account Security card: Change Password modal (reuses ChangePasswordModal),
//     session auto-lock indicator (30 min), and quick jump to Activity Log.
//   - Theme-aware inputs (--b2b-input-bg / --b2b-border) for seamless dark mode.
//   - Dirty-form tracking so save button clearly indicates pending edits.

import React, { useState, useEffect } from 'react';
import {
  Save, ShieldCheck, LayoutGrid, LogOut, Mail, Phone, Building2,
  KeyRound, Lock, ClipboardList, CheckCircle2,
} from 'lucide-react';
import { Language } from '../../types';
import { getB2BProfile, updateB2BProfile, type SpUser } from '../../services/supabaseService';
import ChangePasswordModal from '../shared/ChangePasswordModal';
import { B2BGlass, B2BSectionHeader, B2BPill, B2BButton, B2BPageSkeleton, B2BAvatar, useB2BToast } from './dashboard/ui';

interface Props {
  client: any;
  clientId: string;
  lang: Language;
  onLogout: () => void;
  masterView?: boolean;
  onNavigate?: (section: string) => void;
}

const B2BProfile: React.FC<Props> = ({ client, clientId, lang, onLogout, masterView, onNavigate }) => {
  const t = (en: string, id: string) => (lang === Language.EN ? en : id);
  const toast = useB2BToast();

  const [profile, setProfile] = useState<SpUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [pwModalOpen, setPwModalOpen] = useState(false);

  useEffect(() => {
    if (!clientId) return;
    setLoading(true);
    getB2BProfile(clientId).then(data => {
      setProfile(data ?? {
        id: clientId,
        name: client?.name ?? '',
        email: client?.email ?? '',
        phone: client?.phone ?? '',
        role: 'B2B_CLIENT',
        company_name: client?.company_name ?? '',
        company_reg_no: client?.company_reg_no ?? '',
        company_industry: client?.company_industry ?? '',
      });
      setDirty(false);
      setLoading(false);
    });
  }, [clientId]);

  const update = (key: keyof SpUser, value: string) => {
    setDirty(true);
    setProfile(prev => (prev ? { ...prev, [key]: value } : prev));
  };

  const handleSave = async () => {
    if (!profile) return;
    setSaving(true);
    const ok = await updateB2BProfile(clientId, {
      name: profile.name,
      phone: profile.phone,
      company_name: profile.company_name,
      company_reg_no: profile.company_reg_no,
      company_industry: profile.company_industry,
    });
    setSaving(false);
    if (ok) {
      setDirty(false);
      setSaved(true);
      setTimeout(() => setSaved(false), 2200);
      toast.success(t('Profile saved successfully.', 'Profil berhasil tersimpan.'));
    } else {
      toast.error(t('Failed to save profile. Try again.', 'Gagal menyimpan profil. Coba lagi.'));
    }
  };

  const companyName = [profile?.company_name, client?.company_name]
    .find((n): n is string => typeof n === 'string' && n.trim().length > 0);
  const initials = (companyName ?? 'B2B')
    .trim().split(/\s+/).slice(0, 2).map(w => w[0] ?? '').join('').toUpperCase() || 'B2B';

  if (loading) {
    return <B2BPageSkeleton variant="form" />;
  }

  /* ── Monitor view — Master Admin ──────────────────────────────────────── */
  if (masterView) {
    const adminName = client?.name || 'Master Admin';
    const adminInitials = adminName.trim().split(/\s+/).slice(0, 2)
      .map((w: string) => w[0] ?? '').join('').toUpperCase() || 'MA';
    return (
      <div className="max-w-3xl mx-auto space-y-4">
        <B2BGlass className="p-8">
          <div className="flex flex-col sm:flex-row items-start sm:items-center gap-5">
            <B2BAvatar initials={adminInitials} size="lg" tone="brand" />
            <div className="flex-1 min-w-0">
              <h2 className="font-black text-xl text-neutral-900" style={{ letterSpacing: '-0.02em' }}>{adminName}</h2>
              <p className="text-sm text-neutral-500 mt-0.5">{client?.email ?? ''}</p>
              <div className="mt-3 inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-2xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200">
                <ShieldCheck size={12} />
                {t('Master Admin · Monitor', 'Master Admin · Mode Pantau')}
              </div>
            </div>
          </div>
        </B2BGlass>

        <B2BGlass className="p-6">
          <B2BSectionHeader title={t('Monitor Scope', 'Lingkup Pantau')} />
          <p className="text-sm text-neutral-600 leading-relaxed">
            {t(
              'You are viewing the B2B corporate portal as a monitor: all client submissions, quotes and bulk batches are visible under their tabs, without any client-side actions.',
              'Anda memantau portal korporat B2B: seluruh ajuan, penawaran, dan batch massal semua klien terlihat pada tab masing-masing, tanpa aksi sisi klien.',
            )}
          </p>
          <div className="flex items-center gap-2 text-xs text-neutral-500 mt-4 pt-4 border-t border-neutral-200/70">
            <LayoutGrid size={12} />
            {t('Use the floating switcher (bottom-left) to move between apps.',
               'Gunakan pengalih mengapung (kiri bawah) untuk berpindah aplikasi.')}
          </div>
        </B2BGlass>

        <div className="flex justify-end">
          <B2BButton variant="ghost" icon={LogOut} onClick={onLogout} className="text-rose-600 hover:text-rose-800 hover:bg-rose-50 border-rose-200">
            {t('Log Out', 'Keluar')}
          </B2BButton>
        </div>
      </div>
    );
  }

  /* ── Client view — full form + security center ────────────────────────── */
  const inputClass = 'w-full px-4 py-2.5 rounded-xl text-sm text-neutral-900 outline-none transition-all focus:ring-2 focus:ring-emerald-500/35';
  const inputStyle: React.CSSProperties = {
    background: 'var(--b2b-input-bg, rgba(255,255,255,0.82))',
    border: '1px solid var(--b2b-border-alpha, rgba(28,28,28,0.10))',
  };
  const labelClass = 'block text-2xs font-bold text-neutral-500 mb-1.5 uppercase tracking-widest';

  return (
    <div className="max-w-5xl mx-auto grid grid-cols-1 lg:grid-cols-3 gap-4 lg:gap-6">
      {/* Identity + Security sidebar */}
      <aside className="lg:col-span-1 lg:order-last space-y-4">
        <B2BGlass className="p-6 text-center">
          <B2BAvatar initials={initials} size="lg" tone="forest" className="mx-auto mb-4" />
          <h2 className="font-black text-base text-neutral-900" style={{ letterSpacing: '-0.015em' }}>
            {companyName ?? '—'}
          </h2>
          <div className="mt-2 flex justify-center">
            <B2BPill tone="accent">{t('B2B Client', 'Klien B2B')}</B2BPill>
          </div>
          <div className="mt-5 pt-5 border-t border-neutral-200/70 space-y-2 text-left">
            <div className="flex items-center gap-2 text-xs text-neutral-600">
              <Mail size={12} className="text-neutral-400 flex-shrink-0" />
              <span className="truncate">{profile?.email}</span>
            </div>
            {profile?.phone && (
              <div className="flex items-center gap-2 text-xs text-neutral-600">
                <Phone size={12} className="text-neutral-400 flex-shrink-0" />
                <span>{profile.phone}</span>
              </div>
            )}
            {profile?.company_industry && (
              <div className="flex items-center gap-2 text-xs text-neutral-600">
                <Building2 size={12} className="text-neutral-400 flex-shrink-0" />
                <span>{profile.company_industry}</span>
              </div>
            )}
          </div>
        </B2BGlass>

        {/* Corporate Account Security Card */}
        <B2BGlass className="p-5 space-y-3">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-emerald-50 flex items-center justify-center">
              <ShieldCheck size={15} className="text-emerald-600" />
            </div>
            <div>
              <p className="text-xs font-black text-neutral-900">{t('Account Security', 'Keamanan Akun')}</p>
              <p className="text-2xs text-neutral-500">{t('Corporate session protection', 'Perlindungan sesi korporat')}</p>
            </div>
          </div>

          <div className="rounded-xl bg-neutral-50/80 border border-neutral-200/70 p-3 space-y-1.5 text-2xs">
            <div className="flex items-center justify-between">
              <span className="text-neutral-500 flex items-center gap-1.5"><Lock size={11} /> {t('Idle auto-lock', 'Kunci otomatis')}</span>
              <span className="font-bold text-emerald-700">30 {t('min', 'mnt')}</span>
            </div>
            <div className="flex items-center justify-between gap-3 text-right">
              <span className="text-neutral-500 flex items-center gap-1.5 text-left"><CheckCircle2 size={11} /> {t('Who can see your data', 'Yang bisa melihat data')}</span>
              <span className="font-bold text-emerald-700">{t('Your company, SurePath, and the insurers you use', 'Perusahaan Anda, SurePath, dan asuransi terkait')}</span>
            </div>
          </div>

          {profile?.email && (
            <B2BButton
              variant="ghost"
              icon={KeyRound}
              onClick={() => setPwModalOpen(true)}
              className="w-full"
            >
              {t('Change Password', 'Ubah Kata Sandi')}
            </B2BButton>
          )}

          {onNavigate && (
            <B2BButton
              variant="ghost"
              icon={ClipboardList}
              onClick={() => onNavigate('audit')}
              className="w-full"
            >
              {t('View Activity Log', 'Lihat Log Aktivitas')}
            </B2BButton>
          )}
        </B2BGlass>

        <B2BButton
          variant="ghost"
          icon={LogOut}
          onClick={onLogout}
          className="w-full !text-rose-600 hover:!bg-rose-50 border-rose-200"
        >
          {t('Log Out', 'Keluar')}
        </B2BButton>
      </aside>

      {/* Form — left 2/3 */}
      <div className="lg:col-span-2">
        <B2BGlass className="p-6 lg:p-8">
          <B2BSectionHeader
            title={t('Account Details', 'Detail Akun')}
            subtitle={t('Update your company and PIC information.',
                        'Perbarui informasi perusahaan dan PIC.')}
            action={dirty ? <B2BPill tone="warn">{t('Unsaved changes', 'Belum disimpan')}</B2BPill> : undefined}
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label htmlFor="b2b-profile-company-name" className={labelClass}>{t('Company Name', 'Nama Perusahaan')}</label>
              <input
                id="b2b-profile-company-name"
                className={inputClass}
                style={inputStyle}
                value={profile?.company_name ?? ''}
                onChange={e => update('company_name', e.target.value)}
              />
            </div>
            <div>
              <label htmlFor="b2b-profile-reg-no" className={labelClass}>{t('Company Reg No', 'No. Registrasi')}</label>
              <input
                id="b2b-profile-reg-no"
                className={inputClass}
                style={inputStyle}
                value={profile?.company_reg_no ?? ''}
                onChange={e => update('company_reg_no', e.target.value)}
              />
            </div>
            <div>
              <label htmlFor="b2b-profile-industry" className={labelClass}>{t('Industry', 'Industri')}</label>
              <input
                id="b2b-profile-industry"
                className={inputClass}
                style={inputStyle}
                value={profile?.company_industry ?? ''}
                onChange={e => update('company_industry', e.target.value)}
              />
            </div>

            <div className="sm:col-span-2 border-t border-neutral-200/70 pt-4 mt-2">
              <span className="text-2xs font-bold text-neutral-500 uppercase tracking-widest">
                {t('PIC Contact', 'Kontak PIC')}
              </span>
            </div>

            <div>
              <label htmlFor="b2b-profile-pic-name" className={labelClass}>{t('PIC Name', 'Nama PIC')}</label>
              <input
                id="b2b-profile-pic-name"
                className={inputClass}
                style={inputStyle}
                value={profile?.name ?? ''}
                onChange={e => update('name', e.target.value)}
              />
            </div>
            <div>
              <label htmlFor="b2b-profile-pic-phone" className={labelClass}>{t('PIC Phone', 'Telepon PIC')}</label>
              <input
                id="b2b-profile-pic-phone"
                className={inputClass}
                style={inputStyle}
                value={profile?.phone ?? ''}
                onChange={e => update('phone', e.target.value)}
              />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="b2b-profile-email" className={labelClass}>{t('Email (read-only)', 'Email (tidak dapat diubah)')}</label>
              <input
                id="b2b-profile-email"
                className={`${inputClass} opacity-60 cursor-not-allowed`}
                style={inputStyle}
                value={profile?.email ?? ''}
                readOnly
              />
            </div>
          </div>

          <div className="mt-6 pt-6 border-t border-neutral-200/70 flex justify-end">
            <B2BButton
              variant={saved ? 'success' : 'primary'}
              icon={Save}
              loading={saving}
              onClick={handleSave}
            >
              {saved ? t('Saved', 'Tersimpan') : t('Save Changes', 'Simpan Perubahan')}
            </B2BButton>
          </div>
        </B2BGlass>
      </div>

      {pwModalOpen && profile?.email && (
        <ChangePasswordModal
          email={profile.email}
          lang={lang}
          onClose={() => setPwModalOpen(false)}
        />
      )}
    </div>
  );
};

export default B2BProfile;

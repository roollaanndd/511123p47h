
import React, { useState, useEffect } from 'react';
import { APP_VERSION } from '../src/version';
import { ShieldCheck, ChevronRight, FileCheck, Zap, LogOut } from 'lucide-react';
import { customerOrderStatusLabel, isActivePolicy } from '../services/customerProtection';
import { Language } from '../types';
import { formatIDR } from './car-wizard/WizardUI';
import { getTncRecord, type SpClaim, type SpPolicyOrder, type TncRecord } from '../services/supabaseService';
import AccessibilitySettings from './customer/AccessibilitySettings';
import ChangePasswordModal from './shared/ChangePasswordModal';
import DeleteAccountSheet from './shared/DeleteAccountSheet';
import { canSelfDelete } from '../services/accountDeletion';
import ModuleIcon from './shared/ModuleIcon';
import { moduleIcon } from './shared/ModuleIcon';

interface UserProfileProps {
  currentUser: any;
  lang?: Language;
  onLogout?: () => void;
  /** Order dan klaim dari server (portal nasabah sudah memuatnya). */
  orders?: SpPolicyOrder[];
  customerClaims?: SpClaim[];
  /** false selama data belum lengkap dimuat; angka ditampilkan "—". */
  dataReady?: boolean;
}

type TabType = 'OVERVIEW' | 'POLICIES' | 'CLAIMS' | 'SETTINGS';

const UserProfile: React.FC<UserProfileProps> = ({ currentUser, lang = Language.ID, onLogout, orders = [], customerClaims = [], dataReady = true }) => {
  const [activeTab, setActiveTab] = useState<TabType>('OVERVIEW');
  const [isResetModalOpen, setIsResetModalOpen] = useState(false);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  // v2.28.0 — hapus akun mandiri (syarat Play Store & App Store).
  const showDelete = currentUser?.role == null || canSelfDelete(currentUser?.role);
  const [tncRecord, setTncRecord] = useState<TncRecord | null>(null);

  const t = (en: string, idn: string) => lang === Language.EN ? en : idn;

  useEffect(() => {
    if (currentUser?.id) {
      getTncRecord(currentUser.supabaseId ?? currentUser.id).then(setTncRecord).catch(() => {});
    }
  }, [currentUser]);

  // Sebelumnya layar ini membaca basis data demo di browser, jadi selalu 0
  // polis tetapi tetap menulis "Proteksi aktif". Kini dari order server.
  const activeOrders = orders.filter(o => isActivePolicy(o));
  const count = (n: number) => (dataReady ? n : '—');

  const renderOverview = () => (
    <div className="space-y-4 animate-fade-in">
       {/* Stats Grid */}
       <div className="grid grid-cols-2 gap-3">
          <div className="bg-ds-card rounded-2xl border border-ds-border shadow-ds-sm p-4 space-y-2">
             <div className="w-9 h-9 bg-ds-green-tint rounded-xl flex items-center justify-center"><ShieldCheck size={18} className="text-ds-green"/></div>
             <p className="text-[10px] font-bold text-ds-ink3 uppercase tracking-widest">{t('Active Policies', 'Asuransi Aktif')}</p>
             <p className="text-3xl font-black text-ds-ink">{count(activeOrders.length)}</p>
          </div>
          <div className="bg-ds-card rounded-2xl border border-ds-border shadow-ds-sm p-4 space-y-2">
             <div className="w-9 h-9 bg-blue-50 rounded-xl flex items-center justify-center"><Zap size={18} className="text-ds-blue"/></div>
             <p className="text-[10px] font-bold text-ds-ink3 uppercase tracking-widest">{t('Total Claims', 'Total Klaim')}</p>
             <p className="text-3xl font-black text-ds-ink">{count(customerClaims.length)}</p>
          </div>
       </div>

       {/* Nilai pertanggungan: hanya polis yang sedang berlaku */}
       {activeOrders.length > 0 && (
       <div className="rounded-2xl p-5 bg-ds-navy text-white shadow-ds-lg">
          <p className="text-[11px] font-semibold text-white/70 mb-1">{t('Total sum insured', 'Total nilai pertanggungan')}</p>
          <h3 className="text-2xl font-bold tracking-tight tabular-nums">{formatIDR(activeOrders.reduce((acc, o) => acc + (o.sum_insured || 0), 0))}</h3>
          <p className="mt-2 text-[11px] text-white/70">{t(`From ${activeOrders.length} active policies`, `Dari ${activeOrders.length} polis yang berlaku`)}</p>
       </div>
       )}
    </div>
  );

  const renderPolicies = () => (
    <div className="space-y-3 animate-fade-in">
       {orders.length === 0 ? (
          <div className="py-16 text-center flex flex-col items-center gap-3 bg-ds-card rounded-2xl border border-dashed border-ds-border">
             <div className="w-12 h-12 rounded-2xl bg-ds-card2 flex items-center justify-center"><ModuleIcon id="policy" size={36}/></div>
             <p className="text-sm font-bold text-ds-ink2">{dataReady ? t('No policies yet', 'Belum ada polis') : t('Policies could not be loaded yet', 'Daftar polis belum bisa dimuat')}</p>
          </div>
       ) : (
          orders.map(o => {
            const label = customerOrderStatusLabel(o);
            return (
            <div key={o.id} className="bg-ds-card rounded-2xl border border-ds-border shadow-ds-sm p-4 flex items-center justify-between gap-3">
               <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-ds-card2 flex items-center justify-center flex-shrink-0">
                     <ModuleIcon id={o.vehicle_type === 'CAR' ? 'car_protection' : 'policy'} size={30}/>
                  </div>
                  <div className="min-w-0">
                     <p className="text-sm font-bold text-ds-ink truncate">{o.policy_number ?? o.order_number ?? o.id.slice(0, 8).toUpperCase()}</p>
                     <p className="text-xs text-ds-ink3 mt-0.5 truncate">{o.product_name}</p>
                  </div>
               </div>
               <div className="flex flex-col items-end gap-1 flex-shrink-0">
                  <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${isActivePolicy(o) ? 'bg-ds-green-tint text-ds-green' : 'bg-ds-card2 text-ds-ink3'}`}>{t(label.en, label.id)}</span>
                  <p className="text-sm font-bold text-ds-ink tabular-nums">{formatIDR(o.total_premium)}</p>
               </div>
            </div>
            );
          })
       )}
    </div>
  );

  const claimStatusLabel = (s: SpClaim['status']) => ({
    SUBMITTED: t('Submitted', 'Diajukan'), UNDER_REVIEW: t('Under review', 'Sedang diperiksa'), APPROVED: t('Approved', 'Disetujui'),
    REJECTED: t('Rejected', 'Ditolak'), PAID: t('Paid', 'Dibayarkan'), CLOSED: t('Closed', 'Selesai'),
  }[s] ?? s);

  const renderClaims = () => (
    <div className="space-y-3 animate-fade-in">
       {customerClaims.length === 0 ? (
          <div className="py-16 text-center flex flex-col items-center gap-3 bg-ds-card rounded-2xl border border-dashed border-ds-border">
             <div className="w-12 h-12 rounded-2xl bg-rose-50 flex items-center justify-center"><ModuleIcon id="claims" size={36}/></div>
             <p className="text-sm font-bold text-ds-ink2">{dataReady ? t('No claims yet', 'Belum ada klaim') : t('Claims could not be loaded yet', 'Daftar klaim belum bisa dimuat')}</p>
          </div>
       ) : (
          customerClaims.map(c => (
            <div key={c.id} className="bg-ds-card rounded-2xl border border-ds-border shadow-ds-sm p-4 space-y-2">
               <div className="flex justify-between items-start gap-3">
                  <div className="min-w-0">
                     <p className="text-sm font-bold text-ds-ink truncate">{c.claim_number ?? c.id.slice(0, 8).toUpperCase()}</p>
                     <p className="text-xs text-ds-ink3">{c.policy_number ?? '-'}{c.date ? ` · ${c.date}` : ''}</p>
                  </div>
                  <span className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full flex-shrink-0 ${c.status === 'PAID' ? 'bg-ds-green-tint text-ds-green' : 'bg-ds-card2 text-ds-ink3'}`}>{claimStatusLabel(c.status)}</span>
               </div>
               {c.chronology && <p className="text-xs text-ds-ink2 line-clamp-2">{c.chronology}</p>}
            </div>
          ))
       )}
    </div>
  );

  const renderSettings = () => (
    <div className="space-y-3 animate-fade-in">
       <p className="text-[10px] font-bold text-ds-ink3 uppercase tracking-widest">{t('Security & Account', 'Keamanan & Akun')}</p>
       <div className="bg-ds-card rounded-2xl border border-ds-border shadow-ds-sm overflow-hidden">
          {[
              { id: 'biometric', label: t('Biometric Login', 'Login Biometrik'), icon: moduleIcon('security'), sub: t('Encrypted', 'Terenkripsi') },
              { id: 'bank', label: t('Bank Account', 'Data Rekening'), icon: moduleIcon('bank','bank'), sub: t('Withdrawal sync', 'Sinkronisasi dana') },
              { id: 'password', label: t('Password & Security', 'Password & Keamanan'), icon: moduleIcon('security'), sub: t('Update regularly', 'Perbarui berkala') },
              { id: 'comms', label: t('Notifications', 'Notifikasi'), icon: moduleIcon('notifications'), sub: t('Email & Push', 'Email & Notif') },
          ].map((item, i, arr) => (
              <div
                key={i}
                onClick={() => item.id === 'password' && setIsResetModalOpen(true)}
                className={`flex items-center gap-3 px-4 py-3.5 active:bg-ds-card2 transition-colors cursor-pointer ${i < arr.length - 1 ? 'border-b border-ds-border' : ''}`}
              >
                <div className="w-10 h-10 rounded-xl bg-ds-card2 border border-ds-border flex items-center justify-center text-ds-ink3 flex-shrink-0">
                  <item.icon size={28}/>
                </div>
                <div className="flex-1">
                  <p className="text-sm font-bold text-ds-ink">{item.label}</p>
                  <p className="text-xs text-ds-ink3 mt-0.5">{item.sub}</p>
                </div>
                <ChevronRight size={15} className="text-ds-ink3"/>
              </div>
          ))}
       </div>

       {/* T&C Acceptance Record */}
       <p className="text-[10px] font-bold text-ds-ink3 uppercase tracking-widest pt-1">{t('Terms & Conditions', 'Syarat & Ketentuan')}</p>
       {tncRecord ? (
         <div className="bg-ds-card rounded-2xl border border-ds-border shadow-ds-sm p-4 space-y-3">
           <div className="flex items-center gap-2">
             <div className="w-8 h-8 rounded-xl bg-ds-green-tint flex items-center justify-center flex-shrink-0">
               <FileCheck size={15} className="text-ds-green" />
             </div>
             <div className="flex-1">
               <p className="text-sm font-bold text-ds-ink">{t('Terms Accepted', 'S&K Telah Disetujui')}</p>
               <p className="text-xs text-ds-ink3">
                 {new Date(tncRecord.accepted_at).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })}
                 {' · '}{tncRecord.tnc_version}
               </p>
             </div>
             <span className="text-[10px] font-black text-ds-green bg-ds-green-tint px-2 py-0.5 rounded-full">✓ Sah</span>
           </div>
           <div className="bg-ds-card2 rounded-xl px-3 py-2.5">
             <p className="text-[9px] font-bold text-ds-ink3 uppercase tracking-widest mb-1">{t('Reference Number', 'Nomor Referensi')}</p>
             <p className="text-sm font-black text-ds-ink font-mono tracking-wide">{tncRecord.reference_number}</p>
           </div>
           <p className="text-[9px] text-ds-ink3 leading-relaxed">
             {t(
               'This reference number is your legal proof of acceptance. Keep it for dispute resolution.',
               'Nomor referensi ini adalah bukti hukum persetujuan Anda. Simpan untuk keperluan sengketa.',
             )}
           </p>
         </div>
       ) : (
         <div className="bg-ds-card rounded-2xl border border-ds-border shadow-ds-sm p-4 flex items-center gap-3">
           <div className="w-8 h-8 rounded-xl bg-ds-card2 border border-ds-border flex items-center justify-center text-ds-ink3 flex-shrink-0">
             <FileCheck size={15} />
           </div>
           <p className="text-sm text-ds-ink3">{t('No acceptance record found', 'Belum ada rekaman persetujuan')}</p>
         </div>
       )}

       {/* Accessibility — Display Size */}
       <AccessibilitySettings lang={lang} />
    </div>
  );

  return (
    <div className="bg-ds-bg min-h-screen pb-28">
      {isResetModalOpen && <ChangePasswordModal email={currentUser?.email || ''} onClose={() => setIsResetModalOpen(false)} lang={lang} />}
      {isDeleteOpen && (
        <DeleteAccountSheet
          role="CUSTOMER"
          lang={lang}
          onClose={() => setIsDeleteOpen(false)}
          onDeleted={() => { setIsDeleteOpen(false); if (onLogout) onLogout(); }}
        />
      )}

      {/* Profile Header */}
      <div className="px-4 pt-4 pb-4 space-y-4">
        {/* Avatar + Name */}
        <div className="bg-ds-card rounded-2xl border border-ds-border shadow-ds-sm p-5 flex items-center gap-4">
          <div className="w-14 h-14 rounded-2xl bg-ds-green flex items-center justify-center text-ds-on-green font-black text-xl shadow-ds-green flex-shrink-0">
            {currentUser?.name?.[0] || 'M'}
          </div>
          <div className="flex-1 min-w-0">
            <h3 className="text-base font-black text-ds-ink tracking-tight truncate">{currentUser?.name || t('SurePath Member', 'Nasabah SurePath')}</h3>
            <p className="text-xs text-ds-ink3 mt-0.5">{currentUser?.email || ''}</p>
            <p className="text-[10px] font-bold text-ds-green uppercase tracking-widest mt-0.5">{currentUser?.nodeId || 'SP-GENESIS'}</p>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex bg-ds-card border-b border-ds-border px-4 gap-1">
         {[
           { id: 'OVERVIEW', label: t('Overview', 'Ringkasan') },
           { id: 'POLICIES', label: t('Policies', 'Polis') },
           { id: 'CLAIMS', label: t('Claims', 'Klaim') },
           { id: 'SETTINGS', label: t('Account', 'Akun') },
         ].map(tab => (
            <button
               key={tab.id}
               onClick={() => setActiveTab(tab.id as TabType)}
               className={`py-3 px-3 text-xs font-bold transition-colors border-b-2 ${activeTab === tab.id ? 'text-ds-green border-ds-green' : 'text-ds-ink3 border-transparent'}`}
            >
               {tab.label}
            </button>
         ))}
      </div>

      {/* Tab Content */}
      <div className="px-4 pt-4 pb-6 min-h-[400px]">
         {activeTab === 'OVERVIEW' && renderOverview()}
         {activeTab === 'POLICIES' && renderPolicies()}
         {activeTab === 'CLAIMS' && renderClaims()}
         {activeTab === 'SETTINGS' && renderSettings()}
      </div>

      {/* Logout */}
      <div className="px-4 pb-32 relative z-30">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            e.preventDefault();
            if (onLogout) onLogout();
          }}
          onTouchStart={(e) => e.stopPropagation()}
          className="w-full h-12 rounded-2xl bg-rose-50 border border-rose-100 text-ds-red font-bold text-sm flex items-center justify-center gap-2 active:bg-rose-100 hover:bg-rose-100 transition-colors touch-manipulation"
          style={{ minHeight: '48px' }}
        >
          <LogOut size={16}/> {t('Sign Out', 'Keluar')}
        </button>
        {showDelete && (
          <button
            type="button"
            onClick={() => setIsDeleteOpen(true)}
            className="mt-3 w-full min-h-[44px] text-sm font-semibold text-ds-ink3 underline underline-offset-4 hover:text-ds-red"
          >
            {t('Delete account', 'Hapus akun')}
          </button>
        )}
        <p className="text-center text-[10px] font-bold uppercase tracking-[0.25em] text-gray-400 mt-4">
          SurePath · v{APP_VERSION}
        </p>
      </div>
    </div>
  );
};

export default UserProfile;

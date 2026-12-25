// Angka bisnis Admin: dashboard grafik menurut peran, yang sampai v2.90.0 menjadi
// Beranda. Sejak v2.92.0 dibuka dari tombol di Beranda; datanya baru diminta saat
// halaman ini terbuka. Master Admin bisa berpindah ke dashboard peran lain.
import React, { Suspense, lazy, useCallback, useEffect, useState } from 'react';
import { UserRole } from '../../../types';
import {
  getAdminNotifications, getAdminStats, getAdminWithdrawals, getAllClaims, getOnlineUsers, getTierChangeRequests,
  type AdminStats, type OnlineUsersResult, type SpAdminNotification, type SpClaim, type Withdrawal,
} from '../../../services/supabaseService';
import { getAdminWorkspace, type AdminWorkspaceKey } from '../../../src/admin/roleConfig';
import AdminWorkspaceSwitcher from '../AdminWorkspaceSwitcher';
import { AdminPageSkeleton } from '../dashboard/ui';

const AdminDashboard = lazy(() => import('../AdminDashboard'));
const CommandDashboard = lazy(() => import('../workspaces/command/CommandDashboard'));
const FinanceDashboard = lazy(() => import('../workspaces/finance/FinanceDashboard'));
const InsurerLiaisonDashboard = lazy(() => import('../workspaces/insurer/InsurerLiaisonDashboard'));
const CollectionsDashboard = lazy(() => import('../workspaces/collections/CollectionsDashboard'));
const BusinessSupportDashboard = lazy(() => import('../workspaces/support/BusinessSupportDashboard'));
const AgentOnboardingDashboard = lazy(() => import('../workspaces/onboarding/AgentOnboardingDashboard'));
const MarketingDashboard = lazy(() => import('../workspaces/marketing/MarketingDashboard'));

interface Props { userRole: UserRole; currentUser?: any; onLogout: () => void; onNavigate: (menu: string) => void }

/** Dashboard umum memuat enam sumber; dashboard peran lain memuat datanya sendiri. */
const DashboardUmum: React.FC<Pick<Props, 'currentUser' | 'onNavigate'>> = ({ currentUser, onNavigate }) => {
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [klaim, setKlaim] = useState<SpClaim[] | null>(null);
  const [tarik, setTarik] = useState<Withdrawal[] | null>(null);
  const [tier, setTier] = useState(0);
  const [online, setOnline] = useState<OnlineUsersResult | null>(null);
  const [kabar, setKabar] = useState<SpAdminNotification[]>([]);
  const muat = useCallback(() => {
    // Satu sumber gagal tidak mengosongkan yang lain; angka lama dibiarkan tampil.
    const diam = (nama: string) => (e: unknown) => console.error(`AngkaBisnis ${nama}:`, e);
    void getAdminStats().then(setStats).catch(diam('statistik'));
    void getAllClaims().then(setKlaim).catch(diam('klaim'));
    void getAdminWithdrawals(200, true).then(setTarik).catch(diam('penarikan'));
    void getTierChangeRequests('PENDING').then((r) => setTier(r.length)).catch(diam('tier'));
    void getOnlineUsers().then(setOnline).catch(diam('pengguna online'));
    void getAdminNotifications().then(setKabar).catch(diam('notifikasi'));
  }, []);
  useEffect(() => {
    muat();
    const jam = window.setInterval(() => { if (document.visibilityState === 'visible') muat(); }, 120_000);
    return () => window.clearInterval(jam);
  }, [muat]);
  return <AdminDashboard adminStats={stats} claims={klaim} withdrawals={tarik} tierPending={tier} onlineUsers={online} notifications={kabar} currentUser={currentUser} onNavigate={onNavigate} />;
};

const AngkaBisnis: React.FC<Props> = ({ userRole, currentUser, onLogout, onNavigate }) => {
  const [pilih, setPilih] = useState<AdminWorkspaceKey | null>(null);
  const ws = pilih ?? getAdminWorkspace(userRole);
  const isi = { userRole, currentUser, onLogout, onNavigate };
  const dashboard = () => {
    switch (ws) {
      case 'command': return <CommandDashboard {...isi} />;
      case 'finance': return <FinanceDashboard {...isi} />;
      case 'insurer': return <InsurerLiaisonDashboard {...isi} />;
      case 'collections': return <CollectionsDashboard {...isi} />;
      case 'support': return <BusinessSupportDashboard {...isi} />;
      case 'onboarding': return <AgentOnboardingDashboard {...isi} />;
      case 'marketing': return <MarketingDashboard {...isi} />;
      default: return <DashboardUmum currentUser={currentUser} onNavigate={onNavigate} />;
    }
  };
  return (
    <>
      {userRole === UserRole.MASTER_ADMIN && ws && <AdminWorkspaceSwitcher value={ws} onChange={setPilih} />}
      <Suspense fallback={<AdminPageSkeleton variant="dashboard" />}>{dashboard()}</Suspense>
    </>
  );
};

export default AngkaBisnis;

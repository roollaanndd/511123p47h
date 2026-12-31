// iconStyle.tsx — pilihan gaya ikon per portal (v2.10.3; v2.62.0: mode "line"
// memakai ikon garis Kristal untuk setiap id yang dikenal, Lucide hanya cadangan).
//
// Aplikasi Agent/Customer memakai bahasa ikon ilustrasi SurePath. Admin CMS
// adalah alat kerja yang padat data: ilustrasi berwarna di setiap menu, kartu
// dan notifikasi membuatnya terlihat ramai. Di dalam <IconStyleProvider
// value="line"> setiap ModuleIcon/PathyNavIcon merender ikon garis Lucide
// satu warna (mengikuti currentColor), tanpa mengubah satu pun pemanggil.
import React, { createContext, useContext } from 'react';
import {
  LayoutDashboard, Activity, BarChart3, Inbox, Users, UserX, CreditCard, ArrowDownToLine, FileText, ClipboardCheck,
  ShieldAlert, FilePen, FolderOpen, UserCog, Handshake, ScrollText, Coins, Building2, Wrench, Package, Tag,
  Landmark, Percent, Truck, Layers, PieChart, Car, Globe, Image as ImageIcon, Bot, Calculator, MessageSquare,
  MessagesSquare, History, ShieldCheck, Settings, Bell, Receipt, RefreshCcw, HeartPulse, Briefcase, Wallet,
  Sparkles, Circle, Mail, UserPlus, type LucideIcon,
} from 'lucide-react';
import { KristalIcon, kristalNameFor } from './glass/KristalIcon';

export type IconStyle = 'illustrated' | 'line';

const IconStyleContext = createContext<IconStyle>('illustrated');

export const IconStyleProvider: React.FC<{ value: IconStyle; children: React.ReactNode }> = ({ value, children }) => (
  <IconStyleContext.Provider value={value}>{children}</IconStyleContext.Provider>
);

export const useIconStyle = (): IconStyle => useContext(IconStyleContext);

/** Id Icon Manager → ikon garis. Id yang tidak dikenal jatuh ke titik netral. */
export const LINE_ICON: Record<string, LucideIcon> = {
  dashboard: LayoutDashboard,
  ops_console: Activity,
  analytics: BarChart3,
  contact_leads: Inbox,
  user_mgmt: Users,
  account_deletions: UserX,
  users: Users,
  payments: CreditCard,
  withdrawals: ArrowDownToLine,
  policy_orders: FileText,
  policy: FileText,
  offline_policies: FilePen,
  approvals: ClipboardCheck,
  claims_admin: ShieldAlert,
  claims: ShieldAlert,
  endorsements: FilePen,
  documents: FolderOpen,
  agents: UserCog,
  agent_agreements: Handshake,
  tnc_admin: ScrollText,
  commission_ledger: Coins,
  commission: Coins,
  manual_credit: Coins,
  credit_approvals: ClipboardCheck,
  b2b: Building2,
  clients: Briefcase,
  workshops: Wrench,
  product_config: Package,
  product: Package,
  tier_promo: Tag,
  insurers: Landmark,
  ojk_rates: Percent,
  b2b_fleet_rates: Truck,
  b2b_plans: Layers,
  financial: PieChart,
  transactions: Receipt,
  vehicle_pricelist: Car,
  website_editor: Globe,
  portal_icons: ImageIcon,
  ai_admin: Bot,
  ai_finance: Calculator,
  pathy_logs: MessagesSquare,
  pathy_ai: Sparkles,
  wa_crm: MessageSquare,
  email_crm: Mail,
  activity_log: History,
  signup_log: UserPlus,
  security: ShieldCheck,
  settings: Settings,
  notifications: Bell,
  renewal: RefreshCcw,
  family_health: HeartPulse,
  wallet: Wallet,
  car_protection: Car,
  vehicle: Car,
};

export const LineIcon: React.FC<{ id: string; size?: number; className?: string; strokeWidth?: number }> = ({
  id, size = 18, className = '', strokeWidth = 1.75,
}) => {
  // v2.62.0: id yang punya gambar Kristal memakai Kristal (satu set dengan
  // B2B, Portal Asuransi dan Agent App). Lucide hanya cadangan untuk id lain.
  if (kristalNameFor(id)) return <KristalIcon id={id} size={size} strokeWidth={strokeWidth} className={className} />;
  const Icon = LINE_ICON[id] ?? Circle;
  return <Icon size={size} strokeWidth={strokeWidth} className={className} aria-hidden />;
};

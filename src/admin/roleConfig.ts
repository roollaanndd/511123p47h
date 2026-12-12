import { UserRole } from '../../types';

export type AdminWorkspaceKey =
  | 'command'
  | 'ops'
  | 'finance'
  | 'collections'
  | 'marketing'
  | 'support'
  | 'onboarding'
  | 'insurer';

// v2.7.13: ADMIN_WORKSPACE_ROLES and isAdminWorkspaceRole were removed — both
// were exported for the redesign but never imported anywhere (the workspace
// dashboard is resolved solely via getAdminWorkspace in AdminPortal).
const WORKSPACE_BY_ROLE: Record<string, AdminWorkspaceKey> = {
  [UserRole.MASTER_ADMIN]: 'command',
  [UserRole.ADMIN]: 'ops',
  [UserRole.FINANCE]: 'finance',
  [UserRole.FINANCE_MANAGER]: 'finance',
  [UserRole.FINANCE_DIRECTOR]: 'finance',
  [UserRole.INSURANCE_ADMIN]: 'insurer',
  [UserRole.MARKETING]: 'marketing',
};

export function getAdminWorkspace(role?: UserRole | string | null): AdminWorkspaceKey | null {
  if (!role) return null;
  if (role in WORKSPACE_BY_ROLE) {
    return WORKSPACE_BY_ROLE[role];
  }
  // Support common role variants if present
  const r = String(role).toUpperCase();
  if (r === 'COLLECTIONS') return 'collections';
  if (r === 'BUSINESS_SUPPORT' || r === 'SUPPORT' || r === 'CS') return 'support';
  if (r === 'AGENT_REGISTRATIONS' || r === 'ONBOARDING' || r === 'AGENT_ONBOARDING') return 'onboarding';
  return null;
}

export const WORKSPACE_META: Record<AdminWorkspaceKey, { title: string; subtitle: string; accent: string }> = {
  command: { title: 'Command Center', subtitle: 'Pengawasan menyeluruh & keamanan', accent: '#00C16A' },
  ops: { title: 'Ops Command Center', subtitle: 'Operasional harian SurePath', accent: '#1F8F80' },
  finance: { title: 'Finance Workspace', subtitle: 'Komisi, penarikan & rekonsiliasi', accent: '#22C55E' },
  collections: { title: 'Collections Workspace', subtitle: 'Penagihan & aging piutang', accent: '#F59E0B' },
  marketing: { title: 'Marketing Workspace', subtitle: 'Leads, kampanye & pertumbuhan', accent: '#A855F7' },
  support: { title: 'Business Support Workspace', subtitle: 'Tiket, lookup & eskalasi', accent: '#1F8F80' },
  onboarding: { title: 'Agent Onboarding Workspace', subtitle: 'Registrasi, KYC & aktivasi agen', accent: '#F97316' },
  insurer: { title: 'Insurer Liaison Workspace', subtitle: 'Review polis & koordinasi insurer', accent: '#10B981' },
};

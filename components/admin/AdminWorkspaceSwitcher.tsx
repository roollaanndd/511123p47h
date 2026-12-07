import React from 'react';
import { WORKSPACE_META, type AdminWorkspaceKey } from '../../src/admin/roleConfig';

/**
 * v2.8.0 — Pengalih workspace untuk MASTER_ADMIN.
 *
 * Memperbaiki temuan audit high #1: empat dashboard workspace
 * (Collections/Business Support/Agent Onboarding/Marketing) sudah lama
 * terbangun penuh dan memanggil gateway nyata, tapi tidak pernah bisa
 * dijangkau karena role-nya tidak ada di UserRole. Daripada membangun role
 * baru, master admin — pemegang semua akses — kini bisa membuka setiap
 * workspace langsung dari tab dashboard.
 */
const ORDER: AdminWorkspaceKey[] = [
  'command', 'ops', 'finance', 'collections', 'support', 'onboarding', 'marketing', 'insurer',
];

const AdminWorkspaceSwitcher: React.FC<{
  value: AdminWorkspaceKey;
  onChange: (key: AdminWorkspaceKey) => void;
}> = ({ value, onChange }) => (
  <div className="flex flex-wrap gap-1.5 pb-4" role="tablist" aria-label="Pilih workspace">
    {ORDER.map(key => {
      const meta = WORKSPACE_META[key];
      const active = key === value;
      return (
        <button
          key={key}
          type="button"
          role="tab"
          aria-selected={active}
          onClick={() => onChange(key)}
          className={`adm-press inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-2xs font-black uppercase tracking-wider border transition-colors ${
            active
              ? 'bg-ds-admin-forest text-white border-transparent shadow-sm'
              : 'bg-ds-card2 text-ds-ink2 border-ds-border hover:border-ds-admin-forest/40 hover:text-ds-ink'
          }`}
        >
          <span
            aria-hidden="true"
            className="w-2 h-2 rounded-full flex-shrink-0"
            style={{ backgroundColor: active ? '#6EE7B7' : meta.accent }}
          />
          {meta.title.replace(' Workspace', '').replace(' Command Center', '')}
        </button>
      );
    })}
  </div>
);

export default AdminWorkspaceSwitcher;

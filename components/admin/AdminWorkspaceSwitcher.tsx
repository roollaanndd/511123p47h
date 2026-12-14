import React from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { type AdminWorkspaceKey } from '../../src/admin/roleConfig';

/**
 * Pengalih workspace untuk MASTER_ADMIN (v2.8.0, dirapikan v2.10.3):
 * kontrol segmen satu baris, label pendek berbahasa Indonesia, tanpa titik
 * warna-warni. Bergulir horizontal di layar sempit.
 */
const ORDER: { key: AdminWorkspaceKey; label: string }[] = [
  { key: 'command', label: 'Ringkasan' },
  { key: 'ops', label: 'Operasional' },
  { key: 'finance', label: 'Keuangan' },
  { key: 'collections', label: 'Penagihan' },
  { key: 'support', label: 'Dukungan' },
  { key: 'onboarding', label: 'Onboarding agen' },
  { key: 'marketing', label: 'Marketing' },
  { key: 'insurer', label: 'Insurer' },
];

const AdminWorkspaceSwitcher: React.FC<{
  value: AdminWorkspaceKey;
  onChange: (key: AdminWorkspaceKey) => void;
}> = ({ value, onChange }) => {
  const reduce = useReducedMotion();
  return (
    <div className="mb-6 -mx-1 overflow-x-auto no-scrollbar">
      <div className="inline-flex items-center gap-0.5 rounded-[10px] border border-[#EAEAEA] bg-white p-1 mx-1" role="tablist" aria-label="Pilih workspace">
        {ORDER.map(({ key, label }) => {
          const active = key === value;
          return (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onChange(key)}
              className={`relative h-8 whitespace-nowrap rounded-[7px] px-3 text-[13px] font-medium transition-colors ${
                active ? 'text-white' : 'text-neutral-600 hover:text-neutral-900 hover:bg-neutral-100'
              }`}
            >
              {active && (
                <motion.span
                  layoutId="adm-ws-pill"
                  aria-hidden
                  className="absolute inset-0 rounded-[7px] bg-[#187038]"
                  transition={reduce ? { duration: 0 } : { type: 'spring', stiffness: 520, damping: 40 }}
                />
              )}
              <span className="relative">{label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
};

export default AdminWorkspaceSwitcher;

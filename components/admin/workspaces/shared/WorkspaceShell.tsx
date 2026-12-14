import React from 'react';
import { WORKSPACE_META, type AdminWorkspaceKey } from '../../../../src/admin/roleConfig';

interface WorkspaceShellProps {
  workspace: AdminWorkspaceKey;
  userRole: string;
  userName?: string;
  /** Tidak dirender lagi: keluar sudah ada di sidebar (satu pintu). */
  onLogout: () => void;
  children: React.ReactNode;
  actions?: React.ReactNode;
}

/**
 * v2.10.3 — Workspace dirender DI DALAM shell admin (sidebar + header), jadi
 * header kedua (logo "SP", badge peran, tombol Keluar, chip nama) adalah
 * duplikat. Sekarang cukup judul halaman + aksi.
 */
export const WorkspaceShell: React.FC<WorkspaceShellProps> = ({ workspace, children, actions }) => {
  const meta = WORKSPACE_META[workspace];
  return (
    <div className="text-ds-ink">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-[22px] sm:text-2xl font-semibold tracking-[-0.02em] text-[#161616]">
            {meta.title.replace(' Workspace', '')}
          </h1>
          <p className="mt-1 text-[13.5px] text-neutral-500">{meta.subtitle}</p>
        </div>
        {actions && <div className="flex items-center gap-2">{actions}</div>}
      </div>
      {children}
    </div>
  );
};

export default WorkspaceShell;

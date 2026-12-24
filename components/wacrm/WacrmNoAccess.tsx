import React from 'react';
import { Button, EmptyState } from '../ui';

interface Props { name?: string; onGoHome: () => void; onLogout: () => void }

/** Pengguna sudah masuk, tetapi perannya tidak termasuk WACRM_ROLES. */
const WacrmNoAccess: React.FC<Props> = ({ name, onGoHome, onLogout }) => (
  <div className="flex min-h-screen items-center justify-center bg-white px-5">
    <div className="w-full max-w-md rounded-2xl border border-ds-border bg-ds-card p-6 shadow-ds-card">
      <EmptyState
        pose="oops"
        title="Akun ini belum punya akses Pathy Coll"
        description={`${name ? `${name.split(' ')[0]}, ` : ''}minta admin SurePath menambahkan akses, atau kembali ke aplikasi Anda.`}
        action={(
          <div className="mt-2 flex flex-wrap justify-center gap-2">
            <Button onClick={onGoHome}>Kembali ke aplikasi saya</Button>
            <Button variant="secondary" onClick={onLogout}>Keluar</Button>
          </div>
        )}
      />
    </div>
  </div>
);

export default WacrmNoAccess;

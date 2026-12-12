// LinkInsurerModal — tautkan akun Admin Perusahaan Asuransi ke satu insurer
// (v2.18.6).
//
// Kenapa ada: Insurer App (/insurerapp) hanya menerima email yang tercatat
// di insurer, atau akun INSURANCE_ADMIN yang tertaut lewat app_metadata.
// Sebelum ini wizard hanya punya kolom teks "Penanggung Penugasan" yang
// dibuang saat simpan, jadi akun admin asuransi yang sudah dibuat tidak bisa
// masuk Insurer App. Modal ini memperbaiki akun lama tanpa membuat ulang.
import React, { useEffect, useState } from 'react';
import { Building2, Loader2 } from 'lucide-react';
import { AdminModal } from './shared/AdminModal';
import { listActiveInsurers } from '../../services/insurers';
import { linkInsuranceAdmin } from '../../services/users';

interface Props {
  user: { id: string; name: string; email: string; company_name?: string | null };
  onClose: () => void;
  onLinked: (insurer: { id: string; name: string } | null) => void;
}

const LinkInsurerModal: React.FC<Props> = ({ user, onClose, onLinked }) => {
  const [options, setOptions] = useState<Array<{ id: string; name: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [insurerId, setInsurerId] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    void listActiveInsurers().then((list) => {
      if (!alive) return;
      const opts = list.map((i) => ({ id: String(i.id), name: i.name }));
      setOptions(opts);
      // Pilih otomatis bila nama perusahaan di profil cocok dengan satu insurer.
      const match = opts.find((o) => o.name.toLowerCase() === String(user.company_name ?? '').toLowerCase());
      if (match) setInsurerId(match.id);
      setLoading(false);
    });
    return () => { alive = false; };
  }, [user.company_name]);

  const save = async () => {
    if (!insurerId) { setError('Pilih perusahaan asuransi terlebih dulu.'); return; }
    setBusy(true);
    setError(null);
    const res = await linkInsuranceAdmin(user.id, insurerId);
    setBusy(false);
    if (res.error) { setError(res.error); return; }
    onLinked(res.insurer ?? null);
  };

  return (
    <AdminModal
      onClose={onClose}
      dismissible={!busy}
      size="md"
      icon={<Building2 size={18} className="text-emerald-600" />}
      title="Tautkan ke Perusahaan Asuransi"
      subtitle={<><span className="font-semibold text-slate-700 dark:text-ds-ink2">{user.name}</span> · <span className="font-mono text-[11px]">{user.email}</span></>}
      footer={
        <div className="flex gap-2">
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="flex-1 py-2.5 rounded-xl border border-slate-200 dark:border-ds-border text-sm font-semibold text-slate-700 dark:text-ds-ink2 hover:bg-slate-50 dark:hover:bg-white/5 transition-colors disabled:opacity-50"
          >
            Batal
          </button>
          <button
            type="button"
            onClick={save}
            disabled={busy || loading || !insurerId}
            className="flex-1 py-2.5 rounded-xl bg-emerald-700 text-white text-sm font-bold hover:bg-emerald-800 transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
          >
            {busy && <Loader2 size={14} className="animate-spin" />} Simpan tautan
          </button>
        </div>
      }
    >
      <div className="space-y-3">
        <p className="text-sm text-slate-600 dark:text-ds-ink3 leading-relaxed">
          Setelah ditautkan, pengguna ini bisa masuk ke Insurer App di <span className="font-semibold text-slate-800 dark:text-ds-ink2">myinsurepath.com/insurerapp</span> cukup dengan email ini dan kode yang dikirim ke email.
        </p>
        <label className="block">
          <span className="block text-xs font-bold text-slate-600 dark:text-ds-ink3 mb-1.5">Perusahaan Asuransi</span>
          <select
            value={insurerId}
            onChange={(e) => setInsurerId(e.target.value)}
            disabled={loading || busy}
            className="w-full bg-white dark:bg-ds-card2 border border-slate-200 dark:border-ds-border rounded-xl px-3.5 py-2.5 text-sm text-slate-800 dark:text-white focus:outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
          >
            <option value="">{loading ? 'Memuat daftar…' : '— Pilih —'}</option>
            {options.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
          </select>
        </label>
        {error && <p role="alert" className="text-xs font-semibold text-rose-600">{error}</p>}
      </div>
    </AdminModal>
  );
};

export default LinkInsurerModal;

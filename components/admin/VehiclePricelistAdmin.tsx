import React, { useState, useEffect, useCallback } from 'react';
import { Plus, Pencil, Trash2, RefreshCw, Save, X, ToggleLeft, ToggleRight, Database, Upload } from 'lucide-react';
import { supabase } from '../../services/supabaseService';
import { useConfirmDialog, useToast } from '../ui';
import { CAR_DATABASE } from '../../constants';
import PricelistUploadModal from './PricelistUploadModal';
import { FilterBar } from './shared/FilterBar';
import { DataTable, type DataTableColumn } from './shared/DataTable';
import ModuleIcon from '../shared/ModuleIcon';
import LapisAdmin from './shared/LapisAdmin';
import { AdminErrorBanner } from './adminUI';

// ─── Types ────────────────────────────────────────────────────────────────────

interface SpVehicleOverride {
  id: string;
  brand: string;
  model: string;
  ref_year: number;
  list_price_m: number;
  market_value_rp: number;
  discount_rate: number;
  is_active: boolean;
  notes?: string;
  created_at?: string;
  updated_at?: string;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

const fmtIDR = (v: number) => 'Rp ' + new Intl.NumberFormat('id-ID').format(v);
const pct = (v: number) => `${(v * 100).toFixed(1)}%`;

function extractVersions(overrides: SpVehicleOverride[]): string[] {
  const set = new Set<string>();
  overrides.forEach(o => {
    const m = o.notes?.match(/version:([^\s]+)/);
    if (m) set.add(m[1]);
  });
  return Array.from(set).sort().reverse();
}

// ─── Shared UI ────────────────────────────────────────────────────────────────

const SectionLabel: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <p className="text-2xs font-black uppercase tracking-widest text-ds-ink3 mb-1">{children}</p>
);

const inputCls =
  'bg-ds-card2 border border-ds-border rounded-xl px-4 py-3 text-sm font-bold outline-none focus:border-emerald-500/50 w-full text-ds-ink';

const primaryBtn =
  'bg-emerald-500 hover:bg-emerald-400 text-white rounded-xl px-4 py-2.5 font-black text-xs uppercase tracking-widest transition-colors';

const secondaryBtn =
  'bg-ds-card2 border border-ds-border hover:bg-ds-card2 text-ds-ink rounded-xl px-4 py-2.5 font-black text-xs uppercase tracking-widest transition-colors';

const dangerBtn =
  'bg-rose-500/10 text-rose-700 dark:text-rose-300 border border-rose-500/20 hover:bg-rose-500 hover:text-white rounded-xl px-3 py-2 font-black text-xs transition-colors';

const editBtn =
  'bg-ds-card2 border border-ds-border hover:bg-ds-card2 text-ds-ink2 rounded-xl px-3 py-2 font-black text-xs transition-colors';

function vehicleColumns(actions: {
  handleToggle: (ov: SpVehicleOverride) => void;
  setEditTarget: (ov: SpVehicleOverride) => void;
  handleDelete: (id: string) => void;
}): DataTableColumn<SpVehicleOverride>[] {
  return [
    {
      id: 'vehicle',
      header: 'Merek dan model',
      sortAccessor: ov => `${ov.brand} ${ov.model}`,
      cell: ov => (
        <>
          <p className="font-black text-ds-ink">{ov.brand}</p>
          <p className="text-2xs text-ds-ink3">{ov.model}</p>
        </>
      ),
    },
    { id: 'year', header: 'Tahun', sortAccessor: ov => ov.ref_year, cell: ov => <span className="text-ds-ink2 font-bold">{ov.ref_year}</span> },
    {
      id: 'list_price', header: 'Harga daftar', align: 'right', sortAccessor: ov => ov.list_price_m,
      cell: ov => <span className="text-ds-ink2 font-bold">{fmtIDR(ov.list_price_m * 1_000_000)}</span>,
    },
    {
      id: 'market_value', header: 'Harga pasar', align: 'right', sortAccessor: ov => ov.market_value_rp,
      cell: ov => <span className="text-emerald-700 dark:text-emerald-400 font-black">{fmtIDR(ov.market_value_rp)}</span>,
    },
    {
      id: 'discount', header: 'Diskon', align: 'right', sortAccessor: ov => ov.discount_rate,
      cell: ov => <span className="text-amber-800 dark:text-amber-400 font-black">{pct(ov.discount_rate)}</span>,
    },
    {
      id: 'status', header: 'Status', align: 'center', sortAccessor: ov => (ov.is_active ? 1 : 0),
      cell: ov => (
        <button onClick={() => actions.handleToggle(ov)}>
          <span className={`px-2 py-0.5 rounded-full text-2xs font-black uppercase tracking-widest ${ov.is_active ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400' : 'bg-rose-500/10 text-rose-700 dark:text-rose-300'}`}>
            {ov.is_active ? 'Aktif' : 'Nonaktif'}
          </span>
        </button>
      ),
    },
    {
      id: 'actions', header: 'Aksi', align: 'right',
      cell: ov => (
        <div className="flex items-center gap-2 justify-end">
          <button onClick={() => actions.setEditTarget(ov)} className={editBtn}><Pencil size={10} className="inline mr-1" />Ubah</button>
          <button onClick={() => actions.handleDelete(ov.id)} className={dangerBtn}><Trash2 size={10} className="inline mr-1" />Hapus</button>
        </div>
      ),
    },
  ];
}

// ─── Modal ────────────────────────────────────────────────────────────────────

const Modal: React.FC<{ title: string; onClose: () => void; children: React.ReactNode }> = ({
  title, onClose, children,
}) => (
  <LapisAdmin>
  <div className="fixed inset-0 z-50 flex items-center justify-center p-4 mj-latar">
    <div role="dialog" aria-modal="true" aria-label={title} data-gulir="" className="w-full max-w-lg mj-dialog mj-form mj-menu">
      <div className="flex items-center justify-between px-7 pt-7 pb-4 border-b border-ds-border">
        <h2 className="text-ds-ink font-black text-sm uppercase tracking-widest">{title}</h2>
        <button onClick={onClose} className="text-ds-ink3 hover:text-ds-ink transition-colors">
          <X size={18} />
        </button>
      </div>
      <div className="px-7 py-6">{children}</div>
    </div>
  </div>
  </LapisAdmin>
);

// ─── Form ─────────────────────────────────────────────────────────────────────

type FormData = Omit<SpVehicleOverride, 'id' | 'created_at' | 'updated_at'>;

const defaultForm = (): FormData => ({
  brand: '',
  model: '',
  ref_year: new Date().getFullYear(),
  list_price_m: 0,
  market_value_rp: 0,
  discount_rate: 0,
  is_active: true,
  notes: '',
});

interface OverrideModalProps {
  initial?: SpVehicleOverride;
  onSave: (data: FormData) => Promise<void>;
  onClose: () => void;
}

const OverrideModal: React.FC<OverrideModalProps> = ({ initial, onSave, onClose }) => {
  const [form, setForm] = useState<FormData>(
    initial
      ? {
          brand: initial.brand,
          model: initial.model,
          ref_year: initial.ref_year,
          list_price_m: initial.list_price_m,
          market_value_rp: initial.market_value_rp,
          discount_rate: initial.discount_rate,
          is_active: initial.is_active,
          notes: initial.notes ?? '',
        }
      : defaultForm()
  );
  const [saving, setSaving] = useState(false);

  const set = <K extends keyof FormData>(key: K, val: FormData[K]) =>
    setForm(f => ({ ...f, [key]: val }));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.brand.trim() || !form.model.trim()) return;
    setSaving(true);
    await onSave(form);
    setSaving(false);
  };

  return (
    <Modal title={initial ? 'Ubah harga kendaraan' : 'Tambah harga kendaraan'} onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-5">
        <div className="grid grid-cols-2 gap-4">
          <div>
            <SectionLabel>Merek</SectionLabel>
            <input className={inputCls} value={form.brand} onChange={e => set('brand', e.target.value)} placeholder="Toyota" required />
          </div>
          <div>
            <SectionLabel>Model</SectionLabel>
            <input className={inputCls} value={form.model} onChange={e => set('model', e.target.value)} placeholder="Avanza" required />
          </div>
        </div>
        <div>
          <SectionLabel>Tahun</SectionLabel>
          <input type="number" min={1990} max={new Date().getFullYear() + 1} className={inputCls} value={form.ref_year} onChange={e => set('ref_year', parseInt(e.target.value) || new Date().getFullYear())} />
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <SectionLabel>Harga daftar OTR (juta rupiah)</SectionLabel>
            <input type="number" min={0} step={0.1} className={inputCls} value={form.list_price_m} onChange={e => set('list_price_m', parseFloat(e.target.value) || 0)} placeholder="250" />
          </div>
          <div>
            <SectionLabel>Harga pasar (Rp)</SectionLabel>
            <input type="number" min={0} className={inputCls} value={form.market_value_rp} onChange={e => set('market_value_rp', parseInt(e.target.value) || 0)} placeholder="240000000" />
          </div>
        </div>
        <div>
          <SectionLabel>Diskon (%)</SectionLabel>
          <div className="flex items-center gap-3">
            <input type="number" min={0} max={50} step={0.1} className={inputCls} value={(form.discount_rate * 100).toFixed(1)} onChange={e => set('discount_rate', parseFloat(e.target.value) / 100 || 0)} />
            <span className="text-ds-ink3 font-black text-sm">%</span>
          </div>
          <input type="range" min={0} max={50} step={0.1} value={form.discount_rate * 100} onChange={e => set('discount_rate', parseFloat(e.target.value) / 100)} className="w-full h-1.5 rounded-full appearance-none cursor-pointer bg-ds-card2 accent-emerald-500 mt-2" />
        </div>
        <div>
          <SectionLabel>Catatan</SectionLabel>
          <textarea className={`${inputCls} resize-none`} rows={2} value={form.notes} onChange={e => set('notes', e.target.value)} placeholder="Catatan tambahan" />
        </div>
        <div className="flex items-center justify-between">
          <SectionLabel>Status</SectionLabel>
          <button type="button" onClick={() => set('is_active', !form.is_active)} className="flex items-center gap-2 text-xs font-black uppercase tracking-widest">
            {form.is_active ? <ToggleRight size={22} className="text-emerald-700 dark:text-emerald-400" /> : <ToggleLeft size={22} className="text-ds-ink3" />}
            <span className={form.is_active ? 'text-emerald-700 dark:text-emerald-400' : 'text-ds-ink3'}>{form.is_active ? 'Aktif' : 'Nonaktif'}</span>
          </button>
        </div>
        <div className="flex gap-3 pt-2">
          <button type="submit" disabled={saving} className={`${primaryBtn} flex items-center gap-2 flex-1 justify-center`}>
            <Save size={13} /> {saving ? 'Menyimpan…' : 'Simpan'}
          </button>
          <button type="button" onClick={onClose} className={secondaryBtn}>Batal</button>
        </div>
      </form>
    </Modal>
  );
};

// ─── Main Component ───────────────────────────────────────────────────────────

const VehiclePricelistAdmin: React.FC = () => {
  const confirm = useConfirmDialog();
  const toast = useToast();
  const [overrides, setOverrides] = useState<SpVehicleOverride[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAdd, setShowAdd] = useState(false);
  const [editTarget, setEditTarget] = useState<SpVehicleOverride | null>(null);
  const [query, setQuery] = useState('');
  const [syncing, setSyncing] = useState(false);
  const [syncMsg, setSyncMsg] = useState('');
  const [showUpload, setShowUpload] = useState(false);
  const [activeVersion, setActiveVersion] = useState('');
  const [gagal, setGagal] = useState(false);

  const fetchOverrides = useCallback(async () => {
    setLoading(true);
    // Hanya membaca. Dulu daftar yang kosong, atau yang gagal dimuat, langsung
    // diisi harga bawaan begitu halaman ini dibuka; sekarang harga hanya
    // ditulis bila admin memilihnya (v2.96.0).
    const { data, error } = await supabase
      .from('sp_vehicle_overrides')
      .select('*')
      .order('brand')
      .order('model');
    setGagal(!!error);
    if (!error) setOverrides((data ?? []) as SpVehicleOverride[]);
    setLoading(false);
  }, []);

  useEffect(() => { fetchOverrides(); }, [fetchOverrides]);

  const syncFromConstants = async (existing: SpVehicleOverride[]) => {
    setSyncing(true);
    setSyncMsg('Menyamakan…');
    const existingKeys = new Set(existing.map(o => `${o.brand}|${o.model}|${o.ref_year}`));
    const rows: Omit<SpVehicleOverride, 'id' | 'created_at' | 'updated_at'>[] = [];
    for (const car of CAR_DATABASE) {
      for (const [yearStr, price] of Object.entries(car.yearPrices)) {
        const year = Number(yearStr);
        const key = `${car.brand}|${car.modelName}|${year}`;
        if (!existingKeys.has(key)) {
          rows.push({
            brand: car.brand,
            model: car.modelName,
            ref_year: year,
            list_price_m: price,
            market_value_rp: Math.round(price * 1_000_000 * 0.95),
            discount_rate: 0.05,
            is_active: true,
            notes: 'version:constants-seed',
          });
        }
      }
    }
    let inserted = 0;
    const skipped = CAR_DATABASE.reduce((s, c) => s + Object.keys(c.yearPrices).length, 0) - rows.length;
    // Batch insert in chunks of 200
    for (let i = 0; i < rows.length; i += 200) {
      const chunk = rows.slice(i, i + 200);
      const { error } = await supabase.from('sp_vehicle_overrides').insert(chunk);
      if (!error) inserted += chunk.length;
    }
    if (inserted < rows.length) {
      setSyncMsg('');
      toast.error(inserted ? `Baru ${inserted} dari ${rows.length} harga yang tersimpan. Pilih "Ambil harga bawaan" lagi.` : 'Harga bawaan belum tersimpan. Coba lagi.');
    } else setSyncMsg(`Selesai: ${inserted} ditambahkan, ${skipped} sudah ada.`);
    // Directly refresh overrides without triggering another loading flash
    const { data: refreshed } = await supabase
      .from('sp_vehicle_overrides')
      .select('*')
      .order('brand')
      .order('model');
    setOverrides((refreshed ?? []) as SpVehicleOverride[]);
    setSyncing(false);
  };

  const handleSyncClick = async () => {
    const { data, error } = await supabase.from('sp_vehicle_overrides').select('brand,model,ref_year');
    if (error) { toast.error('Harga yang sudah ada belum bisa diperiksa. Coba lagi.'); return; }
    const ada = new Set((data ?? []).map((o) => `${o.brand}|${o.model}|${o.ref_year}`));
    const baru = CAR_DATABASE.flatMap((c) => Object.keys(c.yearPrices).map((th) => `${c.brand}|${c.modelName}|${Number(th)}`)).filter((k) => !ada.has(k)).length;
    if (!baru) { setSyncMsg('Semua harga bawaan sudah ada di daftar.'); return; }
    const ok = await confirm({
      title: `Tambahkan ${baru} harga bawaan?`,
      description: 'Harganya langsung dipakai saat mitra memilih kendaraan. Harga yang sudah ada tidak berubah.',
      confirmLabel: 'Tambahkan',
      cancelLabel: 'Batal',
    });
    if (!ok) return;
    await syncFromConstants((data ?? []) as SpVehicleOverride[]);
  };

  const handleAdd = async (form: FormData) => {
    const { error } = await supabase.from('sp_vehicle_overrides').upsert({ ...form, updated_at: new Date().toISOString() }, { onConflict: 'brand,model,ref_year' });
    if (error) { toast.error('Harga belum tersimpan. Coba lagi.'); return; }
    setShowAdd(false);
    fetchOverrides();
  };

  const handleEdit = async (form: FormData) => {
    if (!editTarget) return;
    const { error } = await supabase.from('sp_vehicle_overrides').update({ ...form, updated_at: new Date().toISOString() }).eq('id', editTarget.id);
    if (error) { toast.error('Perubahan belum tersimpan. Coba lagi.'); return; }
    setEditTarget(null);
    fetchOverrides();
  };

  const handleDelete = async (id: string) => {
    const ok = await confirm({
      title: 'Hapus harga ini?',
      description: 'Harga khusus kendaraan ini dihapus, lalu harga bawaan dipakai lagi.',
      confirmLabel: 'Hapus',
      cancelLabel: 'Batal',
    });
    if (!ok) return;
    const { error } = await supabase.from('sp_vehicle_overrides').delete().eq('id', id);
    if (error) { toast.error('Harga belum terhapus. Coba lagi.'); return; }
    toast.success('Harga dihapus');
    fetchOverrides();
  };

  const handleToggle = async (ov: SpVehicleOverride) => {
    const { error } = await supabase.from('sp_vehicle_overrides').update({ is_active: !ov.is_active, updated_at: new Date().toISOString() }).eq('id', ov.id);
    if (error) { toast.error('Statusnya belum berubah. Coba lagi.'); return; }
    fetchOverrides();
  };

  const versions = extractVersions(overrides);
  const q = query.toLowerCase();
  const filtered = overrides.filter(ov => {
    if (activeVersion && !(ov.notes ?? '').includes(`version:${activeVersion}`)) return false;
    return !q || ov.brand.toLowerCase().includes(q) || ov.model.toLowerCase().includes(q);
  });

  return (
    <div className="space-y-8">
      {showAdd && <OverrideModal onSave={handleAdd} onClose={() => setShowAdd(false)} />}
      {editTarget && <OverrideModal initial={editTarget} onSave={handleEdit} onClose={() => setEditTarget(null)} />}
      {showUpload && (
        <PricelistUploadModal
          versions={versions}
          onClose={() => setShowUpload(false)}
          onDone={() => { fetchOverrides(); }}
        />
      )}

      {/* Header */}
      <div className="flex justify-end">
        <div className="flex items-center gap-3 flex-wrap">
          <button onClick={fetchOverrides} className={`${secondaryBtn} flex items-center gap-2`}>
            <RefreshCw size={12} /> Muat ulang
          </button>
          <button onClick={handleSyncClick} disabled={syncing} className={`${secondaryBtn} flex items-center gap-2`}>
            <Database size={12} /> {syncing ? 'Menyamakan…' : 'Ambil harga bawaan'}
          </button>
          <button onClick={() => setShowUpload(true)} className={`${secondaryBtn} flex items-center gap-2`}>
            <Upload size={12} /> Unggah daftar harga
          </button>
          <button onClick={() => setShowAdd(true)} className={`${primaryBtn} flex items-center gap-2`}>
            <Plus size={13} /> Tambah harga
          </button>
        </div>
      </div>

      {syncMsg && (
        <div className="text-xs font-bold text-emerald-700 dark:text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 rounded-xl px-4 py-3">
          {syncMsg}
        </div>
      )}

      {/* Stats */}
      <div className="flex items-center gap-6 flex-wrap">
        <div className="bg-ds-card2 border border-ds-border rounded-2xl px-5 py-3">
          <p className="text-2xs font-black uppercase tracking-widest text-ds-ink3">Total</p>
          <p className="text-xl font-black text-ds-ink">{overrides.length}</p>
        </div>
        <div className="bg-ds-card2 border border-ds-border rounded-2xl px-5 py-3">
          <p className="text-2xs font-black uppercase tracking-widest text-ds-ink3">Aktif</p>
          <p className="text-xl font-black text-emerald-700 dark:text-emerald-400">{overrides.filter(o => o.is_active).length}</p>
        </div>
        {versions.length > 0 && (
          <div className="bg-ds-card2 border border-ds-border rounded-2xl px-5 py-3">
            <p className="text-2xs font-black uppercase tracking-widest text-ds-ink3">Versi</p>
            <p className="text-xl font-black text-ds-ink">{versions.length}</p>
          </div>
        )}
      </div>

      {/* Filters */}
      <FilterBar
        chips={[]}
        active=""
        onActiveChange={() => {}}
        search={query}
        onSearchChange={setQuery}
        searchPlaceholder="Cari merek atau model"
        extra={versions.length > 0 && (
          <select
            className="bg-ds-card2 border border-ds-border rounded-xl px-4 py-3 text-sm font-bold text-ds-ink outline-none focus:border-emerald-500/50"
            value={activeVersion}
            onChange={e => setActiveVersion(e.target.value)}
          >
            <option value="">Semua versi</option>
            {versions.map(v => <option key={v} value={v}>{v}</option>)}
          </select>
        )}
      />

      {/* Table */}
      {loading ? (
        <div className="text-center py-16 text-ds-ink3 text-sm font-bold">Memuat…</div>
      ) : gagal ? (
        <AdminErrorBanner message="Daftar harga belum bisa dimuat." onRetry={fetchOverrides} />
      ) : filtered.length === 0 ? (
        <div className="text-center py-16 text-ds-ink3 text-sm font-bold flex flex-col items-center gap-4">
          <ModuleIcon id="vehicle_pricelist" size={56} />
          {query || activeVersion ? 'Tidak ada yang cocok dengan saringan ini.' : 'Belum ada harga khusus. Pilih "Tambah harga" atau "Ambil harga bawaan".'}
        </div>
      ) : (
        <DataTable<SpVehicleOverride>
          rows={filtered}
          rowKey={ov => ov.id}
          columns={vehicleColumns({ handleToggle, setEditTarget, handleDelete })}
        />
      )}

      <p className="text-2xs text-ds-ink2 font-bold">
        Harga di sini dipakai lebih dulu daripada harga bawaan saat mitra memilih kendaraan.
      </p>
    </div>
  );
};

export default VehiclePricelistAdmin;

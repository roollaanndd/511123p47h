// Admin › Produk & Tier › Tier & Promo › Target Bulanan (v2.72.0).
//
// Target komisi cair bulanan yang dikejar mitra di Papan peringkat:
//   1. target per tier (MASTER_ADMIN, ADMIN),
//   2. target khusus per mitra yang menang atas tier (MASTER_ADMIN, ADMIN,
//      FINANCE_MANAGER),
//   3. bawaan Rp10.000.000 bila tier belum diatur.
// Semua baca/tulis lewat fungsi Postgres yang mengecek peran sendiri
// (services/agentTargets.ts). Tombol yang tidak boleh dipakai disembunyikan,
// tetapi penjaganya tetap di server.

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Search, Target, UserRound, X } from 'lucide-react';
import { Button, EmptyState, useConfirmDialog, useToast } from '../ui';
import { formatIDR } from '../../src/i18n';
import {
  getAdminAgentTargets, setTierMonthlyTarget, setAgentMonthlyTarget, searchAgentsForTarget,
  parseTargetInput,
  type AdminAgentTargets, type AdminTierTarget, type AgentTargetSearchHit,
} from '../../services/supabaseService';

const inputClass =
  'w-full bg-ds-card border border-ds-border rounded-xl px-3 py-2 text-sm text-ds-ink tabular-nums ' +
  'focus:outline-none focus:border-ds-green disabled:opacity-50';

const toInput = (amount: number | null | undefined) =>
  amount == null ? '' : amount.toLocaleString('id-ID');

// ─── Baris target satu tier ──────────────────────────────────────────────────

const TierTargetRow: React.FC<{
  tier: AdminTierTarget;
  defaultAmount: number;
  canEdit: boolean;
  onSaved: () => void;
}> = ({ tier, defaultAmount, canEdit, onSaved }) => {
  const toast = useToast();
  const [value, setValue] = useState(toInput(tier.monthly_target_amount));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => { setValue(toInput(tier.monthly_target_amount)); }, [tier.monthly_target_amount]);

  const save = async (amount: number | null) => {
    setSaving(true);
    setError('');
    const { error: err } = await setTierMonthlyTarget(tier.code, amount);
    setSaving(false);
    if (err) { setError(err); return; }
    toast.success(amount == null
      ? `Tier ${tier.name} kembali memakai target bawaan.`
      : `Target tier ${tier.name} disimpan: ${formatIDR(amount)}.`);
    onSaved();
  };

  const handleSave = () => {
    const parsed = parseTargetInput(value);
    if (parsed.ok === false) { setError(parsed.error); return; }
    if (parsed.amount === tier.monthly_target_amount) return;
    void save(parsed.amount);
  };

  const effective = tier.monthly_target_amount ?? defaultAmount;
  const inputId = `tier-target-${tier.code}`;

  return (
    <div className="rounded-2xl border border-ds-border bg-ds-card p-4 space-y-3">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-full flex-shrink-0" style={{ background: tier.color }} aria-hidden="true" />
            <p className="text-sm font-bold text-ds-ink truncate">{tier.name}</p>
            {tier.is_default && <span className="text-xs text-ds-ink3">(tier awal)</span>}
          </div>
          <p className="text-xs text-ds-ink3 mt-0.5">{tier.agent_count} mitra di tier ini</p>
        </div>
        <div className="text-right flex-shrink-0">
          <p className="text-sm font-bold text-ds-ink tabular-nums">{formatIDR(effective)}</p>
          <p className="text-xs text-ds-ink3">
            {tier.monthly_target_amount == null ? 'Bawaan' : 'Diatur admin'}
          </p>
        </div>
      </div>

      {canEdit && (
        <div className="space-y-2">
          <label htmlFor={inputId} className="block text-xs font-semibold text-ds-ink2">
            Target per bulan (Rp)
          </label>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              id={inputId}
              type="text"
              inputMode="numeric"
              autoComplete="off"
              placeholder={`Bawaan ${defaultAmount.toLocaleString('id-ID')}`}
              value={value}
              onChange={e => { setValue(e.target.value); setError(''); }}
              onKeyDown={e => { if (e.key === 'Enter') handleSave(); }}
              disabled={saving}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? `${inputId}-err` : undefined}
              className={inputClass}
            />
            <div className="flex gap-2">
              <Button size="sm" onClick={handleSave} loading={saving}>Simpan</Button>
              {tier.monthly_target_amount != null && (
                <Button size="sm" variant="secondary" onClick={() => void save(null)} disabled={saving}>
                  Pakai bawaan
                </Button>
              )}
            </div>
          </div>
          {error && <p id={`${inputId}-err`} className="text-xs text-ds-red">{error}</p>}
        </div>
      )}
    </div>
  );
};

// ─── Form target khusus satu mitra ───────────────────────────────────────────

interface AgentPick { agent_id: string; name: string; agent_code: string | null; tier: string | null }

const AgentOverrideForm: React.FC<{
  initial: (AgentPick & { amount: number | null; note: string | null }) | null;
  tierName: (code: string | null) => string;
  onDone: (saved: boolean) => void;
}> = ({ initial, tierName, onDone }) => {
  const toast = useToast();
  const [picked, setPicked] = useState<AgentPick | null>(initial);
  const [query, setQuery] = useState('');
  const [hits, setHits] = useState<AgentTargetSearchHit[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState('');
  const [amount, setAmount] = useState(toInput(initial?.amount));
  const [note, setNote] = useState(initial?.note ?? '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const seq = useRef(0);

  useEffect(() => {
    if (picked) return;
    const q = query.trim();
    if (q.length < 2) { ++seq.current; setSearching(false); setHits([]); setSearchError(''); return; }
    const mine = ++seq.current;
    const timer = window.setTimeout(async () => {
      setSearching(true);
      const res = await searchAgentsForTarget(q);
      if (mine !== seq.current) return;
      setSearching(false);
      setHits(res.data);
      setSearchError(res.error ?? '');
    }, 300);
    return () => window.clearTimeout(timer);
  }, [query, picked]);

  const handleSave = async () => {
    if (!picked) { setError('Pilih mitra dulu.'); return; }
    const parsed = parseTargetInput(amount);
    if (parsed.ok === false) { setError(parsed.error); return; }
    if (note.trim().length > 300) { setError('Catatan maksimal 300 karakter.'); return; }
    setSaving(true);
    setError('');
    const { error: err } = await setAgentMonthlyTarget(picked.agent_id, parsed.amount, note.trim() || null);
    setSaving(false);
    if (err) { setError(err); return; }
    toast.success(`Target ${picked.name} disimpan: ${formatIDR(parsed.amount)}.`);
    onDone(true);
  };

  return (
    <div className="rounded-2xl border border-ds-green bg-ds-card p-4 space-y-4">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm font-bold text-ds-ink">{initial ? 'Ubah target khusus' : 'Target khusus baru'}</p>
        <button
          type="button"
          onClick={() => onDone(false)}
          className="h-9 w-9 rounded-xl flex items-center justify-center text-ds-ink3 hover:bg-ds-card2"
          aria-label="Tutup form"
        >
          <X size={16} />
        </button>
      </div>

      {picked ? (
        <div className="flex items-center justify-between gap-3 rounded-xl bg-ds-card2 px-3 py-2">
          <div className="flex items-center gap-2 min-w-0">
            <UserRound size={16} className="text-ds-ink3 flex-shrink-0" />
            <div className="min-w-0">
              <p className="text-sm font-semibold text-ds-ink truncate">{picked.name}</p>
              <p className="text-xs text-ds-ink3">{[picked.agent_code, tierName(picked.tier)].filter(Boolean).join(' · ')}</p>
            </div>
          </div>
          {!initial && (
            <Button size="sm" variant="ghost" onClick={() => { setPicked(null); setQuery(''); }}>Ganti</Button>
          )}
        </div>
      ) : (
        <div className="space-y-2">
          <label htmlFor="target-agent-search" className="block text-xs font-semibold text-ds-ink2">
            Cari mitra (nama, kode mitra, atau email)
          </label>
          <div className="relative">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-ds-ink3" aria-hidden="true" />
            <input
              id="target-agent-search"
              type="search"
              autoComplete="off"
              placeholder="Minimal 2 huruf"
              value={query}
              onChange={e => setQuery(e.target.value)}
              className={`${inputClass} pl-9`}
            />
          </div>
          {searchError && <p className="text-xs text-ds-red">{searchError}</p>}
          {searching && <p className="text-xs text-ds-ink3" role="status">Mencari…</p>}
          {!searching && query.trim().length >= 2 && hits.length === 0 && !searchError && (
            <p className="text-xs text-ds-ink3">Tidak ada mitra yang cocok.</p>
          )}
          {hits.length > 0 && (
            <ul className="divide-y divide-ds-border rounded-xl border border-ds-border overflow-hidden">
              {hits.map(h => (
                <li key={h.agent_id}>
                  <button
                    type="button"
                    onClick={() => { setPicked(h); setHits([]); }}
                    className="w-full text-left px-3 py-2.5 hover:bg-ds-card2 focus:bg-ds-card2 focus:outline-none"
                  >
                    <span className="block text-sm font-semibold text-ds-ink">{h.name}</span>
                    <span className="block text-xs text-ds-ink3">{[h.agent_code, tierName(h.tier)].filter(Boolean).join(' · ')}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="target-agent-amount" className="block text-xs font-semibold text-ds-ink2 mb-1">Target per bulan (Rp)</label>
          <input
            id="target-agent-amount"
            type="text"
            inputMode="numeric"
            autoComplete="off"
            placeholder="mis. 25.000.000"
            value={amount}
            onChange={e => { setAmount(e.target.value); setError(''); }}
            className={inputClass}
          />
        </div>
        <div>
          <label htmlFor="target-agent-note" className="block text-xs font-semibold text-ds-ink2 mb-1">Catatan (tidak tampil ke mitra)</label>
          <input
            id="target-agent-note"
            type="text"
            maxLength={300}
            placeholder="mis. Target khusus kuartal 1"
            value={note}
            onChange={e => setNote(e.target.value)}
            className={inputClass}
          />
        </div>
      </div>

      {error && <p className="text-xs text-ds-red" role="alert">{error}</p>}

      <div className="flex gap-2">
        <Button size="sm" onClick={handleSave} loading={saving} disabled={!picked}>Simpan target</Button>
        <Button size="sm" variant="secondary" onClick={() => onDone(false)} disabled={saving}>Batal</Button>
      </div>
    </div>
  );
};

// ─── Tab utama ───────────────────────────────────────────────────────────────

const AgentTargetsTab: React.FC = () => {
  const toast = useToast();
  const confirm = useConfirmDialog();
  const [data, setData] = useState<AdminAgentTargets | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [form, setForm] = useState<null | 'new' | AdminAgentTargets['overrides'][number]>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const res = await getAdminAgentTargets();
    setData(res.data);
    setLoadError(res.error ?? '');
    setLoading(false);
  }, []);

  useEffect(() => { void load(); }, [load]);

  const tierName = useCallback((code: string | null) => {
    if (!code) return '';
    return data?.tiers.find(t => t.code === code)?.name ?? code;
  }, [data]);

  const removeOverride = async (o: AdminAgentTargets['overrides'][number]) => {
    const ok = await confirm({
      title: `Hapus target khusus ${o.name}?`,
      description: `${o.name} kembali mengikuti target tier ${tierName(o.tier) || 'mitra'}.`,
      confirmLabel: 'Hapus target khusus',
      variant: 'danger',
    });
    if (!ok) return;
    const { error } = await setAgentMonthlyTarget(o.agent_id, null, null);
    if (error) { toast.error(error); return; }
    toast.success(`${o.name} kembali mengikuti target tier.`);
    void load();
  };

  if (loading && !data) {
    return (
      <div className="flex justify-center py-16" role="status" aria-label="Memuat target">
        <div className="w-8 h-8 rounded-full border-4 border-ds-green-tint border-t-ds-green animate-spin motion-reduce:animate-none" />
      </div>
    );
  }

  if (!data) {
    return (
      <EmptyState
        pose="oops"
        title="Target belum bisa dimuat"
        description={loadError || 'Coba lagi sebentar lagi.'}
        action={<Button size="sm" variant="secondary" onClick={() => void load()}>Coba lagi</Button>}
      />
    );
  }

  return (
    <div className="space-y-8">
      <div className="rounded-2xl border border-ds-border bg-ds-card2 p-4 space-y-1">
        <p className="text-sm font-bold text-ds-ink flex items-center gap-2">
          <Target size={16} className="text-ds-green" aria-hidden="true" /> Cara kerja target bulanan
        </p>
        <p className="text-xs text-ds-ink2 leading-relaxed">
          Target ini dikejar mitra di Papan peringkat, dibandingkan dengan komisi yang cair bulan berjalan.
          Bila mitra punya target khusus, itu yang dipakai. Bila tidak, dipakai target tiernya. Tier yang belum
          diatur memakai target bawaan {formatIDR(data.default_amount)}.
        </p>
        <p className="text-xs text-ds-ink3">Target hanya untuk tampilan. Komisi, koin dan tier mitra tidak berubah.</p>
      </div>

      <section className="space-y-3" aria-labelledby="target-tier-heading">
        <div>
          <h3 id="target-tier-heading" className="text-base font-bold text-ds-ink">Target per tier</h3>
          {!data.can_edit_tiers && (
            <p className="text-xs text-ds-ink3 mt-0.5">Hanya Master Admin dan Admin yang bisa mengubah target tier.</p>
          )}
        </div>
        {data.tiers.length === 0 ? (
          <EmptyState size="sm" title="Belum ada tier aktif" description="Buat tier di tab Tier Mitra dulu." />
        ) : (
          <div className="grid gap-3 lg:grid-cols-2">
            {data.tiers.map(t => (
              <TierTargetRow
                key={t.code}
                tier={t}
                defaultAmount={data.default_amount}
                canEdit={data.can_edit_tiers}
                onSaved={() => void load()}
              />
            ))}
          </div>
        )}
      </section>

      <section className="space-y-3" aria-labelledby="target-agent-heading">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h3 id="target-agent-heading" className="text-base font-bold text-ds-ink">Target khusus per mitra</h3>
            <p className="text-xs text-ds-ink3 mt-0.5">Menang atas target tier untuk mitra itu saja.</p>
          </div>
          {data.can_edit_agents && form === null && (
            <Button size="sm" onClick={() => setForm('new')}>Tambah target khusus</Button>
          )}
        </div>

        {form !== null && (
          <AgentOverrideForm
            key={form === 'new' ? 'new' : form.agent_id}
            initial={form === 'new' ? null : {
              agent_id: form.agent_id, name: form.name, agent_code: form.agent_code, tier: form.tier,
              amount: form.monthly_target_amount, note: form.note,
            }}
            tierName={tierName}
            onDone={saved => { setForm(null); if (saved) void load(); }}
          />
        )}

        {data.overrides.length === 0 ? (
          <EmptyState
            size="sm"
            title="Belum ada target khusus"
            description="Semua mitra mengikuti target tiernya."
          />
        ) : (
          <ul className="divide-y divide-ds-border rounded-2xl border border-ds-border bg-ds-card overflow-hidden">
            {data.overrides.map(o => (
              <li key={o.agent_id} className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4 px-4 py-3">
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-ds-ink truncate">{o.name}</p>
                  <p className="text-xs text-ds-ink3">
                    {[o.agent_code, tierName(o.tier)].filter(Boolean).join(' · ')}
                    {o.note ? ` · ${o.note}` : ''}
                  </p>
                </div>
                <p className="text-sm font-bold text-ds-ink tabular-nums">{formatIDR(o.monthly_target_amount)}</p>
                {data.can_edit_agents && (
                  <div className="flex gap-2">
                    <Button size="sm" variant="secondary" onClick={() => setForm(o)}>Ubah</Button>
                    <Button size="sm" variant="ghost" onClick={() => void removeOverride(o)}>Hapus</Button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
};

export default AgentTargetsTab;

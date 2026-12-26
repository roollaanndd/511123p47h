// v2.20.0 — Keuangan › Pendapatan Asuransi.
//
// 1. Tarif per asuransi: komisi OJK dan pendapatan tambahan yang diterima
//    SurePath (persen dari premi dasar + perluasan, sebelum diskon). Tarif baru
//    berlaku mulai tanggal yang diisi; order lama tetap memakai angka yang
//    dikunci saat order dibuat.
// 2. Laporan per order untuk akuntansi dan pajak, dengan ekspor CSV. Order
//    yang belum punya catatan ditandai dan bisa dicatat dengan tarif yang
//    berlaku pada tanggal order.
//
// v2.22.1 — dua tampilan:
//   mode="config"  → Admin › Asuransi › Pendapatan SurePath: satu-satunya
//                    tempat MENGATUR tarif (MASTER_ADMIN/ADMIN).
//   mode="finance" → Keuangan › Pendapatan Asuransi: tarif hanya dibaca +
//                    laporan nominal per polis (role finance).
// Angka ini tidak pernah tampil di aplikasi agen, mitra, B2B, nasabah atau
// portal asuransi (gateway menolak role lain; tabelnya deny-all).
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Download, Pencil, RefreshCw } from 'lucide-react';
import {
  capturePolicyRevenue,
  getPolicyRevenueReport,
  listInsurerFinanceTerms,
  summarizePolicyRevenue,
  upsertInsurerFinanceTerms,
  type FinanceInsurer,
  type InsurerFinanceTerms,
  type PolicyRevenueRow,
} from '../../services/financeRevenue';
import { sanitizeAdminCsvCell } from '../../services/adminSecurity';
import { formatIDR } from '../car-wizard/WizardUI';
import { useToast } from '../ui';

const jakartaToday = () => new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10);
const monthStart = () => `${jakartaToday().slice(0, 8)}01`;
const pct = (rate: number | null | undefined) => `${Math.round(Number(rate ?? 0) * 10_000) / 100}%`;

const inputCls = 'w-full rounded-xl border border-ds-border bg-ds-card px-3 py-2 text-sm text-ds-ink focus:outline-none focus:ring-2 focus:ring-emerald-500/40';
const labelCls = 'block text-2xs font-black uppercase tracking-widest text-ds-ink3 mb-1';

function currentTerms(terms: InsurerFinanceTerms[], insurerId: string): InsurerFinanceTerms | null {
  const today = jakartaToday();
  return terms
    .filter(t => t.insurer_id === insurerId && t.product_type === 'ALL' && t.effective_from <= today)
    .sort((a, b) => b.effective_from.localeCompare(a.effective_from))[0] ?? null;
}

function exportRevenueCsv(rows: PolicyRevenueRow[], from: string, to: string) {
  if (rows.length === 0) return;
  const columns: Array<[string, (r: PolicyRevenueRow) => string | number]> = [
    ['Tanggal Order', r => r.created_at?.slice(0, 10) ?? ''],
    ['No. Order', r => r.order_number ?? r.order_id],
    ['No. Polis', r => r.policy_number ?? ''],
    ['Status', r => r.status ?? ''],
    ['Asuransi', r => r.insurer_name ?? ''],
    ['Produk', r => r.product_name ?? ''],
    ['Tercatat', r => (r.revenue ? 'YA' : 'BELUM')],
    ['Premi Dasar + Perluasan', r => r.revenue?.premium_basis ?? ''],
    ['Biaya Polis', r => r.revenue?.policy_cost ?? ''],
    ['Materai', r => r.revenue?.stamp_duty ?? ''],
    ['Biaya Lain', r => r.revenue?.other_fees ?? ''],
    ['Diskon Nasabah', r => r.revenue?.discount_amount ?? ''],
    ['Total Dibayar Nasabah', r => r.revenue?.total_payable ?? ''],
    ['Tarif komisi OJK', r => (r.revenue ? r.revenue.ojk_commission_rate : '')],
    ['Komisi OJK', r => r.revenue?.ojk_commission_amount ?? ''],
    ['Tarif Pendapatan Tambahan', r => (r.revenue ? r.revenue.additional_income_rate : '')],
    ['Pendapatan Tambahan', r => r.revenue?.additional_income_amount ?? ''],
    ['Komisi Mitra', r => r.revenue?.agent_commission_amount ?? ''],
    ['Koin Dasar', r => r.revenue?.coin_reward ?? ''],
    ['Dicatat Pada', r => r.revenue?.captured_at ?? ''],
    ['Sumber Catatan', r => r.revenue?.source ?? ''],
  ];
  const csv = [
    columns.map(([name]) => sanitizeAdminCsvCell(name)).join(','),
    ...rows.map(r => columns.map(([, get]) => sanitizeAdminCsvCell(get(r))).join(',')),
  ].join('\r\n');
  const blob = new Blob([String.fromCharCode(65279), csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `pendapatan_asuransi_${from}_${to}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

interface EditState { insurer: FinanceInsurer; ojk: string; additional: string; effectiveFrom: string; notes: string }

interface InsurerRevenueSectionProps {
  mode?: 'finance' | 'config';
}

const InsurerRevenueSection: React.FC<InsurerRevenueSectionProps> = ({ mode = 'finance' }) => {
  const canEdit = mode === 'config';
  const showReport = mode === 'finance';
  const toast = useToast();
  const [insurers, setInsurers] = useState<FinanceInsurer[]>([]);
  const [terms, setTerms] = useState<InsurerFinanceTerms[]>([]);
  const [termsLoading, setTermsLoading] = useState(true);
  const [termsError, setTermsError] = useState<string | null>(null);
  const [edit, setEdit] = useState<EditState | null>(null);
  const [savingTerms, setSavingTerms] = useState(false);

  const [from, setFrom] = useState(monthStart());
  const [to, setTo] = useState(jakartaToday());
  const [insurerFilter, setInsurerFilter] = useState('');
  const [rows, setRows] = useState<PolicyRevenueRow[]>([]);
  const [truncated, setTruncated] = useState(false);
  const [reportLoading, setReportLoading] = useState(false);
  const [reportError, setReportError] = useState<string | null>(null);
  const [capturing, setCapturing] = useState(false);

  const loadTerms = useCallback(async () => {
    setTermsLoading(true);
    const res = await listInsurerFinanceTerms();
    setInsurers(res.insurers);
    setTerms(res.terms);
    setTermsError(res.error ?? null);
    setTermsLoading(false);
  }, []);

  const loadReport = useCallback(async () => {
    setReportLoading(true);
    const res = await getPolicyRevenueReport({ from, to, ...(insurerFilter ? { insurer_id: insurerFilter } : {}) });
    setRows(res.rows);
    setTruncated(res.truncated);
    setReportError(res.error ?? null);
    setReportLoading(false);
  }, [from, to, insurerFilter]);

  useEffect(() => { void loadTerms(); }, [loadTerms]);
  useEffect(() => { if (showReport) void loadReport(); }, [loadReport, showReport]);

  const summary = useMemo(() => summarizePolicyRevenue(rows), [rows]);
  const sortedInsurers = useMemo(
    () => [...insurers].sort((a, b) => Number(b.is_active ?? false) - Number(a.is_active ?? false) || a.name.localeCompare(b.name)),
    [insurers],
  );

  const openEdit = (insurer: FinanceInsurer) => {
    const t = currentTerms(terms, insurer.id);
    setEdit({
      insurer,
      ojk: t ? String(Math.round(t.ojk_commission_rate * 10_000) / 100) : '',
      additional: t ? String(Math.round(t.additional_income_rate * 10_000) / 100) : '',
      effectiveFrom: jakartaToday(),
      notes: '',
    });
  };

  const saveTerms = async () => {
    if (!edit) return;
    const ojk = Number(edit.ojk);
    const additional = Number(edit.additional);
    if (edit.ojk.trim() === '' || edit.additional.trim() === '' || !Number.isFinite(ojk) || !Number.isFinite(additional) || ojk < 0 || ojk > 100 || additional < 0 || additional > 100) {
      toast.error('Isi kedua persentase dengan angka 0 sampai 100.');
      return;
    }
    setSavingTerms(true);
    const res = await upsertInsurerFinanceTerms({
      insurer_id: edit.insurer.id,
      ojk_commission_pct: ojk,
      additional_income_pct: additional,
      effective_from: edit.effectiveFrom,
      notes: edit.notes.trim() || undefined,
    });
    setSavingTerms(false);
    if (res.error) { toast.error(res.error); return; }
    toast.success(`Tarif ${edit.insurer.name} disimpan, berlaku mulai ${edit.effectiveFrom}.`);
    setEdit(null);
    void loadTerms();
  };

  const missingIds = rows.filter(r => !r.revenue && r.insurer_id).map(r => r.order_id);
  const captureMissing = async () => {
    if (missingIds.length === 0) return;
    setCapturing(true);
    const res = await capturePolicyRevenue(missingIds.slice(0, 500));
    setCapturing(false);
    if (res.error) { toast.error(res.error); return; }
    toast.success(`${res.captured} order dicatat dengan tarif yang berlaku pada tanggal order.`);
    void loadReport();
  };

  return (
    <div className="space-y-8">
      {/* Tarif per asuransi */}
      <section className="bg-ds-card2 border border-ds-border rounded-[2rem] overflow-hidden">
        <div className="px-6 py-5 border-b border-ds-border">
          <h3 className="text-sm font-black text-ds-ink">Tarif pendapatan per asuransi</h3>
          <p className="text-xs text-ds-ink3 mt-1 max-w-2xl">
            Persentase dari premi dasar + perluasan (termasuk loading), sebelum diskon nasabah dan tanpa biaya polis atau materai.
            Perubahan berlaku untuk order mulai tanggal yang diisi; angka order lama tidak berubah.
          </p>
          {!canEdit && (
            <p className="text-xs text-ds-ink3 mt-2 max-w-2xl">
              Tarif diatur di menu <span className="font-bold text-ds-ink">Perusahaan asuransi, bagian Pendapatan SurePath</span>. Di sini hanya ditampilkan.
            </p>
          )}
        </div>
        {termsLoading ? (
          <div className="p-6 text-xs text-ds-ink3">Memuat tarif…</div>
        ) : termsError ? (
          <div className="p-6 text-xs text-rose-700 dark:text-rose-300" role="alert">Tarif gagal dimuat: {termsError}</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs min-w-[640px]">
              <thead>
                <tr className="text-ds-ink3 text-2xs font-black uppercase tracking-widest border-b border-ds-border">
                  <th className="px-6 py-3 text-left">Asuransi</th>
                  <th className="px-6 py-3 text-right">Komisi OJK</th>
                  <th className="px-6 py-3 text-right">Pendapatan tambahan</th>
                  <th className="px-6 py-3 text-left">Berlaku sejak</th>
                  <th className="px-6 py-3" />
                </tr>
              </thead>
              <tbody>
                {sortedInsurers.map(ins => {
                  const t = currentTerms(terms, ins.id);
                  return (
                    <tr key={ins.id} className="border-b border-ds-border last:border-0">
                      <td className="px-6 py-3 font-bold text-ds-ink">
                        {ins.name}
                        {!ins.is_active && <span className="ml-2 text-2xs font-black uppercase text-ds-ink3">nonaktif</span>}
                      </td>
                      <td className="px-6 py-3 text-right tabular-nums">{t ? pct(t.ojk_commission_rate) : <span className="text-amber-700 dark:text-amber-300">Belum diisi</span>}</td>
                      <td className="px-6 py-3 text-right tabular-nums">{t ? pct(t.additional_income_rate) : '—'}</td>
                      <td className="px-6 py-3 text-ds-ink3">{t?.effective_from ?? '—'}</td>
                      <td className="px-6 py-3 text-right">
                        {canEdit && <button
                          type="button"
                          onClick={() => openEdit(ins)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-ds-border text-2xs font-bold text-emerald-700 dark:text-emerald-400 hover:bg-emerald-500/10"
                          aria-label={`Ubah tarif ${ins.name}`}
                        >
                          <Pencil className="w-3 h-3" /> Ubah
                        </button>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {canEdit && edit && (
          <div className="border-t border-ds-border p-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4 bg-ds-card">
            <p className="sm:col-span-2 lg:col-span-4 text-sm font-black text-ds-ink">Tarif {edit.insurer.name}</p>
            <label>
              <span className={labelCls}>Komisi OJK (%)</span>
              <input className={inputCls} inputMode="decimal" value={edit.ojk} onChange={e => setEdit({ ...edit, ojk: e.target.value })} />
            </label>
            <label>
              <span className={labelCls}>Pendapatan tambahan (%)</span>
              <input className={inputCls} inputMode="decimal" value={edit.additional} onChange={e => setEdit({ ...edit, additional: e.target.value })} />
            </label>
            <label>
              <span className={labelCls}>Berlaku mulai</span>
              <input type="date" className={inputCls} value={edit.effectiveFrom} onChange={e => setEdit({ ...edit, effectiveFrom: e.target.value })} />
            </label>
            <label>
              <span className={labelCls}>Catatan (opsional)</span>
              <input className={inputCls} maxLength={500} value={edit.notes} onChange={e => setEdit({ ...edit, notes: e.target.value })} placeholder="Misalnya nomor addendum PKS" />
            </label>
            <div className="sm:col-span-2 lg:col-span-4 flex gap-2 justify-end">
              <button type="button" onClick={() => setEdit(null)} className="px-4 py-2 rounded-xl border border-ds-border text-xs font-bold text-ds-ink3">Batal</button>
              <button type="button" onClick={saveTerms} disabled={savingTerms} className="px-4 py-2 rounded-xl bg-emerald-500 text-white text-xs font-bold disabled:opacity-50">
                {savingTerms ? 'Menyimpan…' : 'Simpan tarif'}
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Laporan per order */}
      {showReport && <section className="bg-ds-card2 border border-ds-border rounded-[2rem] overflow-hidden">
        <div className="px-6 py-5 border-b border-ds-border flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div>
            <h3 className="text-sm font-black text-ds-ink">Laporan pendapatan per polis</h3>
            <p className="text-xs text-ds-ink3 mt-1">Angkanya dikunci saat order dibuat. Tanggal memakai WIB.</p>
          </div>
          <div className="flex flex-wrap items-end gap-3">
            <label>
              <span className={labelCls}>Dari</span>
              <input type="date" className={inputCls} value={from} max={to} onChange={e => setFrom(e.target.value)} />
            </label>
            <label>
              <span className={labelCls}>Sampai</span>
              <input type="date" className={inputCls} value={to} min={from} onChange={e => setTo(e.target.value)} />
            </label>
            <label>
              <span className={labelCls}>Asuransi</span>
              <select className={inputCls} value={insurerFilter} onChange={e => setInsurerFilter(e.target.value)}>
                <option value="">Semua</option>
                {sortedInsurers.map(i => <option key={i.id} value={i.id}>{i.name}</option>)}
              </select>
            </label>
            <button
              type="button"
              onClick={() => exportRevenueCsv(rows, from, to)}
              disabled={rows.length === 0}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-ds-border text-xs font-bold text-emerald-700 dark:text-emerald-400 hover:bg-emerald-500/10 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <Download className="w-3.5 h-3.5" /> Unduh CSV
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 p-6">
          {[
            { label: 'Premi dasar + perluasan', value: formatIDR(summary.premium) },
            { label: 'Komisi OJK', value: formatIDR(summary.ojk) },
            { label: 'Pendapatan tambahan', value: formatIDR(summary.additional) },
            { label: 'Komisi mitra', value: formatIDR(summary.agent) },
          ].map(k => (
            <div key={k.label} className="rounded-2xl border border-ds-border bg-ds-card p-4">
              <p className="text-2xs font-black uppercase tracking-widest text-ds-ink3">{k.label}</p>
              <p className="text-lg font-black text-ds-ink tabular-nums mt-1">{k.value}</p>
            </div>
          ))}
        </div>

        {summary.missing > 0 && (
          <div className="mx-6 mb-4 rounded-xl border border-amber-200 bg-amber-50 dark:border-amber-500/30 dark:bg-amber-500/10 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-amber-900 dark:text-amber-100" role="status">
            <span>{summary.missing} order belum tercatat (dibuat sebelum pencatatan aktif). Total di atas belum termasuk order ini.</span>
            <button
              type="button"
              onClick={captureMissing}
              disabled={capturing || missingIds.length === 0}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-600 text-white font-bold disabled:opacity-50"
            >
              <RefreshCw className={`w-3 h-3 ${capturing ? 'animate-spin' : ''}`} /> Catat sekarang
            </button>
          </div>
        )}
        {truncated && (
          <p className="mx-6 mb-4 text-xs text-amber-800 dark:text-amber-200">Hanya 5.000 order pertama yang ditampilkan. Persempit rentang tanggal.</p>
        )}

        {reportLoading ? (
          <div className="p-6 text-xs text-ds-ink3">Memuat laporan…</div>
        ) : reportError ? (
          <div className="p-6 text-xs text-rose-700 dark:text-rose-300" role="alert">Laporan gagal dimuat: {reportError}</div>
        ) : rows.length === 0 ? (
          <div className="p-6 text-xs text-ds-ink3">Tidak ada order pada periode ini.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs min-w-[880px]">
              <thead>
                <tr className="text-ds-ink3 text-2xs font-black uppercase tracking-widest border-b border-ds-border">
                  <th className="px-6 py-3 text-left">Order</th>
                  <th className="px-6 py-3 text-left">Asuransi</th>
                  <th className="px-6 py-3 text-left">Status</th>
                  <th className="px-6 py-3 text-right">Premi dasar</th>
                  <th className="px-6 py-3 text-right">Komisi OJK</th>
                  <th className="px-6 py-3 text-right">Tambahan</th>
                  <th className="px-6 py-3 text-right">Komisi mitra</th>
                </tr>
              </thead>
              <tbody>
                {rows.slice(0, 200).map(r => (
                  <tr key={r.order_id} className="border-b border-ds-border last:border-0">
                    <td className="px-6 py-3">
                      <p className="font-bold text-ds-ink">{r.order_number ?? r.order_id.slice(0, 8)}</p>
                      <p className="text-2xs text-ds-ink3">{r.created_at?.slice(0, 10)}</p>
                    </td>
                    <td className="px-6 py-3">{r.insurer_name ?? '—'}</td>
                    <td className="px-6 py-3 text-ds-ink3">{r.status ?? '—'}</td>
                    {r.revenue ? (
                      <>
                        <td className="px-6 py-3 text-right tabular-nums">{formatIDR(r.revenue.premium_basis)}</td>
                        <td className="px-6 py-3 text-right tabular-nums">{formatIDR(r.revenue.ojk_commission_amount)} <span className="text-ds-ink3">({pct(r.revenue.ojk_commission_rate)})</span></td>
                        <td className="px-6 py-3 text-right tabular-nums">{formatIDR(r.revenue.additional_income_amount)} <span className="text-ds-ink3">({pct(r.revenue.additional_income_rate)})</span></td>
                        <td className="px-6 py-3 text-right tabular-nums">{formatIDR(r.revenue.agent_commission_amount)}</td>
                      </>
                    ) : (
                      <td colSpan={4} className="px-6 py-3 text-right text-amber-700 dark:text-amber-300 font-bold">Belum tercatat</td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
            {rows.length > 200 && <p className="px-6 py-3 text-2xs text-ds-ink3">Menampilkan 200 dari {rows.length} order. Unduh CSV untuk semuanya.</p>}
          </div>
        )}
      </section>}
    </div>
  );
};

export default InsurerRevenueSection;

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Building2, CalendarClock, CheckCircle2, Info, Loader2, RefreshCw, Send, ShieldCheck, XCircle } from 'lucide-react';
import { useToast } from '../ui';
import { GlassSkeletonCard } from '../shared/glass';
import {
  listInsurerB2BSubmissions,
  submitInsurerB2BDecision,
  type InsurerB2BSubmissionAssignment,
} from '../../services/insurerService';
import { safeExternalUrl } from '../../services/opsInsurerSecurity';
import { namaProdukB2B } from '../../services/berkas';
import { triggerAdminRipple } from '../admin/dashboard/ui';

interface Props {
  authToken: string;
  refreshTick: number;
}

const defaultValidity = () => {
  const d = new Date();
  d.setDate(d.getDate() + 14);
  return d.toISOString().slice(0, 10);
};

// v2.55.0 — label rincian pengajuan dalam bahasa yang dibaca underwriter;
// periode pertanggungan ditaruh paling atas.
const FIELD_LABELS: Record<string, string> = {
  coverage_start: 'Tanggal efektif',
  policy_term: 'Masa pertanggungan',
  vehicle_condition: 'Kondisi kendaraan',
  num_vehicles: 'Jumlah kendaraan',
  vehicle_types: 'Jenis kendaraan',
  fleet_value: 'Nilai armada',
  coverage_type: 'Jenis pertanggungan',
  locations: 'Lokasi operasional',
  bond_type: 'Jenis jaminan',
  project_name: 'Nama proyek',
  project_owner: 'Pemilik proyek',
  contract_value: 'Nilai kontrak',
  bond_amount: 'Nilai jaminan',
  bond_period: 'Periode jaminan (hari)',
  num_employees: 'Jumlah karyawan',
  age_min: 'Usia min.',
  age_max: 'Usia maks.',
  dependants: 'Tanggungan',
  benefit_plan: 'Paket manfaat',
  claim_limit: 'Limit klaim per orang',
};
const FIELD_ORDER = ['coverage_start', 'policy_term', 'vehicle_condition'];
const MONEY_KEYS = new Set(['fleet_value', 'contract_value', 'bond_amount', 'claim_limit']);
const fieldLabel = (key: string) => FIELD_LABELS[key] ?? key.replace(/_/g, ' ');
const fieldValue = (key: string, value: unknown) => {
  if (MONEY_KEYS.has(key) && Number.isFinite(Number(value))) return `Rp ${Number(value).toLocaleString('id-ID')}`;
  if (key === 'coverage_start' && typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return new Date(`${value}T00:00:00`).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
  }
  return String(value);
};

const STATUS: Record<string, string> = { ASSIGNED: 'Perlu jawaban', REQUEST_INFO: 'Dokumen diminta', QUOTED: 'Ditawarkan', DECLINED: 'Ditolak' };

const safeSummary = (data: Record<string, unknown> | null | undefined) => Object.entries(data ?? {})
  .filter(([key, value]) => !key.startsWith('__') && key !== 'documents' && ['string', 'number', 'boolean'].includes(typeof value) && String(value).trim() !== '')
  .sort(([a], [b]) => {
    const ia = FIELD_ORDER.indexOf(a); const ib = FIELD_ORDER.indexOf(b);
    return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
  })
  .slice(0, 14);

const InsurerB2BRequests: React.FC<Props> = ({ authToken, refreshTick }) => {
  const toast = useToast();
  const [items, setItems] = useState<InsurerB2BSubmissionAssignment[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [decision, setDecision] = useState<'QUOTE' | 'REQUEST_INFO' | 'DECLINE'>('QUOTE');
  const [premium, setPremium] = useState('');
  const [validUntil, setValidUntil] = useState(defaultValidity);
  const [terms, setTerms] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setLoadError(false);
    try {
      setItems(await listInsurerB2BSubmissions(authToken));
    } catch (error) {
      console.error('Insurer B2B queue load failed:', error);
      setLoadError(true);
    } finally {
      if (!silent) setLoading(false);
    }
  }, [authToken]);

  useEffect(() => { void load(false); }, [load, refreshTick]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      void load(true);
    }, 60000);
    return () => window.clearInterval(timer);
  }, [load]);

  const selected = useMemo(() => items.find(item => item.id === selectedId) ?? null, [items, selectedId]);
  const pendingCount = items.filter(item => item.status === 'ASSIGNED' || item.status === 'REQUEST_INFO').length;

  const resetForm = () => {
    setSelectedId(null);
    setDecision('QUOTE');
    setPremium('');
    setValidUntil(defaultValidity());
    setTerms('');
    setNotes('');
  };

  const submit = async () => {
    if (!selected || submitting) return;
    const amount = Number(premium);
    if (decision === 'QUOTE' && (!Number.isFinite(amount) || amount <= 0)) {
      toast.error('Masukkan premi yang valid dan lebih besar dari nol.');
      return;
    }
    if (decision === 'QUOTE' && (!validUntil || validUntil <= new Date().toISOString().slice(0, 10))) {
      toast.error('Tanggal berlaku penawaran harus di masa depan.');
      return;
    }
    if (decision !== 'QUOTE' && notes.trim().length < 5) {
      toast.error('Catatan wajib diisi minimal 5 karakter.');
      return;
    }

    setSubmitting(true);
    try {
      await submitInsurerB2BDecision(authToken, selected.id, {
        decision,
        premiumAmount: decision === 'QUOTE' ? amount : undefined,
        validUntil: decision === 'QUOTE' ? validUntil : undefined,
        terms: decision === 'QUOTE' ? terms : undefined,
        coverageDetails: decision === 'QUOTE' ? { underwriting_notes: notes.trim() || undefined } : undefined,
        notes,
      });
      toast.success(decision === 'QUOTE'
        ? 'Penawaran terkirim ke klien dan SurePath.'
        : decision === 'REQUEST_INFO'
          ? 'Permintaan terkirim ke klien dan SurePath.'
          : 'Penolakan terkirim ke klien dan SurePath.');
      resetForm();
      await load();
    } catch {
      toast.error('Keputusan belum terkirim. Coba lagi.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto py-1 space-y-4">
      <section className="rounded-[1.5rem] border border-ds-border bg-ds-card shadow-ds-sm p-4 sm:p-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-xl bg-ds-admin-lime-tint flex items-center justify-center text-ds-admin-forest">
                <Building2 size={18} />
              </div>
              <div>
                <h2 className="text-sm font-black text-ds-ink">Penawaran B2B</h2>
                <p className="text-xs text-ds-ink3 mt-0.5">{items.length} pengajuan, {pendingCount} menunggu jawaban Anda</p>
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={(e) => { triggerAdminRipple(e); void load(); }}
            disabled={loading}
            className="adm-ripple adm-press p-2 rounded-xl border border-ds-border text-ds-ink3 hover:text-ds-admin-forest disabled:opacity-50"
            aria-label="Perbarui pengajuan B2B"
          >
            {loading ? <Loader2 size={16} className="animate-spin" /> : <RefreshCw size={16} />}
          </button>
        </div>
        <div className="mt-3 rounded-xl bg-ds-admin-lime-tint/60 dark:bg-emerald-950/25 border border-ds-admin-forest/15 p-3 flex gap-2">
          <Info size={15} className="text-ds-admin-forest dark:text-emerald-400 shrink-0 mt-0.5" />
          <p className="text-2xs leading-relaxed text-ds-ink2">
            Yang tampil hanya pengajuan yang ditugaskan SurePath ke Anda. Premi dan syarat sepenuhnya dari Anda; SurePath tidak mengisinya.
          </p>
        </div>
      </section>

      {loadError ? (
        <section role="alert" className="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-900">
          <p className="font-bold">Pengajuan belum bisa dimuat.</p>
          <button type="button" onClick={() => void load()} className="mt-2 inline-flex items-center gap-2 text-xs font-bold underline"><RefreshCw size={13} /> Coba lagi</button>
        </section>
      ) : loading ? (
        <div role="status" aria-busy="true" className="grid gap-3 md:grid-cols-2">
          <span className="sr-only">Memuat pengajuan B2B…</span>
          <GlassSkeletonCard />
          <GlassSkeletonCard />
        </div>
      ) : items.length === 0 ? (
        <section className="rounded-[1.5rem] border border-dashed border-ds-border p-10 text-center">
          <Building2 size={28} className="mx-auto text-ds-ink3" />
          <p className="mt-3 text-sm font-bold text-ds-ink">Belum ada pengajuan untuk Anda</p>
          <p className="mt-1 text-xs text-ds-ink3">Pengajuan yang ditugaskan SurePath langsung muncul di sini.</p>
        </section>
      ) : (
        <div className="grid gap-3 lg:grid-cols-2">
          {items.map(item => {
            const s = item.submission;
            const active = selectedId === item.id;
            const isOpen = item.status === 'ASSIGNED' || item.status === 'REQUEST_INFO';
            return (
              <article key={item.id} className={`rounded-[1.5rem] border bg-ds-card shadow-ds-sm p-4 space-y-3 transition-all ${active ? 'border-ds-admin-forest ring-2 ring-ds-admin-forest/15' : 'border-ds-border hover:border-ds-green/40'}`}>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-black text-ds-ink truncate">{s.company_name}</p>
                    <p className="text-2xs text-ds-ink3 mt-0.5">{namaProdukB2B(s.product_type)} · {new Date(s.created_at).toLocaleDateString('id-ID')}</p>
                  </div>
                  <span className={`shrink-0 rounded-full px-2.5 py-1 text-2xs font-black uppercase tracking-wider ${item.status === 'QUOTED' ? 'bg-emerald-100 text-emerald-700' : item.status === 'DECLINED' ? 'bg-rose-100 text-rose-700' : item.status === 'REQUEST_INFO' ? 'bg-amber-100 text-amber-700' : 'bg-ds-admin-lime-tint text-ds-admin-forest'}`}>{STATUS[item.status] ?? item.status}</span>
                </div>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div><p className="text-2xs uppercase tracking-wider text-ds-ink3">Kontak</p><p className="font-semibold text-ds-ink">{s.pic_name || '—'}</p></div>
                  <div><p className="text-2xs uppercase tracking-wider text-ds-ink3">Telepon atau email</p><p className="font-semibold text-ds-ink">{s.pic_phone || s.pic_email || '—'}</p></div>
                </div>
                {item.decision_notes && <p className="rounded-xl bg-ds-card2 p-2.5 text-2xs text-ds-ink2">{item.decision_notes}</p>}
                <div className="flex items-center justify-between gap-2">
                  <span className="text-2xs text-ds-ink3">Ditugaskan {new Date(item.created_at).toLocaleDateString('id-ID')}</span>
                  {isOpen && (
                    <button
                      type="button"
                      onClick={(e) => { triggerAdminRipple(e); setSelectedId(active ? null : item.id); setDecision('QUOTE'); }}
                      className="adm-ripple adm-press rounded-xl bg-ds-admin-forest px-3.5 py-2 text-2xs font-bold text-white"
                    >
                      {active ? 'Tutup' : 'Tinjau dan jawab'}
                    </button>
                  )}
                  {!isOpen && <span className="inline-flex items-center gap-1 text-2xs font-bold text-emerald-700 dark:text-emerald-400"><CheckCircle2 size={12} /> Sudah dijawab</span>}
                </div>

                {active && isOpen && (
                  <div className="border-t border-ds-border pt-3 space-y-3">
                    <div>
                      <p className="text-2xs font-black uppercase tracking-widest text-ds-ink3 mb-2">Data risiko</p>
                      <div className="grid grid-cols-2 gap-2">
                        {safeSummary(s.submission_data).map(([key, value]) => (
                          <div key={key} className="rounded-xl bg-ds-card2 p-2.5 min-w-0">
                            <p className="text-2xs text-ds-ink3 truncate">{fieldLabel(key)}</p>
                            <p className="text-xs font-semibold text-ds-ink break-words">{fieldValue(key, value)}</p>
                          </div>
                        ))}
                      </div>
                      {Array.isArray(s.documents) && s.documents.length > 0 && (
                        <div className="mt-3 space-y-1.5">
                          <p className="text-2xs font-black uppercase tracking-wider text-ds-ink3">Dokumen pendukung. Tautannya berlaku 5 menit.</p>
                          {s.documents.map(doc => {
                            const safeDocUrl = safeExternalUrl(doc.signed_url);
                            return (
                              <div key={doc.id} className="flex items-center justify-between gap-2 rounded-xl border border-ds-border px-2.5 py-2">
                                <span className="min-w-0 truncate text-2xs text-ds-ink">{doc.file_name}</span>
                                {safeDocUrl ? (
                                  <a href={safeDocUrl} target="_blank" rel="noopener noreferrer" className="shrink-0 text-2xs font-bold text-ds-admin-forest dark:text-emerald-400 underline">Buka</a>
                                ) : (
                                  <span className="shrink-0 text-2xs text-ds-ink3">Tidak tersedia</span>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    <div className="flex gap-1.5 rounded-xl bg-ds-card2 p-1">
                      {(['QUOTE', 'REQUEST_INFO', 'DECLINE'] as const).map(option => (
                        <button
                          key={option}
                          type="button"
                          onClick={(e) => { triggerAdminRipple(e); setDecision(option); }}
                          className={`adm-ripple adm-press flex-1 rounded-lg py-2 text-2xs font-black uppercase tracking-wider ${decision === option ? 'bg-ds-admin-forest text-white shadow-sm' : 'text-ds-ink3'}`}
                        >
                          {option === 'REQUEST_INFO' ? 'Minta dokumen' : option === 'QUOTE' ? 'Penawaran' : 'Tolak'}
                        </button>
                      ))}
                    </div>

                    {decision === 'QUOTE' ? (
                      <div className="space-y-2">
                        <label className="block text-2xs font-bold text-ds-ink3">Premi (Rp)
                          <input type="number" min="1" step="1" value={premium} onChange={e => setPremium(e.target.value)} className="mt-1 w-full rounded-xl border border-ds-border bg-ds-card px-3 py-2 text-sm text-ds-ink" placeholder="Premi yang Anda setujui" />
                        </label>
                        <label className="block text-2xs font-bold text-ds-ink3">Penawaran berlaku sampai
                          <span className="mt-1 flex items-center gap-2 rounded-xl border border-ds-border bg-ds-card px-3 py-2"><CalendarClock size={14} /><input type="date" min={new Date().toISOString().slice(0, 10)} value={validUntil} onChange={e => setValidUntil(e.target.value)} className="w-full bg-transparent text-sm text-ds-ink outline-none" /></span>
                        </label>
                        <label className="block text-2xs font-bold text-ds-ink3">Jaminan dan catatan
                          <textarea value={notes} onChange={e => setNotes(e.target.value)} rows={2} className="mt-1 w-full rounded-xl border border-ds-border bg-ds-card px-3 py-2 text-xs text-ds-ink" placeholder="Lingkup jaminan, risiko sendiri, syarat" />
                        </label>
                        <label className="block text-2xs font-bold text-ds-ink3">Syarat dan pengecualian
                          <textarea value={terms} onChange={e => setTerms(e.target.value)} rows={3} className="mt-1 w-full rounded-xl border border-ds-border bg-ds-card px-3 py-2 text-xs text-ds-ink" placeholder="Syarat khusus dan yang tidak dijamin" />
                        </label>
                      </div>
                    ) : (
                      <label className="block text-2xs font-bold text-ds-ink3">{decision === 'REQUEST_INFO' ? 'Dokumen atau data yang dibutuhkan' : 'Alasan penolakan'}
                        <textarea value={notes} onChange={e => setNotes(e.target.value)} rows={3} className="mt-1 w-full rounded-xl border border-ds-border bg-ds-card px-3 py-2 text-xs text-ds-ink" placeholder="Klien dan SurePath membaca catatan ini" />
                      </label>
                    )}
                    <button
                      type="button"
                      onClick={(e) => { triggerAdminRipple(e); void submit(); }}
                      disabled={submitting}
                      className="adm-ripple adm-press w-full inline-flex items-center justify-center gap-2 rounded-xl bg-ds-admin-forest px-4 py-3 text-xs font-black text-white disabled:opacity-50"
                    >
                      {submitting ? <Loader2 size={14} className="animate-spin" /> : decision === 'QUOTE' ? <Send size={14} /> : decision === 'DECLINE' ? <XCircle size={14} /> : <ShieldCheck size={14} />}
                      {submitting ? 'Mengirim' : decision === 'QUOTE' ? 'Kirim penawaran' : decision === 'REQUEST_INFO' ? 'Kirim permintaan' : 'Kirim penolakan'}
                    </button>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default InsurerB2BRequests;

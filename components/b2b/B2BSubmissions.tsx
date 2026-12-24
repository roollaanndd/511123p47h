// B2BSubmissions — corporate submission list with animated filter tabs,
// full structured detail side-panel (PIC + product parameters), and quick
// navigation to Quotes or New Submission.

import React, { useState, useEffect, useMemo, useRef } from 'react';
import { AlertTriangle, RefreshCw, FileCheck, FileText, Plus, UserCheck, Layers } from 'lucide-react';
import { Language } from '../../types';
import {
  getB2BSubmissions, getAllB2BSubmissions, type SpB2BSubmission,
} from '../../services/supabaseService';
import { formatIDR } from '../car-wizard/WizardUI';
import {
  B2BGlass, B2BTable, B2BPill, B2BSectionHeader, B2BSearchInput,
  B2BSidePanel, B2BButton, B2BFilterTabs,
  type B2BColumn, type B2BPillTone, type B2BFilterOption,
  humanizeStatus,
} from './dashboard/ui';

interface Props {
  clientId: string;
  lang: Language;
  onNavigate: (tab: string) => void;
  allClients?: boolean;
}

const STATUS_MAP: Record<string, { tone: B2BPillTone; en: string; id: string }> = {
  SUBMITTED: { tone: 'warn',    en: 'Awaiting',   id: 'Menunggu peninjauan' },
  REVIEWING: { tone: 'info',    en: 'Reviewing',  id: 'Sedang ditinjau' },
  QUOTED:    { tone: 'accent',  en: 'Quoted',     id: 'Penawaran siap' },
  ACCEPTED:  { tone: 'success', en: 'Accepted',   id: 'Diterima' },
  REJECTED:  { tone: 'danger',  en: 'Rejected',   id: 'Ditolak' },
};

const PRODUCT_LABEL: Record<string, string> = {
  FLEET_MV: 'Fleet MV', BONDING: 'Bonding', GROUP_HEALTH: 'Group Health',
};
const PRODUCT_PILL_TONE: Record<string, B2BPillTone> = {
  FLEET_MV: 'info', BONDING: 'accent', GROUP_HEALTH: 'danger',
};

const MONEY_FIELDS = new Set(['fleet_value', 'contract_value', 'bond_amount', 'claim_limit']);
const DATA_FIELD_LABELS: Record<string, [string, string]> = {
  num_vehicles:  ['Vehicles', 'Jumlah Kendaraan'],
  vehicle_types: ['Vehicle Types', 'Jenis Kendaraan'],
  fleet_value:   ['Fleet Value', 'Nilai Armada'],
  coverage_type: ['Coverage', 'Pertanggungan'],
  locations:     ['Locations', 'Lokasi Operasional'],
  bond_type:     ['Bond Type', 'Jenis Jaminan'],
  project_name:  ['Project', 'Nama Proyek'],
  project_owner: ['Project Owner', 'Pemilik Proyek'],
  contract_value:['Contract Value', 'Nilai Kontrak'],
  bond_amount:   ['Bond Amount', 'Nilai Jaminan'],
  bond_period:   ['Bond Period (days)', 'Periode Jaminan (hari)'],
  num_employees: ['Employees', 'Jumlah Karyawan'],
  age_min:       ['Min Age', 'Usia Min'],
  age_max:       ['Max Age', 'Usia Maks'],
  dependants:    ['Dependants', 'Tanggungan'],
  benefit_plan:  ['Benefit Plan', 'Paket Manfaat'],
  claim_limit:   ['Annual Limit', 'Limit Klaim/Orang'],
  npwp:          ['NPWP', 'NPWP'],
  industry:      ['Industry', 'Industri'],
  coverage_start:   ['Effective date', 'Tanggal efektif'],
  policy_term:      ['Coverage length', 'Masa pertanggungan'],
  vehicle_condition:['Vehicle condition', 'Kondisi kendaraan'],
};

const fmtDate = (iso: string, lang: Language) =>
  new Date(iso).toLocaleDateString(lang === Language.EN ? 'en-GB' : 'id-ID', {
    day: '2-digit', month: 'short', year: 'numeric',
  });

const B2BSubmissions: React.FC<Props> = ({ clientId, lang, onNavigate, allClients }) => {
  const t = (en: string, id: string) => (lang === Language.EN ? en : id);
  const [submissions, setSubmissions] = useState<SpB2BSubmission[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [filter, setFilter] = useState<string>('ALL');
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<SpB2BSubmission | null>(null);
  // Muat ulang latar (polling 30 detik) berjalan diam-diam: skeleton hanya
  // untuk muat pertama atau saat klien memilih "Coba lagi", dan kegagalan
  // polling tidak mengganti daftar yang sudah tampil dengan pesan galat.
  const loadedOnceRef = useRef(false);
  const silentNextRef = useRef(false);

  useEffect(() => {
    let cancelled = false;
    const silent = silentNextRef.current && loadedOnceRef.current;
    silentNextRef.current = false;
    const load = async () => {
      if (!allClients && !clientId) {
        setSubmissions([]); setLoading(false); setLoadError(false); return;
      }
      if (!silent) { setLoading(true); setLoadError(false); }
      try {
        const data = allClients ? await getAllB2BSubmissions() : await getB2BSubmissions(clientId);
        if (!cancelled) { setSubmissions(data); setLoadError(false); loadedOnceRef.current = true; }
      } catch (err) {
        console.error('Unable to load B2B submissions:', err);
        if (!cancelled && !silent) setLoadError(true);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void load();
    return () => { cancelled = true; };
  }, [clientId, allClients, reloadKey]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        silentNextRef.current = true;
        setReloadKey(k => k + 1);
      }
    }, 30000);
    return () => window.clearInterval(timer);
  }, []);

  const counts = useMemo(() => {
    const c: Record<string, number> = { ALL: submissions.length };
    for (const s of submissions) c[s.status] = (c[s.status] ?? 0) + 1;
    return c;
  }, [submissions]);

  const filterOptions: B2BFilterOption[] = useMemo(() => [
    { id: 'ALL',       label: t('All', 'Semua'),            count: counts.ALL ?? 0 },
    { id: 'SUBMITTED', label: t('Awaiting', 'Menunggu'),    count: counts.SUBMITTED ?? 0 },
    { id: 'REVIEWING', label: t('Reviewing', 'Sedang ditinjau'), count: counts.REVIEWING ?? 0 },
    { id: 'QUOTED',    label: t('Quoted', 'Siap Tawaran'),  count: counts.QUOTED ?? 0 },
    { id: 'ACCEPTED',  label: t('Accepted', 'Diterima'),    count: counts.ACCEPTED ?? 0 },
    { id: 'REJECTED',  label: t('Rejected', 'Ditolak'),     count: counts.REJECTED ?? 0 },
  ], [counts, lang]);

  const filtered = submissions
    .filter(s => filter === 'ALL' || s.status === filter)
    .filter(s => !search ||
      s.company_name.toLowerCase().includes(search.toLowerCase()) ||
      s.id.toLowerCase().includes(search.toLowerCase()))
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

  const columns: B2BColumn<SpB2BSubmission>[] = [
    {
      key: 'company', header: t('Company', 'Perusahaan'),
      render: (s) => (
        <div>
          <div className="font-bold text-neutral-900 truncate max-w-[220px]">{s.company_name}</div>
          <div className="text-2xs text-neutral-400 font-mono mt-0.5">#{s.id.slice(0, 8)}</div>
        </div>
      ),
    },
    {
      key: 'product', header: t('Product', 'Produk'), hideBelow: 'md',
      render: (s) => (
        <B2BPill tone={PRODUCT_PILL_TONE[s.product_type] ?? 'neutral'}>
          {PRODUCT_LABEL[s.product_type] ?? s.product_type}
        </B2BPill>
      ),
    },
    {
      key: 'date', header: t('Submitted', 'Tgl Ajuan'), hideBelow: 'lg',
      render: (s) => <span className="text-neutral-500 tabular-nums">{fmtDate(s.created_at, lang)}</span>,
    },
    {
      key: 'status', header: 'Status', align: 'right',
      render: (s) => {
        const m = STATUS_MAP[s.status] ?? { tone: 'neutral' as B2BPillTone, en: humanizeStatus(s.status), id: humanizeStatus(s.status) };
        return <B2BPill tone={m.tone}>{lang === Language.EN ? m.en : m.id}</B2BPill>;
      },
    },
  ];

  const detailStatus = selected ? (STATUS_MAP[selected.status] ?? null) : null;
  const submissionEntries = selected?.submission_data
    ? Object.entries(selected.submission_data).filter(([, v]) => v !== null && v !== undefined && String(v).trim() !== '')
    : [];

  return (
    <div className="max-w-7xl mx-auto space-y-4">
      <B2BGlass className="p-6">
        <B2BSectionHeader
          title={allClients ? t('All Client Submissions', 'Ajuan Semua Klien') : t('My Submissions', 'Pengajuan Saya')}
          subtitle={t(`${filtered.length} of ${submissions.length} total`,
                      `${filtered.length} dari ${submissions.length} total`)}
          action={
            <div className="flex items-center gap-2 flex-wrap">
              <B2BSearchInput value={search} onChange={setSearch} placeholder={t('Search company…', 'Cari perusahaan…')} className="w-48 lg:w-64" />
              {!allClients && (
                <B2BButton variant="primary" icon={Plus} onClick={() => onNavigate('new-single')}>
                  {t('New Request', 'Ajuan Baru')}
                </B2BButton>
              )}
            </div>
          }
        />

        <B2BFilterTabs
          options={filterOptions}
          value={filter}
          onChange={setFilter}
          layoutId="b2b-submissions-filter"
          className="mb-3"
        />

        {loadError ? (
          <div role="alert" className="rounded-xl border border-amber-200 bg-amber-50/70 p-5 flex items-start gap-3">
            <AlertTriangle size={18} className="text-amber-600 flex-shrink-0 mt-0.5" />
            <div className="flex-1">
              <p className="text-sm font-bold text-amber-900">{t('Could not load submissions.', 'Pengajuan belum dapat dimuat.')}</p>
              <p className="text-xs text-amber-700 mt-1">{t('Check your connection and try again. Your submissions have not been changed.',
                                                              'Periksa koneksi lalu coba lagi. Data pengajuan tidak diubah.')}</p>
              <B2BButton variant="ghost" icon={RefreshCw} onClick={() => setReloadKey(k => k + 1)} className="mt-3">
                {t('Try again', 'Coba lagi')}
              </B2BButton>
            </div>
          </div>
        ) : (
          <B2BTable
            columns={columns}
            rows={filtered}
            onRowClick={(s) => setSelected(s)}
            loading={loading}
            empty={t('No submissions match your filter.', 'Tidak ada pengajuan dengan filter ini.')}
          />
        )}
      </B2BGlass>

      <B2BSidePanel
        open={selected !== null}
        onClose={() => setSelected(null)}
        title={selected?.company_name ?? ''}
        subtitle={selected ? `${PRODUCT_LABEL[selected.product_type] ?? selected.product_type} · ${fmtDate(selected.created_at, lang)}` : undefined}
        footer={
          selected?.status === 'QUOTED' && (
            <B2BButton
              variant="primary"
              icon={FileCheck}
              onClick={() => { onNavigate('quotes'); setSelected(null); }}
              className="w-full"
            >
              {t('View Quote', 'Lihat Penawaran')}
            </B2BButton>
          )
        }
      >
        {selected && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-2xs font-bold text-neutral-500 uppercase tracking-widest">Status</span>
              {detailStatus && (
                <B2BPill tone={detailStatus.tone}>
                  {lang === Language.EN ? detailStatus.en : detailStatus.id}
                </B2BPill>
              )}
            </div>

            <div className="border-t border-neutral-200/70 pt-3 space-y-2.5">
              <DetailRow label={t('Submission ID', 'ID Pengajuan')} value={selected.id} mono />
              <DetailRow label={t('Product', 'Produk')} value={PRODUCT_LABEL[selected.product_type] ?? selected.product_type} />
              <DetailRow label={t('Submitted', 'Tgl Ajuan')} value={fmtDate(selected.created_at, lang)} />
            </div>

            {(selected.pic_name || selected.pic_email || selected.pic_phone) && (
              <div className="border-t border-neutral-200/70 pt-3 space-y-2">
                <span className="text-2xs font-bold text-neutral-500 uppercase tracking-widest flex items-center gap-1.5">
                  <UserCheck size={11} /> {t('PIC Contact', 'Kontak PIC')}
                </span>
                <div className="rounded-xl bg-neutral-50 border border-neutral-200/70 p-3 space-y-1.5">
                  {selected.pic_name && <DetailRow label={t('Name', 'Nama')} value={selected.pic_name} />}
                  {selected.pic_phone && <DetailRow label={t('Phone', 'Telepon')} value={selected.pic_phone} />}
                  {selected.pic_email && <DetailRow label="Email" value={selected.pic_email} />}
                </div>
              </div>
            )}

            {submissionEntries.length > 0 && (
              <div className="border-t border-neutral-200/70 pt-3 space-y-2">
                <span className="text-2xs font-bold text-neutral-500 uppercase tracking-widest flex items-center gap-1.5">
                  <Layers size={11} /> {t('Submitted Details', 'Rincian Pengajuan')}
                </span>
                <div className="rounded-xl bg-neutral-50 border border-neutral-200/70 p-3 space-y-1.5">
                  {submissionEntries.map(([k, v]) => {
                    const pair = DATA_FIELD_LABELS[k];
                    const label = pair ? (lang === Language.EN ? pair[0] : pair[1]) : k.replace(/_/g, ' ');
                    const formatted = MONEY_FIELDS.has(k) && Number.isFinite(Number(v))
                      ? formatIDR(Number(v))
                      : String(v);
                    return <DetailRow key={k} label={label} value={formatted} />;
                  })}
                </div>
              </div>
            )}

            {selected.admin_notes && (
              <div className="border-t border-neutral-200/70 pt-3">
                <span className="text-2xs font-bold text-neutral-500 uppercase tracking-widest flex items-center gap-1.5 mb-2">
                  <FileText size={11} />
                  {t('Admin Notes', 'Catatan Admin')}
                </span>
                <div className="rounded-xl bg-neutral-50 border border-neutral-200/70 p-3 text-xs text-neutral-700 leading-relaxed">
                  {selected.admin_notes}
                </div>
              </div>
            )}
          </div>
        )}
      </B2BSidePanel>
    </div>
  );
};

const DetailRow: React.FC<{ label: string; value: string; mono?: boolean }> = ({ label, value, mono }) => (
  <div className="flex items-start justify-between gap-3">
    <span className="text-xs text-neutral-500">{label}</span>
    <span
      className={`text-xs font-bold text-neutral-900 text-right break-all ${mono ? 'font-mono tabular-nums text-2xs' : ''}`}
      style={mono ? { fontFamily: '"JetBrains Mono",monospace' } : undefined}
    >
      {value}
    </span>
  </div>
);

export default B2BSubmissions;

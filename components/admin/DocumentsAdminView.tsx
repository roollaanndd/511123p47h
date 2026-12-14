import React, { useState, useEffect, useMemo } from 'react';
import { FileText, Image, User, Eye, Filter, Search, FileImage, Shield, ClipboardCheck, ScrollText } from 'lucide-react';
import { getAllOrders, getAllAgreements, callGateway, supabase, resolveDocumentUrl } from '../../services/supabaseService';
import { safeAdminUrl } from '../../services/adminSecurity';
import ModuleIcon from '../shared/ModuleIcon';
import { SecureDocImage, SecureDocLink } from '../shared/SecureDoc';

// Objek di bucket privat dibuka lewat signed URL berumur pendek.
const PRIVATE_STORAGE_URL = /\/storage\/v1\/object\/(?:public\/)?(?:claim-photos|agent-docs|policy-documents)\//;

// ─── Types ────────────────────────────────────────────────────────────────────

type DocType = 'policy' | 'vehicle' | 'stnk' | 'survey-report' | 'ktp' | 'claim' | 'agreement';

interface DocItem {
  id: string;
  type: DocType;
  url: string;
  ownerName: string;
  ref: string;       // order_number / claim_number / email
  status: string;
  date: string;
  isPdf?: boolean;
}

type FilterTab = 'all' | DocType;

const TYPE_META: Record<DocType, { label: string; badgeCls: string; icon: React.ElementType }> = {
  policy:  { label: 'Policy Doc',      badgeCls: 'bg-blue-500/15 text-blue-700 dark:text-blue-400 border-blue-500/20',   icon: FileText  },
  vehicle: { label: 'Vehicle Image',   badgeCls: 'bg-green-500/15 text-green-700 dark:text-green-400 border-green-500/20', icon: Image     },
  stnk:    { label: 'STNK',            badgeCls: 'bg-violet-500/15 text-violet-700 dark:text-violet-400 border-violet-500/20', icon: FileImage },
  'survey-report': { label: 'Laporan Audit Survey', badgeCls: 'bg-cyan-500/15 text-cyan-700 dark:text-cyan-400 border-cyan-500/20', icon: ClipboardCheck },
  ktp:     { label: 'KTP',             badgeCls: 'bg-amber-500/15 text-amber-800 dark:text-amber-400 border-amber-500/20', icon: User      },
  claim:   { label: 'Claim Photo',     badgeCls: 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/20',    icon: Shield    },
  agreement: { label: 'Perjanjian Mitra', badgeCls: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/20', icon: ScrollText },
};

const FILTER_TABS: { id: FilterTab; label: string }[] = [
  { id: 'all',            label: 'Semua'             },
  { id: 'policy',         label: 'Policy Docs'       },
  { id: 'vehicle',        label: 'Foto Kendaraan'    },
  { id: 'stnk',           label: 'STNK'              },
  { id: 'survey-report',  label: 'Laporan Audit'     },
  { id: 'ktp',            label: 'KTP'               },
  { id: 'claim',          label: 'Claim Photos'      },
  { id: 'agreement',      label: 'Perjanjian'        },
];

// ─── Skeleton card ────────────────────────────────────────────────────────────

const SkeletonCard = () => (
  <div className="rounded-2xl border border-ds-border bg-ds-card2 overflow-hidden animate-pulse">
    <div className="h-40 bg-ds-card2" />
    <div className="p-4 space-y-2">
      <div className="h-3 bg-ds-card2 rounded w-2/3" />
      <div className="h-2.5 bg-ds-card2 rounded w-1/2" />
      <div className="h-2.5 bg-ds-card2 rounded w-1/3" />
    </div>
  </div>
);

// ─── Document card ────────────────────────────────────────────────────────────

const SAFE_RASTER_DATA_URI = /^data:image\/(?:png|jpe?g|webp|gif);base64,/i;

const DocCard: React.FC<{ doc: DocItem }> = ({ doc }) => {
  const meta = TYPE_META[doc.type];
  const Icon = meta.icon;
  const safeHref = safeAdminUrl(doc.url);
  const isSafeRasterData = SAFE_RASTER_DATA_URI.test(doc.url);
  const isImageUrl = !doc.isPdf && !!safeHref &&
    /\.(jpe?g|png|webp|gif|heic|bmp)(\?|$)/i.test(safeHref);
  const thumbSrc = isSafeRasterData ? doc.url : isImageUrl ? safeHref : null;

  return (
    <div className="group rounded-2xl border border-ds-border bg-ds-card2 hover:border-ds-border hover:bg-ds-card2 overflow-hidden transition-all flex flex-col">
      {/* Thumbnail / icon area */}
      <div className="h-40 bg-ds-card2 flex items-center justify-center relative overflow-hidden">
        {thumbSrc && PRIVATE_STORAGE_URL.test(thumbSrc) ? (
          <SecureDocImage url={thumbSrc} alt={meta.label} className="w-full h-full object-cover" />
        ) : thumbSrc ? (
          <img
            src={thumbSrc}
            alt={meta.label}
            className="w-full h-full object-cover"
            loading="lazy"
            onError={e => { (e.currentTarget as HTMLImageElement).style.display = 'none'; }}
          />
        ) : (
          <div className="flex flex-col items-center gap-2 opacity-40">
            <ModuleIcon id="documents" size={48} />
            <span className="text-2xs font-bold uppercase tracking-widest text-ds-ink3">
              {doc.isPdf ? 'PDF' : 'Document'}
            </span>
          </div>
        )}
        {/* Type badge overlay */}
        <span className={`absolute top-2 left-2 text-2xs font-black uppercase tracking-widest px-2 py-0.5 rounded-full border backdrop-blur-sm ${meta.badgeCls}`}>
          <span className="flex items-center gap-1">
            <Icon size={8} />
            {meta.label}
          </span>
        </span>
      </div>

      {/* Meta */}
      <div className="p-4 flex flex-col gap-1 flex-1">
        <p className="text-xs font-black text-ds-ink truncate">{doc.ownerName}</p>
        <p className="text-2xs font-medium text-ds-ink3 truncate">{doc.ref}</p>
        <div className="flex items-center justify-between mt-1">
          <span className="text-2xs font-bold uppercase tracking-widest text-ds-ink2">
            {doc.date ? new Date(doc.date).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }) : '—'}
          </span>
          <span className={`text-2xs font-black uppercase tracking-widest px-1.5 py-0.5 rounded-full ${
            doc.status === 'ISSUED' || doc.status === 'APPROVED'
              ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
              : doc.status === 'REJECTED'
              ? 'bg-rose-500/10 text-rose-700 dark:text-rose-300'
              : 'bg-amber-500/10 text-amber-800 dark:text-amber-400'
          }`}>
            {doc.status}
          </span>
        </div>
        {/* Open button */}
        {safeHref && PRIVATE_STORAGE_URL.test(safeHref) ? (
          <SecureDocLink
            url={safeHref}
            className="mt-3 w-full flex items-center justify-center gap-1.5 py-2 rounded-xl bg-ds-card2 hover:bg-ds-card border border-ds-border hover:border-ds-green/40 transition-all text-2xs font-black uppercase tracking-widest text-ds-ink2 hover:text-ds-ink"
          >
            <Eye size={11} /> Buka
          </SecureDocLink>
        ) : safeHref ? (
          <a
            href={safeHref}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-3 flex items-center justify-center gap-1.5 py-2 rounded-xl bg-ds-card2 hover:bg-ds-card border border-ds-border hover:border-ds-green/40 transition-all text-2xs font-black uppercase tracking-widest text-ds-ink2 hover:text-ds-ink"
          >
            <Eye size={11} /> Buka
          </a>
        ) : (
          <span className="mt-3 flex items-center justify-center gap-1.5 py-2 rounded-xl bg-ds-card2 border border-ds-border text-2xs font-bold uppercase tracking-widest text-ds-ink3">
            Tautan tidak valid
          </span>
        )}
      </div>
    </div>
  );
};

// ─── Main component ───────────────────────────────────────────────────────────

const DocumentsAdminView: React.FC = () => {
  const [docs, setDocs]       = useState<DocItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter]   = useState<FilterTab>('all');
  const [search, setSearch]   = useState('');

  // ── Fetch all document sources in parallel ─────────────────────────────────
  useEffect(() => {
    let cancelled = false;

    const fetchDocs = async () => {
      setLoading(true);

      const [ordersResult, usersResult, claimsResult, agreementsResult] = await Promise.allSettled([
        getAllOrders(),
        callGateway('admin_list_users', {}),
        supabase.from('sp_claims').select('*').order('created_at', { ascending: false }),
        getAllAgreements(),
      ]);

      if (cancelled) return;

      const collected: DocItem[] = [];

      // ── Orders: policy docs + vehicle images + STNK/survey_photos ──────────
      const orders = ordersResult.status === 'fulfilled' ? ordersResult.value : [];
      for (const o of orders) {
        const base = {
          ownerName: o.client_name,
          ref: o.order_number ?? o.id,
          status: o.status,
          date: o.created_at ?? '',
        };

        if (o.policy_document_url) {
          collected.push({
            id: `order-policy-${o.id}`,
            type: 'policy',
            url: o.policy_document_url,
            isPdf: true,
            ...base,
          });
        }

        if (o.vehicle_image_url) {
          collected.push({
            id: `order-vehicle-${o.id}`,
            type: 'vehicle',
            url: o.vehicle_image_url,
            ...base,
          });
        }

        // vehicle_details may have stnk_url, survey_photos, survey_report_url
        // (ditulis data-gateway orders_attach_documents sejak 28 Okt 2026).
        if (o.vehicle_details && typeof o.vehicle_details === 'object') {
          const vd = o.vehicle_details as Record<string, any>;
          if (vd.stnk_url && typeof vd.stnk_url === 'string') {
            collected.push({
              id: `order-stnk-${o.id}`,
              type: 'stnk',
              url: vd.stnk_url,
              ...base,
            });
          }
          if (vd.survey_report_url && typeof vd.survey_report_url === 'string') {
            collected.push({
              id: `order-survey-report-${o.id}`,
              type: 'survey-report',
              url: vd.survey_report_url,
              isPdf: true,
              ...base,
            });
          }
          if (Array.isArray(vd.survey_photos)) {
            vd.survey_photos.forEach((p: any, idx: number) => {
              const url = typeof p === 'string' ? p : p?.url;
              if (url) {
                collected.push({
                  id: `order-survey-${o.id}-${p?.slot ?? idx}`,
                  type: 'vehicle',
                  url,
                  ...base,
                });
              }
            });
          }
        }
      }

      // ── Users: KTP + profile photos ────────────────────────────────────────
      if (usersResult.status === 'fulfilled') {
        const usersData = usersResult.value;
        const users: any[] = Array.isArray(usersData?.data)
          ? usersData.data
          : Array.isArray(usersData)
          ? usersData
          : [];

        for (const u of users) {
          if (u.ktp_document_url) {
            collected.push({
              id: `user-ktp-${u.id ?? u.email}`,
              type: 'ktp',
              url: u.ktp_document_url,
              ownerName: u.name ?? u.email ?? 'Unknown',
              ref: u.email ?? u.id ?? '',
              status: u.role ?? 'USER',
              date: u.created_at ?? '',
            });
          }
        }
      }

      // ── Claims: photos array ───────────────────────────────────────────────
      if (claimsResult.status === 'fulfilled' && !claimsResult.value.error) {
        const claims: any[] = claimsResult.value.data ?? [];
        for (const c of claims) {
          const photos: string[] = Array.isArray(c.photos) ? c.photos : [];
          photos.forEach((photo, idx) => {
            if (photo) {
              collected.push({
                id: `claim-photo-${c.id}-${idx}`,
                type: 'claim',
                url: photo,
                ownerName: c.claimant_name ?? 'Unknown',
                ref: c.claim_number ?? c.id,
                status: c.status ?? 'SUBMITTED',
                date: c.created_at ?? '',
              });
            }
          });
        }
      }

      // ── Perjanjian mitra: PDF terarsip (agent-docs) ──────────────────────────
      if (agreementsResult.status === 'fulfilled') {
        for (const a of agreementsResult.value) {
          if (!a.pdf_path) continue;
          collected.push({
            id: `agreement-pdf-${a.id}`,
            type: 'agreement',
            url: `/storage/v1/object/${a.pdf_bucket ?? 'agent-docs'}/${a.pdf_path}`,
            ownerName: a.full_name,
            ref: a.agreement_no,
            status: 'ACCEPTED',
            date: a.accepted_at ?? '',
            isPdf: true,
          });
        }
      }

      // policy/ktp docs live in private buckets — swap for signed URLs before
      // rendering; still-public buckets (vehicle/claim photos) pass through as-is.
      // FIX v2.7.56 (audit): fallback `?? d.url` sebelumnya me-render URL
      // eksternal mentah (host sembarang yang lolos penulisan dokumen) sebagai
      // bukti. URL yang bukan origin storage platform tidak dirender.
      const PLATFORM_HOST = (() => {
        try { return new URL(import.meta.env.VITE_SUPABASE_URL as string).host; } catch { return ''; }
      })();
      const isPlatformUrl = (u: string) => {
        try { return !!PLATFORM_HOST && new URL(u).host === PLATFORM_HOST; } catch { return false; }
      };
      const resolved = await Promise.all(
        collected.map(async d => {
          const signed = await resolveDocumentUrl(d.url);
          const finalUrl = signed ?? (isPlatformUrl(d.url) ? d.url : '');
          return { ...d, url: finalUrl };
        })
      );

      if (!cancelled) {
        setDocs(resolved);
        setLoading(false);
      }
    };

    fetchDocs();
    return () => { cancelled = true; };
  }, []);

  // ── Filtered + searched docs ───────────────────────────────────────────────
  const visible = useMemo(() => {
    let result = filter === 'all' ? docs : docs.filter(d => d.type === filter);
    if (search.trim()) {
      const q = search.toLowerCase();
      result = result.filter(
        d => d.ownerName.toLowerCase().includes(q) || d.ref.toLowerCase().includes(q),
      );
    }
    return result;
  }, [docs, filter, search]);

  // ── Stats ──────────────────────────────────────────────────────────────────
  const counts = useMemo(() => ({
    policy:  docs.filter(d => d.type === 'policy').length,
    vehicle: docs.filter(d => d.type === 'vehicle').length,
    stnk:    docs.filter(d => d.type === 'stnk').length,
    'survey-report': docs.filter(d => d.type === 'survey-report').length,
    ktp:     docs.filter(d => d.type === 'ktp').length,
    claim:   docs.filter(d => d.type === 'claim').length,
    agreement: docs.filter(d => d.type === 'agreement').length,
  }), [docs]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <div className="flex items-center gap-2 mb-1">
          <FileImage size={14} className="text-ds-green" />
          <p className="text-2xs font-black uppercase tracking-[0.35em] text-ds-green">Galeri Dokumen</p>
        </div>
        <h2 className="text-3xl font-black tracking-tight leading-none text-ds-ink">
          Document Gallery
        </h2>

        {/* Stats chips */}
        {!loading && (
          <div className="flex flex-wrap gap-2 mt-3">
            {[
              { label: 'Policy Docs',        count: counts.policy,  cls: 'bg-blue-500/10 text-blue-700 dark:text-blue-400 border-blue-500/20'   },
              { label: 'Foto Kendaraan',     count: counts.vehicle, cls: 'bg-green-500/10 text-green-700 dark:text-green-400 border-green-500/20' },
              { label: 'STNK',               count: counts.stnk,    cls: 'bg-violet-500/10 text-violet-700 dark:text-violet-400 border-violet-500/20' },
              { label: 'Laporan Audit',      count: counts['survey-report'], cls: 'bg-cyan-500/10 text-cyan-700 dark:text-cyan-400 border-cyan-500/20' },
              { label: 'KTP',                count: counts.ktp,     cls: 'bg-amber-500/10 text-amber-800 dark:text-amber-400 border-amber-500/20' },
              { label: 'Claim Photos',       count: counts.claim,   cls: 'bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/20'    },
              { label: 'Perjanjian',         count: counts.agreement, cls: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20' },
            ].map(chip => (
              <span key={chip.label} className={`text-2xs font-black uppercase tracking-widest px-3 py-1 rounded-full border ${chip.cls}`}>
                {chip.count} {chip.label}
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Filter bar */}
      <div className="flex flex-col sm:flex-row gap-3 items-start sm:items-center">
        <div className="flex items-center gap-1 p-1 rounded-2xl bg-ds-card2 border border-ds-border flex-wrap">
          <Filter size={12} className="ml-2 text-ds-ink2 flex-shrink-0" />
          {FILTER_TABS.map(tab => (
            <button
              key={tab.id}
              onClick={() => setFilter(tab.id)}
              className={`px-3 py-1.5 rounded-xl text-2xs font-black uppercase tracking-widest transition-all ${
                filter === tab.id
                  ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20'
                  : 'text-ds-ink3 hover:text-ds-ink'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Search */}
        <div className="relative flex-shrink-0">
          <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-ds-ink3" />
          <input
            type="text"
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Cari nama / nomor..."
            className="pl-9 pr-4 py-2 rounded-xl bg-ds-card2 border border-ds-border text-xs text-ds-ink placeholder-gray-600 outline-none focus:border-emerald-500/40 w-56"
          />
        </div>
      </div>

      {/* Content */}
      {loading ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
          {Array.from({ length: 10 }).map((_, i) => <SkeletonCard key={i} />)}
        </div>
      ) : visible.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-24 gap-4">
          <div className="w-16 h-16 rounded-3xl bg-ds-card2 border border-ds-border flex items-center justify-center">
            <FileImage size={28} className="text-ds-ink2" />
          </div>
          <p className="text-sm font-black text-ds-ink3">
            {search || filter !== 'all' ? 'Tidak ada dokumen yang cocok' : 'No documents uploaded yet'}
          </p>
          {(search || filter !== 'all') && (
            <button
              onClick={() => { setSearch(''); setFilter('all'); }}
              className="text-2xs font-black uppercase tracking-widest text-ds-green hover:text-emerald-400"
            >
              Reset filter
            </button>
          )}
        </div>
      ) : (
        <>
          <p className="text-2xs font-bold uppercase tracking-widest text-ds-ink2">
            {visible.length} dokumen
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
            {visible.map(doc => <DocCard key={doc.id} doc={doc} />)}
          </div>
        </>
      )}
    </div>
  );
};

export default DocumentsAdminView;

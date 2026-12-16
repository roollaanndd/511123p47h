// PublicPolicyPage.tsx — halaman publik e-polis (route: /polis/:token, tanpa login).
//
// Agen mengirim tautan ini ke nasabah lewat WhatsApp. Token HMAC hanya membuka
// satu e-polis dan berlaku 30 hari; server mengembalikan ringkasan minimal
// (nama tertanggung disamarkan) dan URL dokumen bertanda tangan 10 menit.
// Halaman ini noindex (src/seo/seo.ts, public/robots.txt) dan tidak masuk
// sitemap maupun prerender.

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { ShieldCheck, FileText, Loader2, AlertTriangle, RefreshCw, Car, CalendarRange, Building2, Download } from 'lucide-react';
import { getPublicPolicy, type PublicPolicy, type PublicPolicyResult } from '../../services/policyShare';

interface Props {
  token: string;
}

/** URL dokumen dari server berlaku 10 menit; ambil ulang sebelum habis. */
const DOC_URL_FRESH_MS = 9 * 60 * 1000;

function formatDate(value: string | null | undefined): string {
  if (!value) return '-';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '-';
  return d.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
}

function useNoIndex() {
  useEffect(() => {
    const prevTitle = document.title;
    document.title = 'E-Polis | SurePath';
    let meta = document.querySelector<HTMLMetaElement>('meta[name="robots"]');
    const created = !meta;
    const prevContent = meta?.getAttribute('content') ?? null;
    if (!meta) {
      meta = document.createElement('meta');
      meta.setAttribute('name', 'robots');
      document.head.appendChild(meta);
    }
    meta.setAttribute('content', 'noindex, nofollow');
    return () => {
      document.title = prevTitle;
      if (created) meta?.remove();
      else if (prevContent != null) meta?.setAttribute('content', prevContent);
    };
  }, []);
}

const Row: React.FC<{ label: string; value: React.ReactNode }> = ({ label, value }) => (
  <div>
    <p className="text-2xs font-bold text-neutral-500 tracking-wide">{label}</p>
    <p className="font-bold text-emerald-950 text-sm break-words">{value}</p>
  </div>
);

const PublicPolicyPage: React.FC<Props> = ({ token }) => {
  useNoIndex();
  const reduce = useReducedMotion();
  const [result, setResult] = useState<PublicPolicyResult | null>(null);
  const [opening, setOpening] = useState(false);
  const fetchedAtRef = useRef(0);

  const load = useCallback(async (): Promise<PublicPolicyResult> => {
    const r = await getPublicPolicy(token);
    fetchedAtRef.current = Date.now();
    setResult(r);
    return r;
  }, [token]);

  useEffect(() => { void load(); }, [load]);

  const policy: PublicPolicy | null = result?.ok ? result.policy : null;

  // Halaman bisa terbuka lama sebelum tombol diketuk; URL bertanda tangan
  // diambil ulang bila sudah dekat kedaluwarsa, lalu dibuka di tab yang sama
  // (navigasi biasa, tidak diblokir browser).
  const onOpenDocument = async (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (Date.now() - fetchedAtRef.current < DOC_URL_FRESH_MS) return;
    e.preventDefault();
    setOpening(true);
    const r = await load();
    setOpening(false);
    if (r.ok && r.policy.document_url) window.location.href = r.policy.document_url;
  };

  const enter = (delay = 0) => (reduce
    ? { initial: false as const, animate: { opacity: 1, y: 0 }, transition: { duration: 0 } }
    : { initial: { opacity: 0, y: 12 }, animate: { opacity: 1, y: 0 }, transition: { duration: 0.4, delay, ease: [0.22, 1, 0.36, 1] as const } });

  if (!result) {
    return (
      <div className="min-h-screen bg-[#0E2A1C] flex items-center justify-center" role="status" aria-live="polite">
        <Loader2 className="animate-spin motion-reduce:animate-none text-emerald-400" size={32} aria-hidden />
        <span className="sr-only">Memuat e-polis…</span>
      </div>
    );
  }

  if (result.ok === false) {
    const failure = result as Extract<PublicPolicyResult, { ok: false }>;
    const retryable = failure.reason === 'NETWORK' || failure.reason === 'RATE_LIMITED';
    return (
      <div className="sp-equote-light min-h-screen bg-[#0E2A1C] flex items-center justify-center p-6">
        <motion.div {...enter()} className="bg-white rounded-3xl p-8 max-w-md w-full text-center space-y-4">
          <img src="/logo-full.png" alt="SurePath" className="h-10 mx-auto" />
          <AlertTriangle className="mx-auto text-amber-500" size={36} aria-hidden />
          <h1 className="text-lg font-bold text-emerald-950">
            {retryable ? 'E-polis belum bisa dimuat' : 'Tautan e-polis tidak berlaku'}
          </h1>
          <p className="text-sm text-neutral-600">
            {retryable
              ? failure.message
              : 'Tautan ini tidak valid atau sudah kedaluwarsa. Minta tautan baru ke agen Anda, atau unduh e-polis dari aplikasi SurePath.'}
          </p>
          {retryable && (
            <button
              type="button"
              onClick={() => { setResult(null); void load(); }}
              className="inline-flex items-center gap-2 bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold px-5 h-11 rounded-xl"
            >
              <RefreshCw size={16} aria-hidden /> Coba lagi
            </button>
          )}
          <p className="text-2xs text-neutral-500">halo@myinsurepath.com · myinsurepath.com</p>
        </motion.div>
      </div>
    );
  }

  const p = policy as PublicPolicy;
  const vehicle = [p.vehicle.make, p.vehicle.model, p.vehicle.year].filter(Boolean).join(' ') || '-';

  return (
    <div className="sp-equote-light min-h-screen bg-[#F3FAF5]">
      <header className="bg-[#0E2A1C] text-white">
        <div className="max-w-2xl mx-auto px-5 pt-8 pb-16">
          <div className="flex items-center justify-between gap-3">
            <img src="/logo-full.png" alt="SurePath" className="h-9 sp-keep-white bg-white rounded-lg px-2 py-1" />
            <span className="inline-flex items-center gap-1.5 text-2xs font-bold px-3 py-1.5 rounded-full bg-emerald-100 text-emerald-800">
              <ShieldCheck size={12} aria-hidden /> Polis terbit
            </span>
          </div>
          <motion.p {...enter(0.05)} className="mt-8 text-emerald-400 text-2xs font-bold tracking-widest">E-POLIS</motion.p>
          <motion.h1 {...enter(0.1)} className="mt-2 text-2xl sm:text-3xl font-extrabold leading-tight">
            Polis Anda <span className="text-emerald-400">sudah aktif.</span>
          </motion.h1>
          <motion.p {...enter(0.15)} className="mt-2 text-sm text-emerald-100/80">
            {p.product_name ?? 'Asuransi Kendaraan'}{p.insurer_name ? ` · ${p.insurer_name}` : ''}
          </motion.p>
          {p.policy_number && (
            <motion.p {...enter(0.2)} className="mt-3 font-mono text-xs text-emerald-300">No. Polis {p.policy_number}</motion.p>
          )}
        </div>
      </header>

      <main className="max-w-2xl mx-auto px-5 -mt-8 pb-16 space-y-4">
        <motion.section {...enter(0.2)} aria-label="Ringkasan polis" className="bg-white rounded-2xl shadow-lg shadow-emerald-900/5 border border-emerald-900/10 p-5">
          <div className="grid grid-cols-2 gap-4">
            <Row label="TERTANGGUNG" value={p.insured_name} />
            <Row label="NO. ORDER" value={<span className="font-mono text-xs">{p.order_number}</span>} />
            <Row label="PENANGGUNG" value={<span className="inline-flex items-center gap-1.5"><Building2 size={13} className="text-emerald-700 shrink-0" aria-hidden />{p.insurer_name ?? '-'}</span>} />
            <Row label="TERBIT" value={formatDate(p.issued_at)} />
            <div className="col-span-2">
              <Row
                label="PERIODE PERTANGGUNGAN"
                value={<span className="inline-flex items-center gap-1.5"><CalendarRange size={13} className="text-emerald-700 shrink-0" aria-hidden />{formatDate(p.start_date)} — {formatDate(p.end_date)}</span>}
              />
            </div>
          </div>
          <div className="mt-4 pt-4 border-t border-dashed border-emerald-900/10 grid grid-cols-2 gap-4">
            <Row label="KENDARAAN" value={<span className="inline-flex items-center gap-1.5"><Car size={13} className="text-emerald-700 shrink-0" aria-hidden />{vehicle}</span>} />
            <Row label="NOMOR PLAT" value={p.vehicle.plate ?? '-'} />
          </div>
        </motion.section>

        <motion.div {...enter(0.28)}>
          {p.document_url ? (
            <motion.a
              href={p.document_url}
              target="_blank"
              rel="noopener noreferrer"
              onClick={onOpenDocument}
              whileTap={reduce ? undefined : { scale: 0.98 }}
              className="w-full flex items-center justify-center gap-2 h-14 rounded-2xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-sm shadow-lg shadow-emerald-900/10"
            >
              {opening ? <Loader2 size={18} className="animate-spin motion-reduce:animate-none" aria-hidden /> : <Download size={18} aria-hidden />}
              Unduh / Lihat e-polis
            </motion.a>
          ) : (
            <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 flex gap-3 text-sm text-amber-800">
              <FileText size={18} className="shrink-0 mt-0.5" aria-hidden />
              <p>Dokumen e-polis sedang disiapkan. Coba buka tautan ini lagi nanti, atau hubungi agen Anda.</p>
            </div>
          )}
        </motion.div>

        <motion.p {...enter(0.34)} className="text-2xs text-neutral-500 text-center leading-relaxed">
          Tautan ini khusus untuk e-polis di atas dan berlaku sampai {formatDate(p.link_expires_at)}.
          Jangan teruskan tautan ini ke orang lain.
        </motion.p>
      </main>
    </div>
  );
};

export default PublicPolicyPage;

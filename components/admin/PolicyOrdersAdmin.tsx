import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Upload, ChevronDown, Download, Link, Circle, Printer, FileText, CheckCircle2, XCircle } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import {
  getOrderPage, updateOrderStatus, uploadPolicyDocument,
  addNotification, addCommission, awardCoins,
  createReviewToken, getAdminNotifications, markAdminNotificationRead,
  getPaymentsByOrderIds,
  type SpPolicyOrder, type SpAdminNotification, type SpPayment, type SpCommission,
} from '../../services/supabaseService';
import { submitPolicyToInsurer } from '../../services/insurerApiService';
import { formatIDR } from '../car-wizard/WizardUI';
import { SecureDocLink, SecureDocImage } from '../shared/SecureDoc';
import { publishAndDownloadQuotation } from '../../services/quotationService';
import { fromCustomerOrder } from '../../services/quotationSlipAdapter';
import { useToast } from '../ui';
import { filterLabel } from './filterLabels';
import { FilterBar } from './shared/FilterBar';
import { DetailDrawer } from './shared/DetailDrawer';
import { AdminEmptyState } from './adminUI';
import ModuleIcon from '../shared/ModuleIcon';
import { ORDER_STATUS_META } from '../../lib/statusMeta';
import { safeAdminUrl } from '../../services/adminSecurity';
import SurveyPhotoVerificationPanel from './SurveyPhotoVerificationPanel';
import { readSurveyPhotoVerification, needsPhotoAttention, type SurveyPhotoVerification } from '../../services/surveyPhotoVerification';
import { buildStoredOrderLines } from '../../services/premiumLines';
import { computeOrderBillingState, formatShortIdDate } from '../../services/billingCycle';
import { photoApprovalGuard, overrideNote, paymentDifference } from '../../services/approvalGuards';
import { queueAge, waitingSince, sortOldestWaitingFirst, summarizeQueue, QUEUE_SLA_HOURS, type AgeTone } from '../../services/queueAge';
import { downloadSppaPdf, readInsured, readVehicle, readDeclarations, coverageLabel, formatIdDate } from '../../services/sppaPdf';
import {
  listAdminOrderDocuments, orderDocumentUrl, orderDocumentLabel,
  buildFullOrderReportSpec, buildSummaryOrderReportSpec,
  type OrderDocument, type ExportableOrder,
} from '../../services/orderExport';
import PolicyReportExportMenu from '../shared/PolicyReportExportMenu';

// Label + warna + ikon dari sumber tunggal lib/statusMeta (v2.8.7) — salinan
// lokal sebelumnya melenceng dari adminUI/OperatorOrders untuk status yang sama.
const STATUS_META = Object.fromEntries(
  Object.entries(ORDER_STATUS_META).map(([k, m]) => [k, { label: m.label, color: m.badgeClass, Icon: m.Icon }]),
) as Record<SpPolicyOrder['status'], { label: string; color: string; Icon: any }>;

// Status yang tidak dikenal (data lama / status baru dari backend) dulu membuat
// seluruh halaman crash ("reading 'color'"). Sekarang tampil sebagai label netral.
const statusMetaFor = (status: string) =>
  STATUS_META[status as SpPolicyOrder['status']]
  ?? { label: String(status ?? '—').replace(/_/g, ' ').toLowerCase(), color: 'bg-neutral-100 text-neutral-700', Icon: Circle };

const AI_SCORE_COLOR = (score?: number) => {
  if (!score) return 'text-ds-ink3';
  if (score >= 80) return 'text-emerald-700 dark:text-emerald-400';
  if (score >= 60) return 'text-amber-800 dark:text-amber-400';
  return 'text-rose-700 dark:text-rose-300';
};

// ── Order Detail Modal ───────────────────────────────────────────────────────

interface DetailProps {
  order: SpPolicyOrder;
  onClose: () => void;
  onStatusChange: (id: string, status: SpPolicyOrder['status'], extras?: any) => Promise<boolean>;
  payment?: SpPayment | null;
  onPhotoVerification?: (id: string, result: SurveyPhotoVerification) => void;
}

/** Order yang foto survei-nya ditandai AI dan masih menunggu keputusan. */
const needsPhotoReview = (o: SpPolicyOrder): boolean =>
  (o.status === 'SUBMITTED' || o.status === 'UNDER_REVIEW')
  && needsPhotoAttention(o.vehicle_details);

const OrderDetailModal: React.FC<DetailProps> = ({ order, onClose, onStatusChange, payment, onPhotoVerification }) => {
  const [notes, setNotes] = useState('');
  // v2.63.0 — Setujui terkunci bila foto survei terakhir DITOLAK, kecuali
  // admin menyatakan sudah memeriksa dan menulis alasannya.
  const photoGuard = photoApprovalGuard(order);
  const [photoOverride, setPhotoOverride] = useState(false);
  const approveLocked = photoGuard.blocked && !(photoOverride && notes.trim().length >= 10);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [linkCopied, setLinkCopied] = useState(false);
  const [generatingLink, setGeneratingLink] = useState(false);
  const [insurerMsg, setInsurerMsg] = useState<{ text: string; isError: boolean } | null>(null);
  const [downloadingSlip, setDownloadingSlip] = useState(false);
  const [printingSppa, setPrintingSppa] = useState(false);
  const [docs, setDocs] = useState<OrderDocument[] | null>(null);
  const [docsError, setDocsError] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const toast = useToast();
  const reduceMotion = useReducedMotion();

  // v2.35.0 — dokumen order (STNK, KTP, BSTK, foto & laporan survei).
  useEffect(() => {
    if (!order.order_number) { setDocs([]); return; }
    let alive = true;
    setDocs(null);
    setDocsError(false);
    listAdminOrderDocuments(order.order_number)
      .then(list => { if (alive) setDocs(list); })
      .catch(() => { if (alive) { setDocs([]); setDocsError(true); } });
    return () => { alive = false; };
  }, [order.order_number]);

  // SPPA ini khusus asuransi kendaraan; order travel/PA/MPAR tidak punya data kendaraan.
  const isVehicleOrder = order.vehicle_type === 'CAR' || order.vehicle_type === 'MOTORCYCLE'
    || order.coverage_type === 'COMPREHENSIVE' || order.coverage_type === 'TLO';

  const handlePrintSppa = async () => {
    if (printingSppa) return;
    setPrintingSppa(true);
    try {
      await downloadSppaPdf(order as unknown as ExportableOrder);
    } catch (e) {
      console.error('SPPA download failed:', e);
      toast.error('Gagal menyiapkan SPPA. Coba lagi.');
    } finally {
      setPrintingSppa(false);
    }
  };

  const handleDownloadSlip = async () => {
    if (downloadingSlip) return;
    setDownloadingSlip(true);
    try {
      await publishAndDownloadQuotation(fromCustomerOrder(order as any), { sourceApp: 'ADMIN', orderId: (order as any).id, totalPremiumNumeric: (order as any).total_premium ?? undefined });
    } catch (e) {
      console.error('Quotation slip download failed:', e);
      toast.error('Gagal mengunduh slip penawaran. Coba lagi.');
    } finally {
      setDownloadingSlip(false);
    }
  };

  const handleSendReviewLink = async () => {
    setGeneratingLink(true);
    const token = await createReviewToken(order.id);
    setGeneratingLink(false);
    if (!token) { toast.error('Gagal membuat link ulasan. Coba lagi.'); return; }
    const url = `${window.location.origin}/review/${token}`;
    try {
      await navigator.clipboard.writeText(url);
      setLinkCopied(true);
      setTimeout(() => setLinkCopied(false), 3000);
    } catch {
      // Clipboard is blocked without a secure context or user gesture. The link
      // is single-use and 7-day-expiring, so it is shown rather than lost — in a
      // toast the admin can read and select, not a native prompt() that ignores
      // the theme and blocks the thread.
      toast.error(`Clipboard diblokir browser. Link ulasan: ${url}`);
    }
  };

  const handleApprove = async () => {
    if (approveLocked) {
      toast.error('Foto survei ditolak. Minta foto ulang, atau centang pernyataan dan tulis alasan minimal 10 huruf.');
      return;
    }
    setSaving(true);
    const reviewerNotes = photoGuard.blocked ? overrideNote(notes) : notes;
    const ok = await onStatusChange(order.id, 'APPROVED', { reviewer_notes: reviewerNotes });
    setSaving(false);
    if (ok) toast.success('Order disetujui.');
  };

  const handleReject = async () => {
    if (!notes.trim()) { toast.error('Wajib isi catatan penolakan.'); return; }
    setSaving(true);
    const ok = await onStatusChange(order.id, 'REJECTED', { reviewer_notes: notes });
    setSaving(false);
    if (ok) toast.success('Order ditolak.');
  };

  const handleReview = async () => {
    setSaving(true);
    await onStatusChange(order.id, 'UNDER_REVIEW');
    setSaving(false);
  };

  const handleUploadPolicy = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);

    const docUrl = await uploadPolicyDocument(file, order.order_number ?? order.id);
    if (!docUrl) { setUploading(false); toast.error('Upload dokumen polis gagal. Coba lagi.'); return; }

    const policyNumber = order.policy_number
      ?? `SP-${(order.product_code ?? 'MRKB').replace(/_/g, '-')}-${Date.now().toString(36).toUpperCase()}`;

    const issued = await onStatusChange(order.id, 'ISSUED', {
      policy_number: policyNumber,
      policy_document_url: docUrl,
    });
    // v2.41.0 — bila server menolak status ISSUED, berhenti di sini: tanpa
    // baris komisi, koin, notifikasi ke mitra, atau kiriman ke penanggung.
    if (!issued) { setUploading(false); return; }

    // v2.22.1 — komisi & koin memakai angka yang dikunci server saat order
    // dibuat (tarif produk dari menu Asuransi − diskon; koin dari tier agen).
    // Tidak dihitung ulang di sini dan tidak ada tarif koin per produk.
    const discountRate = Number(order.discount_rate ?? 0);
    const commissionAmount = Math.max(0, Math.round(Number(order.commission_amount ?? 0)));
    const coinReward = Math.max(0, Math.floor(Number(order.coin_reward ?? 0)));

    // FIX 2026-10-26 (cross-app audit #4): this used to hardcode
    // product_type: 'CAR' regardless of the order's real product, corrupting
    // sp_commissions.product_type for every TRAVEL/PA/MPAR/LIFE issuance and
    // breaking AgentCommission's per-product breakdown. Derive it from the
    // order: non-vehicle coverage types map directly, else the vehicle type.
    const commissionProductType: SpCommission['product_type'] =
      order.coverage_type === 'TRAVEL' ? 'TRAVEL'
      : order.coverage_type === 'PA' ? 'PA'
      : order.coverage_type === 'MPAR' ? 'MPAR'
      : order.coverage_type === 'LIFE' ? 'LIFE'
      : (order.vehicle_type ?? 'CAR');

    if (commissionAmount > 0) await addCommission({
      agent_id: order.agent_id,
      client_name: order.client_name,
      product_type: commissionProductType,
      premium_amount: order.total_premium,
      commission_amount: commissionAmount,
      discount_rate: discountRate,
      coin_reward: coinReward,
      order_id: order.id,
      order_number: order.order_number,
      status: 'PENDING',
    });

    // Award coins
    if (coinReward > 0) {
      await awardCoins(
        order.agent_id,
        coinReward,
        order.id,
        `Koin dari order ${order.order_number} – ${order.client_name}`
      );
    }

    // Notify agent — policy issued
    await addNotification({
      agent_id: order.agent_id,
      type: 'SYSTEM',
      title: `Polis ${policyNumber} Telah Diterbitkan!`,
      body: `Order ${order.order_number} untuk ${order.client_name} telah disetujui dan polis dapat diunduh.`,
      metadata: { link: `policy:order:${order.id}`, order_id: order.id, policy_document_url: docUrl },
    });

    // Notify agent — commission + coins earned
    if (commissionAmount > 0 || coinReward > 0) await addNotification({
      agent_id: order.agent_id,
      type: 'COMMISSION_EARNED',
      title: `Komisi & Koin Diperoleh!`,
      body: `Komisi ${formatIDR(commissionAmount)} + ${coinReward} koin (Rp ${(coinReward * 1000).toLocaleString('id-ID')}) dari order ${order.order_number}.`,
      metadata: { link: 'wallet' },
    });

    // Submit to insurer via abstraction layer
    const submission = await submitPolicyToInsurer(order.id);
    if (submission.success && submission.method === 'API') {
      setInsurerMsg({ text: 'Polis berhasil dikirim ke sistem penanggung.', isError: false });
    } else if (submission.success && submission.method === 'MANUAL') {
      setInsurerMsg({ text: 'Dokumen perlu dikirim manual ke penanggung. Notifikasi admin telah dibuat.', isError: false });
    } else {
      setInsurerMsg({ text: submission.message ?? 'Gagal mengirim ke penanggung.', isError: true });
    }

    setUploading(false);
    // Keep modal open briefly to show the insurer submission message
    setTimeout(() => onClose(), 3000);
  };

  const statusMeta = statusMetaFor(order.status);

  return (
    <DetailDrawer
      open
      onClose={onClose}
      title={order.order_number ?? '—'}
      subtitle={order.product_name}
      headerExtra={
        <span className={`flex items-center gap-1 text-2xs font-black uppercase tracking-widest px-3 py-1.5 rounded-full ${statusMeta.color}`}>
          <statusMeta.Icon size={10} /> {statusMeta.label}
        </span>
      }
      footer={
        <div className="flex gap-3 flex-wrap">
          {isVehicleOrder && (
          <motion.button
            type="button"
            disabled={printingSppa}
            onClick={handlePrintSppa}
            whileTap={reduceMotion || printingSppa ? undefined : { scale: 0.96 }}
            className="flex items-center gap-1.5 px-4 py-3 rounded-2xl text-xs font-black uppercase tracking-widest bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-500/20 disabled:opacity-60 transition-colors"
          >
            <Printer size={12} />
            {printingSppa ? 'Menyiapkan…' : 'Cetak SPPA'}
          </motion.button>
          )}
          <button
            disabled={downloadingSlip}
            onClick={handleDownloadSlip}
            className="flex items-center gap-1.5 px-4 py-3 rounded-2xl text-xs font-black uppercase tracking-widest bg-sky-500/10 text-sky-700 dark:text-sky-400 hover:bg-sky-500/20 transition-colors"
          >
            <Download size={12} />
            {downloadingSlip ? 'Menyiapkan…' : 'Quotation Slip'}
          </button>
          {/* Send review link — available for all non-issued/rejected orders */}
          {(order.status === 'SUBMITTED' || order.status === 'UNDER_REVIEW' || order.status === 'APPROVED') && (
            <button
              disabled={generatingLink}
              onClick={handleSendReviewLink}
              className={`flex items-center gap-1.5 px-4 py-3 rounded-2xl text-xs font-black uppercase tracking-widest transition-colors ${
                linkCopied
                  ? 'bg-emerald-500 text-white'
                  : 'bg-violet-500/10 text-violet-700 dark:text-violet-400 hover:bg-violet-500/20'
              }`}
            >
              <Link size={12} />
              {generatingLink ? '…' : linkCopied ? 'Tautan tersalin' : 'Kirim Link Review'}
            </button>
          )}
          {order.status === 'SUBMITTED' && (
            <button
              disabled={saving}
              onClick={handleReview}
              className="flex-1 py-3 rounded-2xl text-xs font-black uppercase tracking-widest bg-teal-500/10 text-teal-800 dark:text-teal-300 hover:bg-teal-600 hover:text-white transition-colors"
            >
              {saving ? '…' : 'Mulai Review'}
            </button>
          )}
          {(order.status === 'SUBMITTED' || order.status === 'UNDER_REVIEW') && (
            <>
              <button
                disabled={saving || approveLocked}
                onClick={handleApprove}
                title={approveLocked ? 'Foto survei ditolak. Minta foto ulang, atau centang pernyataan dan tulis alasan.' : undefined}
                className="flex-1 py-3 rounded-2xl text-xs font-black uppercase tracking-widest bg-emerald-500 text-white hover:bg-emerald-600 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
              >
                {saving ? '…' : 'Setujui'}
              </button>
              <button
                disabled={saving}
                onClick={handleReject}
                className="flex-1 py-3 rounded-2xl text-xs font-black uppercase tracking-widest bg-rose-500/10 text-rose-700 dark:text-rose-300 hover:bg-rose-500 hover:text-white transition-colors"
              >
                {saving ? '…' : 'Tolak'}
              </button>
            </>
          )}
          {order.status === 'APPROVED' && (
            <>
              <input ref={fileRef} type="file" accept=".pdf" onChange={handleUploadPolicy} className="hidden" />
              <button
                disabled={uploading}
                onClick={() => fileRef.current?.click()}
                className="flex-1 flex items-center justify-center gap-2 py-3 rounded-2xl text-xs font-black uppercase tracking-widest bg-emerald-500 text-white hover:bg-emerald-600 transition-colors"
              >
                <Upload size={14} />
                {uploading ? 'Mengupload…' : 'Upload Polis PDF → Terbitkan'}
              </button>
            </>
          )}
        </div>
      }
    >
        <div className="space-y-5">
          {/* v2.35.0 — Pemegang polis / tertanggung (KYC SPPA, fallback ke kolom order lama) */}
          {(() => {
            const ins = readInsured(order as unknown as ExportableOrder);
            return (
              <div>
                <p className="text-2xs font-black uppercase tracking-widest text-ds-ink3 mb-3">Pemegang Polis / Tertanggung</p>
                <div className="grid grid-cols-2 gap-3">
                  {[
                    ['Nama', ins.name],
                    ['NIK (KTP)', ins.nik],
                    ['Tanggal Lahir', ins.birthDate],
                    ['Pekerjaan', ins.occupation],
                    ['Telepon', ins.phone],
                    ['Email', ins.email],
                    ['Alamat', ins.address],
                    ['Kota / Kode Pos', `${ins.city} ${ins.postalCode !== '-' ? ins.postalCode : ''}`.trim()],
                  ].map(([k, val]) => (
                    <div key={k} className="bg-ds-card2 rounded-2xl p-3">
                      <p className="text-2xs font-black uppercase tracking-widest text-ds-ink3">{k}</p>
                      <p className="text-sm font-bold mt-0.5 break-words">{val}</p>
                    </div>
                  ))}
                </div>
              </div>
            );
          })()}

          {/* Vehicle details — rangka/mesin dibaca dari chassis_number ?? chassis */}
          {(() => {
            const veh = readVehicle(order as unknown as ExportableOrder);
            return (
              <div>
                <p className="text-2xs font-black uppercase tracking-widest text-ds-ink3 mb-3">Detail Kendaraan</p>
                <div className="grid grid-cols-2 gap-3">
                  {[
                    ['Jenis', veh.type],
                    ['Merk / Model', veh.makeModel],
                    ['Tahun', veh.year],
                    ['Warna', veh.color],
                    ['Plat Nomor', veh.plate],
                    ['No. Rangka', veh.chassis],
                    ['No. Mesin', veh.engine],
                    ['Penggunaan', veh.use],
                    ['Kendaraan Baru', veh.brandNew],
                    ['Leasing', veh.leasing],
                    ['Provinsi / Zona', `${veh.province} (Zona ${order.zone ?? '-'})`],
                  ].map(([k, val]) => (
                    <div key={k} className="bg-ds-card2 rounded-2xl p-3">
                      <p className="text-2xs font-black uppercase tracking-widest text-ds-ink3">{k}</p>
                      <p className="text-sm font-bold mt-0.5 break-all">{val}</p>
                    </div>
                  ))}
                </div>
              </div>
            );
          })()}

          {/* Pernyataan SPPA */}
          {isVehicleOrder && (() => {
            const dec = readDeclarations(order as unknown as ExportableOrder);
            return (
              <div>
                <p className="text-2xs font-black uppercase tracking-widest text-ds-ink3 mb-3">Pernyataan SPPA</p>
                <div className="bg-ds-card2 rounded-2xl p-4 space-y-2">
                  {dec.items.map(d => (
                    <div key={d.key} className="flex items-start gap-2 text-xs">
                      {d.accepted
                        ? <CheckCircle2 size={14} className="mt-0.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                        : <XCircle size={14} className="mt-0.5 shrink-0 text-ds-ink3" />}
                      <span className={d.accepted ? 'text-ds-ink' : 'text-ds-ink3'}>{d.text}</span>
                    </div>
                  ))}
                  <p className="text-[11px] text-ds-ink3 border-t border-ds-border pt-2">
                    {dec.acceptedAt
                      ? `Disetujui pemohon ${formatIdDate(dec.acceptedAt, true)}`
                      : 'Pernyataan belum tercatat (order dibuat sebelum formulir SPPA digital).'}
                  </p>
                </div>
              </div>
            );
          })()}

          {/* Dokumen order */}
          <div>
            <p className="text-2xs font-black uppercase tracking-widest text-ds-ink3 mb-3">Dokumen</p>
            {docs === null ? (
              <p className="text-xs text-ds-ink3">Memuat dokumen…</p>
            ) : docs.length === 0 ? (
              <p className="text-xs text-ds-ink3">
                {docsError ? 'Daftar dokumen gagal dimuat. Tutup lalu buka lagi detail order ini.' : 'Belum ada dokumen untuk order ini.'}
              </p>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                {docs.map(d => {
                  const url = orderDocumentUrl(d);
                  return (
                    <SecureDocLink
                      key={d.id}
                      url={url}
                      className="flex items-center gap-2 bg-ds-card2 rounded-2xl px-3 py-2.5 text-xs font-bold text-ds-ink hover:bg-emerald-500/10 transition-colors"
                    >
                      <FileText size={13} className="shrink-0 text-emerald-700 dark:text-emerald-400" />
                      <span className="truncate">{orderDocumentLabel(d)}</span>
                    </SecureDocLink>
                  );
                })}
              </div>
            )}
          </div>

          {/* Vehicle image + AI score */}
          <div className="grid grid-cols-2 gap-4">
            {order.vehicle_image_url && (
              <div>
                <p className="text-2xs font-black uppercase tracking-widest text-ds-ink3 mb-2">Foto Kendaraan</p>
                {/* Bucket order-documents privat: muat lewat signed URL. */}
                <SecureDocImage
                  url={order.vehicle_image_url}
                  alt="Foto kendaraan"
                  className="rounded-2xl w-full object-cover max-h-40 border border-ds-border"
                />
              </div>
            )}
            <div>
              <p className="text-2xs font-black uppercase tracking-widest text-ds-ink3 mb-2">Skor AI Survey</p>
              <div className="bg-ds-card2 rounded-2xl p-4 text-center">
                <p className={`text-4xl font-black ${AI_SCORE_COLOR(order.ai_score)}`}>
                  {order.ai_score ?? '—'}
                </p>
                <p className="text-2xs font-black uppercase tracking-widest text-ds-ink3 mt-1">
                  {order.ai_verdict ?? '-'}
                </p>
              </div>
              {Array.isArray(order.ai_findings) && order.ai_findings.length > 0 && (
                <div className="mt-2 space-y-1">
                  {(order.ai_findings as any[]).slice(0, 3).map((f: any, i: number) => (
                    <p key={i} className="text-2xs text-ds-ink3 truncate">• {f.description ?? f}</p>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Verifikasi AI foto survei — rujukan untuk underwriter, bukan keputusan */}
          {order.vehicle_type !== 'MOTORCYCLE' && order.order_number && (
            <SurveyPhotoVerificationPanel
              orderNumber={order.order_number}
              vehicleDetails={order.vehicle_details}
              productName={order.product_name}
              clientName={order.client_name}
              onUpdated={(r) => onPhotoVerification?.(order.id, r)}
            />
          )}

          {/* Premium breakdown */}
          <div>
            <p className="text-2xs font-black uppercase tracking-widest text-ds-ink3 mb-3">Rincian Premi</p>
            <div className="bg-ds-card2 rounded-2xl p-4 space-y-2">
              {[
                ['Jenis Pertanggungan', coverageLabel(order.coverage_type)],
                ['Harga Pertanggungan', formatIDR(order.sum_insured)],
                ['Periode', `${formatIdDate(order.start_date)} s/d ${formatIdDate(order.end_date)}`],
                ['OJK Rate', order.ojk_rate ? `${(order.ojk_rate * 100).toFixed(2)}%` : '-'],
              ].map(([k, val]) => (
                <div key={k} className="flex justify-between text-xs">
                  <span className="text-ds-ink3 font-medium">{k}</span>
                  <span className="font-bold">{val}</span>
                </div>
              ))}
              {/* v2.27.0 — premi, setiap perluasan dan setiap biaya tampil sendiri. */}
              <div className="border-t border-ds-border pt-2 space-y-2">
                {buildStoredOrderLines(order).lines.map((line) => (
                  <div key={line.key} className="flex justify-between gap-3 text-xs">
                    <div className="min-w-0">
                      <span className="text-ds-ink3 font-medium">{line.label}</span>
                      {line.note && <p className="text-[11px] leading-4 text-ds-ink3/70">{line.note}</p>}
                    </div>
                    <span className={`shrink-0 font-bold ${line.amount < 0 ? 'text-ds-green' : ''}`}>
                      {line.amount < 0 ? `- ${formatIDR(-line.amount)}` : line.amount === 0 ? 'Termasuk' : formatIDR(line.amount)}
                    </span>
                  </div>
                ))}
              </div>
              <div className="border-t border-ds-border pt-2 flex justify-between">
                <span className="text-xs font-black uppercase tracking-widest text-ds-ink2">Total Premi</span>
                <span className="font-black text-ds-green">{formatIDR(order.total_premium)}</span>
              </div>
            </div>
          </div>

          {/* Payment & 30-Day Agent Outstanding Billing status */}
          {(() => {
            const billing = computeOrderBillingState(order, payment);
            return (
              <div className={`p-4 rounded-2xl border ${
                billing.isPaid ? 'bg-emerald-500/10 border-emerald-500/20' :
                billing.isOverdue ? 'bg-rose-500/10 border-rose-500/25' :
                billing.isDueSoon || payment?.status === 'PENDING' ? 'bg-amber-500/10 border-amber-500/20' :
                'bg-neutral-500/5 border-ds-border'
              }`}>
                <div className="flex items-center justify-between gap-2 mb-2">
                  <p className="text-2xs font-bold uppercase tracking-wider text-ds-ink3">Status Pembayaran & Tagihan Agen (30 Hari)</p>
                  <span className={`text-2xs font-bold px-2 py-0.5 rounded-full ${
                    billing.isPaid ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300' :
                    billing.isOverdue ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300' :
                    'bg-amber-500/15 text-amber-800 dark:text-amber-300'
                  }`}>
                    {billing.label}
                  </span>
                </div>
                {billing.isPaid ? (
                  <div className="space-y-1">
                    <p className="text-sm font-bold text-emerald-700 dark:text-emerald-400">✓ Premi Telah Dilunasi</p>
                    {(() => {
                      const diff = paymentDifference(payment, order.total_premium);
                      if (diff === null) return null;
                      return (
                        <p role="alert" className="text-xs font-bold text-amber-800 dark:text-amber-300">
                          {diff < 0
                            ? `Kurang bayar ${formatIDR(-diff)}: dibayar ${formatIDR(payment!.paid_amount ?? 0)}, total premi ${formatIDR(order.total_premium)}.`
                            : `Lebih bayar ${formatIDR(diff)}: dibayar ${formatIDR(payment!.paid_amount ?? 0)}, total premi ${formatIDR(order.total_premium)}.`}
                        </p>
                      );
                    })()}
                    {payment && (
                      <p className="text-2xs text-ds-ink3">{formatIDR(payment.paid_amount ?? payment.amount)} · {payment.payment_method ?? payment.payment_channel ?? '—'} · {payment.paid_at ? new Date(payment.paid_at).toLocaleDateString('id-ID', { day:'2-digit', month:'short', year:'numeric', hour:'2-digit', minute:'2-digit' }) : ''}</p>
                    )}
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    <p className="text-xs text-ds-ink font-semibold tabular-nums">
                      Outstanding: {formatIDR(billing.amountDue)} · Jatuh tempo: {formatShortIdDate(billing.dueAt)}
                    </p>
                    {payment?.status === 'PENDING' && safeAdminUrl(payment.invoice_url) && (
                      <a href={safeAdminUrl(payment.invoice_url)!} target="_blank" rel="noopener noreferrer" className="text-2xs font-bold text-amber-800 dark:text-amber-300 hover:underline flex items-center gap-1">
                        <Link size={11} /> Buka Invoice Aktif
                      </a>
                    )}
                  </div>
                )}
              </div>
            );
          })()}

          {/* v2.63.0 — kunci Setujui saat foto survei ditolak */}
          {photoGuard.blocked && (order.status === 'SUBMITTED' || order.status === 'UNDER_REVIEW') && (
            <div role="alert" className="p-4 rounded-2xl border border-rose-500/25 bg-rose-500/10 space-y-2">
              <p className="text-sm font-bold text-rose-700 dark:text-rose-300">
                Foto survei ditolak{photoGuard.score !== null ? ` (skor ${photoGuard.score})` : ''}, jadi tombol Setujui terkunci.
              </p>
              <p className="text-xs text-ds-ink2">
                Kirim tautan ulasan ke mitra untuk foto ulang. Bila Anda sudah memeriksa foto dan tetap ingin menyetujui, centang di bawah dan tulis alasannya di Catatan Reviewer.
              </p>
              <label className="flex items-start gap-2 text-xs font-semibold text-ds-ink">
                <input type="checkbox" checked={photoOverride} onChange={e => setPhotoOverride(e.target.checked)} className="mt-0.5" />
                Saya sudah memeriksa foto dan bertanggung jawab atas persetujuan ini.
              </label>
            </div>
          )}

          {/* Reviewer notes */}
          {(order.status === 'SUBMITTED' || order.status === 'UNDER_REVIEW') && (
            <div>
              <label className="text-2xs font-black uppercase tracking-widest text-ds-ink3 block mb-2">
                Catatan Reviewer
              </label>
              <textarea
                value={notes}
                onChange={e => setNotes(e.target.value)}
                rows={3}
                placeholder="Catatan persetujuan atau alasan penolakan…"
                className="w-full bg-ds-card2 border border-ds-border rounded-2xl px-4 py-3 text-sm text-ds-ink focus:outline-none focus:border-emerald-500 resize-none"
              />
            </div>
          )}

          {order.reviewer_notes && (
            <div className="p-4 bg-blue-500/10 rounded-2xl">
              <p className="text-2xs font-black uppercase tracking-widest text-blue-700 dark:text-blue-400 mb-1">Catatan Admin</p>
              <p className="text-sm text-blue-700 dark:text-blue-300">{order.reviewer_notes}</p>
            </div>
          )}

          {/* Issued policy link */}
          {order.policy_document_url && (
            <SecureDocLink
              url={order.policy_document_url}
              className="flex items-center gap-2 px-4 py-3 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 rounded-2xl text-xs font-black uppercase tracking-widest hover:bg-emerald-500/20 transition-colors"
            >
              <Download size={14} />
              Download Polis ({order.policy_number ?? '—'})
            </SecureDocLink>
          )}

          {/* Insurer submission result */}
          {insurerMsg && (
            <div className={`p-4 rounded-2xl border text-sm font-bold ${
              insurerMsg.isError
                ? 'bg-rose-500/10 border-rose-500/20 text-rose-700 dark:text-rose-300'
                : 'bg-emerald-500/10 border-emerald-500/20 text-emerald-700 dark:text-emerald-400'
            }`}>
              {insurerMsg.text}
            </div>
          )}
        </div>
    </DetailDrawer>
  );
};

// ── Main Component ────────────────────────────────────────────────────────────

const PolicyOrdersAdmin: React.FC<{ initialPending?: boolean }> = ({ initialPending = false }) => {
  const [orders, setOrders] = useState<SpPolicyOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMoreOrders, setHasMoreOrders] = useState(true);
  const [visibleLimit, setVisibleLimit] = useState(30);
  // Mode antrean: dipakai oleh menu "Antrean Review". Semua keputusan tetap
  // terjadi di satu layar ini — tidak ada lagi view persetujuan terpisah yang
  // menyembunyikan dokumen dan riwayat order.
  const [filter, setFilter] = useState<string>(initialPending ? 'PENDING' : 'ALL');
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<SpPolicyOrder | null>(null);
  const [adminNotifs, setAdminNotifs] = useState<SpAdminNotification[]>([]);
  const [showNotifs, setShowNotifs] = useState(false);
  const [payments, setPayments] = useState<Record<string, SpPayment>>({});
  const listToast = useToast();

  const load = useCallback(async () => {
    setLoading(true);
    setVisibleLimit(30);
    try {
      const [data, notifs] = await Promise.all([getOrderPage(100, 0, true), getAdminNotifications()]);
      setOrders(data);
      setHasMoreOrders(data.length === 100);
      setAdminNotifs(notifs);
      if (data.length > 0) {
        const pmts = await getPaymentsByOrderIds(data.map(o => o.id));
        const map: Record<string, SpPayment> = {};
        pmts.forEach(p => { if (!map[p.order_id]) map[p.order_id] = p; });
        setPayments(map);
      } else {
        setPayments({});
      }
    } catch (error) {
      listToast.error(error instanceof Error ? error.message : 'Gagal memuat daftar polis.');
    } finally {
      setLoading(false);
    }
  }, [listToast]);

  useEffect(() => { void load(); }, [load]);

  const loadMoreOrders = async () => {
    if (loadingMore) return;
    if (visibleLimit < visible.length) {
      setVisibleLimit(limit => Math.min(limit + 30, visible.length));
      return;
    }
    if (!hasMoreOrders) return;
    setLoadingMore(true);
    try {
      const page = await getOrderPage(100, orders.length, true);
      setOrders(current => [...current, ...page.filter(order => !current.some(existing => existing.id === order.id))]);
      setHasMoreOrders(page.length === 100);
      if (page.length > 0) {
        const pmts = await getPaymentsByOrderIds(page.map(order => order.id));
        setPayments(current => {
          const next = { ...current };
          pmts.forEach(payment => { if (!next[payment.order_id]) next[payment.order_id] = payment; });
          return next;
        });
      }
    } catch (error) {
      listToast.error(error instanceof Error ? error.message : 'Gagal memuat order berikutnya.');
    } finally {
      setLoadingMore(false);
    }
  };

  const unreadCount = adminNotifs.filter(n => !n.read).length;

  const handleStatusChange = async (id: string, status: SpPolicyOrder['status'], extras?: any) => {
    const ok = await updateOrderStatus(id, status, extras);
    if (!ok) {
      listToast.error('Status order tidak berubah karena server menolak perubahan ini. Muat ulang lalu coba lagi.');
      return false;
    }
    setOrders(prev => prev.map(o =>
      o.id === id ? { ...o, status, ...extras } : o
    ));
    setSelected(prev => prev && prev.id === id ? { ...prev, status, ...extras } : prev);
    return true;
  };

  const FILTERS = ['ALL', 'PENDING', 'PHOTO_REVIEW', 'SUBMITTED', 'UNDER_REVIEW', 'APPROVED', 'ISSUED', 'REJECTED', 'CANCELLED'];

  const handlePhotoVerification = (id: string, result: SurveyPhotoVerification) => {
    const patch = (o: SpPolicyOrder) => o.id === id
      ? { ...o, vehicle_details: { ...(o.vehicle_details ?? {}), photo_verification: result } }
      : o;
    setOrders(prev => prev.map(patch));
    setSelected(prev => (prev ? patch(prev) : prev));
  };

  const visible = orders.filter(o => {
    if (filter === 'PHOTO_REVIEW') {
      if (!needsPhotoReview(o)) return false;
    } else if (filter === 'PENDING') {
      if (o.status !== 'SUBMITTED' && o.status !== 'UNDER_REVIEW') return false;
    } else if (filter !== 'ALL' && o.status !== filter) return false;
    const q = search.toLowerCase();
    if (!q) return true;
    const plate = (o.vehicle_details?.plate ?? '').toLowerCase();
    return (
      (o.client_name ?? '').toLowerCase().includes(q) ||
      (o.order_number ?? '').toLowerCase().includes(q) ||
      (o.product_name ?? '').toLowerCase().includes(q) ||
      (o.client_ktp ?? '').toLowerCase().includes(q) ||
      plate.includes(q)
    );
  });
  // v2.68.0 — filter antrean diurutkan dari yang paling lama menunggu.
  const QUEUE_FILTERS = new Set(['PENDING', 'PHOTO_REVIEW', 'SUBMITTED', 'UNDER_REVIEW', 'APPROVED']);
  const isQueueFilter = QUEUE_FILTERS.has(filter);
  const ordered = isQueueFilter ? sortOldestWaitingFirst(visible) : visible;
  const renderedOrders = ordered.slice(0, visibleLimit);
  const queueSummary = isQueueFilter ? summarizeQueue(visible) : null;

  const counts: Record<string, number> = { ALL: orders.length };
  FILTERS.slice(1).forEach(f => {
    counts[f] = f === 'PENDING'
      ? orders.filter(o => o.status === 'SUBMITTED' || o.status === 'UNDER_REVIEW').length
      : f === 'PHOTO_REVIEW'
        ? orders.filter(needsPhotoReview).length
        : orders.filter(o => o.status === f).length;
  });

  return (
    <div className="space-y-6 animate-fade-in">

      {/* Admin notification inbox */}
      {adminNotifs.length > 0 && (
        <div>
          <button
            onClick={() => setShowNotifs(!showNotifs)}
            className="flex items-center gap-2 mb-3"
          >
            <div className="relative">
              <ModuleIcon id="notifications" size={24} />
              {unreadCount > 0 && (
                <span style={{ color: '#FFFFFF' }} className="absolute -top-1 -right-1 w-3.5 h-3.5 bg-rose-600 rounded-full text-2xs font-black flex items-center justify-center">{unreadCount}</span>
              )}
            </div>
            <span className="text-2xs font-black uppercase tracking-widest text-ds-ink3">
              Notifikasi Admin ({unreadCount} baru)
            </span>
            <ChevronDown size={12} className={`text-ds-ink3 transition-transform ${showNotifs ? 'rotate-180' : ''}`} />
          </button>
          {showNotifs && (
            <div className="space-y-2 mb-4">
              {adminNotifs.slice(0, 10).map(notif => (
                <div
                  key={notif.id}
                  className={`p-4 rounded-2xl border transition-all ${notif.read ? 'bg-white/[0.01] border-ds-border' : 'bg-violet-500/5 border-violet-500/20'}`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-black text-ds-ink">{notif.title}</p>
                      <p className="text-2xs text-ds-ink3 mt-0.5">{notif.body}</p>
                      {notif.review_url && (
                        <div className="flex gap-2 mt-2">
                          <button
                            onClick={() => navigator.clipboard.writeText(notif.review_url!).catch(() => {})}
                            className="text-2xs font-black uppercase tracking-widest bg-violet-500/20 text-violet-700 dark:text-violet-400 hover:bg-violet-500/30 px-2.5 py-1 rounded-full"
                          >
                            Salin Link
                          </button>
                          <a
                            href={`https://wa.me/?text=${encodeURIComponent(`Tinjauan polis:\n${notif.review_url}`)}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-2xs font-black uppercase tracking-widest bg-emerald-500/20 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-500/30 px-2.5 py-1 rounded-full"
                          >
                            WhatsApp
                          </a>
                        </div>
                      )}
                    </div>
                    {!notif.read && (
                      <button
                        onClick={() => { markAdminNotificationRead(notif.id); setAdminNotifs(prev => prev.map(n => n.id === notif.id ? { ...n, read: true } : n)); }}
                        className="text-2xs text-ds-ink3 hover:text-ds-ink flex-shrink-0"
                      >
                        Tandai dibaca
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Summary */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        {FILTERS.slice(1).map(f => {
          return (
            <div
              key={f}
              onClick={() => setFilter(f)}
              className={`p-4 rounded-[1.5rem] border cursor-pointer transition-all ${
                filter === f ? 'border-emerald-500/50 bg-emerald-500/5' : 'border-ds-border bg-ds-card2 hover:border-ds-border'
              }`}
            >
              <p className={`text-2xl font-black ${counts[f] > 0 && (f === 'SUBMITTED' || f === 'PHOTO_REVIEW') ? 'text-amber-800 dark:text-amber-400' : 'text-ds-ink'}`}>{counts[f]}</p>
              <p className="text-2xs font-black uppercase tracking-widest text-ds-ink3 mt-1">{filterLabel(f)}</p>
            </div>
          );
        })}
      </div>

      {/* Toolbar */}
      <FilterBar
        chips={FILTERS.map(f => ({ id: f, label: filterLabel(f), count: counts[f] }))}
        active={filter}
        onActiveChange={setFilter}
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder="Cari order, klien, KTP, plat, produk…"
        onRefresh={load}
        extra={
          // v2.35.0 — ekspor data SPPA lengkap untuk order yang sedang tampil.
          // Excel/CSV memuat semua kolom; PDF memakai kolom ringkas agar terbaca.
          <PolicyReportExportMenu<ExportableOrder>
            label="Ekspor Order"
            variant="compact"
            disabled={loading || visible.length === 0}
            getSpec={() => buildFullOrderReportSpec(visible as unknown as ExportableOrder[], {
              audience: 'admin',
              filenameBase: 'SurePath-Order-Polis',
              title: 'Data Order Polis (SPPA)',
              subtitle: `Filter: ${filterLabel(filter)}${search.trim() ? ` · Cari "${search.trim()}"` : ''}`,
              summary: [{ label: 'Jumlah order', value: String(visible.length) }],
            })}
            getPdfSpec={() => buildSummaryOrderReportSpec(visible as unknown as ExportableOrder[], {
              audience: 'admin',
              filenameBase: 'SurePath-Order-Polis',
              title: 'Data Order Polis',
              subtitle: `Filter: ${filterLabel(filter)}`,
              summary: [{ label: 'Jumlah order', value: String(visible.length) }],
            })}
            onExported={fmt => listToast.success(`Ekspor ${fmt.toUpperCase()} siap diunduh.`)}
            onError={() => listToast.error('Ekspor gagal. Coba lagi.')}
          />
        }
      />
      {!loading && queueSummary && queueSummary.waiting > 0 && (
        <p role="status" className={`text-xs font-semibold ${queueSummary.late > 0 ? 'text-rose-700 dark:text-rose-300' : 'text-ds-ink2'}`}>
          {queueSummary.waiting} menunggu tindakan
          {queueSummary.late > 0 ? `, ${queueSummary.late} lewat ${QUEUE_SLA_HOURS} jam` : ''}
          {queueSummary.oldest ? `. Paling lama ${queueSummary.oldest.label}.` : '.'} Diurutkan dari yang paling lama.
        </p>
      )}
      {!loading && (
        <p className="text-2xs text-ds-ink3">
          {orders.length} order dimuat bertahap{hasMoreOrders ? ' · masih ada data berikutnya' : ''}; filter, ringkasan, dan ekspor berlaku untuk order yang sudah dimuat.
        </p>
      )}

      {/* Order list */}
      {loading ? (
        <div className="flex justify-center py-20">
          <div className="w-10 h-10 rounded-full border-4 border-emerald-500/20 border-t-emerald-500 animate-spin" />
        </div>
      ) : visible.length === 0 ? (
        <AdminEmptyState
          illustration="policies"
          title="Tidak Ada Order Ditemukan"
          hint="Belum ada order polis yang cocok dengan filter saat ini."
        />
      ) : (
        <div className="space-y-3">
          {renderedOrders.map(order => {
            const m = statusMetaFor(order.status);
            const vehicleIconId = order.vehicle_type === 'MOTORCYCLE' ? 'product' : 'car_protection';
            return (
              <div
                key={order.id}
                onClick={() => setSelected(order)}
                className="p-5 bg-ds-card2 border border-ds-border rounded-[2rem] cursor-pointer hover:border-ds-border hover:bg-ds-border/40 transition-all"
              >
                <div className="flex items-start gap-4">
                  <div className="w-11 h-11 rounded-2xl bg-ds-card2 flex items-center justify-center flex-shrink-0">
                    <ModuleIcon id={vehicleIconId} size={32} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-3 mb-1">
                      <div>
                        <p className="font-black text-sm">{order.client_name}</p>
                        <p className="text-2xs font-bold text-ds-ink3 uppercase tracking-widest">
                          {order.order_number} · {order.product_name}
                        </p>
                      </div>
                      <span className={`flex-shrink-0 flex items-center gap-1 text-2xs font-black uppercase tracking-widest px-2.5 py-1 rounded-full ${m.color}`}>
                        <m.Icon size={9} /> {m.label}
                      </span>
                    </div>
                    <div className="flex items-center gap-3 flex-wrap">
                      <span className="text-2xs font-bold text-ds-green">{formatIDR(order.total_premium)}/tahun</span>
                      {order.ai_score !== undefined && order.ai_score !== null && (
                        <span className={`text-2xs font-black uppercase tracking-widest ${AI_SCORE_COLOR(order.ai_score)}`}>
                          AI Score: {order.ai_score}
                        </span>
                      )}
                      {(() => {
                        const pv = readSurveyPhotoVerification(order.vehicle_details);
                        if (!pv) return null;
                        if (pv.status === 'LOLOS') return <span className="text-2xs font-black text-emerald-700 dark:text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-full">Foto lolos · {pv.score}</span>;
                        if (pv.status === 'DITOLAK') return <span className="text-2xs font-black text-rose-700 dark:text-rose-300 bg-rose-500/10 px-2 py-0.5 rounded-full">Foto ditolak · {pv.score}</span>;
                        return <span className="text-2xs font-black text-amber-800 dark:text-amber-400 bg-amber-500/10 px-2 py-0.5 rounded-full">Foto belum dapat dinilai</span>;
                      })()}
                      {(() => {
                        const b = computeOrderBillingState(order, payments[order.id]);
                        if (!b.isPaid && !b.isPayable) return null;
                        if (b.isPaid) return <span className="text-2xs font-bold text-emerald-700 dark:text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-full">✓ Lunas</span>;
                        if (b.isOverdue) return <span className="text-2xs font-bold text-rose-700 dark:text-rose-300 bg-rose-500/10 px-2 py-0.5 rounded-full">{b.label}</span>;
                        return <span className="text-2xs font-bold text-amber-800 dark:text-amber-300 bg-amber-500/10 px-2 py-0.5 rounded-full">{b.label}</span>;
                      })()}
                      {(() => {
                        const age = queueAge(waitingSince(order));
                        if (!age) {
                          return (
                            <span className="text-2xs text-ds-ink3">
                              {order.created_at ? new Date(order.created_at).toLocaleDateString('id-ID') : ''}
                            </span>
                          );
                        }
                        const tone: Record<AgeTone, string> = {
                          fresh: 'text-ds-ink2 bg-ds-border/60',
                          warn: 'text-amber-800 dark:text-amber-300 bg-amber-500/10',
                          late: 'text-rose-700 dark:text-rose-300 bg-rose-500/10',
                        };
                        const what = order.status === 'APPROVED' ? 'Menunggu terbit' : 'Menunggu review';
                        return (
                          <span className={`text-2xs font-bold px-2 py-0.5 rounded-full ${tone[age.tone]}`} title={order.created_at ? `Masuk ${new Date(order.created_at).toLocaleString('id-ID')}` : undefined}>
                            {what} {age.label}
                          </span>
                        );
                      })()}
                      <span className="text-2xs font-bold text-ds-ink3">Zona {order.zone} · {order.coverage_type}</span>
                    </div>
                  </div>
                  <ChevronDown size={14} className="text-ds-ink3 flex-shrink-0 -rotate-90 mt-1" />
                </div>
              </div>
            );
          })}
          {(visibleLimit < visible.length || hasMoreOrders) && (
            <div className="flex flex-col items-center gap-2 pt-2">
              <p className="text-2xs text-ds-ink3">Menampilkan {renderedOrders.length} dari {visible.length} order yang sudah dimuat.</p>
              <button
                type="button"
                onClick={() => void loadMoreOrders()}
                disabled={loadingMore}
                className="rounded-xl border border-ds-border bg-ds-card px-4 py-2 text-xs font-bold text-ds-ink transition-colors hover:bg-ds-card2 disabled:opacity-60"
              >
                {loadingMore ? 'Memuat…' : visibleLimit < visible.length ? 'Tampilkan 30 order lagi' : 'Muat 100 order berikutnya'}
              </button>
            </div>
          )}
        </div>
      )}

      {selected && (
        <OrderDetailModal
          order={selected}
          onClose={() => setSelected(null)}
          onStatusChange={handleStatusChange}
          payment={payments[selected.id] ?? null}
          onPhotoVerification={handlePhotoVerification}
        />
      )}
    </div>
  );
};

export default PolicyOrdersAdmin;

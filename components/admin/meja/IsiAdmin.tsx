// Isi tab berkas Admin: data, dokumen, foto, pemeriksaan, pembayaran, riwayat
// (v2.94.0). Yang berat (dokumen, pembayaran, unit) baru dimuat saat tabnya
// dibuka. Tautan dokumen privat dibuat per buka dan berlaku lima menit.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Copy, Download, Send } from 'lucide-react';
import { Language } from '../../../types';
import { createReviewToken, resolveDocumentUrl } from '../../../services/supabaseService';
import { adminGetB2BBulkSourceUrl, type SpB2BBatch } from '../../../services/b2bBulk';
import { dokumenPengajuan, kirimKeAsuransi, pembayaranOrder, profilMitra, tautanB2B, type ProfilMitra } from '../../../services/adminBerkas';
import { listAdminOrderDocuments, orderDocumentLabel, orderDocumentUrl, type ExportableOrder } from '../../../services/orderExport';
import { downloadSppaPdf } from '../../../services/sppaPdf';
import { publishAndDownloadQuotation } from '../../../services/quotationService';
import { fromCustomerOrder } from '../../../services/quotationSlipAdapter';
import { buildStoredOrderLines } from '../../../services/premiumLines';
import { computeOrderBillingState } from '../../../services/billingCycle';
import { paymentDifference } from '../../../services/approvalGuards';
import { safeAdminUrl } from '../../../services/adminSecurity';
import { safeDocumentHref } from '../../../services/safeDocUrl';
import type { SpPayment, SpTierChangeRequest } from '../../../services/dbTypes';
import type { Berkas } from '../../../services/berkas';
import {
  JENIS_ENDORSEMEN, isiPerbaikan, kalimatPermintaan, orderMitra as dariMitra, riwayatPerbaikan, type EndorsemenAdmin, type KlaimAdmin, type MitraBaru, type OrderAdmin, type PenarikanAdmin, type PengajuanAdmin,
} from '../../../services/berkasAdmin';
import { Data, Galat, PihakTerlibat, Riwayat, Seksi, Tombol, useMeja, type KejadianBerkas, type TabBerkas } from '../../shared/meja/Meja';
import { DataOrder } from '../../shared/meja/DataOrder';
import { DaftarDok, Memuat, type Dok } from '../../shared/meja/Dokumen';
import { FotoKlaim, KronologiKlaim } from '../../shared/meja/Klaim';
import { kapan, rupiah, tanggal, tanggalJam, ukuranFile } from '../../shared/meja/format';
import { barisPengajuan } from '../../b2b/meja/labelPengajuan';
import { UnitBatch } from '../../b2b/meja/UnitBatch';
import { useToast } from '../../ui/Toast';
import SurveyPhotoVerificationPanel from '../SurveyPhotoVerificationPanel';
import { lastRevision, readInsurerRequest } from '../../../supabase/functions/_shared/orderRevision';
import { namaTier, useAdmin, useOperator } from './PanelAdmin';
import { FotoVerifikasi } from './FotoVerifikasi';
import { titipSasaran, type SasaranJejak } from '../../../services/jejak';

type Kejadian = { pada?: string | null; siapa: string; apa: string };
const urutKejadian = (semua: Kejadian[]): KejadianBerkas[] =>
  semua.filter((x) => x.pada).sort((x, y) => Date.parse(y.pada!) - Date.parse(x.pada!)).map((x, i) => ({ id: String(i), siapa: x.siapa, apa: x.apa.trim(), kapan: tanggalJam(x.pada) }));

/** Memuat sekali saat tab dibuka, dengan pilihan coba lagi. */
function useMuat<T>(kunci: string, ambil: () => Promise<T>): { isi: T | null; gagal: boolean; ulang: () => void } {
  const [isi, setIsi] = useState<T | null>(null);
  const [gagal, setGagal] = useState(false);
  const [versi, setVersi] = useState(0);
  const sumber = useRef(ambil);
  sumber.current = ambil;
  useEffect(() => {
    let hidup = true;
    setGagal(false); setIsi(null);
    sumber.current().then((r) => { if (hidup) setIsi(r); }).catch((e) => { console.error('IsiAdmin:', e); if (hidup) setGagal(true); });
    return () => { hidup = false; };
  }, [kunci, versi]);
  return { isi, gagal, ulang: useCallback(() => setVersi((v) => v + 1), []) };
}
const Ulang: React.FC<{ kalimat: string; onUlang: () => void }> = ({ kalimat, onUlang }) => (
  <><Galat>{kalimat}</Galat><div className="mj-aksi" style={{ marginTop: 10 }}><Tombol kecil onClick={onUlang}>Coba lagi</Tombol></div></>
);

/* ── Dokumen privat ──────────────────────────────────────────────────────── */

interface Rujukan { id: string; nama: string; ket: string; foto: boolean; tautan: () => Promise<string | null> }
const UMUR_TAUTAN = 4 * 60_000;
const gambar = (mime: string | null | undefined, alamat: string) => (mime ? /^image\//i.test(mime) : /\.(png|jpe?g|webp|gif|heic|heif)(\?|$)/i.test(alamat));

const DokPrivat: React.FC<{ kunci: string; ambil: () => Promise<Rujukan[]>; kosong: string }> = ({ kunci, ambil, kosong }) => {
  const [dok, setDok] = useState<Dok[] | null>(null);
  const [gagal, setGagal] = useState(false);
  const [versi, setVersi] = useState(0);
  const sumber = useRef(ambil);
  sumber.current = ambil;
  useEffect(() => { setDok(null); }, [kunci]);
  useEffect(() => {
    let hidup = true;
    setGagal(false);
    sumber.current()
      .then((r) => Promise.all(r.map(async (d) => ({ id: d.id, nama: d.nama, ket: d.ket, foto: d.foto, url: safeDocumentHref(await d.tautan().catch(() => null)) || null }))))
      .then((r) => { if (hidup) setDok(r); })
      .catch((e) => { console.error('DokPrivat:', e); if (hidup) setGagal(true); });
    // Tautan diperbarui sebelum kedaluwarsa, tanpa mengosongkan daftarnya.
    const segarkan = window.setTimeout(() => setVersi((v) => v + 1), UMUR_TAUTAN);
    return () => { hidup = false; window.clearTimeout(segarkan); };
  }, [kunci, versi]);
  if (gagal && !dok) return <Ulang kalimat="Dokumen belum bisa dimuat." onUlang={() => setVersi((v) => v + 1)} />;
  return dok ? <DaftarDok dok={dok} kosong={kosong} /> : <Memuat label="Memuat dokumen" />;
};

/* ── Order polis ─────────────────────────────────────────────────────────── */

const mitraTersimpan = new Map<string, Promise<ProfilMitra | null>>();
function useMitra(id: string | null | undefined): ProfilMitra | null {
  const [profil, setProfil] = useState<ProfilMitra | null>(null);
  useEffect(() => {
    let hidup = true;
    setProfil(null);
    if (!id) return;
    let janji = mitraTersimpan.get(id);
    if (!janji) { janji = profilMitra(id); mitraTersimpan.set(id, janji); }
    void janji.then((p) => { if (!p) mitraTersimpan.delete(id); if (hidup) setProfil(p); });
    return () => { hidup = false; };
  }, [id]);
  return profil;
}
const IsiOrder: React.FC<{ o: OrderAdmin }> = ({ o }) => {
  const mitra = useMitra(dariMitra(o) ? o.agent_id : null);
  const nama = [mitra?.name, mitra?.agent_code].filter(Boolean).join(', ');
  return (
    <>
      <DataOrder o={o} sumber={dariMitra(o) ? ['Mitra', nama || 'Dikirim mitra'] : ['Sumber', 'Langsung dari nasabah']} />
      <Seksi judul="Asuransi">
        <Data baris={[
          ['Penanggung', o.insurer_name ?? 'Belum ditentukan'],
          o.insurer_decision ? ['Keputusan', o.insurer_decision === 'APPROVED' ? 'Menyetujui' : o.insurer_decision === 'DECLINED' ? 'Menolak' : 'Meminta tambahan'] : null,
          o.insurer_decision === 'REQUEST_INFO' ? ['Diminta', kalimatPermintaan(readInsurerRequest(o.vehicle_details))] : null,
          o.insurer_decision_notes ? ['Catatan', o.insurer_decision_notes] : null,
        ]} />
      </Seksi>
    </>
  );
};

const LABEL_TAGIHAN: Record<string, string> = {
  PAID: 'Lunas', PENDING: 'Menunggu pembayaran', UNPAID: 'Belum dibayar', DUE_SOON: 'Hampir jatuh tempo', OVERDUE: 'Lewat jatuh tempo', WAIVED: 'Tidak ditagih',
};
const PembayaranOrder: React.FC<{ o: OrderAdmin }> = ({ o }) => {
  const { uang } = useMeja();
  const { isi, gagal, ulang } = useMuat<{ p: SpPayment | null }>(o.id, async () => ({ p: await pembayaranOrder(o.id) }));
  const baris = buildStoredOrderLines(o as never).lines;
  const p = isi?.p ?? null;
  const tagihan = computeOrderBillingState(o as never, p);
  const beda = paymentDifference(p, o.total_premium);
  const faktur = p?.status === 'PENDING' ? safeAdminUrl(p.invoice_url) : null;
  return (
    <>
      <Seksi judul="Rincian premi">
        <Data baris={[
          ...baris.map((l) => [l.label, l.amount < 0 ? `- ${uang(-l.amount)}` : l.amount === 0 ? 'Termasuk' : uang(l.amount)] as [string, string]),
          ['Total premi', <b key="t">{uang(o.total_premium)}</b>],
          o.ojk_rate ? ['Tarif acuan OJK', `${(o.ojk_rate * 100).toLocaleString('id-ID', { maximumFractionDigits: 2 })}%`] : null,
        ]} />
      </Seksi>
      <Seksi judul="Pembayaran">
        {gagal ? <Ulang kalimat="Pembayaran belum bisa dimuat." onUlang={ulang} /> : !isi ? <Memuat label="Memuat pembayaran" /> : (
          <>
            <Data baris={[
              ['Status', LABEL_TAGIHAN[tagihan.status] ?? tagihan.label],
              tagihan.isPaid ? null : ['Sisa tagihan', uang(tagihan.amountDue)],
              tagihan.isPaid || !tagihan.dueAt ? null : ['Jatuh tempo', tanggal(tagihan.dueAt)],
              p?.paid_at ? ['Dibayar', `${uang(p.paid_amount ?? p.amount)}, ${tanggalJam(p.paid_at)}`] : null,
              p?.payment_method || p?.payment_channel ? ['Cara bayar', p.payment_channel ?? p.payment_method] : null,
            ]} />
            {tagihan.isPaid && beda !== null && (
              <Galat>{beda < 0 ? `Kurang bayar ${rupiah(-beda)}` : `Lebih bayar ${rupiah(beda)}`} dibanding total premi {rupiah(o.total_premium)}.</Galat>
            )}
            {faktur && <div className="mj-aksi" style={{ marginTop: 10 }}><a className="mj-b" data-kecil href={faktur} target="_blank" rel="noopener noreferrer">Buka tagihan</a></div>}
          </>
        )}
      </Seksi>
    </>
  );
};

const DokumenOrder: React.FC<{ o: OrderAdmin }> = ({ o }) => {
  const toast = useToast();
  const operator = useOperator();
  const [sibuk, setSibuk] = useState<'sppa' | 'penawaran' | 'ulasan' | 'asuransi' | null>(null);
  const kendaraan = o.vehicle_type === 'CAR' || o.vehicle_type === 'MOTORCYCLE' || o.coverage_type === 'COMPREHENSIVE' || o.coverage_type === 'TLO';
  const unduh = async (apa: 'sppa' | 'penawaran') => {
    setSibuk(apa);
    try {
      if (apa === 'sppa') await downloadSppaPdf(o as unknown as ExportableOrder);
      else await publishAndDownloadQuotation(fromCustomerOrder(o as never), { sourceApp: 'ADMIN', orderId: o.id, totalPremiumNumeric: o.total_premium ?? undefined });
    } catch (e) { console.error('DokumenOrder unduh:', e); toast.error('PDF belum bisa disiapkan. Coba lagi.'); }
    finally { setSibuk(null); }
  };
  const salinUlasan = async () => {
    setSibuk('ulasan');
    const token = await createReviewToken(o.id).catch(() => null);
    setSibuk(null);
    if (!token) { toast.error('Tautan ulasan belum bisa dibuat. Coba lagi.'); return; }
    const url = `${window.location.origin}/review/${token}`;
    try { await navigator.clipboard.writeText(url); toast.success('Tautan ulasan tersalin. Berlaku 7 hari dan hanya bisa dipakai sekali.'); }
    catch { toast.info(`Browser menolak menyalin. Tautannya: ${url}`, { duration: 15000 }); }
  };
  // Tautan ulasan bisa memutus atas nama asuransi, jadi Operator tidak menyalinnya:
  // server yang mengirimnya ke alamat asuransi order ini.
  const kirim = async () => {
    setSibuk('asuransi');
    try { await kirimKeAsuransi(o.id); toast.success(`Order terkirim ke ${o.insurer_name ?? 'asuransinya'}.`); }
    catch (e) { toast.error(e instanceof Error ? e.message : 'Order belum terkirim. Coba lagi.'); }
    finally { setSibuk(null); }
  };
  const bisaDikirim = ['SUBMITTED', 'UNDER_REVIEW', 'APPROVED'].includes(o.status);
  return (
    <>
      <div className="mj-aksi" style={{ marginBottom: 6 }}>
        {kendaraan && <Tombol kecil onClick={() => void unduh('sppa')} sibuk={sibuk === 'sppa'}>{sibuk !== 'sppa' && <Download size={16} aria-hidden />}Unduh SPPA</Tombol>}
        {operator && bisaDikirim && o.insurer_id && <Tombol kecil onClick={() => void kirim()} sibuk={sibuk === 'asuransi'}>{sibuk !== 'asuransi' && <Send size={16} aria-hidden />}Kirim ke asuransi</Tombol>}
        {!operator && <Tombol kecil onClick={() => void unduh('penawaran')} sibuk={sibuk === 'penawaran'}>{sibuk !== 'penawaran' && <Download size={16} aria-hidden />}Unduh penawaran</Tombol>}
        {!operator && bisaDikirim && (
          <Tombol kecil onClick={() => void salinUlasan()} sibuk={sibuk === 'ulasan'}>{sibuk !== 'ulasan' && <Copy size={16} aria-hidden />}Salin tautan ulasan</Tombol>
        )}
      </div>
      <DokPrivat
        // Kiriman ulang membawa foto baru, jadi daftarnya dimuat lagi.
        kunci={`${o.id}:${o.policy_document_url ?? ''}:${lastRevision(o.vehicle_details)?.at ?? ''}`} kosong="Belum ada dokumen untuk order ini."
        ambil={async () => {
          const daftar = o.order_number ? await listAdminOrderDocuments(o.order_number) : [];
          return [
            ...(o.policy_document_url ? [{ id: 'polis', nama: `Polis ${o.policy_number ?? ''}`.trim(), ket: 'PDF polis yang terbit', foto: false, tautan: () => resolveDocumentUrl(o.policy_document_url) }] : []),
            ...(o.vehicle_image_url ? [{ id: 'kendaraan', nama: 'Foto kendaraan', ket: 'Lihat ukuran penuh', foto: true, tautan: () => resolveDocumentUrl(o.vehicle_image_url) }] : []),
            ...daftar.map((d) => {
              const alamat = orderDocumentUrl(d);
              const foto = gambar((d as { mime_type?: string | null }).mime_type, alamat);
              const slot = (d.meta as { slot?: string } | null)?.slot;
              return { id: d.id, nama: [orderDocumentLabel(d), slot].filter(Boolean).join(' '), ket: foto ? 'Lihat ukuran penuh' : 'Buka dokumen', foto, tautan: () => resolveDocumentUrl(alamat) };
            }),
          ];
        }}
      />
    </>
  );
};

const PUTUSAN: Record<string, string> = { APPROVED: 'Menyetujui order.', REQUEST_INFO: 'Meminta tambahan.', DECLINED: 'Menolak order.' };
/** "Meminta tambahan. Foto ulang: Depan. Pelatnya belum terbaca" */
const kalimatPutusan = (putusan: string | null | undefined, diminta: string | null, alasan: string | null | undefined) =>
  [PUTUSAN[putusan ?? ''], diminta ? `${diminta}.` : '', alasan].filter(Boolean).join(' ');
/** Keputusan asuransi juga ditulis server ke catatan peninjau; kejadiannya cukup sekali, atas nama asuransinya. */
const CATATAN_ASURANSI = /^Insurer (APPROVED|REQUEST_INFO|DECLINED):/;
/** Setiap putaran menjadi dua kejadian: keputusan yang dijawab, lalu kiriman ulangnya. */
const kejadianPerbaikan = (o: OrderAdmin): Kejadian[] => riwayatPerbaikan(o).flatMap((c): Kejadian[] => [
  { pada: c.diputus, siapa: c.pemutus, apa: kalimatPutusan(c.ditolak ? 'DECLINED' : 'REQUEST_INFO', c.diminta, c.alasan) },
  { pada: c.pada, siapa: dariMitra(o) ? 'Mitra' : 'Nasabah', apa: `Memperbaiki dan mengirim ulang (ke-${c.no}). ${isiPerbaikan(c)}${c.catatan ? ` Catatan: ${c.catatan}` : ''}` },
]);
const riwayatOrder = (o: OrderAdmin) => urutKejadian([
  { pada: o.created_at, siapa: dariMitra(o) ? 'Mitra' : 'Nasabah', apa: 'Order dikirim.' },
  { pada: (o as { paid_at?: string | null }).paid_at, siapa: 'Nasabah', apa: 'Premi dibayar.' },
  ...kejadianPerbaikan(o),
  { pada: CATATAN_ASURANSI.test(o.reviewer_notes ?? '') ? null : o.reviewed_at, siapa: 'SurePath', apa: `${o.status === 'UNDER_REVIEW' ? 'Mulai meninjau order.' : o.status === 'REJECTED' ? 'Menolak order.' : 'Menyetujui order.'} ${o.reviewer_notes ?? ''}` },
  {
    pada: o.insurer_decision ? o.insurer_decision_at : null, siapa: o.insurer_name ?? 'Asuransi',
    apa: kalimatPutusan(o.insurer_decision, o.insurer_decision === 'REQUEST_INFO' ? kalimatPermintaan(readInsurerRequest(o.vehicle_details)) : null, o.insurer_decision_notes),
  },
  { pada: o.issued_at, siapa: 'SurePath', apa: `Polis ${o.policy_number ?? ''} terbit.`.replace('  ', ' ') },
]);

/* ── Klaim ───────────────────────────────────────────────────────────────── */

const fotoKlaim = (c: KlaimAdmin): string[] => ((c.photo_urls?.length ? c.photo_urls : c.photos) ?? []).filter((x): x is string => typeof x === 'string' && !!x);

const DataKlaim: React.FC<{ c: KlaimAdmin }> = ({ c }) => {
  const { uang } = useMeja();
  const mitra = useMitra(c.agent_id);
  return (
    <>
      <KronologiKlaim kronologi={c.chronology ?? c.description ?? null} siapa={(s) => (s === 'klien' ? 'Klien' : s === 'surepath' ? 'SurePath' : 'Asuransi')} />
      <Seksi judul="Kejadian">
        <Data baris={[
          ['Tanggal kejadian', tanggal(c.incident_date ?? c.date)], ['Lokasi', c.location], ['Perkiraan kerugian', c.amount_estimated ? uang(c.amount_estimated) : null],
          c.amount_approved ? ['Disetujui', uang(c.amount_approved)] : null,
        ]} />
      </Seksi>
      <Seksi judul="Polis">
        <Data baris={[
          ['Tertanggung', c.client_name], ['Nomor polis', c.policy_number], ['Produk', c.product_type],
          c.b2b_batch_id ? ['Sumber', 'Armada klien korporat'] : mitra?.name ? ['Mitra', [mitra.name, mitra.agent_code].filter(Boolean).join(', ')] : null,
        ]} />
      </Seksi>
    </>
  );
};

const VERDIK: Record<string, string> = { CLEAN: 'Tidak ada tanda mencurigakan', REVIEW_REQUIRED: 'Perlu dicek lagi', REJECTED: 'Banyak tanda mencurigakan' };
const PemeriksaanKlaim: React.FC<{ c: KlaimAdmin; semua: Berkas[]; onBuka: (id: string) => void }> = ({ c, semua, onBuka }) => (
  <>
    <Seksi judul="Hasil pemeriksaan foto">
      <Data baris={[
        ['Kesimpulan', VERDIK[c.ai_fraud_verdict ?? ''] ?? c.ai_fraud_verdict ?? null],
        typeof c.ai_fraud_score === 'number' ? ['Nilai risiko', `${c.ai_fraud_score} dari 100`] : null, c.ai_analyzed_at ? ['Diperiksa', tanggalJam(c.ai_analyzed_at)] : null,
      ]} />
      <small>Hasil otomatis ini hanya bahan pertimbangan. Keputusannya tetap di Anda.</small>
    </Seksi>
    {(c.ai_photo_reports ?? []).map((r: any, i) => {
      const kembar = r.duplicate?.isDuplicate ? semua.find((b) => b.jenis === 'klaim' && (b.sumber as KlaimAdmin).id === r.duplicate.matchedSourceId) : null;
      return (
        <Seksi key={i} judul={`Foto ${(r.photoIndex ?? i) + 1}`}>
          <Data baris={[
            ['Kesimpulan', r.verdict === 'CLEAN' ? 'Wajar' : 'Perlu dicek'], typeof r.ai?.authenticityScore === 'number' ? ['Nilai keaslian', `${r.ai.authenticityScore} dari 100`] : null,
            r.ai ? ['Pelat terlihat', r.ai.plateVisible ? 'Ya' : 'Tidak'] : null, r.ai?.isScreenPhoto ? ['Foto dari layar', 'Ya'] : null, r.ai?.isStockOrDownloaded ? ['Foto unduhan', 'Ya'] : null,
            r.exif?.editingSoftware ? ['Aplikasi penyunting', r.exif.editingSoftware] : null,
            r.duplicate?.isDuplicate ? ['Foto serupa', `Mirip ${r.duplicate.similarity}% dengan foto ${r.duplicate.matchedSourceType === 'SURVEY' ? 'survei' : 'klaim'} lain`] : null,
          ]} />
          {(r.flagReasons ?? []).map((x: string) => <p key={x} className="mj-catatan">{x}</p>)}
          {kembar && <div className="mj-aksi" style={{ marginTop: 8 }}><Tombol kecil onClick={() => onBuka(kembar.id)}>Buka klaim {kembar.nomor}</Tombol></div>}
        </Seksi>
      );
    })}
  </>
);

/* ── Penarikan, perubahan polis, tier, mitra ─────────────────────────────── */

const IsiPenarikan: React.FC<{ w: PenarikanAdmin }> = ({ w }) => {
  const { uang } = useMeja();
  return (
    <>
      <Seksi judul="Mitra"><Data baris={[['Nama', w.agent_name], ['Telepon', w.agent_phone], ['Email', w.agent_email]]} /></Seksi>
      <Seksi judul="Rekening tujuan"><Data baris={[['Bank', w.bank_code], ['Nomor rekening', w.account_number], ['Atas nama', w.account_holder_name]]} /></Seksi>
      <Seksi judul="Nominal">
        <Data baris={[
          ['Ditarik dari saldo', uang(w.amount)], Number(w.xendit_fee) > 0 ? ['Biaya kirim', uang(w.xendit_fee)] : null, ['Diterima mitra', <b key="n">{uang(w.net_amount ?? w.amount)}</b>],
          w.scheduled_disburse_at ? ['Paling cepat dikirim', tanggalJam(w.scheduled_disburse_at)] : null, w.xendit_disbursement_id ? ['Nomor di Xendit', w.xendit_disbursement_id] : null,
        ]} />
      </Seksi>
    </>
  );
};
const riwayatPenarikan = (w: PenarikanAdmin) => urutKejadian([
  { pada: w.created_at, siapa: w.agent_name ?? 'Mitra', apa: `Meminta penarikan ${rupiah(w.amount)}.` },
  { pada: w.l1_approved_at, siapa: 'SurePath', apa: 'Tahap 1 disetujui.' }, { pada: w.l2_approved_at, siapa: 'SurePath', apa: 'Tahap 2 disetujui.' }, { pada: w.l3_approved_at, siapa: 'SurePath', apa: 'Tahap 3 disetujui.' },
  { pada: w.rejected_at, siapa: 'SurePath', apa: `Ditolak. ${w.rejection_reason ?? ''}` }, { pada: w.disbursed_at, siapa: 'Bank', apa: 'Uang masuk ke rekening mitra.' },
  { pada: w.status === 'FAILED' ? w.updated_at : null, siapa: 'Bank', apa: `Pengiriman gagal dan saldonya kembali. ${w.failure_reason ?? ''}` },
]);

const samarKtp = (v: string | null | undefined) => (v && v.length > 8 ? `${v.slice(0, 4)}${'•'.repeat(v.length - 8)}${v.slice(-4)}` : v ?? null);
const DataMitra: React.FC<{ m: MitraBaru }> = ({ m }) => {
  const [lihat, setLihat] = useState(false);
  const tampil = (v: string | null | undefined) => (lihat ? v ?? null : samarKtp(v));
  return (
    <>
      <Seksi judul="Data diri">
        <Data baris={[['Nama', m.name], ['Kode mitra', m.agent_code], ['Telepon', m.phone], ['Email', m.email], ['Alamat', m.address], ['Nomor KTP', tampil(m.ktp)], ['Mendaftar', tanggalJam(m.created_at)]]} />
      </Seksi>
      <Seksi judul="Perjanjian">
        {m.agreement?.accepted_at
          ? <Data baris={[['Nomor', m.agreement.agreement_no], ['Nama di perjanjian', m.agreement.full_name], ['Nomor KTP di perjanjian', tampil(m.agreement.ktp_number)], ['Ditandatangani', tanggalJam(m.agreement.accepted_at)]]} />
          : <p>Belum ditandatangani.</p>}
      </Seksi>
      {(m.ktp || m.agreement?.ktp_number) && <div className="mj-aksi" style={{ marginTop: 10 }}><Tombol kecil onClick={() => setLihat((v) => !v)} aria-pressed={lihat}>{lihat ? 'Samarkan nomor KTP' : 'Tampilkan nomor KTP'}</Tombol></div>}
    </>
  );
};

/* ── B2B ─────────────────────────────────────────────────────────────────── */

const DataBatch: React.FC<{ b: Berkas<SpB2BBatch> }> = ({ b }) => {
  const { uang } = useMeja();
  const toast = useToast();
  const x = b.sumber;
  const [sibuk, setSibuk] = useState(false);
  const unduh = async () => {
    setSibuk(true);
    const r = await adminGetB2BBulkSourceUrl(x.id).catch(() => ({ error: 'gagal' }));
    setSibuk(false);
    const url = 'url' in r ? safeAdminUrl(r.url) : null;
    if (url) window.open(url, '_blank', 'noopener,noreferrer'); else toast.error('File dari klien belum bisa dibuka. Coba lagi.');
  };
  const polis = safeAdminUrl((x as { master_policy_signed_url?: string | null }).master_policy_signed_url);
  return (
    <>
      <Data baris={[
        ['Perusahaan', x.company_name], ['Jumlah unit', String(x.item_count)], ['Total', <b key="t">{uang(x.total_amount)}</b>],
        Number(x.total_discount) > 0 ? ['Diskon', uang(x.total_discount)] : null, ['Asuransi', x.insurer_name ?? 'Belum ditentukan'],
        x.master_policy_number ? ['Nomor polis induk', x.master_policy_number] : null, x.notes ? ['Catatan klien', x.notes] : null, ['Dibuat', tanggalJam(x.created_at)],
      ]} />
      <div className="mj-aksi" style={{ margin: '12px 0' }}>
        {x.source_file_path && <Tombol kecil onClick={() => void unduh()} sibuk={sibuk}>{!sibuk && <Download size={16} aria-hidden />}File dari klien</Tombol>}
        {polis && <a className="mj-b" data-kecil href={polis} target="_blank" rel="noopener noreferrer">Buka polis induk</a>}
      </div>
      <PihakTerlibat berkas={b} pihak={['b2b', 'sp', 'ins']} />
    </>
  );
};

const STATUS_TUGAS: Record<string, string> = { ASSIGNED: 'Menyiapkan penawaran', REQUEST_INFO: 'Meminta dokumen', QUOTED: 'Mengirim penawaran', DECLINED: 'Menolak' };
const AsuransiPengajuan: React.FC<{ p: PengajuanAdmin }> = ({ p }) => {
  if (!p.tugas.length) return <p className="mj-sepi">Belum diteruskan ke asuransi mana pun.</p>;
  return (
    <>
      {p.tugas.map((a) => (
        <Seksi key={a.id} judul={a.insurer?.name ?? 'Asuransi'}>
          <Data baris={[
            ['Status', a.quote?.status === 'ACCEPTED' ? 'Penawarannya diterima klien' : STATUS_TUGAS[a.status] ?? a.status], a.quote ? ['Premi setahun', rupiah(a.quote.premium_amount)] : null,
            a.quote?.valid_until ? ['Berlaku sampai', tanggal(a.quote.valid_until)] : null, a.quote?.terms ? ['Syarat', a.quote.terms] : null, a.decision_notes ? ['Catatan', a.decision_notes] : null,
            ['Terakhir berubah', kapan(a.updated_at)],
          ]} />
        </Seksi>
      ))}
    </>
  );
};
const riwayatPengajuan = ({ pengajuan: s, tugas }: PengajuanAdmin) => urutKejadian([
  { pada: s.created_at, siapa: s.company_name, apa: 'Mengirim pengajuan.' },
  ...tugas.flatMap((a): Kejadian[] => [
    { pada: a.created_at, siapa: 'SurePath', apa: `Meneruskan ke ${a.insurer?.name ?? 'asuransi'}.` },
    { pada: a.quoted_at, siapa: a.insurer?.name ?? 'Asuransi', apa: a.quote ? `Mengirim penawaran ${rupiah(a.quote.premium_amount)}.` : 'Mengirim penawaran.' },
    { pada: a.status === 'REQUEST_INFO' || a.status === 'DECLINED' ? a.updated_at : null, siapa: a.insurer?.name ?? 'Asuransi', apa: `${a.status === 'DECLINED' ? 'Menolak pengajuan.' : 'Meminta dokumen.'} ${a.decision_notes ?? ''}` },
  ]),
  { pada: s.status === 'ACCEPTED' || s.status === 'REJECTED' ? s.updated_at : null, siapa: s.company_name, apa: s.status === 'ACCEPTED' ? 'Menerima penawaran.' : 'Pengajuan tidak dilanjutkan.' },
]);

/** Pintu ke jejak lengkap satu berkas: email, uang, dan siapa yang membukanya. Hanya admin inti yang punya menunya. */
const BukaJejak: React.FC<{ sasaran: SasaranJejak }> = ({ sasaran }) => {
  const { bukaMenu, bolehMenu } = useAdmin();
  if (!bolehMenu('activity_log')) return null;
  return <div className="mj-aksi"><Tombol kecil onClick={() => { titipSasaran(sasaran); bukaMenu('activity_log'); }}>Lihat jejak lengkap</Tombol></div>;
};

/* ── Pemilih tab ─────────────────────────────────────────────────────────── */

export function tabAdmin(b: Berkas, ctx: { semua: Berkas[]; onBuka: (id: string) => void; muatUlang: () => void; operator?: boolean }): TabBerkas[] {
  switch (b.jenis) {
    case 'order': {
      const o = b.sumber as OrderAdmin;
      return [
        { id: 'data', label: 'Data', isi: <IsiOrder o={o} /> },
        { id: 'dokumen', label: 'Dokumen', isi: <DokumenOrder key={b.id} o={o} /> },
        ...(o.vehicle_type !== 'MOTORCYCLE' && o.order_number ? [{
          id: 'periksa', label: 'Pemeriksaan',
          isi: <SurveyPhotoVerificationPanel key={b.id} orderNumber={o.order_number} vehicleDetails={o.vehicle_details} productName={o.product_name} clientName={o.client_name} onUpdated={ctx.muatUlang} tanpaNilaiUlang={ctx.operator} />,
        }] : []),
        ...(ctx.operator ? [] : [{ id: 'bayar', label: 'Pembayaran', isi: <PembayaranOrder key={b.id} o={o} /> }]),
        { id: 'riwayat', label: 'Riwayat', isi: <><Riwayat kejadian={riwayatOrder(o)} kosong="Belum ada kejadian." /><BukaJejak sasaran={{ type: 'order', id: o.id, title: o.order_number ?? 'Order ini', note: o.client_name ?? null }} /></> },
      ];
    }
    case 'klaim': {
      const c = b.sumber as KlaimAdmin;
      const foto = fotoKlaim(c);
      return [
        { id: 'data', label: 'Data', isi: <DataKlaim c={c} /> },
        { id: 'foto', label: 'Foto', hitung: foto.length, isi: <FotoKlaim key={`${b.id}:${foto.length}`} jumlah={foto.length} kosong="Pelapor belum mengirim foto." ambil={() => Promise.all(foto.map(async (u, i) => ({ index: i + 1, signed_url: await resolveDocumentUrl(u) })))} /> },
        ...(c.ai_fraud_verdict || c.ai_photo_reports?.length ? [{ id: 'periksa', label: 'Pemeriksaan', isi: <PemeriksaanKlaim c={c} semua={ctx.semua} onBuka={ctx.onBuka} /> }] : []),
        {
          id: 'riwayat', label: 'Riwayat',
          isi: <Riwayat kosong="Belum ada kejadian." kejadian={urutKejadian([
            { pada: c.created_at, siapa: c.b2b_batch_id ? 'Klien' : 'Nasabah', apa: 'Klaim dilaporkan.' },
            { pada: c.status !== 'SUBMITTED' ? c.updated_at : null, siapa: 'Terakhir', apa: `${b.status}. ${c.adjuster_notes ?? ''}` },
          ])} />,
        },
      ];
    }
    case 'penarikan': {
      const w = b.sumber as PenarikanAdmin;
      return [{ id: 'data', label: 'Data', isi: <IsiPenarikan w={w} /> }, { id: 'riwayat', label: 'Riwayat', isi: <Riwayat kejadian={riwayatPenarikan(w)} kosong="Belum ada kejadian." /> }];
    }
    case 'endorsemen': {
      const e = b.sumber as EndorsemenAdmin;
      return [{
        id: 'data', label: 'Data',
        isi: <Data baris={[
          ['Nomor order', e.sp_policy_orders?.order_number], ['Tertanggung', e.sp_policy_orders?.client_name], ['Mitra', [e.sp_users?.name, e.sp_users?.agent_code].filter(Boolean).join(', ')],
          ['Jenis', JENIS_ENDORSEMEN[e.type]], ['Sebelumnya', e.old_value], ['Menjadi', e.new_value], ['Keterangan', e.description], Number(e.fee) > 0 ? ['Biaya', rupiah(e.fee)] : null, ['Diajukan', tanggalJam(e.created_at)],
          e.reviewed_at ? ['Diputuskan', tanggalJam(e.reviewed_at)] : null,
        ]} />,
      }];
    }
    case 'tier': {
      const r = b.sumber as SpTierChangeRequest;
      return [{
        id: 'data', label: 'Data',
        isi: <Data baris={[
          ['Mitra', [r.sp_users?.name, r.sp_users?.agent_code].filter(Boolean).join(', ')], ['Email', r.sp_users?.email], ['Tier sekarang', namaTier(r.current_tier_code)], ['Tier yang diminta', namaTier(r.requested_tier_code)],
          ['Cara diajukan', r.source === 'AUTO_ELIGIBLE' ? 'Otomatis, syarat penjualan terpenuhi' : 'Lewat tim SurePath'], ['Alasan', r.reason], ['Diajukan', tanggalJam(r.requested_at)],
        ]} />,
      }];
    }
    case 'mitra': {
      const m = b.sumber as MitraBaru;
      return [
        { id: 'data', label: 'Data', isi: <DataMitra m={m} /> },
        {
          id: 'dokumen', label: 'Dokumen',
          isi: <><DokPrivat key={b.id} kunci={b.id} kosong="Mitra belum mengunggah foto pendaftaran." ambil={async () => [
            ...(m.ktp_document_url ? [{ id: 'ktp', nama: 'Foto KTP', ket: 'Lihat ukuran penuh', foto: true, tautan: () => resolveDocumentUrl(m.ktp_document_url) }] : []),
            ...(m.profile_photo_url ? [{ id: 'profil', nama: 'Foto diri', ket: 'Lihat ukuran penuh', foto: true, tautan: () => resolveDocumentUrl(m.profile_photo_url) }] : []),
          ]} /><FotoVerifikasi agentId={m.id} /></>,
        },
      ];
    }
    case 'batch': {
      const x = b as Berkas<SpB2BBatch>;
      return [{ id: 'data', label: 'Data', isi: <DataBatch b={x} /> }, { id: 'unit', label: 'Unit', hitung: x.sumber.item_count, isi: <UnitBatch key={b.id} b={x} memuat={<Memuat label="Memuat unit" />} /> }];
    }
    case 'pengajuan': {
      const p = b.sumber as PengajuanAdmin;
      return [
        {
          id: 'data', label: 'Data',
          isi: (
            <>
              <Seksi judul="Data risiko"><Data baris={barisPengajuan(p.pengajuan.submission_data, Language.ID) as Array<[string, string]>} /></Seksi>
              <Seksi judul="Klien"><Data baris={[['Perusahaan', p.pengajuan.company_name], ['Kontak', p.pengajuan.pic_name], ['Telepon', p.pengajuan.pic_phone], ['Email', p.pengajuan.pic_email]]} /></Seksi>
              <div style={{ marginTop: 16 }}><PihakTerlibat berkas={b} pihak={['b2b', 'sp', 'ins']} /></div>
            </>
          ),
        },
        { id: 'asuransi', label: 'Asuransi', hitung: p.tugas.length, isi: <AsuransiPengajuan p={p} /> },
        {
          id: 'dokumen', label: 'Dokumen',
          isi: <DokPrivat key={b.id} kunci={b.id} kosong="Klien belum mengirim dokumen." ambil={async () => (await dokumenPengajuan(p.pengajuan.id)).map((d) => ({
            id: d.id, nama: d.file_name, ket: [kapan(d.uploaded_at), ukuranFile(d.file_size)].filter(Boolean).join(' · '), foto: gambar(d.mime_type, d.file_name), tautan: () => tautanB2B(d.file_path),
          }))} />,
        },
        { id: 'riwayat', label: 'Riwayat', isi: <><Riwayat kejadian={riwayatPengajuan(p)} kosong="Belum ada kejadian." /><BukaJejak sasaran={{ type: 'b2b', id: p.pengajuan.id, title: `Pengajuan ${p.pengajuan.company_name}`, note: null }} /></> },
      ];
    }
    default: return [];
  }
}

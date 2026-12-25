// Panel aksi di berkas Portal B2B: satu berkas, satu pekerjaan, selesai di
// tempat. Aksi yang tidak bisa ditarik kembali selalu meminta kepastian dulu.
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Download, FileCheck2, Loader2, RefreshCw } from 'lucide-react';
import { Language } from '../../../types';
import {
  B2B_DOC_ACCEPT, cancelMyB2BBatch, createB2BBulkInvoice, getB2BBulkBatch, getLastB2BUploadError, getMyB2BMasterPolicyUrl,
  updateB2BQuoteStatus, uploadB2BDocument, type SpB2BBatch, type SpB2BQuote,
} from '../../../services/supabaseService';
import { b2bFriendlyError } from '../../../services/b2bBulk';
import { safeExternalUrl } from '../../../services/b2bSecurity';
import { publishAndDownloadQuotation } from '../../../services/quotationService';
import { fromB2BQuote } from '../../../services/quotationSlipAdapter';
import { penawaranBisaDiterima, sisaHari, type Berkas, type SumberPengajuan } from '../../../services/berkas';
import { Galat, Kertas, PanelMenunggu, Tombol, useMeja } from '../../shared/meja/Meja';
import { rupiah, tanggal } from '../../shared/meja/format';
import { useToast } from '../../ui/Toast';
import { coverageLabel, coverageValue } from './labelPengajuan';
import { PanelKlaimB2B } from './KlaimB2B';
import { useLaporKlaim } from './konteksKlaim';
import type { B2BClaim } from '../../../services/b2bClaims';

/* ── Rincian batch (unit dan tautan bayar), sekali ambil untuk panel dan tab ── */

export type RincianBatch = NonNullable<Awaited<ReturnType<typeof getB2BBulkBatch>>>;
const simpanan = new Map<string, Promise<RincianBatch | null>>();
/** Dibersihkan saat Beranda ditutup supaya data tidak tertinggal di memori. */
export const lupakanRincianBatch = () => simpanan.clear();

export function useRincianBatch(batch: SpB2BBatch | null): { rincian: RincianBatch | null; memuat: boolean; gagal: boolean; ulang: () => void } {
  const kunci = batch ? `${batch.id}:${batch.status}:${batch.updated_at}` : '';
  const id = batch?.id ?? '';
  const [versi, setVersi] = useState(0);
  const [hasil, setHasil] = useState<{ kunci: string; rincian: RincianBatch | null; gagal: boolean } | null>(null);
  useEffect(() => {
    if (!kunci) return;
    let hidup = true;
    let janji = simpanan.get(kunci);
    if (!janji) { janji = getB2BBulkBatch(id); simpanan.set(kunci, janji); }
    janji.then((r) => {
      if (!r) simpanan.delete(kunci);
      if (hidup) setHasil({ kunci, rincian: r, gagal: !r });
    }).catch(() => { simpanan.delete(kunci); if (hidup) setHasil({ kunci, rincian: null, gagal: true }); });
    return () => { hidup = false; };
  }, [kunci, id, versi]);
  const ulang = useCallback(() => { simpanan.delete(kunci); setHasil(null); setVersi((v) => v + 1); }, [kunci]);
  const cocok = hasil?.kunci === kunci ? hasil : null;
  return { rincian: cocok?.rincian ?? null, memuat: !!kunci && !cocok, gagal: !!cocok?.gagal, ulang };
}

/* ── Unggah dokumen pengajuan ───────────────────────────────────────────── */

interface FileKirim { kunci: string; nama: string; keadaan: 'kirim' | 'ok' | 'gagal'; galat?: string; file?: File }

export const UnggahDokumen: React.FC<{ submissionId: string; clientId: string; jenis: string; onBerubah?: (beres: number, sibuk: boolean) => void }> = ({ submissionId, clientId, jenis, onBerubah }) => {
  const { lang } = useMeja();
  const t = (id: string, en: string) => (lang === 'EN' ? en : id);
  const [files, setFiles] = useState<FileKirim[]>([]);
  const [atas, setAtas] = useState(false);
  const beres = files.filter((f) => f.keadaan === 'ok').length;
  const sibuk = files.some((f) => f.keadaan === 'kirim');
  useEffect(() => { onBerubah?.(beres, sibuk); }, [beres, sibuk, onBerubah]);

  const kirim = async (item: FileKirim) => {
    if (!item.file) return;
    setFiles((p) => p.map((f) => (f.kunci === item.kunci ? { ...f, keadaan: 'kirim', galat: undefined } : f)));
    const url = await uploadB2BDocument(submissionId, clientId, item.file, jenis);
    const galat = url ? undefined : getLastB2BUploadError() || t('Unggah gagal. Coba lagi.', 'Upload failed. Try again.');
    setFiles((p) => p.map((f) => (f.kunci === item.kunci ? { ...f, keadaan: url ? 'ok' : 'gagal', galat } : f)));
  };
  const terima = async (list: FileList | null) => {
    const baru = Array.from(list ?? []).slice(0, 10).map((file, i): FileKirim => ({ kunci: `${Date.now()}-${i}-${file.name}`, nama: file.name, keadaan: 'kirim', file }));
    if (!baru.length) return;
    setFiles((p) => [...p, ...baru]);
    // Satu per satu: pesan galat dari server berlaku untuk file yang tepat.
    for (const f of baru) await kirim(f);
  };

  return (
    <>
      {files.length > 0 && (
        <ul className="mj-lampir" aria-live="polite">
          {files.map((f) => (
            <li key={f.kunci}>
              {f.keadaan === 'kirim' ? <Loader2 size={18} className="mj-putar" aria-hidden /> : f.keadaan === 'ok' ? <FileCheck2 size={18} data-ok="" aria-hidden /> : null}
              <b>{f.nama}</b>
              {f.keadaan === 'gagal'
                ? <Tombol kecil onClick={() => void kirim(f)}>{t('Coba lagi', 'Try again')}</Tombol>
                : <small>{f.keadaan === 'ok' ? t('Terkirim', 'Sent') : t('Mengirim', 'Sending')}</small>}
            </li>
          ))}
        </ul>
      )}
      {files.filter((f) => f.keadaan === 'gagal').map((f) => <Galat key={f.kunci}>{f.nama}: {f.galat}</Galat>)}
      <label
        className="mj-jatuh" data-atas={atas || undefined}
        onDragOver={(e) => { e.preventDefault(); setAtas(true); }} onDragLeave={() => setAtas(false)}
        onDrop={(e) => { e.preventDefault(); setAtas(false); void terima(e.dataTransfer.files); }}
      >
        <span>{files.length ? t('Tambah dokumen lain', 'Add another document') : t('Pilih atau seret dokumen ke sini', 'Choose or drop documents here')}</span>
        <small>{t('PDF, foto, Excel, CSV atau ZIP, paling besar 10 MB', 'PDF, photo, Excel, CSV or ZIP, up to 10 MB')}</small>
        <input type="file" multiple accept={B2B_DOC_ACCEPT} onChange={(e) => { const dipilih = e.target.files; void terima(dipilih); e.target.value = ''; }} />
      </label>
    </>
  );
};

/* ── Batch ──────────────────────────────────────────────────────────────── */

const PanelBatch: React.FC<{ b: Berkas<SpB2BBatch> }> = ({ b }) => {
  const { lang, sisi, selesai, muatUlang } = useMeja();
  const t = (id: string, en: string) => (lang === 'EN' ? en : id);
  const toast = useToast();
  const lapor = useLaporKlaim();
  const batch = b.sumber;
  const [sibuk, setSibuk] = useState<'tagihan' | 'batal' | 'polis' | null>(null);
  const [yakin, setYakin] = useState(false);
  const [alasan, setAlasan] = useState('');
  const [galat, setGalat] = useState('');
  const bayar = b.perlu === 'bayar' && sisi === 'b2b';
  const { rincian, memuat, gagal, ulang } = useRincianBatch(bayar ? batch : null);
  const tautan = safeExternalUrl(rincian?.payment?.invoice_url);

  const buatTagihan = async () => {
    setSibuk('tagihan'); setGalat('');
    const r = await createB2BBulkInvoice(batch.id);
    setSibuk(null);
    if (r?.invoice_url) { toast.success(t('Tagihan sudah dibuat.', 'Invoice created.')); muatUlang(); }
    else setGalat(t('Tagihan belum bisa dibuat. Coba lagi sebentar lagi.', 'The invoice could not be created. Please try again shortly.'));
  };
  const batalkan = async () => {
    setSibuk('batal'); setGalat('');
    const ok = await cancelMyB2BBatch(batch.id, alasan.trim() || undefined);
    setSibuk(null);
    if (ok) selesai({ judul: t('Order dibatalkan', 'Order cancelled'), isi: t(`${b.nomor} tidak akan ditagih dan tidak diterbitkan.`, `${b.nomor} will not be invoiced or issued.`) });
    else setGalat(t('Order belum bisa dibatalkan. Muat ulang halaman, lalu coba lagi.', 'The order could not be cancelled. Reload, then try again.'));
  };
  const bukaPolis = async () => {
    // Jendela dibuka dulu supaya tidak dianggap pop-up oleh browser.
    const win = window.open('', '_blank');
    setSibuk('polis'); setGalat('');
    try {
      const url = safeExternalUrl(await getMyB2BMasterPolicyUrl(batch.id));
      if (!url) throw new Error('no url');
      if (win) { win.opener = null; win.location.href = url; } else window.open(url, '_blank', 'noopener,noreferrer');
    } catch (e) {
      win?.close();
      setGalat(e instanceof Error && e.message !== 'no url' ? b2bFriendlyError(e, lang === 'EN') : t('Dokumen polis belum tersedia. Coba lagi nanti atau hubungi SurePath.', 'The policy document is not available yet. Try again later or contact SurePath.'));
    } finally { setSibuk(null); }
  };

  if (b.batal) {
    return <Kertas judul={t('Order ini dibatalkan', 'This order was cancelled')}><p>{t('Tidak ada tagihan dan tidak ada polis yang diterbitkan untuk order ini.', 'No invoice and no policy will be issued for this order.')}</p></Kertas>;
  }
  if (!b.giliran) {
    return (
      <Kertas judul={batch.master_policy_number ? t(`Polis terbit: ${batch.master_policy_number}`, `Policy issued: ${batch.master_policy_number}`) : t('Polis sudah terbit', 'Policy issued')}>
        <p>{t(`${batch.insurer_name ?? 'Asuransi'} melindungi ${b.unit} unit sejak ${tanggal(batch.issued_at)}.`, `${batch.insurer_name ?? 'The insurer'} covers ${b.unit} units since ${tanggal(batch.issued_at, true)}.`)}</p>
        <Galat>{galat}</Galat>
        {sisi === 'b2b' && <div className="mj-aksi"><Tombol onClick={() => void bukaPolis()} sibuk={sibuk === 'polis'}>{t('Buka polis', 'Open policy')}</Tombol>{lapor && <Tombol onClick={() => lapor({ batchId: batch.id, nomor: batch.batch_number })}>{t('Lapor klaim', 'Report a claim')}</Tombol>}</div>}
      </Kertas>
    );
  }
  if (b.perlu === 'tagihan' && sisi === 'b2b') {
    return yakin ? (
      <Kertas lapis judul={t('Batalkan order ini?', 'Cancel this order?')}>
        <p>{t(`${b.nomor} tidak bisa ditagih atau diterbitkan lagi. Pembatalan tidak bisa ditarik kembali.`, `${b.nomor} can no longer be invoiced or issued. This cannot be undone.`)}</p>
        <label className="mj-isian">{t('Alasan (boleh dikosongkan)', 'Reason (optional)')}<textarea rows={2} maxLength={300} value={alasan} onChange={(e) => setAlasan(e.target.value)} /></label>
        <Galat>{galat}</Galat>
        <div className="mj-aksi">
          <Tombol jenis="bahaya" onClick={() => void batalkan()} sibuk={sibuk === 'batal'}>{t('Batalkan order', 'Cancel order')}</Tombol>
          <Tombol onClick={() => { setYakin(false); setGalat(''); }} disabled={sibuk !== null}>{t('Jangan batalkan', 'Keep order')}</Tombol>
        </div>
      </Kertas>
    ) : (
      <Kertas lapis judul={t(`Buat tagihan ${rupiah(b.nilai)}`, `Create invoice for ${rupiah(b.nilai)}`)}>
        <p>{t('Periksa unitnya di bawah. Setelah tagihan dibuat, tautan pembayaran langsung muncul di sini.', 'Check the units below. Once the invoice is created, the payment link appears right here.')}</p>
        <Galat>{galat}</Galat>
        <div className="mj-aksi">
          <Tombol jenis="utama" onClick={() => void buatTagihan()} sibuk={sibuk === 'tagihan'}>{t('Buat tagihan', 'Create invoice')}</Tombol>
          <Tombol jenis="polos" onClick={() => setYakin(true)} disabled={sibuk !== null}>{t('Batalkan order', 'Cancel order')}</Tombol>
        </div>
      </Kertas>
    );
  }
  if (bayar) {
    return (
      <Kertas lapis judul={t(`Tagihan ${rupiah(b.nilai)}`, `Invoice ${rupiah(b.nilai)}`)}>
        {memuat ? <p role="status">{t('Mengambil tautan pembayaran.', 'Fetching the payment link.')}</p>
          : tautan ? <p>{t('Pembayaran dibuka di halaman baru. Setelah lunas, asuransi menerbitkan polis dan berkas ini berubah sendiri.', 'Payment opens on a new page. Once paid, the insurer issues the policy and this record updates itself.')}</p>
            : gagal ? <Galat>{t('Tautan pembayaran belum bisa diambil. Muat ulang, lalu coba lagi.', 'The payment link could not be fetched. Reload and try again.')}</Galat>
              : <p>{t('Tagihan sedang disiapkan. Hubungi tim SurePath bila belum muncul.', 'The invoice is being prepared. Contact the SurePath team if it does not appear.')}</p>}
        <div className="mj-aksi">
          {tautan && <a className="mj-b" data-jenis="utama" href={tautan} target="_blank" rel="noopener noreferrer">{t('Bayar sekarang', 'Pay now')}</a>}
          <Tombol onClick={() => { ulang(); muatUlang(); }} disabled={memuat}><RefreshCw size={16} aria-hidden />{tautan ? t('Saya sudah bayar, periksa', 'I have paid, check') : t('Muat ulang', 'Reload')}</Tombol>
        </div>
      </Kertas>
    );
  }
  const isi = b.perlu === 'tagihan' ? t('Klien belum membuat tagihan untuk order ini.', 'The client has not created the invoice yet.')
    : b.perlu === 'bayar' ? t(`Tagihan ${rupiah(b.nilai)} sudah ada di klien.`, `The client has the ${rupiah(b.nilai)} invoice.`)
      : b.giliran === 'ins' ? t('Pembayaran sudah masuk. Asuransi menyiapkan polis induk untuk semua unit.', 'Payment received. The insurer is preparing the master policy for all units.')
        : sisi === 'pantau' ? t('Pembayaran sudah masuk. Pilih asuransinya di CMS, menu B2B, Bulk Batches.', 'Payment received. Choose the insurer in CMS, B2B, Bulk Batches.')
          : t('Pembayaran sudah masuk. SurePath memilih asuransi, lalu polis diterbitkan.', 'Payment received. SurePath picks the insurer, then the policy is issued.');
  return <PanelMenunggu b={b} isi={isi} />;
};

/* ── Pengajuan ──────────────────────────────────────────────────────────── */

export const KartuPenawaran: React.FC<{ q: SpB2BQuote; perusahaan: string; bahasa: Language; murah?: boolean; children?: React.ReactNode }> = ({ q, perusahaan, bahasa, murah, children }) => {
  const en = bahasa === Language.EN;
  const t = (id: string, eng: string) => (en ? eng : id);
  const toast = useToast();
  const [unduh, setUnduh] = useState(false);
  const sisa = sisaHari(q.valid_until);
  const lewat = q.status === 'PENDING' && sisa !== null && sisa < 0;
  const rinci = Object.entries(q.coverage_details ?? {}).filter(([k, v]) => k !== 'underwriting_notes' && v !== null && v !== '' && typeof v !== 'object');
  const catatan = String(q.coverage_details?.underwriting_notes ?? '').trim();
  const simpan = async () => {
    setUnduh(true);
    try { await publishAndDownloadQuotation(fromB2BQuote(q, perusahaan), { sourceApp: 'B2B', totalPremiumNumeric: q.premium_amount ?? undefined }); }
    catch { toast.error(t('PDF penawaran belum bisa diunduh. Coba lagi.', 'The quote PDF could not be downloaded. Try again.')); }
    finally { setUnduh(false); }
  };
  return (
    <div className="mj-tawar">
      <header>
        <span><b>{q.insurer_name ?? t('Asuransi', 'Insurer')}</b><br /><small>{q.status === 'ACCEPTED' ? t('Diterima', 'Accepted') : q.status === 'REJECTED' ? t('Ditolak', 'Rejected') : lewat ? t('Sudah lewat masa berlaku', 'Expired') : sisa === null ? t('Tanpa batas waktu', 'No expiry') : sisa === 0 ? t('Berlaku sampai hari ini', 'Valid until today') : t(`Berlaku ${sisa} hari lagi`, `Valid for ${sisa} more days`)}</small></span>
        <strong>{rupiah(q.premium_amount)}</strong>
      </header>
      {(rinci.length > 0 || murah) && (
        <dl className="mj-tiga">
          {murah && <div><dt>{t('Dibanding yang lain', 'Compared')}</dt><dd>{t('Paling hemat', 'Lowest price')}</dd></div>}
          {rinci.slice(0, 5).map(([k, v]) => <div key={k}><dt>{coverageLabel(k, bahasa)}</dt><dd>{coverageValue(k, v, bahasa)}</dd></div>)}
        </dl>
      )}
      {(q.terms || catatan) && <p>{[q.terms, catatan].filter(Boolean).join(' ')}</p>}
      <div className="mj-aksi">
        {children}
        <Tombol jenis={children ? 'polos' : undefined} onClick={() => void simpan()} sibuk={unduh}>{!unduh && <Download size={17} aria-hidden />}{t('Unduh PDF', 'Download PDF')}</Tombol>
      </div>
    </div>
  );
};

const PanelPengajuan: React.FC<{ b: Berkas<SumberPengajuan>; clientId: string; perusahaan: string; bahasa: Language; onAjukan: () => void }> = ({ b, clientId, perusahaan, bahasa, onAjukan }) => {
  const { lang, sisi, selesai } = useMeja();
  const t = (id: string, en: string) => (lang === 'EN' ? en : id);
  const { pengajuan, penawaran, permintaan } = b.sumber;
  const [putusan, setPutusan] = useState<{ q: SpB2BQuote; terima: boolean } | null>(null);
  const [sibuk, setSibuk] = useState(false);
  const [galat, setGalat] = useState('');
  const [kiriman, setKiriman] = useState({ beres: 0, sibuk: false });
  const onBerubah = useCallback((beres: number, s: boolean) => setKiriman({ beres, sibuk: s }), []);
  const aktif = useMemo(() => penawaran.filter((q) => penawaranBisaDiterima(q)).sort((x, y) => Number(x.premium_amount) - Number(y.premium_amount)), [penawaran]);

  const putuskan = async () => {
    if (!putusan) return;
    setSibuk(true); setGalat('');
    const ok = await updateB2BQuoteStatus(putusan.q.id, putusan.terima ? 'ACCEPTED' : 'REJECTED');
    setSibuk(false);
    if (!ok) { setGalat(t('Keputusan belum tersimpan. Penawaran mungkin sudah lewat masa berlaku atau sudah diputuskan.', 'Your decision was not saved. The quote may have expired or already been decided.')); return; }
    const nama = putusan.q.insurer_name ?? t('asuransi', 'the insurer');
    selesai(putusan.terima
      ? { judul: t('Penawaran diterima', 'Quote accepted'), isi: t(`SurePath menerima pilihan Anda dan menyiapkan penerbitan polis dengan ${nama}.`, `SurePath has your choice and is preparing the policy with ${nama}.`) }
      : { judul: t('Penawaran ditolak', 'Quote declined'), isi: t('SurePath menerima keputusan Anda.', 'SurePath has received your decision.') });
  };

  if (b.batal) return <Kertas judul={t('Pengajuan ini tidak dilanjutkan', 'This request was not continued')}>{pengajuan.admin_notes ? <blockquote>{pengajuan.admin_notes}</blockquote> : <p>{t('Anda bisa mengajukan lagi kapan saja.', 'You can submit again at any time.')}</p>}{sisi === 'b2b' && <div className="mj-aksi"><Tombol onClick={onAjukan}>{t('Buat pengajuan baru', 'New request')}</Tombol></div>}</Kertas>;

  if (b.perlu === 'tawaran' && sisi === 'b2b') {
    if (putusan) {
      const nama = putusan.q.insurer_name ?? t('asuransi', 'the insurer');
      return (
        <Kertas lapis judul={putusan.terima ? t(`Terima penawaran ${nama}?`, `Accept the ${nama} quote?`) : t(`Tolak penawaran ${nama}?`, `Decline the ${nama} quote?`)}>
          <p>{putusan.terima
            ? t(`Preminya ${rupiah(putusan.q.premium_amount)}. SurePath langsung menyiapkan penerbitan, dan keputusan ini tidak bisa diubah dari portal.`, `The premium is ${rupiah(putusan.q.premium_amount)}. SurePath starts issuing right away, and this cannot be changed from the portal.`)
            : t('Penawaran ini tidak bisa diterima lagi setelah ditolak.', 'You cannot accept this quote after declining it.')}</p>
          <Galat>{galat}</Galat>
          <div className="mj-aksi">
            <Tombol jenis={putusan.terima ? 'utama' : 'bahaya'} onClick={() => void putuskan()} sibuk={sibuk}>{putusan.terima ? t('Ya, terima', 'Yes, accept') : t('Ya, tolak', 'Yes, decline')}</Tombol>
            <Tombol onClick={() => { setPutusan(null); setGalat(''); }} disabled={sibuk}>{t('Kembali', 'Back')}</Tombol>
          </div>
        </Kertas>
      );
    }
    return (
      <Kertas lapis judul={aktif.length > 1 ? t(`Pilih satu dari ${aktif.length} penawaran`, `Choose one of ${aktif.length} quotes`) : t(`${aktif[0]?.insurer_name ?? 'Asuransi'} menawarkan ${rupiah(aktif[0]?.premium_amount)}`, `${aktif[0]?.insurer_name ?? 'The insurer'} offers ${rupiah(aktif[0]?.premium_amount)}`)}>
        {aktif.map((q, i) => (
          <KartuPenawaran key={q.id} q={q} perusahaan={perusahaan} bahasa={bahasa} murah={aktif.length > 1 && i === 0}>
            <Tombol jenis="utama" onClick={() => setPutusan({ q, terima: true })}>{t('Terima', 'Accept')}</Tombol>
            <Tombol onClick={() => setPutusan({ q, terima: false })}>{t('Tolak', 'Decline')}</Tombol>
          </KartuPenawaran>
        ))}
      </Kertas>
    );
  }
  if (b.perlu === 'jawab' && sisi === 'b2b') {
    const p = permintaan[0];
    return (
      <Kertas lapis judul={p?.asuransi ? t(`${p.asuransi} meminta dokumen`, `${p.asuransi} asked for documents`) : t('Asuransi meminta dokumen', 'The insurer asked for documents')}>
        {permintaan.map((x, i) => x.catatan && <blockquote key={i}>{permintaan.length > 1 && x.asuransi && <small>{x.asuransi}</small>}{x.catatan}</blockquote>)}
        <UnggahDokumen submissionId={pengajuan.id} clientId={clientId} jenis="info_response" onBerubah={onBerubah} />
        {kiriman.beres > 0 && (
          <div className="mj-aksi">
            <Tombol
              jenis="utama" disabled={kiriman.sibuk}
              onClick={() => selesai({
                judul: t(`${kiriman.beres} dokumen terkirim`, `${kiriman.beres} documents sent`),
                isi: t('Dokumen sudah masuk ke berkas ini. Asuransi melihatnya saat membuka portalnya, dan sekarang gilirannya.', 'The documents are in this record. The insurer sees them when they open their portal, and it is now their turn.'),
              })}
            >{t('Selesai', 'Done')}</Tombol>
          </div>
        )}
      </Kertas>
    );
  }
  if (b.perlu === 'ajukan-ulang' && sisi === 'b2b') {
    return (
      <Kertas lapis judul={t('Penawaran sudah lewat masa berlaku', 'The quote has expired')}>
        <p>{t('Harga lama tidak bisa dipakai lagi. Kirim pengajuan baru supaya asuransi memberi harga terkini.', 'The old price can no longer be used. Send a new request so the insurer can give a current price.')}</p>
        <div className="mj-aksi"><Tombol jenis="utama" onClick={onAjukan}>{t('Buat pengajuan baru', 'New request')}</Tombol></div>
      </Kertas>
    );
  }
  const isi = b.giliran === 'b2b' ? t('Klien sudah menerima kabarnya dan belum memutuskan.', 'The client has been told and has not decided yet.')
    : b.giliran === 'ins' ? t('Asuransi memeriksa data dan dokumen Anda. Penawaran langsung muncul di sini.', 'The insurer is checking your data and documents. The quote will appear right here.')
      : b.tahap === 3 ? t('Penawaran sudah diterima. SurePath mengurus penerbitan polis dan menghubungi Anda untuk langkah berikutnya.', 'The quote is accepted. SurePath is arranging the policy and will contact you for the next step.')
        : b.tahap === 1 ? t('Belum ada penawaran yang cocok, jadi SurePath mencari asuransi lain.', 'No quote has worked out yet, so SurePath is looking for another insurer.')
          : t('SurePath memilih asuransi yang cocok, lalu berkas ini diteruskan.', 'SurePath picks a suitable insurer, then passes this record on.');
  return <PanelMenunggu b={b} isi={isi} />;
};

export const PanelB2B: React.FC<{ b: Berkas; clientId: string; perusahaan: string; bahasa: Language; onAjukan: () => void }> = ({ b, ...rest }) => (
  b.jenis === 'batch' ? <PanelBatch key={b.id} b={b as Berkas<SpB2BBatch>} />
    : b.jenis === 'klaim' ? <PanelKlaimB2B key={b.id} b={b as Berkas<B2BClaim>} />
      : <PanelPengajuan key={b.id} b={b as Berkas<SumberPengajuan>} {...rest} />
);

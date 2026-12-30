// Perbaikan order di Apps Mitra: alasan penolakan atau permintaan asuransi,
// foto dan dokumen baru, data yang salah, lalu kirim ulang order yang sama.
// Setelah terkirim ordernya Pending sampai diputuskan lagi.
//
// Isinya terbuka satu per satu: yang diminta langsung terbuka, sisanya
// terlipat, supaya lembar order tidak penuh. Aturan kolomnya milik server
// (supabase/functions/_shared/orderRevision.ts).
import React, { useEffect, useId, useMemo, useState } from 'react';
import { Language } from '../../types';
import type { SpPolicyOrder } from '../../services/supabaseService';
import {
  FIX_DOCS, attachFixFiles, fixFileLabel, fixFileProblem, resubmitOrder, type FixFileKey, type FixFiles,
} from '../../services/orderFix';
import {
  MAX_REVISIONS, REQUEST_PHOTO_SLOTS, REVISION_LABEL, currentValues, isResubmitted, isVehicleOrder, lastRevision,
  readChanges, readInsurerRequest, readRevisions, reasonOf, revisableFields, revisionNeeded, slotLabel,
  type InsurerRequest, type RevisionErrors, type RevisionField, type RevisionTrigger,
} from '../../supabase/functions/_shared/orderRevision';
import { OCCUPATION_OPTIONS } from '../../supabase/functions/_shared/insuredKyc';
import { AgIcon, AgButton, type AgIconName } from './ui/kit';

type Order = SpPolicyOrder & { insurer_decision_at?: string | null; insurer_decision?: string | null; paid_at?: string | null };

/** Kata status untuk mitra: yang perlu dikerjakan lebih dulu, lalu Pending. */
export function orderFixState(o: Order): { needed: RevisionTrigger | null; pending: boolean; label: { id: string; en: string } | null } {
  const needed = revisionNeeded(o);
  const pending = !needed && isResubmitted(o);
  const label = needed === 'REQUEST_INFO' ? { id: 'Perlu dilengkapi', en: 'Needs more' }
    : needed ? { id: 'Ditolak, perlu diperbaiki', en: 'Rejected, needs fixing' }
      : pending ? { id: 'Pending', en: 'Pending' } : null;
  return { needed, pending, label };
}

const waktu = (at: string | null | undefined) => {
  const d = new Date(at ?? '');
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleString('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
};

const labelCls = 'block text-[13px] leading-[18px] font-medium mb-1.5';
const inputCls = 'w-full min-h-[48px] rounded-xl border bg-white dark:bg-white/5 px-3.5 py-3 text-base text-ds-ink outline-none transition-colors focus:border-brand-500 focus:ring-2 focus:ring-brand-500/25';

const INPUT_MODE: Partial<Record<RevisionField, 'numeric' | 'tel' | 'email'>> = {
  nik: 'numeric', phone: 'tel', email: 'email', postal_code: 'numeric',
};

/* ── Bagian yang bisa dibuka ─────────────────────────────────────────────── */

const Bagian: React.FC<{ icon: AgIconName; judul: string; ket: string; buka: boolean; onToggle: () => void; children: React.ReactNode }> = ({ icon, judul, ket, buka, onToggle, children }) => {
  const id = useId();
  return (
    <div className="rounded-2xl border" style={{ borderColor: 'var(--ag-hairline)' }}>
      <button type="button" aria-expanded={buka} aria-controls={id} onClick={onToggle} className="ag-press flex w-full min-h-[56px] items-center gap-3 px-4 py-3 text-left">
        <AgIcon name={icon} size={20} strokeWidth={2} />
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-bold" style={{ color: 'var(--ag-ink)' }}>{judul}</span>
          <span className="block text-xs" style={{ color: 'var(--ag-ink2)' }}>{ket}</span>
        </span>
        <span aria-hidden className={`shrink-0 transition-transform motion-reduce:transition-none ${buka ? 'rotate-90' : ''}`}><AgIcon name="chevron" size={16} strokeWidth={2} /></span>
      </button>
      {buka && <div id={id} className="px-4 pb-4">{children}</div>}
    </div>
  );
};

/* ── Satu pilihan berkas ─────────────────────────────────────────────────── */

const PilihBerkas: React.FC<{
  id: FixFileKey; label: string; file?: File; terkirim: boolean; diminta?: boolean; gagal?: string; sibuk: boolean; t: (en: string, id: string) => string;
  onPick: (key: FixFileKey, file: File | null) => void;
}> = ({ id, label, file, terkirim, diminta, gagal, sibuk, t, onPick }) => {
  const foto = id.startsWith('photo:');
  const [pratinjau, setPratinjau] = useState<string | null>(null);
  useEffect(() => {
    if (!file || !file.type.startsWith('image/') || typeof URL.createObjectURL !== 'function') { setPratinjau(null); return; }
    const url = URL.createObjectURL(file);
    setPratinjau(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);
  const isi = terkirim ? t('Sent', 'Sudah terkirim') : file ? t('Ready to send', 'Siap dikirim') : diminta ? t('Requested', 'Diminta') : foto ? t('Choose photo', 'Pilih foto') : t('Photo or PDF', 'Foto atau PDF');
  return (
    <div className="min-w-0">
      <label
        className={`ag-press relative flex min-h-[64px] cursor-pointer items-center gap-3 overflow-hidden rounded-xl border px-3 py-2 focus-within:ring-2 focus-within:ring-brand-500 ${sibuk || terkirim ? 'pointer-events-none' : ''} ${gagal ? 'border-rose-400' : diminta && !file && !terkirim ? 'border-dashed border-amber-500' : ''}`}
        style={gagal || (diminta && !file && !terkirim) ? undefined : { borderColor: 'var(--ag-hairline)' }}
      >
        {pratinjau
          ? <img src={pratinjau} alt="" className="h-11 w-11 shrink-0 rounded-lg object-cover" />
          : <span aria-hidden className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg" style={{ background: 'var(--ag-surface2)', color: 'var(--ag-ink2)' }}><AgIcon name={terkirim ? 'check' : foto ? 'camera' : 'document'} size={20} strokeWidth={2} /></span>}
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold" style={{ color: 'var(--ag-ink)' }}>{label}</span>
          <span className={`block text-xs ${terkirim || file ? 'text-brand-700 dark:text-brand-300' : diminta ? 'text-amber-800 dark:text-amber-300' : ''}`} style={terkirim || file || diminta ? undefined : { color: 'var(--ag-ink2)' }}>{isi}</span>
        </span>
        <input
          type="file" className="sr-only" disabled={sibuk || terkirim} accept={foto ? 'image/*' : 'image/*,application/pdf'}
          aria-label={`${foto ? t('Photo of', 'Foto') : t('Document', 'Dokumen')} ${label}`}
          onChange={(e) => { const f = e.target.files?.[0] ?? null; e.target.value = ''; if (f) onPick(id, f); }}
        />
      </label>
      {file && !terkirim && !sibuk && <button type="button" onClick={() => onPick(id, null)} className="mt-1 min-h-[32px] text-xs font-semibold underline" style={{ color: 'var(--ag-ink2)' }}>{t(`Remove ${label}`, `Hapus ${label}`)}</button>}
      {gagal && <p role="alert" className="mt-1 text-xs font-medium text-rose-700 dark:text-rose-300">{gagal}</p>}
    </div>
  );
};

/* ── Berkas: pilihan, unggahan, dan yang sudah terkirim ─────────────────── */

function useBerkas(orderNumber: string) {
  const [files, setFiles] = useState<FixFiles>({});
  const [done, setDone] = useState<FixFileKey[]>([]);
  const [salah, setSalah] = useState<Partial<Record<FixFileKey, string>>>({});
  const pick = (key: FixFileKey, file: File | null) => {
    const masalah = file ? fixFileProblem(key, file) : null;
    setSalah((s) => { const n = { ...s }; if (masalah) n[key] = masalah; else delete n[key]; return n; });
    if (!masalah) setFiles((f) => { const n = { ...f }; if (file) n[key] = file; else delete n[key]; return n; });
  };
  const waiting = Object.fromEntries(Object.entries(files).filter(([k]) => !done.includes(k as FixFileKey))) as FixFiles;
  /** true bila semua berkas pilihan sudah tersimpan di order. */
  const kirim = async (): Promise<boolean> => {
    if (Object.keys(waiting).length === 0) return true;
    const r = await attachFixFiles(orderNumber, waiting);
    setDone((d) => [...d, ...r.done]);
    setSalah(Object.fromEntries(r.failed.map((k) => [k, 'Belum terkirim. Coba lagi atau pilih berkas lain.'])));
    return r.failed.length === 0;
  };
  return { files, done, salah, pick, kirim, menunggu: Object.keys(waiting) as FixFileKey[] };
}
type Berkas = ReturnType<typeof useBerkas>;

const DaftarFoto: React.FC<{ b: Berkas; diminta: string[]; sibuk: boolean; t: (en: string, id: string) => string }> = ({ b, diminta, sibuk, t }) => {
  const urut = [...REQUEST_PHOTO_SLOTS].sort((x, y) => Number(diminta.includes(y.slot)) - Number(diminta.includes(x.slot)));
  return (
    <div className="grid grid-cols-1 gap-2 min-[560px]:grid-cols-2">
      {urut.map(({ slot, label }) => {
        const key: FixFileKey = `photo:${slot}`;
        return <PilihBerkas key={slot} id={key} label={label} file={b.files[key]} terkirim={b.done.includes(key)} diminta={diminta.includes(slot)} gagal={b.salah[key]} sibuk={sibuk} t={t} onPick={b.pick} />;
      })}
    </div>
  );
};

const DaftarDokumen: React.FC<{ b: Berkas; kendaraan: boolean; sibuk: boolean; t: (en: string, id: string) => string }> = ({ b, kendaraan, sibuk, t }) => (
  <div className="grid grid-cols-1 gap-2 min-[560px]:grid-cols-2">
    {FIX_DOCS.filter((d) => kendaraan || d.key === 'KTP' || d.key === 'OTHER').map((d) => {
      const key: FixFileKey = `doc:${d.key}`;
      return <PilihBerkas key={d.key} id={key} label={d.label} file={b.files[key]} terkirim={b.done.includes(key)} gagal={b.salah[key]} sibuk={sibuk} t={t} onPick={b.pick} />;
    })}
  </div>
);

/* ── Kartu alasan ────────────────────────────────────────────────────────── */

const mintaKalimat = (r: InsurerRequest): string => {
  const sudut = r.slots.map(slotLabel).join(', ');
  switch (r.kind) {
    case 'EXTRA_PHOTO': return sudut ? `Foto tambahan: ${sudut}` : 'Foto tambahan';
    case 'RETAKE_PHOTO': return sudut ? `Foto ulang: ${sudut}` : 'Foto ulang';
    case 'DOCUMENT': return 'Dokumen';
    default: return 'Penjelasan';
  }
};

/* ── Lembar perbaikan ────────────────────────────────────────────────────── */

type Buka = 'foto' | 'dokumen' | 'data' | null;

const FormPerbaikan: React.FC<{
  order: Order; needed: RevisionTrigger; request: InsurerRequest | null; penerima: string; t: (en: string, id: string) => string;
  onDone: () => void; onRefresh: () => void;
}> = ({ order, needed, request, penerima, t, onDone, onRefresh }) => {
  const kendaraan = isVehicleOrder(order);
  const foto = request?.kind === 'EXTRA_PHOTO' || request?.kind === 'RETAKE_PHOTO';
  const [buka, setBuka] = useState<Buka>(foto && kendaraan ? 'foto' : request?.kind === 'DOCUMENT' || (foto && !kendaraan) ? 'dokumen' : null);
  const awal = useMemo(() => currentValues(order), [order]);
  const [isian, setIsian] = useState<Partial<Record<RevisionField, string>>>({});
  const [salahServer, setSalahServer] = useState<RevisionErrors>({});
  const [catatan, setCatatan] = useState('');
  const [galat, setGalat] = useState('');
  const [tahap, setTahap] = useState<'berkas' | 'order' | null>(null);
  const b = useBerkas(order.order_number ?? '');
  const kolom = revisableFields(order);
  const { changes, errors } = useMemo(() => readChanges(order, isian), [order, isian]);
  const salah: RevisionErrors = { ...salahServer, ...errors };
  const sibuk = tahap !== null;

  const jumlahBerkas = Object.keys(b.files).length;
  const jumlahData = Object.keys(changes).length;
  const kurangFoto = (request?.slots ?? []).filter((s) => !b.files[`photo:${s}`]);
  const kosong = jumlahBerkas === 0 && jumlahData === 0 && catatan.trim().length < 5;
  const tahan = Object.keys(errors).length > 0 ? t('Fix the marked fields first.', 'Perbaiki dulu isian yang ditandai.')
    : kurangFoto.length > 0 ? t(`Still needed: ${kurangFoto.map(slotLabel).join(', ')}.`, `Foto yang masih kurang: ${kurangFoto.map(slotLabel).join(', ')}.`)
      : kosong ? t('Add a photo, fix the data, or write a note.', 'Tambah foto, perbaiki data, atau tulis catatan.') : '';

  const kirim = async () => {
    if (tahan || sibuk) return;
    setGalat(''); setSalahServer({});
    setTahap('berkas');
    const lengkap = await b.kirim();
    if (!lengkap) {
      setTahap(null);
      setGalat(t('Some files have not been sent, so the order has not been resubmitted.', 'Ada berkas yang belum terkirim, jadi order belum dikirim ulang.'));
      return;
    }
    setTahap('order');
    const r = await resubmitOrder(order.id, changes, catatan.trim());
    setTahap(null);
    if (r.ok) { onDone(); return; }
    setGalat(r.error); setSalahServer(r.fields);
    if (Object.keys(r.fields).length > 0) setBuka('data');
    else if (r.slots.length > 0) setBuka('foto');
    // Jawaban server tidak sampai atau ordernya sudah berubah: lihat keadaan terbaru.
    if (!r.code || r.code === 'NOT_REVISABLE') onRefresh();
  };

  return (
    <div className="space-y-3">
      {kendaraan && (
        <Bagian icon="camera" judul={t('Vehicle photos', 'Foto kendaraan')} buka={buka === 'foto'} onToggle={() => setBuka(buka === 'foto' ? null : 'foto')}
          ket={(() => { const n = Object.keys(b.files).filter((k) => k.startsWith('photo:')).length; return n ? t(`${n} new photos`, `${n} foto baru`) : t('Replace or add photos', 'Ganti atau tambah foto'); })()}>
          <DaftarFoto b={b} diminta={request?.slots ?? []} sibuk={sibuk} t={t} />
        </Bagian>
      )}
      <Bagian icon="document" judul={t('Documents', 'Dokumen')} buka={buka === 'dokumen'} onToggle={() => setBuka(buka === 'dokumen' ? null : 'dokumen')}
        ket={(() => { const n = Object.keys(b.files).filter((k) => k.startsWith('doc:')).length; return n ? t(`${n} new documents`, `${n} dokumen baru`) : kendaraan ? 'STNK, KTP, BSTK' : 'KTP'; })()}>
        <DaftarDokumen b={b} kendaraan={kendaraan} sibuk={sibuk} t={t} />
      </Bagian>
      <Bagian icon="edit" judul={kendaraan ? t('Customer and vehicle data', 'Data nasabah dan kendaraan') : t('Customer data', 'Data nasabah')} buka={buka === 'data'} onToggle={() => setBuka(buka === 'data' ? null : 'data')}
        ket={jumlahData ? t(`${jumlahData} changed`, `${jumlahData} data diubah`) : t('Fix what is wrong', 'Perbaiki yang salah')}>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {kolom.map((f) => {
            const id = `perbaiki-${f}`;
            const umum = {
              id, disabled: sibuk, value: isian[f] ?? awal[f], 'aria-invalid': Boolean(salah[f]), 'aria-describedby': salah[f] ? `${id}-salah` : undefined,
              className: `${inputCls} ${salah[f] ? 'border-rose-400' : 'border-slate-200 dark:border-white/10'}`,
              onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => { setIsian((v) => ({ ...v, [f]: e.target.value })); setSalahServer((s) => { const n = { ...s }; delete n[f]; return n; }); },
            };
            const kerja = awal.occupation && !OCCUPATION_OPTIONS.includes(awal.occupation) ? [awal.occupation, ...OCCUPATION_OPTIONS] : OCCUPATION_OPTIONS;
            return (
              <div key={f} className={f === 'address' || f === 'name' ? 'sm:col-span-2' : ''}>
                <label htmlFor={id} className={labelCls} style={{ color: 'var(--ag-ink2)' }}>{REVISION_LABEL[f]}</label>
                {f === 'occupation'
                  ? <select {...umum}>{!awal.occupation && <option value="">Pilih pekerjaan</option>}{kerja.map((k) => <option key={k} value={k}>{k}</option>)}</select>
                  : <input {...umum} type={f === 'birth_date' ? 'date' : f === 'email' ? 'email' : 'text'} inputMode={INPUT_MODE[f]} autoComplete="off" autoCapitalize={['plate', 'chassis', 'engine'].includes(f) ? 'characters' : undefined} />}
                {salah[f] && <p id={`${id}-salah`} role="alert" className="mt-1 text-xs font-medium text-rose-700 dark:text-rose-300">{salah[f]}</p>}
              </div>
            );
          })}
        </div>
        {kendaraan && <p className="mt-3 text-xs" style={{ color: 'var(--ag-ink2)' }}>{t('Brand, year, value, and coverage set the premium. To change those, make a new order.', 'Merek, tahun, nilai, dan jaminan menentukan premi. Untuk mengubahnya, buat order baru.')}</p>}
      </Bagian>
      <div>
        <label htmlFor="perbaiki-catatan" className={labelCls} style={{ color: 'var(--ag-ink2)' }}>{t(`Note for ${penerima}`, `Catatan untuk ${penerima}`)}</label>
        <textarea
          id="perbaiki-catatan" rows={3} maxLength={1000} value={catatan} disabled={sibuk} onChange={(e) => setCatatan(e.target.value)}
          placeholder={needed === 'REQUEST_INFO' ? 'Contoh: foto depan sudah diambil ulang siang hari' : 'Contoh: nomor rangka sudah disesuaikan dengan STNK'}
          className={`${inputCls} border-slate-200 dark:border-white/10`}
        />
      </div>
      {galat && <p role="alert" className="rounded-xl bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800 dark:bg-rose-500/10 dark:text-rose-200">{galat}</p>}
      <AgButton className="w-full" loading={sibuk} disabled={Boolean(tahan)} onClick={() => void kirim()}>
        {tahap === 'berkas' ? t('Sending files…', 'Mengirim berkas…') : tahap === 'order' ? t('Resubmitting…', 'Mengirim ulang…') : t('Resubmit order', 'Kirim ulang order')}
      </AgButton>
      {tahan && !sibuk && <p className="text-center text-xs" style={{ color: 'var(--ag-ink2)' }}>{tahan}</p>}
    </div>
  );
};

/* ── Panel di lembar order ───────────────────────────────────────────────── */

export const OrderFixPanel: React.FC<{
  order: Order; lang: Language;
  /** Baris order dimuat ulang. */
  onRefresh: () => void;
  /** Kirim tautan SPPA lagi; diisi hanya bila tombolnya belum ada di bagian tagihan. */
  onSendSppa?: () => void;
  sendingSppa?: boolean;
}> = ({ order, lang, onRefresh, onSendSppa, sendingSppa }) => {
  const t = (en: string, id: string) => lang === Language.EN ? en : id;
  const [buka, setBuka] = useState(false);
  const { needed, pending } = orderFixState(order);
  const asuransi = order.insurer_name || t('the insurer', 'asuransi');

  if (pending) {
    const r = lastRevision(order.vehicle_details);
    const pemutus = r?.after === 'REJECTED_BY_SUREPATH' ? 'SurePath' : asuransi;
    return (
      <section aria-label={t('Resubmitted order', 'Order yang dikirim ulang')} className="space-y-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 dark:border-amber-500/30 dark:bg-amber-500/10">
        <div role="status">
          <h4 className="text-sm font-bold text-amber-900 dark:text-amber-200">{t(`Pending, waiting for ${pemutus}`, `Pending, menunggu keputusan ${pemutus}`)}</h4>
          <p className="mt-1 text-sm text-ds-ink">
            {t(`Your fix was sent ${waktu(r?.at)}.`, `Perbaikan Anda terkirim ${waktu(r?.at)}.`)}{' '}
            {[r?.changed?.length ? r.changed.join(', ') : '', r?.documents ? t(`${r.documents} new files`, `${r.documents} berkas baru`) : ''].filter(Boolean).join(', ')}
          </p>
        </div>
        {onSendSppa && (
          <div className="space-y-2">
            <p className="text-sm text-ds-ink">{t('The data your customer approved has changed, so they need to approve the SPPA again. There is nothing more to pay.', 'Data yang disetujui nasabah berubah, jadi nasabah perlu menyetujui SPPA sekali lagi. Tidak ada pembayaran baru.')}</p>
            <AgButton className="w-full" icon="share" loading={sendingSppa} onClick={onSendSppa}>{t('Send SPPA via WhatsApp', 'Kirim SPPA via WhatsApp')}</AgButton>
          </div>
        )}
      </section>
    );
  }
  if (!needed) return null;

  const ditolak = needed !== 'REQUEST_INFO';
  const pemutus = needed === 'REJECTED_BY_SUREPATH' ? 'SurePath' : asuransi;
  const minta = ditolak ? null : readInsurerRequest(order.vehicle_details);
  const alasan = reasonOf(order);
  const pada = waktu(needed === 'REJECTED_BY_SUREPATH' ? order.reviewed_at : order.insurer_decision_at ?? order.reviewed_at);
  const habis = readRevisions(order.vehicle_details).length >= MAX_REVISIONS;
  return (
    <section
      aria-label={ditolak ? t('Rejection reason', 'Alasan penolakan') : t('Insurer request', 'Permintaan asuransi')}
      className={`space-y-3 rounded-2xl border p-4 ${ditolak ? 'border-rose-200 bg-rose-50 dark:border-rose-500/30 dark:bg-rose-500/10' : 'border-amber-200 bg-amber-50 dark:border-amber-500/30 dark:bg-amber-500/10'}`}
    >
      <div>
        <h4 className={`text-sm font-bold ${ditolak ? 'text-rose-900 dark:text-rose-200' : 'text-amber-900 dark:text-amber-200'}`}>
          {ditolak ? t(`${pemutus} rejected this order`, `${pemutus} menolak order ini`) : t(`${pemutus} needs more`, `${pemutus} meminta tambahan`)}
        </h4>
        {pada && <p className="mt-0.5 text-xs text-ds-ink2">{pada}</p>}
        {minta && <p className="mt-2 text-sm font-semibold text-ds-ink">{mintaKalimat(minta)}</p>}
        <p className="mt-1 whitespace-pre-line break-words text-sm leading-relaxed text-ds-ink">{alasan || t('The reason was not recorded. Ask the SurePath team before resubmitting.', 'Alasannya tidak tercatat. Tanyakan ke tim SurePath sebelum mengirim ulang.')}</p>
      </div>
      {habis ? (
        <p className="text-sm font-semibold text-ds-ink">{t(`This order has been resubmitted ${MAX_REVISIONS} times. Contact the SurePath team.`, `Order ini sudah ${MAX_REVISIONS} kali dikirim ulang. Hubungi tim SurePath.`)}</p>
      ) : buka ? (
        <div className="-mx-2 rounded-2xl p-2" style={{ background: 'var(--ag-glass-strong)' }}>
          <FormPerbaikan order={order} needed={needed} request={minta} penerima={pemutus} t={t} onDone={() => { setBuka(false); onRefresh(); }} onRefresh={onRefresh} />
        </div>
      ) : (
        <AgButton className="w-full" icon="edit" onClick={() => setBuka(true)}>{ditolak ? t('Fix this order', 'Perbaiki order') : t('Complete this order', 'Lengkapi order')}</AgButton>
      )}
    </section>
  );
};

/* ── Menyusulkan berkas selama order masih diperiksa ─────────────────────── */

export const OrderAddFiles: React.FC<{ order: Order; lang: Language; onRefresh: () => void }> = ({ order, lang, onRefresh }) => {
  const t = (en: string, id: string) => lang === Language.EN ? en : id;
  const [buka, setBuka] = useState(false);
  const [sibuk, setSibuk] = useState(false);
  const [kabar, setKabar] = useState<{ ok: boolean; isi: string } | null>(null);
  const b = useBerkas(order.order_number ?? '');
  const kendaraan = isVehicleOrder(order);
  if (!order.order_number || !['SUBMITTED', 'UNDER_REVIEW'].includes(order.status) || revisionNeeded(order)) return null;
  const kirim = async () => {
    setSibuk(true); setKabar(null);
    const nama = b.menunggu.map(fixFileLabel).join(', ');
    const ok = await b.kirim();
    setSibuk(false);
    setKabar(ok ? { ok, isi: t(`Added: ${nama}.`, `Sudah masuk ke order: ${nama}.`) } : { ok, isi: t('Some files have not been sent. Try again.', 'Ada berkas yang belum terkirim. Coba lagi.') });
    if (ok) onRefresh();
  };
  return (
    <Bagian icon="plus" judul={t('Add photos or documents', 'Tambah foto atau dokumen')} ket={t('If something was missed', 'Bila ada yang tertinggal')} buka={buka} onToggle={() => setBuka(!buka)}>
      <div className="space-y-3">
        {kendaraan && <DaftarFoto b={b} diminta={[]} sibuk={sibuk} t={t} />}
        <DaftarDokumen b={b} kendaraan={kendaraan} sibuk={sibuk} t={t} />
        {kabar && <p role={kabar.ok ? 'status' : 'alert'} className={`text-sm font-medium ${kabar.ok ? 'text-brand-700 dark:text-brand-300' : 'text-rose-700 dark:text-rose-300'}`}>{kabar.isi}</p>}
        <AgButton className="w-full" loading={sibuk} disabled={b.menunggu.length === 0} onClick={() => void kirim()}>{sibuk ? t('Sending…', 'Mengirim…') : t('Send', 'Kirim')}</AgButton>
      </div>
    </Bagian>
  );
};

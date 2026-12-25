// Isi tab berkas Portal B2B: ringkasan, unit, penawaran, dokumen, riwayat.
import React, { useEffect, useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { Language } from '../../../types';
import { getMyB2BActivity, type SpB2BActivityEntry, type SpB2BBatch, type SpNotification } from '../../../services/supabaseService';
import type { Berkas, DokumenBerkas, SumberPengajuan } from '../../../services/berkas';
import { Data, Galat, PihakTerlibat, Riwayat, Seksi, Tombol, useMeja, type KejadianBerkas, type TabBerkas } from '../../shared/meja/Meja';
import { PaperIcon } from '../../shared/meja/ikon';
import { kapan, rupiah, rupiahRingkas, tanggal, tanggalJam, ukuranFile } from '../../shared/meja/format';
import { KartuPenawaran, UnggahDokumen, useRincianBatch } from './PanelB2B';
import { barisPengajuan } from './labelPengajuan';

const Memuat: React.FC<{ baris?: number; label: string }> = ({ baris = 4, label }) => (
  <div className="mj-skel" role="status" aria-label={label}>{Array.from({ length: baris }, (_, i) => <i key={i} style={{ height: 44, borderRadius: 12 }} />)}</div>
);

/* ── Batch ──────────────────────────────────────────────────────────────── */

const RingkasanBatch: React.FC<{ b: Berkas<SpB2BBatch> }> = ({ b }) => {
  const { lang } = useMeja();
  const en = lang === 'EN';
  const t = (id: string, eng: string) => (en ? eng : id);
  const s = b.sumber;
  return (
    <>
      <Data baris={[
        [t('Asuransi', 'Insurer'), s.insurer_name ?? t('Belum ditentukan', 'Not assigned yet')],
        [t('Jumlah unit', 'Units'), String(s.item_count ?? '-')],
        [t('Premi', 'Premium'), rupiah(s.total_premium_gross)],
        Number(s.total_discount) > 0 && [t('Diskon', 'Discount'), `- ${rupiah(s.total_discount)}`],
        [t('Biaya admin', 'Admin fee'), rupiah(s.total_admin_fee)],
        [t('Total tagihan', 'Total'), <b key="t">{rupiah(s.total_amount)}</b>],
        s.master_policy_number ? [t('Nomor polis induk', 'Master policy no.'), s.master_policy_number] : null,
        [t('Diajukan', 'Submitted'), tanggal(s.created_at, en)],
        s.source_file_name ? [t('File sumber', 'Source file'), s.source_file_name] : null,
        s.notes ? [t('Catatan', 'Notes'), s.notes] : null,
      ]} />
      <div style={{ marginTop: 16 }}><PihakTerlibat berkas={b} pihak={['b2b', 'sp', 'ins']} /></div>
    </>
  );
};

const UnitBatch: React.FC<{ b: Berkas<SpB2BBatch> }> = ({ b }) => {
  const { lang } = useMeja();
  const t = (id: string, en: string) => (lang === 'EN' ? en : id);
  const { rincian, memuat, gagal, ulang } = useRincianBatch(b.sumber);
  const [kata, setKata] = useState('');
  const [semua, setSemua] = useState(false);
  const cocok = useMemo(() => {
    const q = kata.toLowerCase().replace(/[\s.-]+/g, '');
    return (rincian?.items ?? []).filter((i) => !q || `${i.plate_no ?? ''}${i.make ?? ''}${i.model ?? ''}${i.nasabah_name ?? ''}`.toLowerCase().replace(/[\s.-]+/g, '').includes(q));
  }, [rincian, kata]);
  if (memuat) return <Memuat label={t('Memuat unit', 'Loading units')} />;
  if (gagal || !rincian) return <><Galat>{t('Daftar unit belum bisa dimuat.', 'The unit list could not load.')}</Galat><div className="mj-aksi" style={{ marginTop: 10 }}><Tombol kecil onClick={ulang}>{t('Coba lagi', 'Try again')}</Tombol></div></>;
  const tampil = semua ? cocok : cocok.slice(0, 50);
  return (
    <>
      {rincian.items.length > 6 && (
        <div className="mj-cari-k"><Search size={17} aria-hidden /><input type="search" value={kata} onChange={(e) => setKata(e.target.value)} placeholder={t('Cari pelat atau mobil', 'Search plate or vehicle')} aria-label={t('Cari unit', 'Search units')} /></div>
      )}
      {!cocok.length && <p className="mj-sepi">{kata ? t('Tidak ada unit dengan kata itu.', 'No unit matches that.') : t('Belum ada unit di order ini.', 'No units in this order yet.')}</p>}
      {tampil.map((i) => (
        <div key={i.id} className="mj-ur">
          <b>{i.plate_no || t('Belum berpelat', 'No plate yet')}</b>
          <span>{[i.make, i.model, i.model_year].filter(Boolean).join(' ') || i.nasabah_name}</span>
          <span className="mj-ur__angka">{rupiahRingkas(i.total_premium, lang === 'EN')}</span>
          <span className="mj-pil">{i.tenor_months % 12 === 0 ? t(`${i.tenor_months / 12} tahun`, `${i.tenor_months / 12} yr`) : t(`${i.tenor_months} bulan`, `${i.tenor_months} mo`)}</span>
        </div>
      ))}
      {cocok.length > tampil.length && <button type="button" className="mj-lagi" onClick={() => setSemua(true)}>{t(`Lihat semua ${cocok.length} unit`, `Show all ${cocok.length} units`)}</button>}
    </>
  );
};

let catatanAktivitas: Promise<SpB2BActivityEntry[]> | null = null;
export const lupakanAktivitas = () => { catatanAktivitas = null; };

const RiwayatBatch: React.FC<{ b: Berkas<SpB2BBatch> }> = ({ b }) => {
  const { lang, sisi } = useMeja();
  const en = lang === 'EN';
  const t = (id: string, eng: string) => (en ? eng : id);
  const [log, setLog] = useState<SpB2BActivityEntry[] | null>(null);
  const id = b.sumber.id;
  useEffect(() => {
    // Mode pantau tidak punya log klien di sini; tanggal di berkas tetap tampil.
    if (sisi !== 'b2b') { setLog([]); return; }
    let hidup = true;
    catatanAktivitas ??= getMyB2BActivity({ limit: 200 }).catch(() => { catatanAktivitas = null; return []; });
    catatanAktivitas.then((r) => { if (hidup) setLog(r.filter((x) => x.batch_id === id)); });
    return () => { hidup = false; };
  }, [id, sisi]);
  if (!log) return <Memuat baris={3} label={t('Memuat riwayat', 'Loading history')} />;
  const siapa = (r: string | null) => (r === 'B2B_CLIENT' || r === 'B2B' ? t('Anda', 'You') : r === 'INSURER' ? (b.sumber.insurer_name ?? t('Asuransi', 'Insurer')) : 'SurePath');
  const kejadian: KejadianBerkas[] = log.length
    ? log.map((x) => ({ id: x.id, siapa: siapa(x.actor_role), apa: x.summary, kapan: tanggalJam(x.created_at, en) }))
    : [
      ...(b.sumber.issued_at ? [{ id: 'terbit', siapa: b.sumber.insurer_name ?? t('Asuransi', 'Insurer'), apa: t('Polis induk terbit.', 'Master policy issued.'), kapan: tanggalJam(b.sumber.issued_at, en) }] : []),
      { id: 'ajukan', siapa: sisi === 'b2b' ? t('Anda', 'You') : b.sumber.company_name, apa: t(`Order ${b.unit} unit dikirim.`, `Order of ${b.unit} units submitted.`), kapan: tanggalJam(b.sumber.created_at, en) },
    ];
  return <Riwayat kejadian={kejadian} kosong={t('Belum ada kejadian.', 'No events yet.')} />;
};

/* ── Pengajuan ──────────────────────────────────────────────────────────── */

const JENIS_DOKUMEN: Record<string, [string, string]> = {
  info_response: ['Jawaban untuk asuransi', 'Reply to the insurer'],
  tambahan: ['Dokumen tambahan', 'Additional document'],
};

export const DaftarDokumen: React.FC<{ dokumen: DokumenBerkas[] }> = ({ dokumen }) => {
  const { lang } = useMeja();
  const en = lang === 'EN';
  if (!dokumen.length) return <p className="mj-sepi">{en ? 'No documents yet.' : 'Belum ada dokumen.'}</p>;
  return (
    <ul className="mj-dok">
      {dokumen.map((d) => (
        <li key={d.id}>
          <button type="button" disabled>
            <PaperIcon name={/image/.test(d.mime_type ?? '') ? 'camera' : 'document'} size={32} />
            <span><b>{d.file_name}</b><small>{[JENIS_DOKUMEN[d.doc_type]?.[en ? 1 : 0] ?? '', kapan(d.uploaded_at, en), ukuranFile(d.file_size)].filter(Boolean).join(' · ')}</small></span>
          </button>
        </li>
      ))}
    </ul>
  );
};

const DokumenPengajuan: React.FC<{ b: Berkas<SumberPengajuan>; clientId: string }> = ({ b, clientId }) => {
  const { lang, sisi, muatUlang } = useMeja();
  const t = (id: string, en: string) => (lang === 'EN' ? en : id);
  const [selesai, setSelesai] = useState(0);
  const boleh = sisi === 'b2b' && b.giliran !== null && !b.batal && b.perlu !== 'jawab' && b.tahap < 3;
  const onBerubah = React.useCallback((beres: number, sibuk: boolean) => { if (!sibuk) setSelesai(beres); }, []);
  // Daftar disegarkan setelah semua unggahan selesai.
  const terakhir = React.useRef(0);
  useEffect(() => { if (selesai > terakhir.current) { terakhir.current = selesai; muatUlang(); } }, [selesai, muatUlang]);
  return (
    <>
      <DaftarDokumen dokumen={b.sumber.dokumen} />
      {boleh && <div style={{ marginTop: 12, display: 'grid', gap: 10 }}><UnggahDokumen submissionId={b.sumber.pengajuan.id} clientId={clientId} jenis="tambahan" onBerubah={onBerubah} /><small>{t('Asuransi yang menangani berkas ini bisa melihatnya.', 'The insurer handling this record can see it.')}</small></div>}
    </>
  );
};

function riwayatPengajuan(b: Berkas<SumberPengajuan>, notifikasi: SpNotification[], en: boolean, sisi: 'b2b' | 'pantau'): KejadianBerkas[] {
  const t = (id: string, eng: string) => (en ? eng : id);
  const { pengajuan, penawaran, dokumen } = b.sumber;
  const anda = sisi === 'b2b' ? t('Anda', 'You') : pengajuan.company_name;
  const semua: Array<{ pada: string; siapa: string; apa: string }> = [
    { pada: pengajuan.created_at, siapa: anda, apa: t('Pengajuan dikirim.', 'Request submitted.') },
    ...dokumen.map((d) => ({ pada: d.uploaded_at, siapa: anda, apa: t(`Mengirim ${d.file_name}.`, `Sent ${d.file_name}.`) })),
    ...penawaran.map((q) => ({ pada: q.created_at, siapa: q.insurer_name ?? t('Asuransi', 'Insurer'), apa: t(`Menawarkan ${rupiah(q.premium_amount)}.`, `Offered ${rupiah(q.premium_amount)}.`) })),
    ...penawaran.filter((q) => q.status !== 'PENDING').map((q) => ({ pada: q.updated_at, siapa: anda, apa: q.status === 'ACCEPTED' ? t(`Menerima penawaran ${q.insurer_name ?? ''}.`, `Accepted the ${q.insurer_name ?? ''} quote.`) : t(`Menolak penawaran ${q.insurer_name ?? ''}.`, `Declined the ${q.insurer_name ?? ''} quote.`) })),
    ...notifikasi
      .filter((n) => String(n.type) === 'B2B_UPDATE' && n.metadata?.submission_id === pengajuan.id && /REQUEST_INFO|DECLINE/.test(String(n.metadata?.decision ?? '')))
      .map((n) => {
        const i = (n.body ?? '').indexOf(': ');
        return { pada: n.created_at ?? '', siapa: i > 0 && i < 80 ? n.body!.slice(0, i) : t('Asuransi', 'Insurer'), apa: i > 0 && i < 80 ? n.body!.slice(i + 2) : n.body ?? n.title };
      }),
  ];
  return semua
    .filter((x) => x.pada)
    .sort((x, y) => Date.parse(y.pada) - Date.parse(x.pada))
    .map((x, i) => ({ id: `${x.pada}-${i}`, siapa: x.siapa, apa: x.apa, kapan: tanggalJam(x.pada, en) }));
}

export function tabB2B(b: Berkas, ctx: { bahasa: Language; clientId: string; perusahaan: string; notifikasi: SpNotification[]; sisi: 'b2b' | 'pantau' }): TabBerkas[] {
  const en = ctx.bahasa === Language.EN;
  const t = (id: string, eng: string) => (en ? eng : id);
  if (b.jenis === 'batch') {
    const x = b as Berkas<SpB2BBatch>;
    return [
      { id: 'unit', label: 'Unit', hitung: b.unit ?? 0, isi: <UnitBatch key={b.id} b={x} /> },
      { id: 'ringkas', label: t('Ringkasan', 'Summary'), isi: <RingkasanBatch b={x} /> },
      { id: 'riwayat', label: t('Riwayat', 'History'), isi: <RiwayatBatch key={b.id} b={x} /> },
    ];
  }
  const x = b as Berkas<SumberPengajuan>;
  const { pengajuan, penawaran, dokumen } = x.sumber;
  return [
    {
      id: 'ringkas', label: t('Ringkasan', 'Summary'),
      isi: (
        <>
          <Data baris={[...barisPengajuan(pengajuan.submission_data, ctx.bahasa), [t('Kontak', 'Contact'), [pengajuan.pic_name, pengajuan.pic_phone, pengajuan.pic_email].filter(Boolean).join(', ')], [t('Diajukan', 'Submitted'), tanggal(pengajuan.created_at, en)]]} />
          {pengajuan.admin_notes && <Seksi judul={t('Catatan SurePath', 'SurePath note')}><p>{pengajuan.admin_notes}</p></Seksi>}
          <div style={{ marginTop: 16 }}><PihakTerlibat berkas={x} pihak={['b2b', 'sp', 'ins']} /></div>
        </>
      ),
    },
    {
      id: 'tawaran', label: t('Penawaran', 'Quotes'), hitung: penawaran.length,
      isi: penawaran.length
        ? <div style={{ display: 'grid', gap: 10 }}>{penawaran.map((q) => <KartuPenawaran key={q.id} q={q} perusahaan={ctx.perusahaan} bahasa={ctx.bahasa} />)}</div>
        : <p className="mj-sepi">{t('Belum ada penawaran. Begitu asuransi mengirimnya, harganya tampil di sini.', 'No quotes yet. As soon as an insurer sends one, the price shows here.')}</p>,
    },
    { id: 'dokumen', label: t('Dokumen', 'Documents'), hitung: dokumen.length, isi: <DokumenPengajuan key={b.id} b={x} clientId={ctx.clientId} /> },
    { id: 'riwayat', label: t('Riwayat', 'History'), isi: <Riwayat kejadian={riwayatPengajuan(x, ctx.notifikasi, en, ctx.sisi)} kosong={t('Belum ada kejadian.', 'No events yet.')} /> },
  ];
}

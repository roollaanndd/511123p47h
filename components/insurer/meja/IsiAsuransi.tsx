// Isi tab berkas Portal Asuransi: data risiko, dokumen, foto, riwayat.
// Satu-satunya data mitra yang tampil di sini adalah kodenya.
import React, { useCallback, useEffect, useState } from 'react';
import { Download, ExternalLink } from 'lucide-react';
import {
  listInsurerOrderDocuments, type InsurerB2BSubmissionAssignment, type InsurerBulkBatch, type InsurerOrder, type InsurerOrderDocument,
} from '../../../services/insurerService';
import { getInsurerClaimPhotos, type InsurerClaim } from '../../../services/insurerClaims';
import { agentCodeLabel } from '../../../services/insurerAgentCode';
import { safeExternalUrl } from '../../../services/opsInsurerSecurity';
import { coverageLabel, downloadSppaPdf, readDeclarations, readInsured, readVehicle } from '../../../services/sppaPdf';
import type { ExportableOrder } from '../../../services/orderExport';
import type { SurveyScore } from '../../../services/surveyPhotoVerification';
import type { Berkas } from '../../../services/berkas';
import PolicyPeriodSummary from '../../shared/PolicyPeriodSummary';
import SurveyScoreBreakdown from '../../shared/SurveyScoreBreakdown';
import { Data, Galat, PihakTerlibat, Riwayat, Seksi, Tombol, useMeja, type KejadianBerkas, type TabBerkas } from '../../shared/meja/Meja';
import { FotoPenuh } from '../../shared/meja/Lembar';
import { PaperIcon } from '../../shared/meja/ikon';
import { kapan, rupiah, tanggal, tanggalJam, ukuranFile } from '../../shared/meja/format';
import { useToast } from '../../ui/Toast';

const Memuat: React.FC<{ label: string }> = ({ label }) => (
  <div className="mj-skel" role="status" aria-label={label}>{[0, 1, 2].map((i) => <i key={i} style={{ height: 52, borderRadius: 12 }} />)}</div>
);
const isi = (v: string) => (v && v !== '-' ? v : null);

interface Dok { id: string; nama: string; ket: string; url: string | null; foto: boolean }

const DaftarDok: React.FC<{ dok: Dok[]; kosong: string }> = ({ dok, kosong }) => {
  const [foto, setFoto] = useState<{ url: string; nama: string } | null>(null);
  if (!dok.length) return <p className="mj-sepi">{kosong}</p>;
  return (
    <>
      <ul className="mj-dok">
        {dok.map((d) => (
          <li key={d.id}>
            <button type="button" disabled={!d.url} onClick={() => { if (!d.url) return; if (d.foto) setFoto({ url: d.url, nama: d.nama }); else window.open(d.url, '_blank', 'noopener,noreferrer'); }}>
              {d.foto && d.url ? <img src={d.url} alt="" loading="lazy" /> : <PaperIcon name="document" size={36} />}
              <span><b>{d.nama}</b><small>{d.url ? d.ket : 'Tautannya tidak tersedia'}</small></span>
              {d.url && !d.foto && <ExternalLink size={17} aria-hidden />}
            </button>
          </li>
        ))}
      </ul>
      <FotoPenuh foto={foto} onTutup={() => setFoto(null)} labelTutup="Tutup foto" />
    </>
  );
};

/* ── Order individual ───────────────────────────────────────────────────── */

const NAMA_DOK: Record<string, string> = {
  STNK: 'Foto STNK', KTP: 'Foto KTP tertanggung', SURVEY_AUDIT_REPORT: 'Laporan pemeriksaan foto', VEHICLE_PHOTO: 'Foto kendaraan',
};
const namaDok = (d: InsurerOrderDocument) => {
  if (d.doc_type === 'SURVEY_PHOTO') return `Foto survei ${d.meta?.slot ?? ''}`.trim();
  if (d.doc_type === 'OTHER' && d.meta?.kind === 'PRIOR_POLICY') return 'Salinan polis sebelumnya';
  if (d.doc_type === 'OTHER' && d.meta?.kind === 'BSTK') return 'BSTK (serah terima kendaraan baru)';
  return NAMA_DOK[d.doc_type] ?? 'Dokumen lain';
};

const DokumenOrder: React.FC<{ o: InsurerOrder; token: string; asuransi: string }> = ({ o, token, asuransi }) => {
  const toast = useToast();
  const [hasil, setHasil] = useState<{ dok: InsurerOrderDocument[]; polis: string | null } | null>(null);
  const [gagal, setGagal] = useState(false);
  const [versi, setVersi] = useState(0);
  const [sppa, setSppa] = useState(false);
  useEffect(() => {
    if (!o.order_number) { setHasil({ dok: [], polis: null }); return; }
    let hidup = true;
    setGagal(false); setHasil(null);
    listInsurerOrderDocuments(token, o.order_number)
      .then((r) => { if (hidup) setHasil({ dok: r.documents, polis: r.policySignedUrl }); })
      .catch(() => { if (hidup) setGagal(true); });
    return () => { hidup = false; };
  }, [token, o.order_number, o.policy_document_url, versi]);
  const unduhSppa = async () => {
    setSppa(true);
    try { await downloadSppaPdf({ ...o, insurer_name: asuransi || undefined } as unknown as ExportableOrder); }
    catch { toast.error('SPPA belum bisa disiapkan. Coba lagi.'); }
    finally { setSppa(false); }
  };
  const kendaraan = safeExternalUrl(o.vehicle_image_url);
  const dok: Dok[] = [
    ...(o.policy_document_url ? [{ id: 'polis', nama: `Polis ${o.policy_number ?? ''}`.trim(), ket: 'E-polis yang Anda unggah', url: safeExternalUrl(hasil?.polis), foto: false }] : []),
    ...(kendaraan ? [{ id: 'kendaraan', nama: 'Foto kendaraan', ket: 'Lihat ukuran penuh', url: kendaraan, foto: true }] : []),
    ...(hasil?.dok ?? []).map((d) => {
      const pdf = d.doc_type === 'SURVEY_AUDIT_REPORT' || /pdf/i.test(d.mime_type ?? '') || /\.pdf(\?|$)/i.test(d.signed_url ?? '');
      return { id: d.id, nama: namaDok(d), ket: pdf ? 'Buka PDF' : 'Lihat ukuran penuh', url: safeExternalUrl(d.signed_url), foto: !pdf };
    }),
  ];
  return (
    <>
      <div className="mj-aksi" style={{ marginBottom: 6 }}><Tombol kecil onClick={() => void unduhSppa()} sibuk={sppa}>{!sppa && <Download size={16} aria-hidden />}Unduh SPPA</Tombol></div>
      {gagal ? <><Galat>Dokumen belum bisa dimuat.</Galat><div className="mj-aksi" style={{ marginTop: 10 }}><Tombol kecil onClick={() => setVersi((v) => v + 1)}>Coba lagi</Tombol></div></>
        : !hasil ? <Memuat label="Memuat dokumen" /> : <DaftarDok dok={dok} kosong="Belum ada dokumen untuk order ini." />}
    </>
  );
};

const DataOrder: React.FC<{ b: Berkas<InsurerOrder> }> = ({ b }) => {
  const { uang } = useMeja();
  const o = b.sumber;
  const x = o as unknown as ExportableOrder;
  const orang = readInsured(x), mobil = readVehicle(x), pernyataan = readDeclarations(x);
  const vd = o.vehicle_details ?? {};
  const skor = vd.photo_verification as SurveyScore | undefined;
  const perluasan = o.addons && typeof o.addons === 'object'
    ? Object.entries(o.addons).filter(([, v]) => Boolean(v) && v !== 'NONE').map(([k, v]) => (typeof v === 'boolean' ? k : `${k}: ${v}`)).join(', ') : '';
  const kode = agentCodeLabel(o);
  return (
    <>
      <Seksi judul="Pertanggungan">
        <Data baris={[
          ['Produk', o.product_name], ['Jaminan', coverageLabel(o.coverage_type)], ['Nilai pertanggungan', uang(o.sum_insured)],
          ['Total premi', <b key="p">{uang(o.total_premium)}</b>], perluasan ? ['Perluasan', perluasan] : null,
          [kode.kind === 'direct' ? 'Sumber' : 'Kode mitra', kode.text],
        ]} />
        <PolicyPeriodSummary className="my-2" start={o.start_date} end={o.end_date} sumInsured={o.sum_insured} formatMoney={uang} />
      </Seksi>
      {o.vehicle_details && (
        <Seksi judul="Kendaraan">
          <Data baris={[
            ['Mobil', [vd.make ?? vd.brand, vd.model, vd.year].filter(Boolean).join(' ')],
            ['Pelat', isi(String(vd.plate_number ?? vd.plate ?? `${vd.plateCode ?? ''} ${vd.plateNum ?? ''} ${vd.plateSuffix ?? ''}`).trim())],
            ['Warna', vd.color ? String(vd.color) : null], ['Nomor rangka', isi(mobil.chassis)], ['Nomor mesin', isi(mobil.engine)],
            ['Penggunaan', isi(mobil.use)], ['Leasing', isi(mobil.leasing)],
          ]} />
        </Seksi>
      )}
      {skor && typeof skor.score === 'number' && Array.isArray(skor.deductions) && <Seksi judul="Pemeriksaan foto"><SurveyScoreBreakdown score={skor} /></Seksi>}
      <Seksi judul="Tertanggung">
        <Data baris={[
          ['Nama', isi(orang.name)], ['NIK', isi(orang.nik)], ['Tanggal lahir', isi(orang.birthDate)], ['Pekerjaan', isi(orang.occupation)],
          ['Telepon', isi(orang.phone)], ['Email', isi(orang.email)],
          ['Alamat', [isi(orang.address), isi(orang.city), isi(orang.postalCode)].filter(Boolean).join(', ')],
        ]} />
      </Seksi>
      <Seksi judul="Pernyataan pemohon">
        <Data baris={pernyataan.items.map((d) => [d.text, d.accepted ? 'Ya' : 'Belum'] as [string, string])} />
        <small>{pernyataan.acceptedAt ? `Disetujui pemohon ${tanggalJam(pernyataan.acceptedAt)}` : 'Belum tercatat, karena order dibuat sebelum SPPA digital.'}</small>
      </Seksi>
    </>
  );
};

const KEPUTUSAN: Record<string, string> = { APPROVED: 'Menyetujui order.', REQUEST_INFO: 'Meminta dokumen.', DECLINED: 'Menolak order.' };
function riwayatOrder(o: InsurerOrder): KejadianBerkas[] {
  const kode = agentCodeLabel(o);
  const semua: Array<{ pada?: string | null; siapa: string; apa: string }> = [
    { pada: o.created_at, siapa: kode.kind === 'direct' ? 'Nasabah' : kode.kind === 'code' ? `Mitra ${kode.text}` : 'Mitra', apa: 'Order dikirim.' },
    { pada: o.paid_at, siapa: 'Nasabah', apa: 'Premi dibayar.' },
    { pada: o.insurer_decision ? o.insurer_decision_at : null, siapa: 'Anda', apa: [KEPUTUSAN[o.insurer_decision ?? ''] ?? '', o.insurer_decision_notes].filter(Boolean).join(' ') },
    { pada: o.issued_at, siapa: 'Anda', apa: `Polis ${o.policy_number ?? ''} terbit.`.replace('  ', ' ') },
  ];
  return semua.filter((x) => x.pada).sort((x, y) => Date.parse(y.pada!) - Date.parse(x.pada!)).map((x, i) => ({ id: String(i), siapa: x.siapa, apa: x.apa, kapan: tanggalJam(x.pada) }));
}

/* ── Pengajuan korporat ─────────────────────────────────────────────────── */

const LABEL_ISIAN: Record<string, string> = {
  coverage_start: 'Tanggal efektif', policy_term: 'Masa pertanggungan', vehicle_condition: 'Kondisi kendaraan', num_vehicles: 'Jumlah kendaraan',
  vehicle_types: 'Jenis kendaraan', fleet_value: 'Nilai armada', coverage_type: 'Jenis pertanggungan', locations: 'Lokasi operasional',
  bond_type: 'Jenis jaminan', project_name: 'Nama proyek', project_owner: 'Pemilik proyek', contract_value: 'Nilai kontrak', bond_amount: 'Nilai jaminan',
  bond_period: 'Periode jaminan (hari)', num_employees: 'Jumlah karyawan', age_min: 'Usia termuda', age_max: 'Usia tertua', dependants: 'Tanggungan',
  benefit_plan: 'Paket manfaat', claim_limit: 'Limit klaim per orang', industry: 'Bidang usaha', npwp: 'NPWP',
};
const URUTAN = ['coverage_start', 'policy_term', 'vehicle_condition', 'num_vehicles'];
const UANG = new Set(['fleet_value', 'contract_value', 'bond_amount', 'claim_limit']);

function isianPengajuan(data: Record<string, unknown> | null | undefined): Array<[string, string]> {
  const posisi = (k: string) => { const i = URUTAN.indexOf(k); return i < 0 ? 99 : i; };
  return Object.entries(data ?? {})
    .filter(([k, v]) => !k.startsWith('_') && !/_ids?$/.test(k) && k !== 'documents' && ['string', 'number', 'boolean'].includes(typeof v) && String(v).trim() !== '')
    .sort(([a], [b]) => posisi(a) - posisi(b))
    .map(([k, v]) => [
      LABEL_ISIAN[k] ?? k.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase()),
      UANG.has(k) && Number.isFinite(Number(v)) ? rupiah(Number(v)) : k === 'coverage_start' && /^\d{4}-\d{2}-\d{2}$/.test(String(v)) ? tanggal(String(v)) : typeof v === 'boolean' ? (v ? 'Ya' : 'Tidak') : String(v),
    ]);
}

function riwayatTugas(a: InsurerB2BSubmissionAssignment): KejadianBerkas[] {
  const s = a.submission;
  const semua: Array<{ pada?: string | null; siapa: string; apa: string }> = [
    { pada: a.created_at, siapa: 'SurePath', apa: 'Menugaskan pengajuan ini ke Anda.' },
    ...(s.documents ?? []).map((d) => ({ pada: d.uploaded_at, siapa: s.company_name, apa: `Mengirim ${d.file_name}.` })),
    { pada: a.status === 'REQUEST_INFO' || a.status === 'DECLINED' ? a.updated_at : null, siapa: 'Anda', apa: `${a.status === 'DECLINED' ? 'Menolak pengajuan.' : 'Meminta dokumen.'} ${a.decision_notes ?? ''}`.trim() },
    { pada: a.quoted_at, siapa: 'Anda', apa: 'Mengirim penawaran.' },
  ];
  return semua.filter((x) => x.pada).sort((x, y) => Date.parse(y.pada!) - Date.parse(x.pada!)).map((x, i) => ({ id: String(i), siapa: x.siapa, apa: x.apa, kapan: tanggalJam(x.pada) }));
}

/* ── Klaim ──────────────────────────────────────────────────────────────── */

const FotoKlaim: React.FC<{ c: InsurerClaim; token: string }> = ({ c, token }) => {
  const [foto, setFoto] = useState<Array<{ index: number; signed_url: string | null }> | null>(null);
  const [gagal, setGagal] = useState(false);
  const [buka, setBuka] = useState<{ url: string; nama: string } | null>(null);
  const muat = useCallback(() => {
    if (!c.photo_count) { setFoto([]); return; }
    setGagal(false); setFoto(null);
    getInsurerClaimPhotos(token, c.id).then(setFoto).catch(() => setGagal(true));
  }, [token, c.id, c.photo_count]);
  useEffect(() => { muat(); }, [muat]);
  if (gagal) return <><Galat>Foto klaim belum bisa dimuat.</Galat><div className="mj-aksi" style={{ marginTop: 10 }}><Tombol kecil onClick={muat}>Coba lagi</Tombol></div></>;
  if (!foto) return <Memuat label="Memuat foto" />;
  const ada = foto.map((f) => ({ ...f, url: safeExternalUrl(f.signed_url) })).filter((f) => f.url);
  if (!ada.length) return <p className="mj-sepi">Nasabah belum mengirim foto.</p>;
  return (
    <>
      <div className="mj-foto">
        {ada.map((f) => <button key={f.index} type="button" onClick={() => setBuka({ url: f.url!, nama: `Foto ${f.index + 1}` })} aria-label={`Lihat foto ${f.index + 1}`}><img src={f.url!} alt="" loading="lazy" /><span>Foto {f.index + 1}</span></button>)}
      </div>
      <FotoPenuh foto={buka} onTutup={() => setBuka(null)} labelTutup="Tutup foto" />
    </>
  );
};

const DataKlaim: React.FC<{ b: Berkas<InsurerClaim> }> = ({ b }) => {
  const { uang } = useMeja();
  const c = b.sumber;
  const kode = agentCodeLabel(c);
  return (
    <>
      {c.chronology && <Seksi judul="Kronologi"><p style={{ whiteSpace: 'pre-line' }}>{c.chronology}</p></Seksi>}
      <Seksi judul="Kejadian">
        <Data baris={[
          ['Tanggal kejadian', tanggal(c.incident_date)], ['Lokasi', c.location], ['Perkiraan kerugian', uang(c.amount_estimated)],
          c.amount_approved ? ['Disetujui', uang(c.amount_approved)] : null,
        ]} />
      </Seksi>
      <Seksi judul="Polis">
        <Data baris={[
          ['Tertanggung', c.client_name], ['Nomor polis', c.policy?.policy_number], ['Nomor order', c.policy?.order_number], ['Produk', c.policy?.product_name],
          c.policy?.sum_insured ? ['Nilai pertanggungan', uang(c.policy.sum_insured)] : null, [kode.kind === 'direct' ? 'Sumber' : 'Kode mitra', kode.text],
        ]} />
      </Seksi>
    </>
  );
};

/* ── Pemilih tab ────────────────────────────────────────────────────────── */

const DataBatch: React.FC<{ b: Berkas<InsurerBulkBatch> }> = ({ b }) => {
  const { uang } = useMeja();
  const x = b.sumber;
  const lama = Object.entries(x.period_summary?.terms ?? {}).map(([bulan, n]) => `${n} unit ${Number(bulan) % 12 === 0 ? `${Number(bulan) / 12} tahun` : `${bulan} bulan`}`).join(', ');
  return (
    <>
      <Data baris={[
        ['Perusahaan', x.company_name], ['Jumlah unit', String(x.item_count)], ['Total', uang(x.total_amount)],
        x.period_summary?.start_min ? ['Mulai berlaku', tanggal(x.period_summary.start_min)] : null, x.period_summary?.end_max ? ['Berakhir paling akhir', tanggal(x.period_summary.end_max)] : null,
        lama ? ['Masa pertanggungan', lama] : null, x.master_policy_number ? ['Nomor polis induk', x.master_policy_number] : null, ['Diajukan', tanggal(x.created_at)],
      ]} />
      <p className="mj-sepi">Daftar unitnya belum tampil di portal ini. Minta ke tim SurePath bila Anda membutuhkannya.</p>
      <PihakTerlibat berkas={b} pihak={['b2b', 'sp', 'ins']} />
    </>
  );
};

export function tabAsuransi(b: Berkas, ctx: { token: string; asuransi: string }): TabBerkas[] {
  if (b.jenis === 'order') {
    const x = b as Berkas<InsurerOrder>;
    return [
      { id: 'data', label: 'Data', isi: <DataOrder b={x} /> },
      { id: 'dokumen', label: 'Dokumen', isi: <DokumenOrder key={b.id} o={x.sumber} token={ctx.token} asuransi={ctx.asuransi} /> },
      { id: 'riwayat', label: 'Riwayat', isi: <Riwayat kejadian={riwayatOrder(x.sumber)} kosong="Belum ada kejadian." /> },
    ];
  }
  if (b.jenis === 'pengajuan') {
    const a = (b as Berkas<InsurerB2BSubmissionAssignment>).sumber;
    const s = a.submission;
    const dok = [...(s.documents ?? [])].sort((x, y) => Date.parse(y.uploaded_at) - Date.parse(x.uploaded_at));
    return [
      {
        id: 'data', label: 'Data',
        isi: (
          <>
            <Seksi judul="Data risiko"><Data baris={isianPengajuan(s.submission_data)} /></Seksi>
            <Seksi judul="Perusahaan"><Data baris={[['Nama', s.company_name], ['Kontak', s.pic_name], ['Telepon', s.pic_phone], ['Email', s.pic_email]]} /></Seksi>
            <div style={{ marginTop: 16 }}><PihakTerlibat berkas={b} pihak={['b2b', 'sp', 'ins']} /></div>
          </>
        ),
      },
      {
        id: 'dokumen', label: 'Dokumen', hitung: dok.length,
        isi: <DaftarDok kosong="Klien belum mengirim dokumen." dok={dok.map((d) => ({ id: d.id, nama: d.file_name, ket: [kapan(d.uploaded_at), ukuranFile(d.file_size)].filter(Boolean).join(' · '), url: safeExternalUrl(d.signed_url), foto: /^image\//.test(d.mime_type ?? '') }))} />,
      },
      { id: 'riwayat', label: 'Riwayat', isi: <Riwayat kejadian={riwayatTugas(a)} kosong="Belum ada kejadian." /> },
    ];
  }
  if (b.jenis === 'batch') return [{ id: 'data', label: 'Data', isi: <DataBatch b={b as Berkas<InsurerBulkBatch>} /> }];
  const c = (b as Berkas<InsurerClaim>).sumber;
  return [
    { id: 'data', label: 'Data', isi: <DataKlaim b={b as Berkas<InsurerClaim>} /> },
    { id: 'foto', label: 'Foto', hitung: c.photo_count, isi: <FotoKlaim key={b.id} c={c} token={ctx.token} /> },
    {
      id: 'riwayat', label: 'Riwayat', isi: (
        <Riwayat kosong="Belum ada kejadian." kejadian={[
          ...(c.status !== 'SUBMITTED' && c.updated_at ? [{ id: 'ubah', siapa: c.status === 'PAID' ? 'SurePath' : 'Anda', apa: `${b.status}. ${c.adjuster_notes ?? ''}`.trim(), kapan: tanggalJam(c.updated_at) }] : []),
          { id: 'lapor', siapa: 'Nasabah', apa: 'Klaim dilaporkan.', kapan: tanggalJam(c.created_at) },
        ]} />
      ),
    },
  ];
}

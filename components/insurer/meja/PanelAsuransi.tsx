// Panel aksi di berkas Portal Asuransi. Setiap keputusan melewati satu langkah
// kepastian, karena server langsung memberi tahu pihak lain dan tidak ada
// pembatalan dari portal. Penanggung hanya melihat kode mitra.
import React, { useState } from 'react';
import { FileCheck2 } from 'lucide-react';
import {
  submitInsurerB2BDecision, submitInsurerDecisionAuthed, uploadInsurerBulkMasterPolicy, uploadInsurerPolicy,
  type InsurerB2BSubmissionAssignment, type InsurerBulkBatch, type InsurerOrder,
} from '../../../services/insurerService';
import { CLAIM_REASON_TEMPLATES, decideInsurerClaim, parseRupiahInput, type InsurerClaim } from '../../../services/insurerClaims';
import { ORDER_DECISION_TEMPLATES, appendTemplate, orderSourceOf } from '../../../services/insurerOrderQueue';
import { safeExternalUrl, validatePolicyPdfFile } from '../../../services/opsInsurerSecurity';
import { coverageLabel } from '../../../services/sppaPdf';
import { bolehPutusLebihAwal, type Berkas, type PerluBerkas } from '../../../services/berkas';
import { Galat, Kertas, PanelMenunggu, Tombol, useMeja } from '../../shared/meja/Meja';
import { rupiah, tanggal, ukuranFile } from '../../shared/meja/format';

const pesan = (e: unknown, umum: string) => {
  const m = e instanceof Error ? e.message.trim() : '';
  return m && !/[_{}]|\b(error|failed|invalid|null|undefined)\b/i.test(m) ? m : umum;
};

/** Alasan siap pakai plus catatan bebas; dipakai permintaan dokumen dan penolakan. */
const Catatan: React.FC<{ label: string; pilihan: string[]; nilai: string; onUbah: (v: string) => void; contoh: string }> = ({ label, pilihan, nilai, onUbah, contoh }) => (
  <>
    {pilihan.length > 0 && (
      <div className="mj-keping" role="group" aria-label="Kalimat siap pakai">
        {pilihan.map((p) => {
          const ada = nilai.includes(p);
          return <button key={p} type="button" aria-pressed={ada} onClick={() => onUbah(ada ? nilai.replace(p, '').replace(/\s{2,}/g, ' ').trim() : appendTemplate(nilai, p))}>{p}</button>;
        })}
      </div>
    )}
    <label className="mj-isian">{label}<textarea rows={3} maxLength={1000} value={nilai} onChange={(e) => onUbah(e.target.value)} placeholder={contoh} /></label>
  </>
);

const PilihPdf: React.FC<{ file: File | null; onPilih: (f: File | null, galat: string) => void }> = ({ file, onPilih }) => {
  const [atas, setAtas] = useState(false);
  const terima = (f: File | undefined) => {
    if (!f) return;
    const cek = validatePolicyPdfFile(f);
    if ('error' in cek) onPilih(null, cek.error); else onPilih(f, '');
  };
  return (
    <label
      className="mj-jatuh" data-atas={atas || undefined}
      onDragOver={(e) => { e.preventDefault(); setAtas(true); }} onDragLeave={() => setAtas(false)}
      onDrop={(e) => { e.preventDefault(); setAtas(false); terima(e.dataTransfer.files[0]); }}
    >
      {file && <FileCheck2 size={24} aria-hidden />}
      <span>{file ? file.name : 'Pilih atau seret PDF polis ke sini'}</span>
      <small>{file ? `${ukuranFile(file.size)}, pilih lagi untuk mengganti` : 'Hanya PDF, paling besar 15 MB'}</small>
      <input type="file" accept="application/pdf" onChange={(e) => { terima(e.target.files?.[0]); e.target.value = ''; }} />
    </label>
  );
};

/** Unggah polis resmi: dipakai order individual dan polis induk armada. */
const UnggahPolis: React.FC<{ judul: string; isi: string; tombol: string; onKirim: (file: File, nomor: string) => Promise<void>; kabar: (nomor: string) => { judul: string; isi: string } }> = ({ judul, isi, tombol, onKirim, kabar }) => {
  const { selesai } = useMeja();
  const [nomor, setNomor] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [galat, setGalat] = useState('');
  const [sibuk, setSibuk] = useState(false);
  const kirim = async () => {
    if (!file || !nomor.trim()) return;
    setSibuk(true); setGalat('');
    try { await onKirim(file, nomor.trim()); selesai(kabar(nomor.trim())); }
    catch (e) { setGalat(pesan(e, 'Polis belum terkirim. Periksa koneksi Anda, lalu coba lagi.')); setSibuk(false); }
  };
  return (
    <Kertas lapis judul={judul}>
      <p>{isi}</p>
      <label className="mj-isian">Nomor polis resmi<input type="text" autoComplete="off" maxLength={80} value={nomor} onChange={(e) => setNomor(e.target.value)} placeholder="Contoh: POL-2026-001234" /></label>
      <PilihPdf file={file} onPilih={(f, g) => { setFile(f); setGalat(g); }} />
      <Galat>{galat}</Galat>
      <div className="mj-aksi"><Tombol jenis="utama" onClick={() => void kirim()} disabled={!file || !nomor.trim()} sibuk={sibuk}>{tombol}</Tombol></div>
    </Kertas>
  );
};

/** Yang menerima kabar keputusan order: mitra pengirimnya, atau nasabah langsung. */
const pengirim = (o: InsurerOrder) => (orderSourceOf(o) === 'MITRA' ? 'Mitra' : 'Nasabah');

/* ── Order individual ───────────────────────────────────────────────────── */

type CaraPutus = 'setuju' | 'info' | 'tolak';

const PutusOrder: React.FC<{ b: Berkas<InsurerOrder>; token: string }> = ({ b, token }) => {
  const { selesai, uang } = useMeja();
  const o = b.sumber;
  const [cara, setCara] = useState<CaraPutus | null>(null);
  const [catatan, setCatatan] = useState('');
  const [galat, setGalat] = useState('');
  const [sibuk, setSibuk] = useState(false);
  const mulai = (c: CaraPutus | null) => { setCara(c); setCatatan(''); setGalat(''); };
  const kirim = async () => {
    if (!cara) return;
    setSibuk(true); setGalat('');
    try {
      await submitInsurerDecisionAuthed(token, o.id, cara === 'setuju' ? 'APPROVED' : cara === 'info' ? 'REQUEST_INFO' : 'DECLINED', catatan.trim());
      selesai(cara === 'setuju'
        ? { judul: 'Order disetujui', isi: `${pengirim(o)} dan SurePath sudah menerima kabarnya. Langkah berikutnya juga di Anda: unggah e-polis di berkas ini.` }
        : cara === 'info'
          ? { judul: 'Permintaan terkirim', isi: `${pengirim(o)} dan SurePath sudah menerima permintaan Anda. Anda tetap bisa memutuskan lebih awal di berkas ini.` }
          : { judul: 'Order ditolak', isi: `${pengirim(o)} dan SurePath sudah menerima alasan Anda.` });
    } catch (e) { setGalat(pesan(e, 'Keputusan belum tersimpan. Periksa koneksi Anda, lalu coba lagi.')); }
    finally { setSibuk(false); }
  };
  if (!cara) {
    const rinci = [coverageLabel(o.coverage_type), o.sum_insured ? `nilai pertanggungan ${uang(o.sum_insured)}` : ''].filter((x) => x && x !== '-').join(', ');
    return (
      <Kertas lapis judul={`Putuskan order ${o.client_name || b.nomor}`}>
        <p>{rinci ? `${rinci}. ` : ''}Data, foto dan dokumennya ada di bawah.</p>
        {o.insurer_decision === 'REQUEST_INFO' && o.insurer_decision_notes && <blockquote><small>Permintaan Anda sebelumnya</small>{o.insurer_decision_notes}</blockquote>}
        <div className="mj-aksi">
          <Tombol jenis="utama" onClick={() => mulai('setuju')}>Setujui</Tombol>
          <Tombol onClick={() => mulai('info')}>Minta dokumen</Tombol>
          <Tombol jenis="polos" onClick={() => mulai('tolak')}>Tolak</Tombol>
        </div>
      </Kertas>
    );
  }
  const wajib = cara !== 'setuju';
  return (
    <Kertas lapis judul={cara === 'setuju' ? 'Setujui order ini?' : cara === 'info' ? 'Dokumen apa yang kurang?' : 'Tolak order ini?'}>
      <p>{cara === 'setuju' ? `Premi ${uang(o.total_premium)}. Setelah disetujui, Anda mengunggah e-polis di berkas ini.` : cara === 'info' ? `${pengirim(o)} membaca kalimat yang sama.` : `${pengirim(o)} membaca alasan yang sama, dan penolakan tidak bisa ditarik dari portal.`}</p>
      <Catatan
        label={wajib ? (cara === 'info' ? 'Permintaan Anda' : 'Alasan penolakan') : 'Catatan (boleh dikosongkan)'}
        pilihan={cara === 'info' ? ORDER_DECISION_TEMPLATES.REQUEST_INFO : cara === 'tolak' ? ORDER_DECISION_TEMPLATES.DECLINED : []}
        nilai={catatan} onUbah={setCatatan} contoh={cara === 'info' ? 'Contoh: foto STNK kurang jelas, mohon kirim ulang' : cara === 'tolak' ? 'Contoh: umur kendaraan di atas batas' : 'Catatan persetujuan'}
      />
      <Galat>{galat}</Galat>
      <div className="mj-aksi">
        <Tombol jenis={cara === 'tolak' ? 'bahaya' : 'utama'} onClick={() => void kirim()} sibuk={sibuk} disabled={wajib && catatan.trim().length < 5}>{cara === 'setuju' ? 'Ya, setujui' : cara === 'info' ? 'Kirim permintaan' : 'Ya, tolak order'}</Tombol>
        <Tombol onClick={() => mulai(null)} disabled={sibuk}>Kembali</Tombol>
      </div>
    </Kertas>
  );
};

/* ── Pengajuan korporat ─────────────────────────────────────────────────── */

const DUA_MINGGU = () => new Date(Date.now() + 14 * 86_400_000).toISOString().slice(0, 10);
const HARI_INI = () => new Date().toISOString().slice(0, 10);

const PutusPengajuan: React.FC<{ b: Berkas<InsurerB2BSubmissionAssignment>; token: string }> = ({ b, token }) => {
  const { selesai } = useMeja();
  const a = b.sumber;
  const [cara, setCara] = useState<'tawar' | 'yakin' | 'info' | 'tolak' | null>(null);
  const [premi, setPremi] = useState('');
  const [sampai, setSampai] = useState(DUA_MINGGU);
  const [syarat, setSyarat] = useState('');
  const [catatan, setCatatan] = useState('');
  const [galat, setGalat] = useState('');
  const [sibuk, setSibuk] = useState(false);
  const nilai = parseRupiahInput(premi);
  const kirim = async (keputusan: 'QUOTE' | 'REQUEST_INFO' | 'DECLINE') => {
    setSibuk(true); setGalat('');
    try {
      await submitInsurerB2BDecision(token, a.id, {
        decision: keputusan,
        premiumAmount: keputusan === 'QUOTE' ? nilai ?? undefined : undefined,
        validUntil: keputusan === 'QUOTE' ? sampai : undefined,
        terms: keputusan === 'QUOTE' ? syarat.trim() : undefined,
        coverageDetails: keputusan === 'QUOTE' ? { underwriting_notes: catatan.trim() || undefined } : undefined,
        notes: catatan.trim(),
      });
      selesai(keputusan === 'QUOTE'
        ? { judul: `Penawaran ${rupiah(nilai)} terkirim`, isi: `${a.submission.company_name} melihatnya di portal mereka dan bisa langsung memutuskan.` }
        : keputusan === 'REQUEST_INFO'
          ? { judul: 'Permintaan terkirim', isi: `${a.submission.company_name} dan SurePath sudah menerima permintaan Anda. Berkas ini kembali ke Anda setelah dokumennya masuk.` }
          : { judul: 'Pengajuan ditolak', isi: `${a.submission.company_name} dan SurePath sudah menerima alasan Anda.` });
    } catch (e) { setGalat(pesan(e, 'Belum terkirim. Periksa koneksi Anda, lalu coba lagi.')); }
    finally { setSibuk(false); }
  };
  const mulai = (c: typeof cara) => { setCara(c); setGalat(''); if (c !== 'yakin' && c !== 'tawar') setCatatan(''); };

  if (!cara) {
    return (
      <Kertas lapis judul={b.baru ? 'Klien sudah mengirim dokumen' : `Buat penawaran untuk ${a.submission.company_name}`}>
        <p>{b.baru ? `${b.baru}. Periksa di tab Dokumen, lalu putuskan.` : 'Data risiko dan dokumennya ada di bawah. Harga dan syarat sepenuhnya dari Anda.'}</p>
        <div className="mj-aksi">
          <Tombol jenis="utama" onClick={() => mulai('tawar')}>Buat penawaran</Tombol>
          <Tombol onClick={() => mulai('info')}>Minta dokumen</Tombol>
          <Tombol jenis="polos" onClick={() => mulai('tolak')}>Tolak</Tombol>
        </div>
      </Kertas>
    );
  }
  if (cara === 'tawar') {
    const tglSalah = !sampai || sampai <= HARI_INI();
    return (
      <Kertas lapis judul="Buat penawaran">
        <div className="mj-dua">
          <label className="mj-isian">Premi setahun (Rp)
            <input inputMode="numeric" autoComplete="off" value={premi} placeholder="Contoh: 125.000.000" onChange={(e) => { const n = parseRupiahInput(e.target.value); setPremi(n ? n.toLocaleString('id-ID') : ''); }} />
            <small>{nilai && b.unit ? `${rupiah(nilai / b.unit)} per unit` : 'Angka penuh, tanpa titik juga boleh'}</small>
          </label>
          <label className="mj-isian">Berlaku sampai
            <input type="date" min={HARI_INI()} value={sampai} onChange={(e) => setSampai(e.target.value)} />
            <small>{tglSalah ? 'Pilih tanggal setelah hari ini' : tanggal(sampai)}</small>
          </label>
        </div>
        <label className="mj-isian">Jaminan dan catatan<textarea rows={2} maxLength={1000} value={catatan} onChange={(e) => setCatatan(e.target.value)} placeholder="Contoh: komprehensif, risiko sendiri Rp 300.000 per kejadian" /></label>
        <label className="mj-isian">Syarat dan pengecualian<textarea rows={2} maxLength={2000} value={syarat} onChange={(e) => setSyarat(e.target.value)} placeholder="Contoh: tidak termasuk kendaraan di atas 10 tahun" /></label>
        <div className="mj-aksi">
          <Tombol jenis="utama" onClick={() => mulai('yakin')} disabled={!nilai || tglSalah}>Periksa lalu kirim</Tombol>
          <Tombol onClick={() => mulai(null)}>Kembali</Tombol>
        </div>
      </Kertas>
    );
  }
  if (cara === 'yakin') {
    return (
      <Kertas lapis judul={`Kirim penawaran ${rupiah(nilai)}?`}>
        <dl className="mj-tiga">
          <div><dt>Klien</dt><dd>{a.submission.company_name}</dd></div>
          {!!b.unit && <div><dt>Per unit</dt><dd>{rupiah((nilai ?? 0) / b.unit)}</dd></div>}
          <div><dt>Berlaku sampai</dt><dd>{tanggal(sampai)}</dd></div>
        </dl>
        {catatan.trim() && <p>{catatan.trim()}</p>}
        {syarat.trim() && <p>{syarat.trim()}</p>}
        <p>Klien langsung melihatnya, dan penawaran yang sudah terkirim tidak bisa diubah dari portal.</p>
        <Galat>{galat}</Galat>
        <div className="mj-aksi">
          <Tombol jenis="utama" onClick={() => void kirim('QUOTE')} sibuk={sibuk}>Kirim penawaran</Tombol>
          <Tombol onClick={() => mulai('tawar')} disabled={sibuk}>Ubah dulu</Tombol>
        </div>
      </Kertas>
    );
  }
  const info = cara === 'info';
  const pilihan = info
    ? (b.unit ? ['Mohon kirim daftar kendaraan lengkap dengan pelat dan tahun.', 'Mohon kirim salinan STNK semua unit.', 'Mohon kirim riwayat klaim 3 tahun terakhir.'] : ['Mohon kirim riwayat klaim 3 tahun terakhir.', 'Mohon lengkapi dokumen pendukung pengajuan.'])
    : ['Risiko di luar ketentuan akseptasi kami.', 'Data yang dikirim tidak sesuai.'];
  return (
    <Kertas lapis judul={info ? 'Dokumen apa yang kurang?' : 'Tolak pengajuan ini?'}>
      <p>{info ? 'Klien membaca kalimat yang sama dan bisa menjawab langsung di berkasnya.' : 'SurePath dan klien membaca alasan yang sama. Penolakan tidak bisa ditarik dari portal.'}</p>
      <Catatan label={info ? 'Permintaan Anda' : 'Alasan penolakan'} pilihan={pilihan} nilai={catatan} onUbah={setCatatan} contoh={info ? 'Contoh: STNK 5 unit belum terbaca' : 'Contoh: jenis usaha di luar ketentuan kami'} />
      <Galat>{galat}</Galat>
      <div className="mj-aksi">
        <Tombol jenis={info ? 'utama' : 'bahaya'} onClick={() => void kirim(info ? 'REQUEST_INFO' : 'DECLINE')} sibuk={sibuk} disabled={catatan.trim().length < 5}>{info ? 'Kirim permintaan' : 'Ya, tolak pengajuan'}</Tombol>
        <Tombol onClick={() => mulai(null)} disabled={sibuk}>Kembali</Tombol>
      </div>
    </Kertas>
  );
};

/* ── Klaim ──────────────────────────────────────────────────────────────── */

const PutusKlaim: React.FC<{ b: Berkas<InsurerClaim>; token: string }> = ({ b, token }) => {
  const { selesai, muatUlang, uang } = useMeja();
  const c = b.sumber;
  const pelapor = c.fleet ? 'klien' : 'nasabah';
  const Pelapor = c.fleet ? 'Klien' : 'Nasabah';
  const [cara, setCara] = useState<CaraPutus | null>(null);
  const [jumlah, setJumlah] = useState('');
  const [catatan, setCatatan] = useState('');
  const [galat, setGalat] = useState('');
  const [sibuk, setSibuk] = useState<'mulai' | 'kirim' | null>(null);
  const nilai = parseRupiahInput(jumlah);
  const batas = c.policy?.sum_insured ?? null;
  const lebih = cara === 'setuju' && nilai !== null && batas !== null && nilai > batas;
  const mulai = (x: CaraPutus | null) => { setCara(x); setCatatan(''); setGalat(''); setJumlah(x === 'setuju' && c.amount_estimated ? Math.round(c.amount_estimated).toLocaleString('id-ID') : ''); };
  const tinjau = async () => {
    setSibuk('mulai'); setGalat('');
    try { await decideInsurerClaim(token, c.id, 'REVIEW', { notes: '' }); muatUlang(); }
    catch (e) { setGalat(pesan(e, 'Klaim belum bisa ditandai. Coba lagi.')); }
    finally { setSibuk(null); }
  };
  const kirim = async () => {
    if (!cara) return;
    setSibuk('kirim'); setGalat('');
    try {
      await decideInsurerClaim(token, c.id, cara === 'setuju' ? 'APPROVE' : cara === 'info' ? 'REVIEW' : 'REJECT', { notes: catatan.trim(), amount_approved: cara === 'setuju' ? nilai : null });
      selesai(cara === 'setuju'
        ? { judul: `Klaim ${rupiah(nilai)} disetujui`, isi: `${Pelapor} dan SurePath sudah menerima kabarnya. SurePath mengurus pembayarannya.` }
        : cara === 'info' ? { judul: 'Permintaan dokumen terkirim', isi: `${Pelapor} sudah menerima permintaan Anda.` }
          : { judul: 'Klaim ditolak', isi: `${Pelapor} sudah menerima alasan Anda.` });
    } catch (e) { setGalat(pesan(e, 'Keputusan belum tersimpan. Coba lagi.')); }
    finally { setSibuk(null); }
  };
  if (!cara) {
    return (
      <Kertas lapis judul={c.amount_estimated ? `Klaim ${uang(c.amount_estimated)}` : 'Putuskan klaim ini'}>
        <p>{c.chronology ? 'Baca kronologi dan foto di bawah, lalu putuskan.' : 'Foto dan data polisnya ada di bawah.'}</p>
        {(c.adjuster_notes ?? '').trim() && <blockquote><small>Permintaan Anda sebelumnya</small>{c.adjuster_notes}</blockquote>}
        <Galat>{galat}</Galat>
        <div className="mj-aksi">
          <Tombol jenis="utama" onClick={() => mulai('setuju')}>Setujui klaim</Tombol>
          <Tombol onClick={() => mulai('info')}>Minta dokumen</Tombol>
          {c.status === 'SUBMITTED' && <Tombol onClick={() => void tinjau()} sibuk={sibuk === 'mulai'}>Tandai sedang diperiksa</Tombol>}
          <Tombol jenis="polos" onClick={() => mulai('tolak')}>Tolak</Tombol>
        </div>
      </Kertas>
    );
  }
  return (
    <Kertas lapis judul={cara === 'setuju' ? 'Berapa yang disetujui?' : cara === 'info' ? 'Dokumen apa yang kurang?' : 'Tolak klaim ini?'}>
      {cara === 'setuju' ? (
        <>
          <label className="mj-isian">Nilai yang disetujui (Rp)
            <input inputMode="numeric" autoComplete="off" value={jumlah} onChange={(e) => { const n = parseRupiahInput(e.target.value); setJumlah(n ? n.toLocaleString('id-ID') : ''); }} />
            <small>{lebih ? `Lebih besar dari nilai pertanggungan ${uang(batas)}. Pastikan angkanya benar.` : `${Pelapor} dan SurePath langsung menerima angka ini.`}</small>
          </label>
          <Catatan label="Catatan (boleh dikosongkan)" pilihan={[]} nilai={catatan} onUbah={setCatatan} contoh={`Catatan untuk ${pelapor}`} />
        </>
      ) : (
        <>
          <p>{cara === 'info' ? `${Pelapor} membaca kalimat yang sama.` : `${Pelapor} membaca alasan yang sama, dan penolakan tidak bisa ditarik dari portal.`}</p>
          <Catatan label={cara === 'info' ? 'Permintaan Anda' : 'Alasan penolakan'} pilihan={cara === 'info' ? CLAIM_REASON_TEMPLATES.REVIEW : CLAIM_REASON_TEMPLATES.REJECT} nilai={catatan} onUbah={setCatatan} contoh={cara === 'info' ? 'Contoh: foto plat nomor belum terlihat' : 'Paling sedikit 10 huruf'} />
        </>
      )}
      <Galat>{galat}</Galat>
      <div className="mj-aksi">
        <Tombol
          jenis={cara === 'tolak' ? 'bahaya' : 'utama'} onClick={() => void kirim()} sibuk={sibuk === 'kirim'}
          disabled={cara === 'setuju' ? !nilai : cara === 'tolak' ? catatan.trim().length < 10 : catatan.trim().length < 5}
        >{cara === 'setuju' ? (nilai ? `Setujui ${rupiah(nilai)}` : 'Setujui') : cara === 'info' ? 'Kirim permintaan' : 'Ya, tolak klaim'}</Tombol>
        <Tombol onClick={() => mulai(null)} disabled={sibuk !== null}>Kembali</Tombol>
      </div>
    </Kertas>
  );
};

/* ── Pemilih panel ──────────────────────────────────────────────────────── */

const Isi: React.FC<{ b: Berkas; token: string; perlu: PerluBerkas | null }> = ({ b, token, perlu }) => {
  const { uang } = useMeja();
  if (perlu === 'putus') return <PutusOrder b={b as Berkas<InsurerOrder>} token={token} />;
  if (perlu === 'tawar') return <PutusPengajuan b={b as Berkas<InsurerB2BSubmissionAssignment>} token={token} />;
  if (perlu === 'klaim') return <PutusKlaim b={b as Berkas<InsurerClaim>} token={token} />;
  if (perlu === 'polis') {
    const o = b.sumber as InsurerOrder;
    return (
      <UnggahPolis
        judul="Unggah e-polis" tombol="Terbitkan polis"
        isi={`Cocokkan data ${o.client_name} di bawah sebelum mengunggah. Setelah terbit, polisnya tidak bisa diganti dari portal.`}
        onKirim={(file, nomor) => uploadInsurerPolicy(token, o.id, file, nomor)}
        kabar={(nomor) => ({ judul: `Polis ${nomor} terbit`, isi: `Polis tersimpan di order ini dan bisa dibuka ${pengirim(o).toLowerCase()} serta SurePath.` })}
      />
    );
  }
  if (perlu === 'polis-induk') {
    const x = b.sumber as InsurerBulkBatch;
    return (
      <UnggahPolis
        judul="Pembayaran sudah masuk, unggah polis induk" tombol="Terbitkan polis induk"
        isi={`${uang(x.total_amount)} dari ${x.company_name} untuk ${x.item_count} unit. Setelah terbit, polis langsung tampil di klien.`}
        onKirim={(file, nomor) => uploadInsurerBulkMasterPolicy(token, x.id, file, nomor)}
        kabar={(nomor) => ({ judul: `Polis induk ${nomor} terbit`, isi: `${x.company_name} bisa membukanya di portal mereka.` })}
      />
    );
  }
  return null;
};

export const PanelAsuransi: React.FC<{ b: Berkas; token: string }> = ({ b, token }) => {
  const { uang } = useMeja();
  const [lebihAwal, setLebihAwal] = useState(false);
  if (b.perlu) return <Isi b={b} token={token} perlu={b.perlu} />;
  const awal = bolehPutusLebihAwal(b);
  if (lebihAwal && awal) return <Isi b={b} token={token} perlu={awal} />;

  if (b.batal) {
    if (b.jenis === 'pengajuan' && (b.sumber as InsurerB2BSubmissionAssignment).status === 'QUOTED') {
      const s = (b.sumber as InsurerB2BSubmissionAssignment).submission;
      return <Kertas judul="Penawaran Anda tidak dipilih"><p>{s.status === 'ACCEPTED' ? `${s.company_name} memilih penawaran lain.` : `${s.company_name} tidak melanjutkan penawaran ini.`}</p></Kertas>;
    }
    const alasan = b.jenis === 'order' ? (b.sumber as InsurerOrder).insurer_decision_notes : b.jenis === 'klaim' ? (b.sumber as InsurerClaim).adjuster_notes : b.jenis === 'pengajuan' ? (b.sumber as InsurerB2BSubmissionAssignment).decision_notes : null;
    return <Kertas judul={b.status}>{alasan ? <blockquote>{alasan}</blockquote> : <p>Tidak ada yang perlu Anda kerjakan di berkas ini.</p>}</Kertas>;
  }
  if (!b.giliran) {
    if (b.jenis === 'batch') {
      const x = b.sumber as InsurerBulkBatch;
      const url = safeExternalUrl(x.master_policy_signed_url);
      return (
        <Kertas judul={`Polis induk terbit: ${x.master_policy_number ?? '-'}`}>
          <p>{x.company_name}, {x.item_count} unit.</p>
          {url && <div className="mj-aksi"><a className="mj-b" href={url} target="_blank" rel="noopener noreferrer">Buka polis induk</a></div>}
        </Kertas>
      );
    }
    if (b.jenis === 'order') {
      const o = b.sumber as InsurerOrder;
      return <Kertas judul={`Polis terbit: ${o.policy_number ?? 'nomor belum diisi'}`}><p>{o.issued_at ? `Terbit ${tanggal(o.issued_at)}. ` : ''}Salinannya ada di tab Dokumen.</p></Kertas>;
    }
    if (b.jenis === 'klaim') return <Kertas judul="Klaim sudah dibayar"><p>{uang((b.sumber as InsurerClaim).amount_approved)} sudah dibayarkan ke {(b.sumber as InsurerClaim).fleet ? 'klien' : 'nasabah'}.</p></Kertas>;
    const q = (b.sumber as InsurerB2BSubmissionAssignment).quote;
    if (q?.status === 'ACCEPTED') return <Kertas judul="Penawaran Anda diterima"><p>{b.ket} menerima penawaran {uang(q.premium_amount)}. Kabar lanjutannya datang dari SurePath.</p></Kertas>;
    return <Kertas judul={b.status}><p>Klien sudah memutuskan. Kabar lanjutannya datang dari SurePath.</p></Kertas>;
  }

  const catatan = b.jenis === 'order' ? (b.sumber as InsurerOrder).insurer_decision_notes : b.jenis === 'klaim' ? (b.sumber as InsurerClaim).adjuster_notes : b.jenis === 'pengajuan' && (b.sumber as InsurerB2BSubmissionAssignment).status === 'REQUEST_INFO' ? (b.sumber as InsurerB2BSubmissionAssignment).decision_notes : null;
  const isi = b.jenis === 'klaim' && b.giliran === 'sp' ? `Klaim sudah Anda setujui. SurePath mengurus pembayaran ke ${(b.sumber as InsurerClaim).fleet ? 'klien' : 'nasabah'}.`
    : b.jenis === 'pengajuan' && b.giliran === 'b2b' && !awal ? 'Penawaran Anda sudah ada di klien dan menunggu keputusannya.'
      : 'Permintaan dokumen Anda sudah terkirim.';
  return (
    <PanelMenunggu b={b} isi={isi}>
      {catatan && <blockquote><small>Permintaan Anda</small>{catatan}</blockquote>}
      {awal && <div className="mj-aksi"><Tombol onClick={() => setLebihAwal(true)}>Putuskan sekarang</Tombol></div>}
    </PanelMenunggu>
  );
};

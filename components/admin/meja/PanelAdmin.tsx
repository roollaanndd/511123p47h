// Panel aksi di berkas Admin SurePath (v2.94.0). Setiap keputusan melewati satu
// langkah kepastian, karena server langsung memberi tahu mitra, nasabah, atau
// klien. Uang keluar selalu menyebut nominal dan tujuannya sebelum disetujui.
import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { Check } from 'lucide-react';
import {
  cairkanPenarikan, daftarAsuransi, kontakAsuransi, putuskanEndorsemen, putuskanKlaim, putuskanMitra, putuskanOrder, putuskanTier,
  setujuiPenarikan, terbitkanOrder, teruskanPengajuan, tolakPenarikan, tugaskanBatch, type KontakAsuransi,
} from '../../../services/adminBerkas';
import {
  ALASAN_TOLAK_ORDER, JENIS_ENDORSEMEN, PERAN_OPERATOR, bolehSetujuiPenarikan, isiPerbaikan, orderMitra, perluPerbaikan, riwayatPerbaikan, tahapPenarikan, terjadwal, tingkatPenyetuju,
  type EndorsemenAdmin, type KlaimAdmin, type MitraBaru, type OrderAdmin, type PenarikanAdmin, type PengajuanAdmin,
} from '../../../services/berkasAdmin';
import { overrideNote, photoApprovalGuard } from '../../../services/approvalGuards';
import { coverageLabel } from '../../../services/sppaPdf';
import { CLAIM_REASON_TEMPLATES } from '../../../services/insurerClaims';
import { safeWhatsAppLink } from '../../../services/opsInsurerSecurity';
import type { SpInsurer, SpTierChangeRequest } from '../../../services/dbTypes';
import type { SpB2BBatch } from '../../../services/b2bBulk';
import type { Berkas } from '../../../services/berkas';
import { Data, Galat, Kertas, PanelMenunggu, Tombol, useMeja } from '../../shared/meja/Meja';
import { Catatan, PilihPdf, pesan } from '../../shared/meja/Isian';
import { rupiah, tanggal, tanggalJam } from '../../shared/meja/format';
import { MAX_REVISIONS, isResubmitted, reasonOf, reasonOk } from '../../../supabase/functions/_shared/orderRevision';

/** Peran yang sedang masuk dan pintu ke menu lain, dipakai semua panel Admin. */
export interface KonteksAdmin { peran: string; bukaMenu: (id: string) => void; bolehMenu: (id: string) => boolean }
const Ctx = createContext<KonteksAdmin>({ peran: '', bukaMenu: () => { /* di luar Admin */ }, bolehMenu: () => false });
export const PenyediaAdmin = Ctx.Provider;
export const useAdmin = () => useContext(Ctx);
/** Operator memakai Admin dengan menu terbatas: tanpa uang, polis, dan keputusan klaim. */
export const useOperator = () => useContext(Ctx).peran === PERAN_OPERATOR;

const PERAN_KEUANGAN = new Set(['MASTER_ADMIN', 'ADMIN', 'FINANCE', 'FINANCE_MANAGER', 'FINANCE_DIRECTOR']);
const TINGKAT: Record<number, string> = { 1: 'staf keuangan', 2: 'manajer keuangan', 3: 'direktur keuangan' };
export const namaTier = (kode: string | null | undefined) => (kode ? kode.charAt(0) + kode.slice(1).toLowerCase() : 'Belum ada');

/** Satu keputusan: kirim ke server, lalu kabar atau kalimat galat yang bisa ditindaklanjuti. */
function useKirim() {
  const { selesai } = useMeja();
  const [sibuk, setSibuk] = useState(false);
  const [galat, setGalat] = useState('');
  const hidup = useRef(true);
  useEffect(() => { hidup.current = true; return () => { hidup.current = false; }; }, []);
  const jalankan = async (aksi: () => Promise<{ judul: string; isi: string } | null>, umum: string) => {
    setSibuk(true); setGalat('');
    try {
      const kabar = await aksi();
      if (kabar) selesai(kabar);
    } catch (e) { if (hidup.current) setGalat(pesan(e, umum)); }
    finally { if (hidup.current) setSibuk(false); }
  };
  return { sibuk, galat, setGalat, jalankan };
}

/* ── Order polis ─────────────────────────────────────────────────────────── */

const penerima = (o: OrderAdmin) => (orderMitra(o) ? 'Mitra dan nasabah' : 'Nasabah');
/** Penolakan hanya dikirim ke yang mengajukan: nasabah mitra baru dikabari saat disetujui. */
const pengirim = (o: OrderAdmin) => (orderMitra(o) ? 'Mitra' : 'Nasabah');

/** Yang diperbaiki terakhir, dibaca sebelum memutuskan lagi. Riwayat lengkapnya di tab Riwayat. */
const PerbaikanTerakhir: React.FC<{ o: OrderAdmin }> = ({ o }) => {
  const semua = riwayatPerbaikan(o);
  const c = semua[0];
  if (!c) return null;
  return (
    <>
      <p>Pending, sudah diperbaiki {pengirim(o).toLowerCase()} {tanggalJam(c.pada)}.{semua.length > 1 ? ` Ini perbaikan ke-${c.no}, yang sebelumnya ada di tab Riwayat.` : ''}</p>
      <blockquote><small>{c.pemutus} {c.ditolak ? 'menolak karena' : 'meminta'}</small>{[c.diminta, c.alasan].filter(Boolean).join('\n') || 'Alasannya tidak tercatat.'}</blockquote>
      <blockquote><small>Yang diperbaiki</small>{isiPerbaikan(c)}</blockquote>
      {c.catatan && <blockquote><small>Catatan {pengirim(o).toLowerCase()}</small>{c.catatan}</blockquote>}
    </>
  );
};

const TinjauOrder: React.FC<{ b: Berkas<OrderAdmin> }> = ({ b }) => {
  const { uang, muatUlang } = useMeja();
  const { sibuk, galat, setGalat, jalankan } = useKirim();
  const o = b.sumber;
  const operator = useOperator();
  const [cara, setCara] = useState<'setuju' | 'tolak' | null>(null);
  const [catatan, setCatatan] = useState('');
  const [periksaFoto, setPeriksaFoto] = useState(false);
  const foto = photoApprovalGuard(o);
  const mulai = (c: 'setuju' | 'tolak' | null) => { setCara(c); setCatatan(''); setPeriksaFoto(false); setGalat(''); };
  const kirim = () => jalankan(async () => {
    if (cara === 'setuju') {
      await putuskanOrder(o.id, 'APPROVED', (foto.blocked ? overrideNote(catatan) : catatan.trim()) || undefined);
      return { judul: 'Order disetujui', isi: `${penerima(o)} sudah menerima kabarnya. ${operator ? 'Berikutnya Admin yang menerbitkan polisnya.' : 'Langkah berikutnya juga di berkas ini: unggah polisnya.'}` };
    }
    await putuskanOrder(o.id, 'REJECTED', catatan.trim());
    return { judul: 'Order ditolak', isi: `${pengirim(o)} sudah menerima alasan Anda.${orderMitra(o) ? ' Setelah diperbaiki, order ini kembali ke sini sebagai Pending.' : ''}` };
  }, 'Keputusan belum tersimpan. Periksa koneksi Anda, lalu coba lagi.');

  if (!cara) {
    const rinci = [coverageLabel(o.coverage_type), o.sum_insured ? `nilai pertanggungan ${uang(o.sum_insured)}` : '', o.insurer_name].filter((x) => x && x !== '-').join(', ');
    return (
      <Kertas lapis judul={`${isResubmitted(o) ? 'Putuskan lagi' : 'Putuskan'} order ${o.client_name || b.nomor}`}>
        {isResubmitted(o) && <PerbaikanTerakhir o={o} />}
        <p>{rinci ? `${rinci}. ` : ''}Data, dokumen dan pemeriksaan fotonya ada di bawah.</p>
        {foto.blocked && <Galat>Foto surveinya ditolak saat diperiksa{foto.score !== null ? ` (nilai ${foto.score})` : ''}. Lihat tab Pemeriksaan sebelum memutuskan.</Galat>}
        <Galat>{galat}</Galat>
        <div className="mj-aksi">
          <Tombol jenis="utama" onClick={() => mulai('setuju')}>Setujui</Tombol>
          {o.status === 'SUBMITTED' && (
            <Tombol sibuk={sibuk} onClick={() => void jalankan(async () => { await putuskanOrder(o.id, 'UNDER_REVIEW'); muatUlang(); return null; }, 'Order belum bisa ditandai. Coba lagi.')}>Tandai sedang ditinjau</Tombol>
          )}
          <Tombol jenis="polos" onClick={() => mulai('tolak')}>Tolak</Tombol>
        </div>
      </Kertas>
    );
  }
  const setuju = cara === 'setuju';
  const kurang = setuju ? foto.blocked && !(periksaFoto && catatan.trim().length >= 10) : !reasonOk(catatan);
  return (
    <Kertas lapis judul={setuju ? 'Setujui order ini?' : 'Tolak order ini?'}>
      <p>{setuju ? `Premi ${uang(o.total_premium)}. ${penerima(o)} langsung menerima kabarnya.` : orderMitra(o) ? 'Mitra membaca kalimat yang sama, lalu bisa memperbaiki order ini dan mengirimnya lagi.' : 'Nasabah membaca kalimat yang sama.'}</p>
      <Catatan
        label={!setuju ? 'Alasan penolakan' : foto.blocked ? 'Alasan tetap disetujui' : 'Catatan (boleh dikosongkan)'} pilihan={setuju ? [] : ALASAN_TOLAK_ORDER}
        nilai={catatan} onUbah={setCatatan} contoh={!setuju ? 'Paling sedikit 5 huruf, misalnya: foto nomor rangka buram' : foto.blocked ? 'Paling sedikit 10 huruf, misalnya: foto ulang sudah diterima lewat email' : 'Catatan persetujuan'}
      />
      {setuju && foto.blocked && (
        <label className="mj-centang"><input type="checkbox" checked={periksaFoto} onChange={(e) => setPeriksaFoto(e.target.checked)} /><span>Saya sudah memeriksa fotonya sendiri dan tetap menyetujui order ini.</span></label>
      )}
      <Galat>{galat}</Galat>
      <div className="mj-aksi">
        <Tombol jenis={setuju ? 'utama' : 'bahaya'} onClick={() => void kirim()} sibuk={sibuk} disabled={kurang}>{setuju ? 'Ya, setujui' : 'Ya, tolak order'}</Tombol>
        <Tombol onClick={() => mulai(null)} disabled={sibuk}>Kembali</Tombol>
      </div>
    </Kertas>
  );
};

const TerbitkanPolis: React.FC<{ b: Berkas<OrderAdmin> }> = ({ b }) => {
  const { uang } = useMeja();
  const { sibuk, galat, setGalat, jalankan } = useKirim();
  const o = b.sumber;
  const [file, setFile] = useState<File | null>(null);
  const [nomor, setNomor] = useState(o.policy_number ?? '');
  const komisi = Math.max(0, Math.round(Number(o.commission_amount ?? 0)));
  const koin = Math.max(0, Math.floor(Number(o.coin_reward ?? 0)));
  const kirim = () => jalankan(async () => {
    const h = await terbitkanOrder(o, file!, { nomorPolis: nomor });
    return { judul: `Polis ${h.nomor} terbit`, isi: [`${penerima(o)} sudah menerima kabarnya.`, h.kirim.pesan, ...h.periksa].join(' ') };
  }, 'Polis belum terbit. Periksa koneksi Anda, lalu coba lagi.');
  return (
    <Kertas lapis judul="Unggah polis untuk diterbitkan">
      <p>Cocokkan data {o.client_name} di bawah sebelum mengunggah.{o.insurer_name ? ` ${o.insurer_name} juga bisa menerbitkannya dari portal mereka.` : ''}</p>
      <label className="mj-isian">Nomor polis di PDF
        <input type="text" autoComplete="off" maxLength={80} value={nomor} onChange={(e) => setNomor(e.target.value)} placeholder="Contoh: POL-2026-001234" />
        <small>Bila dikosongkan, SurePath memberi nomornya sendiri.</small>
      </label>
      <PilihPdf file={file} onPilih={(f, g) => { setFile(f); setGalat(g); }} />
      {(komisi > 0 || koin > 0) && <p>Setelah terbit, komisi {uang(komisi)}{koin > 0 ? ` dan ${koin.toLocaleString('id-ID')} koin` : ''} langsung dicatat untuk mitranya.</p>}
      <Galat>{galat}</Galat>
      <div className="mj-aksi"><Tombol jenis="utama" onClick={() => void kirim()} disabled={!file} sibuk={sibuk}>Terbitkan polis</Tombol></div>
    </Kertas>
  );
};

const HABIS = `Mitra sudah ${MAX_REVISIONS} kali mengirim ulang, jadi tidak bisa mengirim lagi dari aplikasi. Hubungi mitranya.`;

/** Order yang ditolak: siapa yang bisa bergerak berikutnya, dan alasan yang mereka baca. */
const OrderDitolak: React.FC<{ o: OrderAdmin }> = ({ o }) => {
  const p = perluPerbaikan(o);
  if (!p) return null;
  const mitra = p.pihak === 'mitra';
  return (
    <Kertas judul={mitra && !p.habis ? 'Ditolak, sekarang giliran mitra' : 'Ditolak'}>
      <p>{p.pemutus} menolak order ini{p.sejak ? ` pada ${tanggalJam(p.sejak)}` : ''}. {!mitra ? 'Nasabah bisa mengajukan order baru dari aplikasinya.' : p.habis ? HABIS : 'Mitra bisa memperbaikinya lalu mengirim ulang, dan order ini kembali ke sini sebagai Pending.'}</p>
      <blockquote><small>Alasan yang dibaca {p.pihak}</small>{p.alasan || 'Alasannya tidak tercatat.'}</blockquote>
    </Kertas>
  );
};

/** Asuransi meminta tambahan: gilirannya di pengirim order, lengkap dengan yang diminta. */
const OrderDiminta: React.FC<{ b: Berkas<OrderAdmin> }> = ({ b }) => {
  const p = perluPerbaikan(b.sumber);
  if (!p) return null;
  return (
    <PanelMenunggu b={b} isi={`${p.pemutus} meminta tambahan.`}>
      <blockquote><small>Yang diminta</small>{[p.diminta, p.alasan].filter(Boolean).join('\n') || 'Rinciannya tidak tercatat.'}</blockquote>
      {p.pihak === 'mitra' && p.habis && <p>{HABIS}</p>}
    </PanelMenunggu>
  );
};

/* ── Klaim ───────────────────────────────────────────────────────────────── */

const PutusKlaim: React.FC<{ b: Berkas<KlaimAdmin> }> = ({ b }) => {
  const { uang, muatUlang } = useMeja();
  const { sibuk, galat, setGalat, jalankan } = useKirim();
  const c = b.sumber;
  const armada = !!c.b2b_batch_id;
  const Pelapor = armada ? 'Klien' : 'Nasabah';
  const [cara, setCara] = useState<'setuju' | 'info' | 'tolak' | null>(null);
  const [catatan, setCatatan] = useState('');
  const mulai = (x: typeof cara) => { setCara(x); setCatatan(''); setGalat(''); };
  const kirim = () => jalankan(async () => {
    await putuskanKlaim(c.id, cara === 'setuju' ? 'APPROVED' : cara === 'info' ? 'UNDER_REVIEW' : 'REJECTED', catatan.trim() || undefined);
    return cara === 'setuju' ? { judul: 'Klaim disetujui', isi: `${Pelapor} sudah menerima kabarnya. Setelah uangnya dikirim, catat pembayarannya di berkas ini.` }
      : cara === 'info' ? { judul: 'Permintaan dokumen terkirim', isi: `${Pelapor} sudah menerima permintaan Anda.` }
        : { judul: 'Klaim ditolak', isi: `${Pelapor} sudah menerima alasan Anda.` };
  }, 'Keputusan klaim belum tersimpan. Coba lagi.');
  if (!cara) {
    const curiga = c.ai_fraud_verdict === 'REVIEW_REQUIRED' || c.ai_fraud_verdict === 'REJECTED';
    return (
      <Kertas lapis judul={c.amount_estimated ? `Klaim ${uang(c.amount_estimated)}` : 'Putuskan klaim ini'}>
        <p>{b.baru ? `${b.baru} dari ${armada ? 'klien' : 'nasabah'}. ` : ''}{c.chronology ? 'Baca kronologi dan foto di bawah, lalu putuskan.' : 'Foto dan data polisnya ada di bawah.'}</p>
        {curiga && <Galat>Pemeriksaan foto otomatis meminta klaim ini dicek lagi{typeof c.ai_fraud_score === 'number' ? ` (nilai risiko ${c.ai_fraud_score} dari 100)` : ''}.</Galat>}
        <Galat>{galat}</Galat>
        <div className="mj-aksi">
          <Tombol jenis="utama" onClick={() => mulai('setuju')}>Setujui klaim</Tombol>
          <Tombol onClick={() => mulai('info')}>Minta dokumen</Tombol>
          {c.status === 'SUBMITTED' && (
            <Tombol sibuk={sibuk} onClick={() => void jalankan(async () => { await putuskanKlaim(c.id, 'UNDER_REVIEW'); muatUlang(); return null; }, 'Klaim belum bisa ditandai. Coba lagi.')}>Tandai sedang diperiksa</Tombol>
          )}
          <Tombol jenis="polos" onClick={() => mulai('tolak')}>Tolak</Tombol>
        </div>
      </Kertas>
    );
  }
  const batas = cara === 'tolak' ? 10 : cara === 'info' ? 5 : 0;
  return (
    <Kertas lapis judul={cara === 'setuju' ? 'Setujui klaim ini?' : cara === 'info' ? 'Dokumen apa yang kurang?' : 'Tolak klaim ini?'}>
      <p>{cara === 'setuju' ? `${Pelapor} langsung menerima kabarnya.${c.amount_estimated ? ` Perkiraan kerugiannya ${uang(c.amount_estimated)}.` : ''}` : `${Pelapor} membaca kalimat yang sama.`}</p>
      <Catatan
        label={cara === 'setuju' ? 'Catatan (boleh dikosongkan)' : cara === 'info' ? 'Permintaan Anda' : 'Alasan penolakan'}
        pilihan={cara === 'info' ? CLAIM_REASON_TEMPLATES.REVIEW : cara === 'tolak' ? CLAIM_REASON_TEMPLATES.REJECT : []} nilai={catatan} onUbah={setCatatan}
        contoh={cara === 'setuju' ? 'Contoh: disetujui sesuai estimasi bengkel' : cara === 'info' ? 'Contoh: foto plat nomor belum terlihat' : 'Paling sedikit 10 huruf'}
      />
      <Galat>{galat}</Galat>
      <div className="mj-aksi">
        <Tombol jenis={cara === 'tolak' ? 'bahaya' : 'utama'} onClick={() => void kirim()} sibuk={sibuk} disabled={catatan.trim().length < batas}>{cara === 'setuju' ? 'Ya, setujui klaim' : cara === 'info' ? 'Kirim permintaan' : 'Ya, tolak klaim'}</Tombol>
        <Tombol onClick={() => mulai(null)} disabled={sibuk}>Kembali</Tombol>
      </div>
    </Kertas>
  );
};

/**
 * Klaim di tangan Operator: memastikan berkasnya lengkap. Menyetujui, menolak,
 * dan membayar klaim adalah keputusan uang, jadi diteruskan ke Admin.
 */
const PeriksaKlaim: React.FC<{ b: Berkas<KlaimAdmin> }> = ({ b }) => {
  const { uang } = useMeja();
  const { sibuk, galat, setGalat, jalankan } = useKirim();
  const c = b.sumber;
  const Pelapor = c.b2b_batch_id ? 'Klien' : 'Nasabah';
  const diAdmin = c.status === 'UNDER_REVIEW';
  const [minta, setMinta] = useState(false);
  const [catatan, setCatatan] = useState('');
  const buka = (v: boolean) => { setMinta(v); setCatatan(''); setGalat(''); };
  if (minta) {
    return (
      <Kertas lapis judul="Dokumen apa yang kurang?">
        <p>{Pelapor} membaca kalimat yang sama.</p>
        <Catatan label="Permintaan Anda" pilihan={CLAIM_REASON_TEMPLATES.REVIEW} nilai={catatan} onUbah={setCatatan} contoh="Contoh: foto plat nomor belum terlihat" />
        <Galat>{galat}</Galat>
        <div className="mj-aksi">
          <Tombol
            jenis="utama" sibuk={sibuk} disabled={catatan.trim().length < 5}
            onClick={() => void jalankan(async () => { await putuskanKlaim(c.id, 'UNDER_REVIEW', catatan.trim()); return { judul: 'Permintaan dokumen terkirim', isi: `${Pelapor} sudah menerima permintaan Anda.` }; }, 'Permintaan belum terkirim. Coba lagi.')}
          >Kirim permintaan</Tombol>
          <Tombol onClick={() => buka(false)} disabled={sibuk}>Kembali</Tombol>
        </div>
      </Kertas>
    );
  }
  return (
    <Kertas lapis={!diAdmin} judul={diAdmin ? 'Menunggu keputusan Admin' : c.amount_estimated ? `Periksa klaim ${uang(c.amount_estimated)}` : 'Periksa klaim ini'}>
      <p>{b.baru ? `${b.baru} dari ${Pelapor.toLowerCase()}. ` : ''}{diAdmin ? 'Admin yang menyetujui atau menolak klaim ini. Anda masih bisa meminta dokumen bila ada yang kurang.' : 'Cocokkan kronologi, foto, dan data polis di bawah. Bila sudah lengkap, teruskan ke Admin untuk diputuskan.'}</p>
      {(c.ai_fraud_verdict === 'REVIEW_REQUIRED' || c.ai_fraud_verdict === 'REJECTED') && <Galat>Pemeriksaan foto otomatis meminta klaim ini dicek lagi{typeof c.ai_fraud_score === 'number' ? ` (nilai risiko ${c.ai_fraud_score} dari 100)` : ''}.</Galat>}
      <Galat>{galat}</Galat>
      <div className="mj-aksi">
        {!diAdmin && (
          <Tombol
            jenis="utama" sibuk={sibuk}
            onClick={() => void jalankan(async () => { await putuskanKlaim(c.id, 'UNDER_REVIEW'); return { judul: 'Klaim diteruskan ke Admin', isi: `${Pelapor} menerima kabar bahwa klaimnya sedang ditinjau.` }; }, 'Klaim belum diteruskan. Coba lagi.')}
          >Teruskan ke Admin</Tombol>
        )}
        <Tombol onClick={() => buka(true)}>Minta dokumen</Tombol>
      </div>
    </Kertas>
  );
};

const BayarKlaim: React.FC<{ b: Berkas<KlaimAdmin> }> = ({ b }) => {
  const { uang } = useMeja();
  const { peran } = useAdmin();
  const { sibuk, galat, jalankan } = useKirim();
  const c = b.sumber;
  const [yakin, setYakin] = useState(false);
  const jumlah = c.amount_approved ? uang(c.amount_approved) : null;
  const kepada = c.b2b_batch_id ? 'klien' : 'nasabah';
  if (!PERAN_KEUANGAN.has(peran)) {
    return <Kertas judul="Menunggu tim keuangan"><p>Klaim ini sudah disetujui{jumlah ? ` sebesar ${jumlah}` : ''}. Tim keuangan mencatat pembayarannya setelah uang dikirim.</p></Kertas>;
  }
  if (!yakin) {
    return (
      <Kertas lapis judul={jumlah ? `Bayar klaim ${jumlah}` : 'Bayar klaim ini'}>
        <p>Kirim uangnya ke {kepada} lewat rekening perusahaan, lalu catat di sini. Portal ini hanya mencatat, tidak mengirim uang.</p>
        {!jumlah && <p>Nilai yang disetujui belum diisi asuransi. Pastikan angkanya sebelum membayar.</p>}
        <div className="mj-aksi"><Tombol jenis="utama" onClick={() => setYakin(true)}>Uangnya sudah dikirim</Tombol></div>
      </Kertas>
    );
  }
  return (
    <Kertas lapis judul="Catat klaim ini sudah dibayar?">
      <p>{c.client_name || 'Pelapor'} langsung menerima kabar bahwa klaimnya{jumlah ? ` ${jumlah}` : ''} sudah dibayar.</p>
      <Galat>{galat}</Galat>
      <div className="mj-aksi">
        <Tombol jenis="utama" sibuk={sibuk} onClick={() => void jalankan(async () => {
          await putuskanKlaim(c.id, 'PAID');
          return { judul: 'Pembayaran tercatat', isi: `Klaim ${b.nomor} selesai.` };
        }, 'Pembayaran belum tercatat. Coba lagi.')}>Ya, sudah dibayar</Tombol>
        <Tombol onClick={() => setYakin(false)} disabled={sibuk}>Kembali</Tombol>
      </div>
    </Kertas>
  );
};

/* ── Penarikan saldo mitra ───────────────────────────────────────────────── */

const Rincian: React.FC<{ w: PenarikanAdmin }> = ({ w }) => {
  const { uang } = useMeja();
  return (
    <dl className="mj-tiga">
      <div><dt>Penerima</dt><dd>{w.account_holder_name}</dd></div>
      <div><dt>Rekening</dt><dd>{w.bank_code} {w.account_number}</dd></div>
      <div><dt>Diterima mitra</dt><dd>{uang(w.net_amount ?? w.amount)}</dd></div>
    </dl>
  );
};

const PutusPenarikan: React.FC<{ b: Berkas<PenarikanAdmin> }> = ({ b }) => {
  const { uang } = useMeja();
  const { peran } = useAdmin();
  const { sibuk, galat, setGalat, jalankan } = useKirim();
  const w = b.sumber;
  const tahap = tahapPenarikan(w) ?? 1;
  const [cara, setCara] = useState<'setuju' | 'tolak' | null>(null);
  const [alasan, setAlasan] = useState('');
  const mulai = (c: typeof cara) => { setCara(c); setAlasan(''); setGalat(''); };
  const boleh = bolehSetujuiPenarikan(w, peran);
  const tolak = () => jalankan(async () => {
    await tolakPenarikan(w.id, alasan.trim());
    return { judul: 'Penarikan ditolak', isi: `${uang(w.amount)} kembali ke saldo ${w.agent_name ?? 'mitra'}.` };
  }, 'Penarikan belum ditolak. Coba lagi.');
  const setuju = () => jalankan(async () => {
    const h = await setujuiPenarikan(w, tahap);
    switch (h.langkah) {
      case 'tahap': return { judul: `Tahap ${tahap} disetujui`, isi: `Berikutnya giliran ${TINGKAT[h.berikut] ?? 'penyetuju berikutnya'}, dan harus orang lain.` };
      case 'terjadwal': return { judul: 'Penarikan disetujui', isi: 'Uangnya bisa dikirim setelah masa tunggu 24 jam. Berkas ini kembali ke antrean saat waktunya tiba.' };
      case 'gagal-kirim': return { judul: 'Disetujui, uangnya belum terkirim', isi: 'Persetujuannya tersimpan. Muat ulang untuk melihat status terakhirnya, lalu kirim ke bank dari berkas ini.' };
      default: return { judul: 'Penarikan disetujui dan dikirim', isi: `${uang(w.net_amount ?? w.amount)} sedang diproses bank ke rekening ${w.account_holder_name}.` };
    }
  }, 'Penarikan belum disetujui. Coba lagi.');

  if (!cara) {
    return (
      <Kertas lapis={boleh} judul={boleh ? `Setujui penarikan ${uang(w.amount)}?` : `Menunggu ${TINGKAT[tahap]}`}>
        <p>{boleh ? `Persetujuan tahap ${tahap}. ` : `Penarikan ${uang(w.amount)} ini menunggu persetujuan tahap ${tahap}. `}Cocokkan nama rekening dengan nama mitranya.</p>
        <Rincian w={w} />
        <Galat>{galat}</Galat>
        <div className="mj-aksi">
          {boleh && <Tombol jenis="utama" onClick={() => mulai('setuju')}>Setujui</Tombol>}
          <Tombol jenis="polos" onClick={() => mulai('tolak')}>Tolak</Tombol>
        </div>
      </Kertas>
    );
  }
  if (cara === 'setuju') {
    const nanti = !!w.scheduled_disburse_at && Date.parse(w.scheduled_disburse_at) > Date.now();
    return (
      <Kertas lapis judul={`Ya, setujui ${uang(w.amount)}?`}>
        <Rincian w={w} />
        <p>{nanti
          ? `Bila ini persetujuan terakhir, uangnya baru bisa dikirim ${tanggalJam(w.scheduled_disburse_at)}.`
          : 'Bila ini persetujuan terakhir, uangnya langsung dikirim ke bank dan tidak bisa ditarik kembali.'}</p>
        <Galat>{galat}</Galat>
        <div className="mj-aksi">
          <Tombol jenis="utama" onClick={() => void setuju()} sibuk={sibuk}>Ya, setujui</Tombol>
          <Tombol onClick={() => mulai(null)} disabled={sibuk}>Kembali</Tombol>
        </div>
      </Kertas>
    );
  }
  return (
    <Kertas lapis judul="Tolak penarikan ini?">
      <p>{uang(w.amount)} kembali ke saldo {w.agent_name ?? 'mitra'}, dan alasan Anda tersimpan.</p>
      <Catatan label="Alasan penolakan" pilihan={['Nama rekening berbeda dengan nama mitra.', 'Nomor rekening belum benar.']} nilai={alasan} onUbah={setAlasan} contoh="Contoh: rekening atas nama orang lain" />
      <Galat>{galat}</Galat>
      <div className="mj-aksi">
        <Tombol jenis="bahaya" onClick={() => void tolak()} sibuk={sibuk} disabled={alasan.trim().length < 5}>Ya, tolak penarikan</Tombol>
        <Tombol onClick={() => mulai(null)} disabled={sibuk}>Kembali</Tombol>
      </div>
    </Kertas>
  );
};

const KirimKeBank: React.FC<{ b: Berkas<PenarikanAdmin> }> = ({ b }) => {
  const { uang } = useMeja();
  const { peran } = useAdmin();
  const { sibuk, galat, jalankan } = useKirim();
  const [yakin, setYakin] = useState(false);
  const w = b.sumber;
  if (!tingkatPenyetuju(peran)) return <Kertas judul="Menunggu tim keuangan"><p>Penarikan ini sudah disetujui penuh dan siap dikirim ke bank oleh tim keuangan.</p></Kertas>;
  return (
    <Kertas lapis judul={yakin ? `Kirim ${uang(w.net_amount ?? w.amount)} sekarang?` : 'Siap dikirim ke bank'}>
      <p>{yakin ? 'Setelah dikirim, uangnya tidak bisa ditarik kembali.' : 'Semua persetujuan sudah lengkap dan masa tunggunya sudah lewat.'}</p>
      <Rincian w={w} />
      <Galat>{galat}</Galat>
      <div className="mj-aksi">
        {yakin ? (
          <>
            <Tombol jenis="utama" sibuk={sibuk} onClick={() => void jalankan(async () => {
              await cairkanPenarikan(w.id);
              return { judul: 'Dikirim ke bank', isi: `${uang(w.net_amount ?? w.amount)} sedang diproses ke rekening ${w.account_holder_name}.` };
            }, 'Uang belum terkirim ke bank. Muat ulang untuk melihat status terakhirnya.')}>Ya, kirim</Tombol>
            <Tombol onClick={() => setYakin(false)} disabled={sibuk}>Kembali</Tombol>
          </>
        ) : <Tombol jenis="utama" onClick={() => setYakin(true)}>Kirim ke bank</Tombol>}
      </div>
    </Kertas>
  );
};

/* ── Perubahan polis, tier, mitra baru ───────────────────────────────────── */

const PutusDua: React.FC<{
  judul: string; isi: React.ReactNode; setuju: string; tolak: string; judulSetuju: string; isiSetuju: string; judulTolak: string; isiTolak: string;
  /** null = penolakan tidak menyimpan alasan di server. */
  alasan: string | null; pilihan?: string[]; catatanSetuju?: boolean;
  onPutus: (setuju: boolean, catatan: string) => Promise<{ judul: string; isi: string }>;
}> = ({ judul, isi, setuju, tolak, judulSetuju, isiSetuju, judulTolak, isiTolak, alasan, pilihan = [], catatanSetuju, onPutus }) => {
  const { sibuk, galat, setGalat, jalankan } = useKirim();
  const [cara, setCara] = useState<'setuju' | 'tolak' | null>(null);
  const [catatan, setCatatan] = useState('');
  const mulai = (c: typeof cara) => { setCara(c); setCatatan(''); setGalat(''); };
  if (!cara) {
    return (
      <Kertas lapis judul={judul}>
        {isi}
        <div className="mj-aksi">
          <Tombol jenis="utama" onClick={() => mulai('setuju')}>{setuju}</Tombol>
          <Tombol jenis="polos" onClick={() => mulai('tolak')}>Tolak</Tombol>
        </div>
      </Kertas>
    );
  }
  const ya = cara === 'setuju';
  return (
    <Kertas lapis judul={ya ? judulSetuju : judulTolak}>
      <p>{ya ? isiSetuju : isiTolak}</p>
      {ya ? catatanSetuju && <Catatan label="Catatan (boleh dikosongkan)" pilihan={[]} nilai={catatan} onUbah={setCatatan} contoh="Catatan untuk mitra" />
        : alasan !== null && <Catatan label="Alasan penolakan" pilihan={pilihan} nilai={catatan} onUbah={setCatatan} contoh={alasan} />}
      <Galat>{galat}</Galat>
      <div className="mj-aksi">
        <Tombol jenis={ya ? 'utama' : 'bahaya'} sibuk={sibuk} disabled={!ya && alasan !== null && catatan.trim().length < 5} onClick={() => void jalankan(() => onPutus(ya, catatan.trim()), 'Keputusan belum tersimpan. Coba lagi.')}>{ya ? `Ya, ${setuju.toLowerCase()}` : tolak}</Tombol>
        <Tombol onClick={() => mulai(null)} disabled={sibuk}>Kembali</Tombol>
      </div>
    </Kertas>
  );
};

const PutusEndorsemen: React.FC<{ b: Berkas<EndorsemenAdmin> }> = ({ b }) => {
  const { uang } = useMeja();
  const e = b.sumber;
  return (
    <PutusDua
      judul={JENIS_ENDORSEMEN[e.type] ?? 'Perubahan polis'}
      isi={(
        <>
          {(e.old_value || e.new_value) && <dl className="mj-tiga"><div><dt>Sebelumnya</dt><dd>{e.old_value || 'Tidak diisi'}</dd></div><div><dt>Menjadi</dt><dd>{e.new_value || 'Tidak diisi'}</dd></div></dl>}
          {e.description && <blockquote><small>Keterangan mitra</small>{e.description}</blockquote>}
          {Number(e.fee) > 0 && <p>Biaya perubahan {uang(e.fee)}.</p>}
        </>
      )}
      setuju="Setujui perubahan" tolak="Ya, tolak perubahan" judulSetuju="Setujui perubahan ini?" isiSetuju="Mitra langsung menerima kabarnya. Data di polisnya tetap diperbarui bersama asuransi."
      judulTolak="Tolak perubahan ini?" isiTolak="Mitra membaca alasan yang sama." alasan="Contoh: dokumen pendukung belum lengkap" pilihan={['Dokumen pendukung belum lengkap.', 'Perubahan ini harus lewat perpanjangan polis.']} catatanSetuju
      onPutus={async (ya, catatan) => {
        await putuskanEndorsemen(e, ya ? 'APPROVED' : 'REJECTED', catatan);
        return ya ? { judul: 'Perubahan disetujui', isi: 'Mitra sudah menerima kabarnya. Teruskan perubahan ini ke asuransi supaya polisnya ikut berubah.' } : { judul: 'Perubahan ditolak', isi: 'Mitra sudah menerima alasan Anda.' };
      }}
    />
  );
};

const PutusTier: React.FC<{ b: Berkas<SpTierChangeRequest> }> = ({ b }) => {
  const r = b.sumber;
  const nama = r.sp_users?.name ?? 'Mitra';
  const ke = namaTier(r.requested_tier_code);
  return (
    <PutusDua
      judul={`Pindahkan ${nama} ke tier ${ke}?`}
      isi={<><p>Sekarang {r.current_tier_code ? namaTier(r.current_tier_code) : 'belum punya tier'}. {r.source === 'AUTO_ELIGIBLE' ? 'Diajukan otomatis karena penjualannya sudah memenuhi syarat.' : 'Diajukan lewat tim SurePath.'}</p>{r.reason && <blockquote><small>Alasan pengajuan</small>{r.reason}</blockquote>}</>}
      setuju="Setujui tier" tolak="Ya, tolak tier" judulSetuju={`Tetapkan ${nama} di tier ${ke}?`} isiSetuju="Komisi dan koin untuk order berikutnya langsung mengikuti tier baru."
      judulTolak="Tolak permintaan tier ini?" isiTolak={`Tier ${nama} tetap seperti sekarang.`} alasan="Contoh: penjualannya belum tiga bulan berturut-turut"
      onPutus={async (ya, catatan) => {
        await putuskanTier(r.id, ya, catatan);
        return ya ? { judul: `${nama} sekarang ${ke}`, isi: 'Komisi dan koin untuk order berikutnya mengikuti tier baru.' } : { judul: 'Permintaan tier ditolak', isi: `Tier ${nama} tidak berubah.` };
      }}
    />
  );
};

const PutusMitra: React.FC<{ b: Berkas<MitraBaru> }> = ({ b }) => {
  const m = b.sumber;
  const beda = !!m.ktp && !!m.agreement?.ktp_number && m.ktp.replace(/\D/g, '') !== m.agreement.ktp_number.replace(/\D/g, '');
  return (
    <PutusDua
      judul={`Setujui ${m.name} sebagai mitra?`}
      isi={(
        <>
          <p>Perjanjian {m.agreement?.agreement_no ?? ''} sudah ditandatangani {tanggal(m.agreement?.accepted_at)}. Cocokkan data dan fotonya di bawah.</p>
          {beda && <Galat>Nomor KTP di perjanjian berbeda dengan nomor KTP di profilnya.</Galat>}
        </>
      )}
      setuju="Setujui mitra" tolak="Ya, tolak pendaftaran" judulSetuju={`Setujui ${m.name}?`} isiSetuju="Setelah disetujui, akunnya bisa mengirim order dan menarik saldo."
      judulTolak="Tolak pendaftaran ini?" isiTolak={`${m.name} langsung menerima kabarnya. Alasannya tidak ikut terkirim, jadi hubungi mitranya bila ada yang perlu diperbaiki.`} alasan={null}
      onPutus={async (ya) => {
        await putuskanMitra(m.id, ya);
        return ya ? { judul: `${m.name} resmi menjadi mitra`, isi: 'Mitranya sudah menerima kabar dan bisa mulai mengirim order.' } : { judul: 'Pendaftaran ditolak', isi: `${m.name} sudah menerima kabarnya.` };
      }}
    />
  );
};

/* ── B2B: memilih dan menindaklanjuti asuransi ───────────────────────────── */

let simpananAsuransi: Promise<SpInsurer[]> | null = null;
export const lupakanAsuransi = () => { simpananAsuransi = null; };

const PilihAsuransi: React.FC<{ nilai: string; onPilih: (i: SpInsurer) => void; tanpa?: Set<string> }> = ({ nilai, onPilih, tanpa }) => {
  const [isi, setIsi] = useState<SpInsurer[] | null>(null);
  const [gagal, setGagal] = useState(false);
  const [versi, setVersi] = useState(0);
  useEffect(() => {
    let hidup = true;
    setGagal(false);
    simpananAsuransi ??= daftarAsuransi();
    simpananAsuransi.then((r) => { if (hidup) setIsi(r); }).catch(() => { simpananAsuransi = null; if (hidup) setGagal(true); });
    return () => { hidup = false; };
  }, [versi]);
  if (gagal) return <><Galat>Daftar asuransi belum bisa dimuat.</Galat><div className="mj-aksi"><Tombol kecil onClick={() => setVersi((v) => v + 1)}>Coba lagi</Tombol></div></>;
  if (!isi) return <div className="mj-skel" role="status" aria-label="Memuat asuransi">{[0, 1, 2].map((i) => <i key={i} style={{ height: 54, borderRadius: 14 }} />)}</div>;
  const ada = isi.filter((i) => !tanpa?.has(i.id));
  if (!ada.length) return <p>Tidak ada asuransi lain yang aktif. Tambahkan lewat menu Perusahaan asuransi.</p>;
  return (
    <div className="mj-pilihan" role="radiogroup" aria-label="Asuransi">
      {ada.map((i) => {
        const pilih = i.id === nilai;
        return (
          <button key={i.id} type="button" role="radio" aria-checked={pilih} onClick={() => onPilih(i)}>
            <span className="mj-pilihan__logo">{i.logo_url ? <img src={i.logo_url} alt="" loading="lazy" /> : <b aria-hidden="true">{i.name.charAt(0)}</b>}</span>
            <span>{i.name}</span>
            {pilih && <Check size={19} aria-hidden />}
          </button>
        );
      })}
    </div>
  );
};

const TugaskanBatch: React.FC<{ b: Berkas<SpB2BBatch>; onKembali?: () => void }> = ({ b, onKembali }) => {
  const { uang } = useMeja();
  const { sibuk, galat, setGalat, jalankan } = useKirim();
  const x = b.sumber;
  const [pilih, setPilih] = useState<SpInsurer | null>(null);
  return (
    <Kertas lapis judul={`Asuransi mana untuk ${x.company_name}?`}>
      <p>{x.item_count} unit, {uang(x.total_amount)}. {x.status === 'PAID' ? 'Klien sudah membayar, jadi polisnya bisa langsung disiapkan.' : 'Asuransi menyiapkan polisnya setelah klien membayar.'}</p>
      <PilihAsuransi nilai={pilih?.id ?? ''} onPilih={(i) => { setPilih(i); setGalat(''); }} tanpa={x.insurer_id ? new Set([x.insurer_id]) : undefined} />
      <Galat>{galat}</Galat>
      <div className="mj-aksi">
        <Tombol jenis="utama" disabled={!pilih} sibuk={sibuk} onClick={() => void jalankan(async () => {
          const h = await tugaskanBatch(x.id, pilih!.id);
          return {
            judul: `${h.nama} menangani order ini`,
            isi: h.peringatan ? `Ordernya sudah muncul di portal mereka. Perhatikan syarat unitnya: ${h.peringatan}` : 'Ordernya sudah muncul di portal mereka.',
          };
        }, 'Asuransi belum ditugaskan. Coba lagi.')}>{pilih ? `Tugaskan ${pilih.name}` : 'Pilih asuransi dulu'}</Tombol>
        {onKembali && <Tombol onClick={onKembali} disabled={sibuk}>Kembali</Tombol>}
      </div>
    </Kertas>
  );
};

const TeruskanPengajuan: React.FC<{ b: Berkas<PengajuanAdmin>; onKembali?: () => void }> = ({ b, onKembali }) => {
  const { sibuk, galat, setGalat, jalankan } = useKirim();
  const { pengajuan: s, tugas } = b.sumber;
  const [pilih, setPilih] = useState<SpInsurer | null>(null);
  const [izin, setIzin] = useState(false);
  const sudah = new Set(tugas.map((a) => a.insurer_id));
  return (
    <Kertas lapis judul={tugas.length ? 'Teruskan ke asuransi lain' : `Teruskan pengajuan ${s.company_name}`}>
      <p>{tugas.length ? `${tugas.map((a) => a.insurer?.name).filter(Boolean).join(', ')} sudah menerima pengajuan ini.` : 'Asuransi yang Anda pilih melihat data risiko dan dokumennya, lalu mengirim penawaran lewat portal mereka.'}</p>
      <PilihAsuransi nilai={pilih?.id ?? ''} onPilih={(i) => { setPilih(i); setIzin(false); setGalat(''); }} tanpa={sudah} />
      {pilih && <label className="mj-centang"><input type="checkbox" checked={izin} onChange={(e) => setIzin(e.target.checked)} /><span>Saya sudah memeriksa bahwa {pilih.name} berizin untuk produk ini.</span></label>}
      <Galat>{galat}</Galat>
      <div className="mj-aksi">
        <Tombol jenis="utama" disabled={!pilih || !izin} sibuk={sibuk} onClick={() => void jalankan(async () => {
          const h = await teruskanPengajuan(s.id, pilih!.id, izin);
          return { judul: `Diteruskan ke ${h.nama}`, isi: 'Pengajuannya sudah muncul di portal mereka. Penawarannya nanti langsung terlihat di klien.' };
        }, 'Pengajuan belum diteruskan. Coba lagi.')}>{pilih ? `Teruskan ke ${pilih.name}` : 'Pilih asuransi dulu'}</Tombol>
        {onKembali && <Tombol onClick={onKembali} disabled={sibuk}>Kembali</Tombol>}
      </div>
    </Kertas>
  );
};

/** Asuransi lewat 24 jam: kontaknya ada di sini, dan ordernya bisa dialihkan. */
const KejarAsuransi: React.FC<{ b: Berkas }> = ({ b }) => {
  const [alih, setAlih] = useState(false);
  const [kontak, setKontak] = useState<KontakAsuransi | null>(null);
  const batch = b.jenis === 'batch' ? (b.sumber as SpB2BBatch) : null;
  const tugas = b.jenis === 'pengajuan' ? (b.sumber as PengajuanAdmin).tugas.find((a) => a.status === 'ASSIGNED') : null;
  const id = batch?.insurer_id ?? tugas?.insurer_id ?? null;
  const nama = batch?.insurer_name ?? tugas?.insurer?.name ?? 'Asuransi';
  useEffect(() => {
    let hidup = true;
    void kontakAsuransi({ id, nama }).then((k) => { if (hidup) setKontak(k); });
    return () => { hidup = false; };
  }, [id, nama]);
  if (alih) return batch ? <TugaskanBatch b={b as Berkas<SpB2BBatch>} onKembali={() => setAlih(false)} /> : <TeruskanPengajuan b={b as Berkas<PengajuanAdmin>} onKembali={() => setAlih(false)} />;
  const perusahaan = batch?.company_name ?? (b.sumber as PengajuanAdmin).pengajuan?.company_name ?? '';
  const wa = safeWhatsAppLink(kontak?.telepon, `Halo ${kontak?.pic ?? nama}, ${batch ? `polis untuk ${perusahaan} (${b.nomor}) belum terbit` : `pengajuan ${perusahaan} belum dijawab`} di Portal Asuransi SurePath. Boleh dibantu dicek?`);
  return (
    <Kertas lapis judul={`${nama} belum menjawab lebih dari 24 jam`}>
      <p>{batch ? `${perusahaan} sudah membayar dan menunggu polisnya.` : `${perusahaan} menunggu penawaran.`} {kontak?.pic ? `Penanggung jawabnya ${kontak.pic}.` : ''}</p>
      {kontak && !wa && !kontak.email && <p>Kontaknya belum diisi. Tambahkan lewat menu Perusahaan asuransi.</p>}
      <div className="mj-aksi">
        {wa && <a className="mj-b" data-jenis="utama" href={wa} target="_blank" rel="noopener noreferrer">Kirim WhatsApp</a>}
        {kontak?.email && <a className="mj-b" href={`mailto:${encodeURIComponent(kontak.email)}?subject=${encodeURIComponent(`Tindak lanjut ${b.nomor}`)}`}>Kirim email</a>}
        <Tombol onClick={() => setAlih(true)}>{batch ? 'Ganti asuransi' : 'Teruskan ke asuransi lain'}</Tombol>
      </div>
    </Kertas>
  );
};

/* ── Pemilih panel ──────────────────────────────────────────────────────── */

const alasanSelesai = (b: Berkas): string | null => {
  switch (b.jenis) {
    case 'order': return reasonOf(b.sumber as OrderAdmin) || null;
    case 'klaim': return (b.sumber as KlaimAdmin).adjuster_notes ?? null;
    case 'penarikan': { const w = b.sumber as PenarikanAdmin; return w.rejection_reason ?? w.failure_reason ?? null; }
    case 'endorsemen': return (b.sumber as EndorsemenAdmin).reviewer_notes ?? null;
    case 'tier': return (b.sumber as SpTierChangeRequest).rejection_reason ?? null;
    case 'batch': return (b.sumber as SpB2BBatch).cancel_reason ?? null;
    default: return null;
  }
};

const MENUNGGU: Partial<Record<Berkas['jenis'], (b: Berkas) => string>> = {
  klaim: () => 'Permintaan dokumen sudah terkirim.',
  mitra: () => 'Pendaftarannya masuk, tetapi perjanjiannya belum ditandatangani.',
  batch: (b) => (b.giliran === 'ins' ? 'Asuransi sedang menyiapkan polisnya.' : 'Ordernya belum dibayar.'),
  pengajuan: (b) => (b.giliran === 'ins' ? 'Asuransi sedang menyiapkan penawaran.' : 'Berkas ini menunggu jawaban klien.'),
};

export const PanelAdmin: React.FC<{ b: Berkas }> = ({ b }) => {
  const { uang } = useMeja();
  const operator = useOperator();
  if (operator && b.jenis === 'klaim' && (b.perlu === 'klaim' || (b.giliran === 'admin' && (b.sumber as KlaimAdmin).status === 'UNDER_REVIEW'))) {
    return <PeriksaKlaim b={b as Berkas<KlaimAdmin>} />;
  }
  if (b.giliran === 'admin') {
    return b.jenis === 'order'
      ? <Kertas judul="Disetujui, menunggu polis terbit"><p>Admin yang menerbitkan polisnya. Anda tidak perlu mengerjakan apa pun lagi di order ini.</p></Kertas>
      : <Kertas judul="Disetujui, menunggu pembayaran"><p>Admin yang membayar klaim ini. Anda tidak perlu mengerjakan apa pun lagi di sini.</p></Kertas>;
  }
  switch (b.perlu) {
    case 'tinjau': return <TinjauOrder b={b as Berkas<OrderAdmin>} />;
    case 'terbitkan': return <TerbitkanPolis b={b as Berkas<OrderAdmin>} />;
    case 'klaim': return <PutusKlaim b={b as Berkas<KlaimAdmin>} />;
    case 'bayar-klaim': return <BayarKlaim b={b as Berkas<KlaimAdmin>} />;
    case 'setujui-tarik': return <PutusPenarikan b={b as Berkas<PenarikanAdmin>} />;
    case 'cairkan': return <KirimKeBank b={b as Berkas<PenarikanAdmin>} />;
    case 'endorsemen': return <PutusEndorsemen b={b as Berkas<EndorsemenAdmin>} />;
    case 'tier': return <PutusTier b={b as Berkas<SpTierChangeRequest>} />;
    case 'verifikasi': return <PutusMitra b={b as Berkas<MitraBaru>} />;
    case 'tugaskan': return <TugaskanBatch b={b as Berkas<SpB2BBatch>} />;
    case 'teruskan': return <TeruskanPengajuan b={b as Berkas<PengajuanAdmin>} />;
    case 'kejar': return <KejarAsuransi b={b} />;
    default: break;
  }
  // Order yang ditolak atau diminta tambahan: gilirannya di pengirim order.
  const perbaikan = b.jenis === 'order' ? perluPerbaikan(b.sumber as OrderAdmin) : null;
  if (perbaikan) return perbaikan.ditolak ? <OrderDitolak o={b.sumber as OrderAdmin} /> : <OrderDiminta b={b as Berkas<OrderAdmin>} />;
  const alasan = alasanSelesai(b);
  if (b.batal) return <Kertas judul={b.status}>{alasan ? <blockquote>{alasan}</blockquote> : <p>Tidak ada yang perlu dikerjakan di berkas ini.</p>}</Kertas>;

  if (b.jenis === 'penarikan') {
    const w = b.sumber as PenarikanAdmin;
    if (b.giliran === 'sp') {
      return (
        <Kertas lapis judul="Pastikan statusnya di Xendit dulu">
          <p>Pengiriman {uang(w.net_amount ?? w.amount)} belum jelas hasilnya. Cek di dasbor Xendit sebelum melakukan apa pun, supaya mitranya tidak dibayar dua kali.</p>
          {w.failure_reason && <blockquote><small>Jawaban terakhir</small>{w.failure_reason}</blockquote>}
        </Kertas>
      );
    }
    if (terjadwal(w)) return <Kertas judul="Menunggu masa tunggu 24 jam"><p>Sudah disetujui penuh. Uangnya bisa dikirim ke bank {tanggalJam(w.scheduled_disburse_at)}.</p></Kertas>;
    if (b.giliran === 'bank') return <PanelMenunggu b={b} isi={`${uang(w.net_amount ?? w.amount)} sedang diproses ke rekening ${w.account_holder_name}.`} />;
    return <Kertas judul="Sudah cair"><p>{uang(w.net_amount ?? w.amount)} masuk ke rekening {w.account_holder_name}{w.disbursed_at ? `, ${tanggalJam(w.disbursed_at)}` : ''}.</p></Kertas>;
  }
  if (b.jenis === 'pengajuan' && b.giliran === 'sp') {
    const { pengajuan: s, tugas } = b.sumber as PengajuanAdmin;
    const terima = tugas.find((a) => a.quote?.status === 'ACCEPTED')?.quote;
    return (
      <Kertas lapis judul={`${s.company_name} sudah menerima penawaran`}>
        {terima && <dl className="mj-tiga"><div><dt>Asuransi</dt><dd>{terima.insurer_name}</dd></div><div><dt>Premi setahun</dt><dd>{rupiah(terima.premium_amount)}</dd></div></dl>}
        <p>Siapkan penerbitannya bersama {terima?.insurer_name ?? 'asuransinya'} dan kabari kliennya. Kontak klien ada di tab Data.</p>
      </Kertas>
    );
  }
  if (!b.giliran) {
    if (b.jenis === 'order') {
      const o = b.sumber as OrderAdmin;
      return <Kertas judul={`Polis terbit: ${o.policy_number ?? 'nomor belum diisi'}`}><p>{o.issued_at ? `Terbit ${tanggal(o.issued_at)}. ` : ''}Salinannya ada di tab Dokumen.</p></Kertas>;
    }
    if (b.jenis === 'klaim') return <Kertas judul="Klaim sudah dibayar"><p>{(b.sumber as KlaimAdmin).amount_approved ? `${uang((b.sumber as KlaimAdmin).amount_approved)} sudah dibayarkan.` : 'Pembayarannya sudah dicatat.'}</p></Kertas>;
    if (b.jenis === 'batch') {
      const x = b.sumber as SpB2BBatch;
      return <Kertas judul={`Polis induk terbit: ${x.master_policy_number ?? 'nomor belum diisi'}`}><p>{x.company_name}, {x.item_count} unit{x.insurer_name ? `, dari ${x.insurer_name}` : ''}.</p></Kertas>;
    }
    return <Kertas judul={b.status}>{alasan ? <blockquote><small>Catatan</small>{alasan}</blockquote> : <p>Tidak ada yang perlu dikerjakan di berkas ini.</p>}</Kertas>;
  }

  const catatan = b.jenis === 'klaim' ? (b.sumber as KlaimAdmin).adjuster_notes : null;
  return (
    <PanelMenunggu b={b} isi={MENUNGGU[b.jenis]?.(b) ?? 'Belum ada yang perlu Anda kerjakan.'}>
      {catatan && <blockquote><small>Yang diminta</small>{catatan}</blockquote>}
      {b.jenis === 'pengajuan' && b.giliran === 'ins' && (
        <Data baris={(b.sumber as PengajuanAdmin).tugas.map((a) => [a.insurer?.name ?? 'Asuransi', a.status === 'ASSIGNED' ? `Menyiapkan penawaran sejak ${tanggal(a.updated_at)}` : a.status === 'QUOTED' ? 'Sudah mengirim penawaran' : a.status === 'DECLINED' ? 'Menolak' : 'Meminta dokumen'])} />
      )}
    </PanelMenunggu>
  );
};

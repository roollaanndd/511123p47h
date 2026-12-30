// Satu polis manual: apa yang harus diputuskan sekarang, uangnya, datanya, dan
// semua yang pernah terjadi. Tombol yang tampil mengikuti izin dari server;
// server dan database tetap memeriksa ulang setiap langkah.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AlertTriangle, ArrowLeft, Check, Pencil, Plus } from 'lucide-react';
import {
  addOfflineNote, addOfflinePayment, askAgentOffline, closeOfflinePolicy, decideCancelOffline, decideOfflinePayment, decideOfflinePolicy, getOfflinePolicy, offlineState,
  releaseOfflineCommission, requestCancelOffline, submitOfflinePolicy, uploadOfflineDocument, type OfflineCase, type OfflinePayment,
} from '../../../../services/offlinePolicies';
import { CHANNELS, PAYERS, PRODUCT_LINES } from '../../../../supabase/functions/_shared/offlinePolicy';
import { useToast } from '../../../ui/Toast';
import { Data, Galat, Kertas, Seksi, Tombol } from '../../../shared/meja/Meja';
import { GagalSegar, Kerangka, Kosong } from '../../../shared/meja/Halaman';
import Lembar from '../../../shared/meja/Lembar';
import { rupiah, tanggal } from '../../../shared/meja/format';
import { maskAmount } from '../../../../services/opsInsurerSecurity';
import { useSamarAdmin } from '../samarAdmin';
import { DaftarBerkas, Jatuhkan, Kolom, Linimasa, Uang, hariIni, kalimat, koin, persen } from './bagian';

type Buka = '' | 'bayar' | 'kabar' | 'batal' | 'lepas' | 'kembali' | 'tolak' | 'tanya' | 'tutup' | 'tolakBayar';
const TAHAP = ['Dicatat', 'Disetujui', 'Premi lunas', 'Komisi masuk', 'Ditarik'];
function tahapKe(c: OfflineCase): number {
  if (!c.order) return c.status === 'SUBMITTED' ? 1 : 0;
  if (c.order.payment_status !== 'PAID') return 2;
  if (!c.order.commission_credited_at) return 3;
  return c.drawn.left > 0 || !c.drawn.parts.length ? 4 : 5;
}
const STATUS_BAYAR: Record<string, { label: string; nada?: string }> = {
  PENDING: { label: 'Menunggu dipastikan', nada: 'emas' }, PAID: { label: 'Dipastikan', nada: 'ok' }, FAILED: { label: 'Tidak diterima', nada: 'merah' }, VOID: { label: 'Dicatat ulang' },
};

/** Mencatat premi yang dibayar: siapa, kapan, berapa, ke mana, dan buktinya. */
const LembarBayar: React.FC<{ c: OfflineCase; buka: boolean; onTutup: () => void; onSelesai: (c: OfflineCase) => void }> = ({ c, buka, onTutup, onSelesai }) => {
  const sisa = Math.max(0, c.total_premium - c.paid_total - c.pending_total);
  const [f, setF] = useState({ amount: String(sisa || ''), paid_on: '', payee: c.payee ?? 'SUREPATH', payer_kind: 'NASABAH', payer_name: '', bank_reference: '' });
  const [bukti, setBukti] = useState<File | null>(null);
  const [sibuk, setSibuk] = useState(false);
  const [galat, setGalat] = useState('');
  const kunci = useRef(crypto.randomUUID());
  useEffect(() => { if (buka) { setF((x) => ({ ...x, amount: String(sisa || '') })); kunci.current = crypto.randomUUID(); setBukti(null); setGalat(''); } }, [buka, sisa]);
  const set = (k: keyof typeof f, v: string) => setF((x) => ({ ...x, [k]: v }));
  const kirim = async () => {
    if (!bukti) { setGalat('Pilih bukti bayarnya dulu.'); return; }
    if (!f.amount || !f.paid_on) { setGalat('Isi jumlah dan tanggal bayarnya.'); return; }
    setSibuk(true); setGalat('');
    try {
      const { id } = await uploadOfflineDocument(c.id, 'PAYMENT_PROOF', bukti);
      onSelesai(await addOfflinePayment({ ...f, id: c.id, amount: Number(f.amount), document_id: id, request_key: kunci.current }));
    } catch (e) { setGalat(kalimat(e, 'Pembayaran belum tersimpan. Coba lagi.')); } finally { setSibuk(false); }
  };
  return (
    <Lembar buka={buka} onTutup={onTutup} judul="Catat pembayaran premi" labelTutup="Tutup" sisi kaki={<Tombol jenis="utama" sibuk={sibuk} onClick={() => void kirim()}>Simpan pembayaran</Tombol>}>
      <div className="mj-tumpuk">
        <p className="mj-hal__catatan">Sisa premi {rupiah(sisa)}. Cicilan dicatat satu per satu.</p>
        <Kolom label="Jumlah dibayar" nama="bayar" wajib>{(p) => <Uang {...p} nilai={f.amount} onUbah={(v) => set('amount', v)} />}</Kolom>
        <Kolom label="Tanggal di bukti bayar" nama="tgl-bayar" wajib>{(p) => <input {...p} type="date" max={hariIni()} value={f.paid_on} onChange={(e) => set('paid_on', e.target.value)} />}</Kolom>
        <Kolom label="Dibayar ke" nama="ke" wajib>{(p) => <select {...p} value={f.payee} onChange={(e) => set('payee', e.target.value)}><option value="SUREPATH">Rekening SurePath</option><option value="INSURER">Langsung ke asuransi</option></select>}</Kolom>
        <Kolom label="Yang membayar" nama="siapa" wajib>{(p) => <select {...p} value={f.payer_kind} onChange={(e) => set('payer_kind', e.target.value)}>{Object.entries(PAYERS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>}</Kolom>
        <Kolom label="Nama di bukti bayar" nama="nama-bayar">{(p) => <input {...p} value={f.payer_name} maxLength={160} onChange={(e) => set('payer_name', e.target.value)} />}</Kolom>
        <Kolom label="Nomor rujukan bank" nama="rujukan">{(p) => <input {...p} value={f.bank_reference} maxLength={80} onChange={(e) => set('bank_reference', e.target.value)} />}</Kolom>
        <Jatuhkan judul={bukti ? bukti.name : 'Pilih bukti bayar'} ket={bukti ? 'Pilih lagi untuk mengganti' : 'Foto atau PDF, paling besar 10 MB'} onPilih={setBukti} />
        <Galat>{galat}</Galat>
      </div>
    </Lembar>
  );
};

/** Lembar satu alasan, dipakai kembalikan, tolak, tanya mitra, dan tolak pembayaran. */
const LembarAlasan: React.FC<{ buka: boolean; judul: string; ket: string; tombol: string; bahaya?: boolean; label?: string; siap: string[]; onTutup: () => void; onKirim: (alasan: string) => Promise<void> }> = ({ buka, judul, ket, tombol, bahaya, label = 'Alasan', siap, onTutup, onKirim }) => {
  const [v, setV] = useState('');
  const [sibuk, setSibuk] = useState(false);
  const [galat, setGalat] = useState('');
  useEffect(() => { if (buka) { setV(''); setGalat(''); } }, [buka]);
  const kirim = async () => { setSibuk(true); setGalat(''); try { await onKirim(v.trim()); } catch (e) { setGalat(kalimat(e)); } finally { setSibuk(false); } };
  return (
    <Lembar buka={buka} onTutup={onTutup} judul={judul} labelTutup="Tutup" kaki={<Tombol jenis={bahaya ? 'bahaya' : 'utama'} sibuk={sibuk} disabled={v.trim().length < 5} onClick={() => void kirim()}>{tombol}</Tombol>}>
      <div className="mj-tumpuk">
        <p className="mj-hal__catatan">{ket}</p>
        <div className="mj-keping" role="group" aria-label="Kalimat siap pakai">{siap.map((x) => <button key={x} type="button" aria-pressed={v === x} onClick={() => setV(x)}>{x}</button>)}</div>
        <label className="mj-isian">{label}<textarea rows={3} maxLength={500} value={v} onChange={(e) => setV(e.target.value)} /></label>
        <Galat>{galat}</Galat>
      </div>
    </Lembar>
  );
};

const RincianPolis: React.FC<{ id: string; onKembali: () => void; onUbah: (c: OfflineCase) => void; onBerubah: () => void; onGanti: (c: OfflineCase) => void }> = ({ id, onKembali, onUbah, onBerubah, onGanti }) => {
  const toast = useToast();
  const [samar] = useSamarAdmin();
  const uang = (n: number | null | undefined) => maskAmount(rupiah(n), samar);
  const [c, setC] = useState<OfflineCase | null>(null);
  const [gagal, setGagal] = useState('');
  const [buka, setBuka] = useState<Buka>('');
  const [sibuk, setSibuk] = useState('');
  const [galat, setGalat] = useState('');
  const [bayarIkut, setBayarIkut] = useState(true);
  const [ditolak, setDitolak] = useState<OfflinePayment | null>(null);
  const [kabar, setKabar] = useState({ channel: 'WHATSAPP', note: '', occurred_on: '', for_agent: false });
  const [lepas, setLepas] = useState({ received_on: '', reference: '' });
  const [batal, setBatal] = useState<{ kind: 'SALAH_CATAT' | 'POLIS_BATAL'; reason: string }>({ kind: 'SALAH_CATAT', reason: '' });

  const muat = useCallback(async () => { try { setC(await getOfflinePolicy(id)); setGagal(''); } catch (e) { setGagal(kalimat(e, 'Catatan belum bisa dimuat.')); } }, [id]);
  useEffect(() => { void muat(); }, [muat]);
  const terima = (x: OfflineCase, pesan: string) => { setC(x); setBuka(''); setGalat(''); toast.success(pesan); onBerubah(); };
  const jalankan = async (nama: string, kerja: () => Promise<OfflineCase>, pesan: string) => {
    setSibuk(nama); setGalat('');
    try { terima(await kerja(), pesan); } catch (e) { setGalat(kalimat(e)); void muat(); } finally { setSibuk(''); }
  };

  if (!c) return <div className="mj-wadah mj-hal">{gagal ? <Kosong gagal ikon="policy" judul="Catatan belum bisa dimuat" isi={gagal} tombol={{ label: 'Coba lagi', onPilih: () => void muat(), utama: true }} /> : <Kerangka angka label="Memuat catatan polis" />}</div>;
  const can = c.can!;
  const st = offlineState(c);
  const tahap = tahapKe(c);
  const mati = ['REJECTED', 'CANCELLED'].includes(c.status);
  const tungguSaya = c.payments.filter((p) => p.status === 'PENDING' && !p.mine);
  const pdf = c.documents.filter((d) => d.kind === 'POLICY');
  const sisa = Math.max(0, c.total_premium - c.paid_total);

  /** Panel atas: satu hal yang ditunggu, dan dari siapa. */
  const giliran = () => {
    if (c.status === 'SUBMITTED') {
      return (
        <Kertas lapis={can.decide} judul={can.decide ? 'Periksa, lalu putuskan' : 'Menunggu penyetuju'}>
          <p>{can.decide ? `Dicatat ${c.people?.submitted ?? 'tim SurePath'}. Cocokkan angka di bawah dengan berkas polisnya.`
            : can.decide_blocked === 'SELF' ? 'Anda ikut mencatat, jadi orang lain yang menyetujui.'
              : can.decide_blocked === 'EXCEPTION' ? 'Tarifnya di luar menu Produk, jadi Master Admin atau Direktur Keuangan yang memutuskan.' : 'Master Admin atau Manajer Keuangan yang menyetujui.'}</p>
          {c.warnings?.map((w) => <p key={w} className="mj-ingat"><AlertTriangle size={17} aria-hidden /><span>{w}</span></p>)}
          {can.decide && <>
            <dl className="mj-tiga"><div><dt>Total premi</dt><dd>{uang(c.total_premium)}</dd></div><div><dt>Komisi {c.agent?.name}</dt><dd>{uang(c.commission_amount)}</dd></div><div><dt>Koin</dt><dd>{koin(c.coin_reward)}</dd></div></dl>
            {c.commission_rate_source === 'EXCEPTION' && <p className="mj-hal__catatan">Alasan tarif {persen(c.commission_rate)}: {c.commission_rate_reason}</p>}
            <DaftarBerkas berkas={pdf} />
            {tungguSaya.length > 0 && <label className="mj-centang"><input type="checkbox" checked={bayarIkut} onChange={(e) => setBayarIkut(e.target.checked)} /><span>Bukti bayar {uang(tungguSaya.reduce((n, p) => n + p.amount, 0))} sudah saya cocokkan dan ikut disetujui</span></label>}
            <Galat>{galat}</Galat>
            <div className="mj-aksi">
              <Tombol jenis="utama" sibuk={sibuk === 'setuju'} disabled={!!sibuk} onClick={() => void jalankan('setuju', () => decideOfflinePolicy(c.id, c.version, 'APPROVE', '', bayarIkut ? tungguSaya.map((p) => p.id) : []), 'Polis masuk produksi mitra.')}>Setujui dan masukkan ke produksi</Tombol>
              <Tombol disabled={!!sibuk} onClick={() => setBuka('kembali')}>Kembalikan</Tombol>
              <Tombol disabled={!!sibuk} onClick={() => setBuka('tolak')}>Tolak</Tombol>
            </div>
          </>}
        </Kertas>
      );
    }
    if (c.status === 'CANCEL_REQUESTED') {
      return (
        <Kertas lapis={can.decide_cancel} judul="Pembatalan diminta">
          <p>{c.people?.cancel_requested ?? 'Tim SurePath'}: {c.cancel_reason}</p>
          <p className="mj-hal__catatan">Bila disetujui, komisi {uang(c.commission_amount)} dan {koin(c.coin_reward)} dibalik dari dompet mitra. Riwayatnya tetap tersimpan.</p>
          <Galat>{galat}</Galat>
          {can.decide_cancel ? <div className="mj-aksi"><Tombol jenis="bahaya" sibuk={sibuk === 'batal'} disabled={!!sibuk} onClick={() => void jalankan('batal', () => decideCancelOffline(c.id, true), 'Catatan dibatalkan.')}>Setujui pembatalan</Tombol><Tombol disabled={!!sibuk} onClick={() => void jalankan('jadi', () => decideCancelOffline(c.id, false), 'Catatan tetap berlaku.')}>Tetap berlaku</Tombol></div> : <p className="mj-hal__catatan">Orang lain yang memutuskan.</p>}
        </Kertas>
      );
    }
    if (can.edit) {
      const laporan = c.status === 'REPORTED';
      return (
        <Kertas lapis judul={laporan ? 'Laporan mitra, lengkapi dulu' : c.status === 'RETURNED' ? 'Perlu diperbaiki' : c.status === 'NEEDS_AGENT' ? 'Menunggu mitra melengkapi' : 'Belum diajukan'}>
          {c.status === 'RETURNED' && c.decision_note && <p>{c.people?.decided}: {c.decision_note}</p>}
          <p>{c.missing?.length ? `Masih kurang: ${c.missing.map((m) => m.label.toLowerCase()).join(', ')}.` : 'Isiannya lengkap dan siap diajukan ke orang kedua.'}</p>
          <Galat>{galat}</Galat>
          <div className="mj-aksi">
            {c.missing?.length ? null : <Tombol jenis="utama" sibuk={sibuk === 'ajukan'} disabled={!!sibuk} onClick={() => void jalankan('ajukan', () => submitOfflinePolicy(c.id, c.version), 'Diajukan ke penyetuju.')}>Ajukan ke penyetuju</Tombol>}
            <Tombol jenis={c.missing?.length ? 'utama' : undefined} onClick={() => onUbah(c)}><Pencil size={17} aria-hidden />{laporan ? 'Lengkapi' : 'Ubah isian'}</Tombol>
            {laporan && <Tombol onClick={() => setBuka('tanya')}>Tanya mitra</Tombol>}
          </div>
        </Kertas>
      );
    }
    if (tungguSaya.length > 0 && c.status === 'APPROVED') {
      return (
        <Kertas lapis judul="Pastikan pembayarannya">
          <p>Cocokkan dengan mutasi rekening atau kabar asuransi, bukan dari foto buktinya saja.</p>
          {tungguSaya.map((p) => (
            <div key={p.id} className="mj-tawar">
              <header><div><b>{PAYERS[p.payer_kind]}{p.payer_name ? `, ${p.payer_name}` : ''}</b><small>{tanggal(p.paid_at)}, {p.payee === 'INSURER' ? 'langsung ke asuransi' : 'ke rekening SurePath'}{p.bank_reference ? `, rujukan ${p.bank_reference}` : ''}. Dicatat {p.by}.</small></div><strong>{uang(p.amount)}</strong></header>
              <div className="mj-aksi"><Tombol jenis="utama" sibuk={sibuk === p.id} disabled={!!sibuk} onClick={() => void jalankan(p.id, () => decideOfflinePayment(p.id, true), 'Pembayaran dipastikan.')}>Sudah masuk</Tombol><Tombol disabled={!!sibuk} onClick={() => { setDitolak(p); setBuka('tolakBayar'); }}>Belum masuk</Tombol></div>
            </div>
          ))}
          <Galat>{galat}</Galat>
        </Kertas>
      );
    }
    if (c.status === 'APPROVED' && c.order?.payment_status !== 'PAID') {
      return <Kertas judul="Menunggu premi"><p>{c.pending_total > 0 ? `${uang(c.pending_total)} sudah dicatat dan menunggu dipastikan orang lain.` : `Sisa ${uang(sisa)}. Komisi mitra cair setelah premi lunas.`}</p>{can.pay && <div className="mj-aksi"><Tombol jenis="utama" onClick={() => setBuka('bayar')}><Plus size={17} aria-hidden />Catat pembayaran</Tombol></div>}</Kertas>;
    }
    if (c.order?.earnings_hold) {
      return <Kertas lapis={can.release} judul="Komisi mitra ditahan"><p>Premi dibayar langsung ke asuransi. Komisi {uang(c.commission_amount)} cair setelah komisi dari asuransi masuk ke SurePath.</p>{can.release ? <div className="mj-aksi"><Tombol jenis="utama" onClick={() => setBuka('lepas')}>Komisi asuransi sudah masuk</Tombol></div> : <p className="mj-hal__catatan">Orang lain yang memastikannya.</p>}</Kertas>;
    }
    if (c.order?.commission_credited_at) {
      const ditarik = c.drawn.parts.reduce((n, p) => n + p.amount, 0);
      return <Kertas judul="Komisi sudah masuk dompet mitra"><p>{ditarik ? `${uang(ditarik)} sudah ditarik, ${uang(c.drawn.left)} masih di dompet.` : `${uang(c.commission_amount)} dan ${koin(c.coin_reward)} belum ditarik.`}</p></Kertas>;
    }
    if (c.status === 'CANCELLED') {
      return (
        <Kertas lapis={!!c.commission_shortfall} judul="Catatan ini dibatalkan">
          <p>{c.cancel_reason}</p>
          {!!c.commission_shortfall && <p className="mj-ingat"><AlertTriangle size={17} aria-hidden /><span>{uang(c.commission_shortfall)} komisi sudah ditarik mitra sebelum dibatalkan dan perlu diselesaikan dengan mitra.</span></p>}
          {c.cancel_kind === 'SALAH_CATAT' && <div className="mj-aksi"><Tombol jenis="utama" onClick={() => onGanti(c)}>Catat ulang yang benar</Tombol></div>}
        </Kertas>
      );
    }
    return <Kertas judul={c.source === 'AGENT' ? 'Laporan mitra ditolak' : `Catatan ${st.label.toLowerCase()}`}><p>{c.decision_note}</p></Kertas>;
  };

  return (
    <div className="mj-wadah mj-hal mj-pm">
      <Tombol kecil jenis="polos" onClick={onKembali}><ArrowLeft size={17} aria-hidden />Kembali ke daftar</Tombol>
      {gagal && <GagalSegar isi="Data terbaru belum bisa dimuat." label="Coba lagi" onUlang={() => void muat()} />}
      <header className="mj-pm__kepala">
        <div><h2>{c.client_name}</h2><p>{[PRODUCT_LINES[c.product_line].label, c.insurer_name, c.policy_number].filter(Boolean).join(' · ')}</p></div>
        <em data-nada={st.nada}>{st.label}</em>
      </header>
      {!mati && <ol className="mj-jalur" aria-label="Perjalanan polis ini">{TAHAP.map((t, i) => { const di = i < tahap ? 'lewat' : i === tahap ? 'kini' : undefined; return <li key={t} data-di={di} aria-current={di === 'kini' ? 'step' : undefined}><i aria-hidden="true" /><span>{t}</span></li>; })}</ol>}
      <div className="mj-kolom" data-kolom="isi">
        <div className="mj-tumpuk">
          {giliran()}
          <section className="mj-lbr" aria-label="Uang">
            <header><h2>Uang</h2>{can.pay && c.status !== 'APPROVED' && <Tombol kecil onClick={() => setBuka('bayar')}><Plus size={16} aria-hidden />Catat pembayaran</Tombol>}</header>
            {!c.base_premium ? <p className="mj-hal__catatan">Premi dan komisinya terhitung setelah isiannya dilengkapi.</p> : <Data baris={[
              ['Total premi', uang(c.total_premium)], ['Sudah dipastikan masuk', uang(c.paid_total)], c.pending_total > 0 && ['Menunggu dipastikan', uang(c.pending_total)], sisa > 0 && c.paid_total > 0 && ['Sisa premi', uang(sisa)],
              [`Komisi mitra, ${persen(c.commission_rate)}`, uang(c.commission_amount)], ['Koin mitra', koin(c.coin_reward)],
              c.insurer_commission_rate != null && [`Komisi untuk SurePath, ${persen(c.insurer_commission_rate)}`, uang(Math.round(((c.base_premium ?? 0) + c.addon_premium) * Number(c.insurer_commission_rate)))],
            ]} />}
            {c.payments.length > 0 && <ul className="mj-bayar">{c.payments.map((p) => <li key={p.id}><span><b>{tanggal(p.paid_at)}</b><small>{PAYERS[p.payer_kind]}{p.payer_name ? `, ${p.payer_name}` : ''}, {p.payee === 'INSURER' ? 'langsung ke asuransi' : 'ke rekening SurePath'}</small>{p.status === 'FAILED' && p.decision_note && <small>{p.decision_note}</small>}</span><span><strong>{uang(p.amount)}</strong><em data-nada={STATUS_BAYAR[p.status]?.nada}>{STATUS_BAYAR[p.status]?.label ?? p.status}</em></span></li>)}</ul>}
          </section>
          <section className="mj-lbr" aria-label="Isi polis">
            <header><h2>Isi polis</h2></header>
            <Data baris={[
              ['Mitra', [c.agent?.name, c.agent?.agent_code].filter(Boolean).join(', ')], ['Produk', c.product_name], [PRODUCT_LINES[c.product_line].objek, c.object_name], ['Alamat', c.object_address],
              ['Nilai pertanggungan', c.sum_insured && uang(c.sum_insured)], ['Masa perlindungan', c.start_date && (c.end_date ? `${tanggal(c.start_date)} sampai ${tanggal(c.end_date)}` : `Mulai ${tanggal(c.start_date)}`)], ['Terbit', c.issued_date && tanggal(c.issued_date)],
              ['Telepon', c.client_phone], ['Nomor order', c.order?.order_number], ['Nomor catatan', c.case_number],
            ]} />
            <Seksi judul="Berkas"><DaftarBerkas berkas={c.documents} kosong="Belum ada berkas." /></Seksi>
          </section>
          {can.edit && <Tombol jenis="polos" onClick={() => setBuka('tutup')}>{c.source === 'AGENT' ? 'Bukan polis SurePath? Tolak laporan ini' : 'Tidak jadi dipakai? Tutup catatan ini'}</Tombol>}
          {can.cancel && <Tombol jenis="polos" onClick={() => setBuka('batal')}>Ada yang salah? Batalkan catatan ini</Tombol>}
        </div>
        <section className="mj-lbr" aria-label="Yang sudah terjadi">
          <header><div><h2>Yang sudah terjadi</h2><p>Dari laporan sampai komisi ditarik.</p></div><Tombol kecil onClick={() => setBuka('kabar')}><Plus size={16} aria-hidden />Kabar</Tombol></header>
          <Linimasa c={c} />
        </section>
      </div>

      <LembarBayar c={c} buka={buka === 'bayar'} onTutup={() => setBuka('')} onSelesai={(x) => terima(x, 'Pembayaran dicatat. Orang lain yang memastikan.')} />
      <LembarAlasan buka={buka === 'kembali'} judul="Kembalikan ke pencatat" ket="Pencatat memperbaiki lalu mengajukan lagi. Mitra tidak melihat alasan ini." tombol="Kembalikan" siap={['Angka premi tidak sama dengan polis', 'Berkas polis kurang jelas', 'Tarif komisi perlu alasan lebih lengkap']} onTutup={() => setBuka('')} onKirim={async (v) => terima(await decideOfflinePolicy(c.id, c.version, 'RETURN', v), 'Dikembalikan ke pencatat.')} />
      <LembarAlasan buka={buka === 'tolak'} judul="Tolak catatan ini" ket={c.source === 'AGENT' ? 'Mitra melihat alasan ini dan bisa melapor lagi.' : 'Nomor polisnya bisa dicatat lagi nanti.'} tombol="Tolak" bahaya siap={['Polis ini bukan ditutup lewat SurePath', 'Berkas polis tidak sah']} onTutup={() => setBuka('')} onKirim={async (v) => terima(await decideOfflinePolicy(c.id, c.version, 'REJECT', v), 'Catatan ditolak.')} />
      <LembarAlasan buka={buka === 'tutup'} judul={c.source === 'AGENT' ? 'Tolak laporan ini' : 'Tutup catatan ini'} ket={c.source === 'AGENT' ? 'Mitra melihat alasan ini dan bisa melapor lagi.' : 'Catatannya tetap tersimpan, dan nomor polisnya bisa dicatat lagi.'} tombol={c.source === 'AGENT' ? 'Tolak laporan' : 'Tutup catatan'} bahaya siap={c.source === 'AGENT' ? ['Polis ini bukan ditutup lewat SurePath', 'Polis ini sudah tercatat'] : ['Polis ini sudah tercatat', 'Nasabah tidak jadi menutup polis']} onTutup={() => setBuka('')} onKirim={async (v) => terima(await closeOfflinePolicy(c.id, c.version, v), c.source === 'AGENT' ? 'Laporan ditolak.' : 'Catatan ditutup.')} />
      <LembarAlasan buka={buka === 'tanya'} judul="Tanya mitra" ket="Mitra menerima kabar di aplikasinya." tombol="Kirim ke mitra" label="Yang ditanyakan" siap={['Mohon kirim foto polis yang lebih jelas', 'Mohon kirim bukti bayar premi']} onTutup={() => setBuka('')} onKirim={async (v) => terima(await askAgentOffline(c.id, v), 'Pertanyaan dikirim ke mitra.')} />
      <LembarAlasan buka={buka === 'tolakBayar'} judul="Pembayaran belum masuk" ket={`${rupiah(ditolak?.amount)} tidak dihitung sebagai premi.`} tombol="Tandai belum masuk" siap={['Belum terlihat di mutasi rekening', 'Jumlahnya tidak sama dengan bukti']} onTutup={() => setBuka('')} onKirim={async (v) => { if (ditolak) terima(await decideOfflinePayment(ditolak.id, false, v), 'Pembayaran ditandai belum masuk.'); }} />
      <Lembar buka={buka === 'kabar'} onTutup={() => setBuka('')} judul="Catat kabar" labelTutup="Tutup" kaki={<Tombol jenis="utama" sibuk={sibuk === 'kabar'} disabled={kabar.note.trim().length < 3} onClick={() => void jalankan('kabar', () => addOfflineNote({ id: c.id, ...kabar }), 'Kabar dicatat.').then(() => setKabar((x) => ({ ...x, note: '' })))}>Simpan</Tombol>}>
        <div className="mj-tumpuk">
          <div className="mj-keping" role="group" aria-label="Lewat apa">{Object.entries(CHANNELS).map(([k, v]) => <button key={k} type="button" aria-pressed={kabar.channel === k} onClick={() => setKabar((x) => ({ ...x, channel: k }))}>{v}</button>)}</div>
          <label className="mj-isian">Isi kabar<textarea rows={4} maxLength={2000} value={kabar.note} onChange={(e) => setKabar((x) => ({ ...x, note: e.target.value }))} placeholder="Mis. nasabah setuju dengan penawaran dan minta polis dikirim lewat email" /></label>
          <Kolom label="Kapan" nama="kabar-tgl" ket="Kosongkan bila hari ini.">{(p) => <input {...p} type="date" max={hariIni()} value={kabar.occurred_on} onChange={(e) => setKabar((x) => ({ ...x, occurred_on: e.target.value }))} />}</Kolom>
          <label className="mj-centang"><input type="checkbox" checked={kabar.for_agent} onChange={(e) => setKabar((x) => ({ ...x, for_agent: e.target.checked }))} /><span>Mitra boleh melihat kabar ini</span></label>
          <Galat>{buka === 'kabar' ? galat : ''}</Galat>
        </div>
      </Lembar>
      <Lembar buka={buka === 'lepas'} onTutup={() => setBuka('')} judul="Komisi asuransi sudah masuk" labelTutup="Tutup" kaki={<Tombol jenis="utama" sibuk={sibuk === 'lepas'} disabled={!lepas.received_on || lepas.reference.trim().length < 3} onClick={() => void jalankan('lepas', () => releaseOfflineCommission(c.id, lepas.received_on, lepas.reference), 'Komisi mitra cair ke dompetnya.')}>Cairkan komisi mitra</Tombol>}>
        <div className="mj-tumpuk">
          <Kolom label="Tanggal masuk" nama="lepas-tgl" wajib>{(p) => <input {...p} type="date" max={hariIni()} value={lepas.received_on} onChange={(e) => setLepas((x) => ({ ...x, received_on: e.target.value }))} />}</Kolom>
          <Kolom label="Rujukan mutasi atau tagihan" nama="lepas-ref" wajib>{(p) => <input {...p} value={lepas.reference} maxLength={200} onChange={(e) => setLepas((x) => ({ ...x, reference: e.target.value }))} />}</Kolom>
          <Galat>{buka === 'lepas' ? galat : ''}</Galat>
        </div>
      </Lembar>
      <Lembar buka={buka === 'batal'} onTutup={() => setBuka('')} judul="Batalkan catatan ini" labelTutup="Tutup" kaki={<Tombol jenis="bahaya" sibuk={sibuk === 'mintabatal'} disabled={batal.reason.trim().length < 10} onClick={() => void jalankan('mintabatal', () => requestCancelOffline(c.id, batal.kind, batal.reason), 'Pembatalan menunggu disetujui orang lain.')}>Minta pembatalan</Tombol>}>
        <div className="mj-tumpuk">
          <div className="mj-pilihan" role="radiogroup" aria-label="Kenapa dibatalkan">
            {([['SALAH_CATAT', 'Salah catat', 'Polisnya sah, isinya yang keliru. Dicatat ulang setelah ini.'], ['POLIS_BATAL', 'Polisnya batal', 'Nasabah atau asuransi membatalkan polis.']] as const).map(([k, a, b]) => <button key={k} type="button" role="radio" aria-checked={batal.kind === k} onClick={() => setBatal((x) => ({ ...x, kind: k }))}><span>{a}<small>{b}</small></span>{batal.kind === k && <Check size={18} aria-hidden />}</button>)}
          </div>
          <label className="mj-isian">Penjelasan<textarea rows={3} maxLength={500} value={batal.reason} onChange={(e) => setBatal((x) => ({ ...x, reason: e.target.value }))} placeholder="Paling sedikit 10 huruf" /></label>
          <p className="mj-hal__catatan">Setelah disetujui orang lain, komisi dan koinnya dibalik. Catatan lama tetap ada.</p>
          <Galat>{buka === 'batal' ? galat : ''}</Galat>
        </div>
      </Lembar>
    </div>
  );
};

export default RincianPolis;

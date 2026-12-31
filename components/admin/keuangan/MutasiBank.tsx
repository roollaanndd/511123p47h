// Mutasi bank: unggah PDF atau CSV, lalu Pathy mencarikan pasangan tiap baris di
// pembukuan. Tidak ada yang dibukukan sebelum orang menyetujuinya.
import React, { useMemo, useState } from 'react';
import { ArrowRight, FileUp } from 'lucide-react';
import { batalkanCocok, cariUlang, cocokkanMutasi, mintaButir, mintaMutasi, mintaRingkasan, simpanMutasi } from '../../../services/akuntansi/api';
import type { ButirTerbuka, MutasiBaris, Rekening } from '../../../services/akuntansi/tipe';
import { bolehCatat, NAMA_KELOMPOK } from '../../../services/akuntansi/kalimat';
import { hariIniWib, namaTanggal, tanggalPendek } from '../../../services/akuntansi/periode';
import { bacaBerkasMutasi } from '../../../services/akuntansi/bacaBerkas';
import { SKOR_YAKIN } from '../../../supabase/functions/_shared/accounting/cocok';
import type { HasilMutasi } from '../../../supabase/functions/_shared/accounting/mutasi';
import { AngkaRingkas, GagalSegar, Grup, Kosong, KotakCari } from '../../shared/meja/Halaman';
import Lembar from '../../shared/meja/Lembar';
import { Data, Tombol } from '../../shared/meja/Meja';
import { PaperIcon } from '../../shared/meja/ikon';
import { AlatAdmin } from '../meja/BerandaAdmin';
import BerkasMutasi from './BerkasMutasi';
import { BelumAda, kalimat, PenyediaMasukUlang, useMuat, useTindakan, useUang } from './bersama';

const TINDAKAN: Record<string, string> = { BIAYA_BANK: 'Catat sebagai biaya bank', BUNGA: 'Catat sebagai bunga bank', PAJAK_BUNGA: 'Catat sebagai pajak bunga', PINDAH: 'Pindah antar rekening sendiri', TAHAN: 'Simpan sebagai belum dikenali' };

/** Unggah: berkas dibaca dan diperiksa di perangkat ini dulu, hasilnya diperlihatkan, baru disimpan. */
const Unggah: React.FC<{ rekening: Rekening[]; onSelesai: () => void }> = ({ rekening, onSelesai }) => {
  const uang = useUang();
  const { sibuk, lakukan } = useTindakan();
  const [bank, setBank] = useState(rekening[0]?.id ?? '');
  const [berkas, setBerkas] = useState<File | null>(null);
  const [isi, setIsi] = useState<HasilMutasi | null>(null);
  const [galat, setGalat] = useState('');
  const [sandi, setSandi] = useState<{ nilai: string; perlu: boolean }>({ nilai: '', perlu: false });
  const [membaca, setMembaca] = useState(false);
  const [rentang, setRentang] = useState({ from: '', to: '' });
  const baca = async (f: File, kata = '') => {
    setBerkas(f); setIsi(null); setGalat(''); setMembaca(true);
    try {
      const h = await bacaBerkasMutasi(f, kata);
      setIsi(h); setSandi({ nilai: '', perlu: false }); setRentang({ from: h.from, to: h.to });
      // Pilih rekening yang cocok dengan empat angka terakhir di berkasnya.
      const kena = h.accountDigits && rekening.find((r) => h.accountDigits!.endsWith(r.last4));
      if (kena) setBank(kena.id);
    } catch (e) {
      if (e instanceof Error && e.name === 'PerluSandi') { setSandi((s) => ({ ...s, perlu: true })); if (kata) setGalat('Kata sandi berkasnya belum cocok.'); } else setGalat(kalimat(e));
    }
    setMembaca(false);
  };
  const pilihan = rekening.find((r) => r.id === bank);
  // Sebagian CSV tidak menulis periodenya. Pengunggah menyebutnya, supaya hari tanpa transaksi pun tidak dianggap hilang.
  const tanyaRentang = !!isi && !isi.rentangTertulis, dari = isi && !tanyaRentang ? isi.from : rentang.from, sampai = isi && !tanyaRentang ? isi.to : rentang.to;
  const lubang = !!isi && !!pilihan?.next_from && dari > pilihan.next_from, rentangSalah = !!isi && (!dari || !sampai || dari > isi.from || sampai < isi.to);
  const beda = !!isi?.accountDigits && !!pilihan && !isi.accountDigits.endsWith(pilihan.last4);
  return (
    <div className="ku-form">
      <label className="mj-isian">Rekening<select value={bank} onChange={(e) => setBank(e.target.value)}>{rekening.map((r) => <option key={r.id} value={r.id}>{r.name}, {r.bank_code} berakhiran {r.last4}</option>)}</select>{pilihan?.next_from && <small>Unggahan berikutnya mulai {namaTanggal(pilihan.next_from)}.</small>}</label>
      <label className="mj-jatuh">
        <FileUp size={24} aria-hidden />
        <span>{membaca ? 'Membaca berkas' : berkas?.name ?? 'Pilih atau seret mutasi dari bank'}</span>
        <small>PDF atau CSV, paling besar 10 MB</small>
        <input type="file" accept="application/pdf,.csv,text/csv" onChange={(e) => { const f = e.target.files?.[0]; if (f) void baca(f); e.target.value = ''; }} />
      </label>
      {sandi.perlu && berkas && (
        <form className="ku-form" onSubmit={(e) => { e.preventDefault(); void baca(berkas, sandi.nilai); }}>
          <label className="mj-isian">Kata sandi berkas dari bank<input type="password" autoComplete="off" value={sandi.nilai} onChange={(e) => setSandi({ perlu: true, nilai: e.target.value })} /><small>Hanya dipakai di perangkat ini untuk membuka berkasnya. Tidak dikirim ke mana pun.</small></label>
          <Tombol type="submit" sibuk={membaca} disabled={!sandi.nilai}>Buka berkas</Tombol>
        </form>
      )}
      {galat && <div className="mj-galat" role="alert">{galat}</div>}
      {isi && (
        <>
          <Data baris={[!tanyaRentang && ['Periode', `${namaTanggal(isi.from)} sampai ${namaTanggal(isi.to)}`], ['Transaksi', String(isi.lines.length)], ['Saldo awal', uang.penuh(isi.opening)], ['Saldo akhir', uang.penuh(isi.closing)], ['Pemeriksaan', 'Saldo awal dan semua transaksi sama dengan saldo akhir']]} />
          {tanyaRentang && <div className="ku-form__dua"><label className="mj-isian">Diunduh dari tanggal<input type="date" value={rentang.from} max={isi.from} onChange={(e) => setRentang({ ...rentang, from: e.target.value })} /><small>Berkas ini tidak menulis periodenya</small></label><label className="mj-isian">Sampai tanggal<input type="date" value={rentang.to} min={isi.to} max={hariIniWib()} onChange={(e) => setRentang({ ...rentang, to: e.target.value })} /></label></div>}
          {beda && <div className="mj-galat" role="alert">Nomor rekening di berkas ini bukan rekening yang dipilih.</div>}
          {lubang && !beda && <div className="mj-galat" role="alert">Ada hari yang terlewat. Unduh mutasi mulai {namaTanggal(pilihan!.next_from!)}.</div>}
          <Tombol jenis="utama" sibuk={sibuk === 'simpan'} disabled={!bank || beda || lubang || rentangSalah} onClick={async () => { const h = await lakukan('simpan', () => simpanMutasi(bank, berkas!, isi, tanyaRentang ? rentang : undefined), (x) => `${x.new} transaksi tersimpan, ${x.suggested} sudah ada pasangannya`); if (h) onSelesai(); }}>Simpan dan cari pasangannya</Tombol>
        </>
      )}
    </div>
  );
};

const namaButir = (b: ButirTerbuka) => b.nama[0] ?? b.asuransi ?? b.nomor ?? b.memo;
/** Memo sering sudah menyebut namanya: jangan diulang. */
const sebutButir = (b: ButirTerbuka) => (b.memo.toLowerCase().includes(namaButir(b).toLowerCase()) ? b.memo : `${b.memo}, ${namaButir(b)}`);

/** Memilih sendiri pasangannya, atau mencatat baris ini sebagai hal lain. */
const Rincian: React.FC<{ l: MutasiBaris; butir: ButirTerbuka[]; sibuk: string; batas: number; onCocok: (l: MutasiBaris, aksi: string, items?: Array<{ id: string; amount: number }>) => void }> = ({ l, butir, sibuk, batas, onCocok }) => {
  const uang = useUang();
  const arah = l.amount > 0 ? 'MASUK' : 'KELUAR', nilai = Math.abs(l.amount);
  const [cari, setCari] = useState('');
  const [pilih, setPilih] = useState<Set<string>>(() => new Set(l.suggestion?.butir.map((b) => b.id)));
  const layak = useMemo(() => butir.filter((b) => b.arah === arah).sort((a, b) => Number(pilih.has(b.id)) - Number(pilih.has(a.id)) || Math.abs(a.nilai - nilai) - Math.abs(b.nilai - nilai)), [butir, arah]); // eslint-disable-line react-hooks/exhaustive-deps
  const kata = cari.trim().toLowerCase();
  const tampil = layak.filter((b) => !kata || [b.memo, b.nomor, b.asuransi, ...b.nama].some((x) => x?.toLowerCase().includes(kata)) || String(b.nilai).includes(kata.replace(/\D/g, '') || '~')).slice(0, 30);
  const jumlah = layak.filter((b) => pilih.has(b.id)).reduce((n, b) => n + b.nilai, 0);
  const selisih = arah === 'MASUK' ? jumlah - nilai : nilai - jumlah;
  const besar = nilai > batas, lain = [...(besar ? [] : arah === 'MASUK' ? ['BUNGA'] : ['BIAYA_BANK', 'PAJAK_BUNGA']), 'PINDAH', 'TAHAN'];
  return (
    <>
      <Data baris={[['Keterangan bank', l.description], ['Tanggal', namaTanggal(l.date)], [l.amount > 0 ? 'Uang masuk' : 'Uang keluar', uang.penuh(nilai)], ['Kelompok', NAMA_KELOMPOK[l.category]]]} />
      <KotakCari nilai={cari} onUbah={setCari} petunjuk="Cari nama, nomor order, atau nilai" labelHapus="Hapus kata pencarian" />
      {tampil.length ? (
        <div className="mj-kartu ku-daftar-centang" data-rata="">
          {tampil.map((b) => (
            <label key={b.id} className="ku-centang">
              <input type="checkbox" checked={pilih.has(b.id)} onChange={() => setPilih((s) => { const n = new Set(s); if (!n.delete(b.id)) n.add(b.id); return n; })} />
              <span>{namaButir(b)}<small>{[b.memo, tanggalPendek(b.tanggal)].join(', ')}</small></span><strong>{uang.penuh(b.nilai)}</strong>
            </label>
          ))}
        </div>
      ) : <p className="mj-sepi">Tidak ada catatan yang menunggu dengan kata itu.</p>}
      {pilih.size > 0 && <p aria-live="polite">{selisih === 0 ? 'Jumlahnya sama persis.' : selisih > 0 ? `Selisih ${uang.penuh(selisih)} dicatat sebagai biaya ${arah === 'MASUK' ? 'penyedia' : 'bank'}.` : `Masih ${arah === 'MASUK' ? 'kurang' : 'lebih'} ${uang.penuh(-selisih)}.`}</p>}
      <Tombol jenis="utama" sibuk={sibuk === l.id} disabled={!pilih.size || selisih < 0} onClick={() => onCocok(l, 'PASANGKAN', layak.filter((b) => pilih.has(b.id)).map((b) => ({ id: b.id, amount: b.nilai })))}>Cocokkan yang dipilih</Tombol>
      <h3>Atau catat sebagai</h3>
      <div className="mj-aksi">{lain.filter((a) => !(a === 'TAHAN' && l.status === 'DITAHAN')).map((a) => <Tombol key={a} kecil disabled={!!sibuk} onClick={() => onCocok(l, a)}>{TINDAKAN[a]}</Tombol>)}</div>
      {besar && <p>{arah === 'MASUK' ? 'Bunga' : 'Biaya bank'} di atas {uang.penuh(batas)} dicatat dulu di Catat dan setujui, supaya disetujui orang lain.</p>}
    </>
  );
};

const BarisMutasi: React.FC<{ l: MutasiBaris; butir: Map<string, ButirTerbuka>; sibuk: string; bisa: boolean; onSetuju: () => void; onBuka: () => void }> = ({ l, butir, sibuk, bisa, onSetuju, onBuka }) => {
  const uang = useUang();
  const s = l.suggestion, yakin = !!s && s.skor >= SKOR_YAKIN;
  const isi = s?.butir.map((b) => butir.get(b.id)).filter((x): x is ButirTerbuka => !!x) ?? [];
  const judul = !s ? 'Belum ada pasangannya' : s.aksi !== 'PASANGKAN' ? TINDAKAN[s.aksi] : isi.length > 1 ? `${isi.length} catatan, ${namaButir(isi[0])} dan lainnya` : isi[0] ? sebutButir(isi[0]) : 'Pasangannya sudah dipakai';
  return (
    <div className="ku-mut">
      <div className="ku-mut__bank"><b>{l.description}</b><small>{tanggalPendek(l.date)}, {NAMA_KELOMPOK[l.category].toLowerCase()}</small></div>
      <div className="ku-mut__nilai" data-masuk={l.amount > 0 ? '' : undefined}>{l.amount > 0 ? '+' : '-'}{uang.penuh(Math.abs(l.amount))}</div>
      <div className="ku-mut__saran" data-nada={!s ? 'kosong' : yakin ? undefined : 'emas'}><b>{judul}</b><small>{s ? s.alasan.join('. ') : l.status === 'DITAHAN' ? 'Tersimpan sebagai belum dikenali.' : 'Pathy tidak menebak bila tidak yakin.'}</small></div>
      {bisa && <div className="ku-mut__aksi">
        {s && (s.aksi !== 'PASANGKAN' || isi.length === s.butir.length) && <Tombol kecil jenis={yakin ? 'utama' : undefined} sibuk={sibuk === l.id} disabled={!!sibuk && sibuk !== l.id} onClick={onSetuju}>Setujui</Tombol>}
        <Tombol kecil jenis={s ? 'polos' : undefined} disabled={!!sibuk} onClick={onBuka}>{s ? 'Ubah' : 'Pilih sendiri'}</Tombol>
      </div>}
    </div>
  );
};

const Isi: React.FC<{ onMenu: (id: string) => void }> = ({ onMenu }) => {
  const [bank, setBank] = useState('');
  const m = useMuat(async () => {
    const [ringkasan, mutasi, butir] = await Promise.all([mintaRingkasan(), mintaMutasi({ status: 'TERBUKA', limit: 500 }), mintaButir()]);
    return { rekening: ringkasan.banks.filter((b) => b.active), tingkat: ringkasan.level, saya: ringkasan.me, batas: ringkasan.settings.direct_bank_limit, mutasi, butir };
  }, 'mutasi');
  const { sibuk, lakukan } = useTindakan();
  const uang = useUang();
  const [unggah, setUnggah] = useState(false);
  const [buka, setBuka] = useState<MutasiBaris | null>(null);
  const [selesai, setSelesai] = useState(false), [arsip, setArsip] = useState(false);
  const [semua, setSemua] = useState(false), [panjang, setPanjang] = useState(false);
  const peta = useMemo(() => new Map((m.data?.butir ?? []).map((b) => [b.id, b])), [m.data]);
  if (!m.data) return <div className="mj-wadah mj-hal"><BelumAda m={m} angka label="Memuat mutasi bank" /></div>;
  const { rekening, mutasi, butir, tingkat, saya, batas } = m.data, belumPasti = rekening.reduce((n, r) => n + (r.unconfirmed ?? 0), 0), bisa = bolehCatat(tingkat);
  if (!rekening.length) return <div className="mj-wadah mj-hal"><Grup><Kosong ikon="bank" judul="Belum ada rekening bank" isi="Daftarkan rekening SurePath dulu. Yang disimpan hanya empat angka terakhirnya." tombol={{ label: 'Buka pengaturan pembukuan', onPilih: () => onMenu('acc_settings'), utama: true }} /></Grup></div>;
  const baris = mutasi.rows.filter((l) => !bank || l.bank_account_id === bank);
  const lengkap = (l: MutasiBaris) => !!l.suggestion && (l.suggestion.aksi !== 'PASANGKAN' || l.suggestion.butir.every((b) => peta.has(b.id)));
  const yakin = baris.filter((l) => lengkap(l) && l.suggestion!.skor >= SKOR_YAKIN), ragu = baris.filter((l) => lengkap(l) && l.suggestion!.skor < SKOR_YAKIN), kosong = baris.filter((l) => !lengkap(l));
  const cocok = async (l: MutasiBaris, aksi: string, items: Array<{ id: string; amount: number }> = [], skor?: number) => {
    if (await lakukan(l.id, () => cocokkanMutasi(l.id, aksi, items, skor), 'Mutasi dibukukan') === null) return;
    setBuka(null); void m.ulang();
  };
  const setuju = (l: MutasiBaris) => cocok(l, l.suggestion!.aksi, l.suggestion!.butir, l.suggestion!.skor);
  const setujuSemua = async () => {
    const jadi = await lakukan('semua', async () => { let n = 0; for (const l of yakin) { await cocokkanMutasi(l.id, l.suggestion!.aksi, l.suggestion!.butir, l.suggestion!.skor); n++; } return n; }, (n) => `${n} mutasi dibukukan`);
    setSemua(false); void m.ulang(); return jadi;
  };
  const daftar = (list: MutasiBaris[]) => list.map((l) => <BarisMutasi key={l.id} l={l} butir={peta} sibuk={sibuk} bisa={bisa} onSetuju={() => void setuju(l)} onBuka={() => setBuka(l)} />);
  // Yang yakin cukup dilihat beberapa, supaya yang perlu keputusan tidak terdorong jauh ke bawah.
  const tampilYakin = panjang ? yakin : yakin.slice(0, 6);
  return (
    <div className="mj-wadah mj-hal">
      {m.gagal && <GagalSegar isi="Data terbaru belum bisa dimuat. Yang tampil adalah data terakhir." label="Coba lagi" onUlang={() => void m.ulang()} />}
      <AngkaRingkas label="Rekening" angka={rekening.map((r) => ({ id: r.id, label: `${r.name}, ${r.bank_code} ${r.last4}`, nilai: r.balance === null ? 'Belum ada mutasi' : uang.ringkas(r.balance), ket: r.until ? `Sampai ${namaTanggal(r.until)}${r.open_lines ? `, ${r.open_lines} belum selesai` : ''}` : 'Unggah mutasi pertamanya', aktif: bank === r.id, onPilih: () => setBank((v) => (v === r.id ? '' : r.id)) }))} />
      <div className="mj-saring-alat ku-alat">
        {bisa ? <Tombol jenis="utama" onClick={() => setUnggah(true)}><FileUp size={18} aria-hidden />Unggah mutasi</Tombol> : <span />}
        <div className="mj-kepala__alat"><Tombol onClick={() => setArsip(true)}>Berkas{belumPasti > 0 && <span className="ku-hitung" aria-label={`, ${belumPasti} belum dipastikan`}>{belumPasti}</span>}</Tombol><Tombol onClick={() => setSelesai(true)}>Yang sudah selesai</Tombol><AlatAdmin menyegarkan={m.memuat} diperbarui={m.pada} onUlang={() => void m.ulang()} /></div>
      </div>
      {yakin.length > 0 && <Grup judul="Pathy yakin" hitung={yakin.length} alat={bisa && yakin.length > 1 && <Tombol kecil disabled={!!sibuk} onClick={() => setSemua(true)}>Setujui semuanya<ArrowRight size={16} aria-hidden /></Tombol>}>{daftar(tampilYakin)}{yakin.length > tampilYakin.length && <button type="button" className="ku-lagi" onClick={() => setPanjang(true)}>Lihat {yakin.length - tampilYakin.length} lainnya</button>}</Grup>}
      {ragu.length > 0 && <Grup judul="Perlu Anda pastikan" hitung={ragu.length}>{daftar(ragu)}</Grup>}
      {kosong.length > 0 && <Grup judul="Belum ada pasangannya" hitung={kosong.length} alat={bisa && <Tombol kecil jenis="polos" sibuk={sibuk === 'ulang'} disabled={!!sibuk} onClick={async () => { if (await lakukan('ulang', cariUlang, 'Pathy sudah mencari lagi')) void m.ulang(); }}>Cari lagi</Tombol>}>{daftar(kosong)}</Grup>}
      {mutasi.total > mutasi.rows.length && <p>Menampilkan {mutasi.rows.length} dari {mutasi.total.toLocaleString('id-ID')} mutasi yang terbuka. Sisanya muncul setelah ini selesai.</p>}
      {!baris.length && <Grup><Kosong ikon="check" judul="Semua mutasi sudah dibukukan" isi="Unggah mutasi berikutnya kapan saja. Berkas yang sama tidak akan tercatat dua kali." /></Grup>}
      <Lembar buka={unggah} onTutup={() => setUnggah(false)} judul="Unggah mutasi" labelTutup="Tutup">{unggah && <Unggah rekening={rekening} onSelesai={() => { setUnggah(false); void m.ulang(); }} />}</Lembar>
      <Lembar buka={!!buka} onTutup={() => setBuka(null)} judul="Cari pasangannya" labelTutup="Tutup">{buka && <Rincian key={buka.id} l={buka} butir={butir} sibuk={sibuk} batas={batas} onCocok={(l, a, i) => void cocok(l, a, i)} />}</Lembar>
      <Lembar buka={semua} onTutup={() => setSemua(false)} judul={`Setujui ${yakin.length} mutasi?`} labelTutup="Batal" kaki={<Tombol jenis="utama" sibuk={sibuk === 'semua'} onClick={() => void setujuSemua()}>Ya, bukukan {yakin.length} mutasi</Tombol>}>
        <div className="ku-pathy"><PaperIcon name="check" size={40} /><p>Nilai dan buktinya cocok untuk semuanya. Yang keliru masih bisa dibatalkan, dan pembatalannya ikut tercatat.</p></div>
        <Data baris={[['Uang masuk', uang.penuh(yakin.filter((l) => l.amount > 0).reduce((n, l) => n + l.amount, 0))], ['Uang keluar', uang.penuh(-yakin.filter((l) => l.amount < 0).reduce((n, l) => n + l.amount, 0))]]} />
      </Lembar>
      <Selesai buka={selesai} onTutup={() => setSelesai(false)} bolehBatal={tingkat >= 3} onBerubah={() => void m.ulang()} />
      <BerkasMutasi buka={arsip} onTutup={() => setArsip(false)} rekening={rekening} saya={saya} tingkat={tingkat} onBerubah={() => void m.ulang()} />
    </div>
  );
};

const Selesai: React.FC<{ buka: boolean; onTutup: () => void; bolehBatal: boolean; onBerubah: () => void }> = ({ buka, onTutup, bolehBatal, onBerubah }) => {
  const m = useMuat(() => (buka ? mintaMutasi({ status: 'SELESAI', limit: 50 }) : Promise.resolve({ total: 0, rows: [] })), buka ? 'buka' : 'tutup');
  const uang = useUang();
  const { sibuk, lakukan } = useTindakan();
  const [batal, setBatal] = useState(''); const [alasan, setAlasan] = useState('');
  return (
    <Lembar buka={buka} onTutup={onTutup} judul="Mutasi yang sudah dibukukan" labelTutup="Tutup">
      {!m.data ? <BelumAda m={m} label="Memuat mutasi" baris={4} /> : !m.data.rows.length ? <p className="mj-sepi">Belum ada.</p> : m.data.rows.map((l) => (
        <div key={l.id} className="mj-kertas" data-tenang="">
          <h3>{l.description}</h3><p>{tanggalPendek(l.date)}, {l.amount > 0 ? 'masuk' : 'keluar'} {uang.penuh(Math.abs(l.amount))}</p>
          {bolehBatal && (batal === l.id
            ? <div className="ku-form"><label className="mj-isian">Alasannya<input value={alasan} maxLength={200} onChange={(e) => setAlasan(e.target.value)} placeholder="Contoh: salah pilih nasabah" /></label><Tombol kecil sibuk={sibuk === l.id} disabled={alasan.trim().length < 5} onClick={async () => { if (await lakukan(l.id, () => batalkanCocok(l.id, alasan), 'Pencocokan dibatalkan') === null) return; setBatal(''); setAlasan(''); void m.ulang(); onBerubah(); }}>Batalkan pencocokan</Tombol></div>
            : <div className="mj-aksi"><Tombol kecil onClick={() => { setBatal(l.id); setAlasan(''); }}>Ini keliru</Tombol></div>)}
        </div>
      ))}
    </Lembar>
  );
};

const MutasiBank: React.FC<{ onMenu: (id: string) => void }> = (p) => <PenyediaMasukUlang><Isi {...p} /></PenyediaMasukUlang>;
export default MutasiBank;

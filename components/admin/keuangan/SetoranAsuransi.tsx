// Setoran premi ke asuransi dan komisi yang harus diterima dari mereka. Nilainya
// selalu dari buku: di sini orang hanya memilih polis mana yang ikut.
import React, { useMemo, useState } from 'react';
import { buatPermintaan, mintaPengaturan, mintaUmur, pratinjauPermintaan } from '../../../services/akuntansi/api';
import { bolehCatat } from '../../../services/akuntansi/kalimat';
import type { AturanAsuransi, JenisPermintaan, Pratinjau, Umur } from '../../../services/akuntansi/tipe';
import { umurPerAsuransi } from '../../../services/akuntansi/laporan';
import { hariIniWib, tanggalPendek } from '../../../services/akuntansi/periode';
import { AngkaRingkas, GagalSegar, Grup, Kosong } from '../../shared/meja/Halaman';
import Lembar from '../../shared/meja/Lembar';
import { Data, Tombol } from '../../shared/meja/Meja';
import { AlatAdmin } from '../meja/BerandaAdmin';
import { BelumAda, IsianUang, kunciBaru, PenyediaMasukUlang, useMuat, useTindakan, useUang } from './bersama';

type Sisi = 'premi' | 'komisi';

const BuatSetoran: React.FC<{ sisi: Sisi; polis: Umur[]; komisi: Map<string, number>; aturan?: AturanAsuransi; onSelesai: () => void }> = ({ sisi, polis, komisi, aturan, onSelesai }) => {
  const uang = useUang();
  const { sibuk, lakukan } = useTindakan();
  const bisaPotong = sisi === 'premi' && polis.every((p) => komisi.has(p.order_id) || p.amount < 0);
  const [potong, setPotong] = useState(bisaPotong && aturan?.commission_mode === 'DIPOTONG');
  const total = polis.reduce((n, p) => n + p.amount, 0);
  const totalKomisi = sisi === 'komisi' ? total : potong ? polis.reduce((n, p) => n + (komisi.get(p.order_id) ?? 0), 0) : 0;
  const [pph, setPph] = useState<number | null>(null), [ppn, setPpn] = useState<number | null>(null);
  const pajakPph = pph ?? Math.round(totalKomisi * (aturan?.pph23_rate ?? 0)), pajakPpn = ppn ?? Math.round(totalKomisi * (aturan?.vat_rate ?? 0));
  const [tanggal, setTanggal] = useState(hariIniWib());
  const [cek, setCek] = useState<Pratinjau | null>(null);
  const [kunci] = useState(kunciBaru);
  const jenis: JenisPermintaan = sisi === 'premi' ? 'SETORAN' : 'KOMISI_MASUK';
  const isi = { insurer_id: polis[0].insurer_id, order_ids: polis.map((p) => p.order_id), ...(sisi === 'premi' ? { offset_commission: potong } : {}), ...(totalKomisi ? { pph23: pajakPph, vat: pajakPpn } : {}) };
  const bersih = sisi === 'premi' ? total - totalKomisi + (totalKomisi ? pajakPph + pajakPpn : 0) : total - pajakPph - pajakPpn;
  const nama = polis[0].insurer_name ?? 'asuransi';
  const kalimatSetuju = (p: Pratinjau) => (p.need_approvals > 1 ? `Butuh ${p.need_approvals} orang untuk menyetujui, salah satunya Master Admin.` : p.need_senior ? 'Butuh persetujuan Master Admin.' : 'Butuh persetujuan satu orang lain.');
  return (
    <div className="ku-form">
      <Data baris={[['Asuransi', nama], ['Polis', String(polis.length)], [sisi === 'premi' ? 'Premi' : 'Komisi', uang.penuh(total)], totalKomisi > 0 && sisi === 'premi' && ['Dipotong komisi SurePath', uang.penuh(totalKomisi)]]} />
      {bisaPotong && <label className="ku-centang"><input type="checkbox" checked={potong} onChange={(e) => { setPotong(e.target.checked); setCek(null); }} /><span>Potong komisi SurePath dari setoran ini<small>Hanya bila perjanjian dengan {nama} memang begitu.</small></span></label>}
      {totalKomisi > 0 && <div className="ku-form__dua"><IsianUang label="PPh 23 yang dipotong asuransi" nilai={pajakPph} onUbah={(n) => { setPph(n ?? 0); setCek(null); }} /><IsianUang label="PPN yang dipungut asuransi" nilai={pajakPpn} onUbah={(n) => { setPpn(n ?? 0); setCek(null); }} /></div>}
      <label className="mj-isian">Tanggal {sisi === 'premi' ? 'transfer' : 'uang masuk'}<input type="date" value={tanggal} max={hariIniWib()} onChange={(e) => { setTanggal(e.target.value); setCek(null); }} /></label>
      <Data baris={[[sisi === 'premi' ? 'Yang ditransfer ke asuransi' : 'Yang masuk ke rekening', <strong key="n">{uang.penuh(bersih)}</strong>]]} />
      {cek && <p>{kalimatSetuju(cek)} Mutasi banknya dicocokkan setelah uangnya {sisi === 'premi' ? 'keluar' : 'masuk'}.</p>}
      {cek
        ? <Tombol jenis="utama" sibuk={sibuk === 'kirim'} onClick={async () => { if (await lakukan('kirim', () => buatPermintaan({ kind: jenis, date: tanggal, memo: `${sisi === 'premi' ? 'Setoran premi ke' : 'Komisi dari'} ${nama}`, payload: isi, client_key: kunci }), 'Permintaan dikirim untuk disetujui')) onSelesai(); }}>Kirim untuk disetujui</Tombol>
        : <Tombol jenis="utama" sibuk={sibuk === 'cek'} disabled={bersih <= 0 || !tanggal} onClick={async () => { const p = await lakukan('cek', () => pratinjauPermintaan(jenis, tanggal, isi)); if (p) setCek(p); }}>Lanjutkan</Tombol>}
    </div>
  );
};

const Isi: React.FC = () => {
  const uang = useUang();
  const [sisi, setSisi] = useState<Sisi>('premi');
  const [pilih, setPilih] = useState<Set<string>>(new Set());
  const [buka, setBuka] = useState<Umur[] | null>(null);
  const [penuh, setPenuh] = useState<Set<string>>(new Set());
  const m = useMuat(async () => { const [premi, komisi, atur] = await Promise.all([mintaUmur('UTANG_PREMI'), mintaUmur('PIUTANG_KOMISI'), mintaPengaturan()]); return { premi, komisi, bisa: bolehCatat(atur.my_level), aturan: new Map(atur.insurers.map((a) => [a.insurer_id, a])) }; }, 'setoran');
  const list = useMemo(() => (m.data ? m.data[sisi].filter((u) => u.amount !== 0) : []), [m.data, sisi]);
  const grup = useMemo(() => umurPerAsuransi(list), [list]);
  const komisi = useMemo(() => new Map((m.data?.komisi ?? []).map((k) => [k.order_id, k.amount])), [m.data]);
  if (!m.data) return <div className="mj-wadah mj-hal"><BelumAda m={m} angka label="Memuat setoran" /></div>;
  const jml = (l: Umur[]) => l.reduce((n, u) => n + u.amount, 0);
  const ganti = (s: Sisi) => { setSisi(s); setPilih(new Set()); };
  const telat = m.data.premi.filter((u) => u.overdue);
  return (
    <div className="mj-wadah mj-hal">
      {m.gagal && <GagalSegar isi="Data terbaru belum bisa dimuat. Yang tampil adalah data terakhir." label="Coba lagi" onUlang={() => void m.ulang()} />}
      <AngkaRingkas label="Setoran dan komisi" angka={[
        { id: 'premi', label: 'Premi yang harus disetor', nilai: uang.ringkas(jml(m.data.premi)), ket: `${m.data.premi.length} polis`, aktif: sisi === 'premi', onPilih: () => ganti('premi') },
        { id: 'telat', label: 'Lewat tenggat', nilai: uang.ringkas(jml(telat)), ket: telat.length ? `${telat.length} polis` : 'Tidak ada', nada: telat.length ? 'merah' : undefined },
        { id: 'komisi', label: 'Komisi yang belum diterima', nilai: uang.ringkas(jml(m.data.komisi)), ket: `${m.data.komisi.length} polis`, aktif: sisi === 'komisi', onPilih: () => ganti('komisi') },
      ]} />
      <div className="mj-saring-alat ku-alat"><div className="mj-srg" role="group" aria-label="Yang ditampilkan">{([['premi', 'Premi ke asuransi'], ['komisi', 'Komisi dari asuransi']] as Array<[Sisi, string]>).map(([id, l]) => <button key={id} type="button" aria-pressed={sisi === id} onClick={() => ganti(id)}>{l}</button>)}</div><div className="mj-kepala__alat"><AlatAdmin menyegarkan={m.memuat} diperbarui={m.pada} onUlang={() => void m.ulang()} /></div></div>
      {grup.map((g) => {
        const isi = list.filter((u) => u.insurer_id === g.insurer_id), bebas = isi.filter((u) => !u.pending), dipilih = bebas.filter((u) => pilih.has(u.order_id));
        const tampil = penuh.has(g.insurer_id) ? isi : isi.slice(0, 6), lewat = bebas.filter((u) => u.overdue), usul = lewat.length ? [...lewat, ...bebas.filter((u) => u.amount < 0)] : bebas;
        const tandai = (l: Umur[]) => setPilih((s) => new Set([...[...s].filter((x) => !isi.some((u) => u.order_id === x)), ...l.map((u) => u.order_id)]));
        const hari = m.data!.aturan.get(g.insurer_id)?.[sisi === 'premi' ? 'remit_days' : 'commission_days'];
        return (
          <section key={g.insurer_id} className="mj-lbr ku-asuransi" aria-label={g.nama}>
            <header>
              <div><h2>{g.nama}</h2><p>{uang.penuh(g.total)}, {g.order} polis. {hari ? `Tenggat ${hari} hari setelah polis terbit.` : 'Tenggatnya belum diisi di pengaturan.'}</p></div>
              {m.data!.bisa && <div className="mj-aksi">
                {dipilih.length > 0
                  ? <><Tombol kecil jenis="polos" onClick={() => tandai([])}>Batal pilih</Tombol><Tombol kecil jenis="utama" onClick={() => setBuka(dipilih)}>{sisi === 'premi' ? 'Setor' : 'Terima'} {uang.ringkas(jml(dipilih))}</Tombol></>
                  : <>{lewat.length > 0 && lewat.length < bebas.length && <Tombol kecil jenis="polos" onClick={() => tandai(bebas)}>Pilih semua</Tombol>}<Tombol kecil disabled={!bebas.length} onClick={() => tandai(usul)}>{lewat.length ? `Pilih ${lewat.length} yang lewat tenggat` : 'Pilih semua'}</Tombol></>}
              </div>}
            </header>
            <div>
              <div className="ku-umur" role="img" aria-label={`Sampai 7 hari ${uang.penuh(g.ember[0])}, 8 sampai 30 hari ${uang.penuh(g.ember[1])}, 31 sampai 60 hari ${uang.penuh(g.ember[2])}, lebih dari 60 hari ${uang.penuh(g.ember[3])}`}>{g.ember.map((n, i) => <i key={i} style={{ flexGrow: n, display: n ? undefined : 'none' }} />)}</div>
            </div>
            <div className="mj-kartu ku-daftar-centang" data-rata="">
              {tampil.map((u) => (
                <label key={u.order_id} className="ku-centang">
                  <input type="checkbox" disabled={u.pending || !m.data!.bisa} checked={pilih.has(u.order_id)} onChange={() => setPilih((s) => { const n = new Set(s); if (!n.delete(u.order_id)) n.add(u.order_id); return n; })} />
                  <span>{u.client_name ?? u.order_number}<small>{[u.order_number, u.amount < 0 ? 'polis batal, mengurangi setoran' : `terbit ${tanggalPendek(u.since)}`].filter(Boolean).join(', ')}{u.pending ? ', menunggu persetujuan' : ''}{u.overdue && <span className="mj-telat">, lewat {u.days - (hari ?? 0)} hari</span>}</small></span><strong>{uang.penuh(u.amount)}</strong>
                </label>
              ))}
              {isi.length > tampil.length && <Tombol kecil jenis="polos" onClick={() => setPenuh((s) => new Set([...s, g.insurer_id]))}>Tampilkan {isi.length - tampil.length} polis lainnya</Tombol>}
            </div>
          </section>
        );
      })}
      {!grup.length && <Grup><Kosong ikon="check" judul={sisi === 'premi' ? 'Semua premi sudah disetor' : 'Semua komisi sudah diterima'} /></Grup>}
      <Lembar buka={!!buka} onTutup={() => setBuka(null)} judul={sisi === 'premi' ? 'Setor premi' : 'Terima komisi'} labelTutup="Tutup">{buka && <BuatSetoran sisi={sisi} polis={buka} komisi={komisi} aturan={m.data.aturan.get(buka[0].insurer_id)} onSelesai={() => { setBuka(null); setPilih(new Set()); void m.ulang(); }} />}</Lembar>
    </div>
  );
};

const SetoranAsuransi: React.FC = () => <PenyediaMasukUlang><Isi /></PenyediaMasukUlang>;
export default SetoranAsuransi;

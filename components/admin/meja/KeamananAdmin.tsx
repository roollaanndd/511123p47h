// Keamanan Admin (v2.96.0). Hanya angka yang benar-benar dihitung server: siapa
// yang sedang aktif dan kapan orang terakhir aktif. Hitungan "login gagal" dan
// "blokir login" dari versi lama dihapus, karena isinya hanya catatan browser
// yang sedang dipakai, bukan keadaan aplikasi.
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { mintaKeamanan, type KeamananServer } from '../../../services/adminBerkas';
import { kalimatOnline, kelompokAktif } from '../../../services/keamananAdmin';
import { getOnlineUsers, type OnlineUsersResult } from '../../../services/supabaseService';
import { AngkaRingkas, Baris, GagalSegar, GrafikBulan, Grup, Kerangka, Kosong } from '../../shared/meja/Halaman';
import { kapan } from '../../shared/meja/format';
import { useAdmin } from './PanelAdmin';
import { MENU } from './menuAdmin';

/** Menu yang dibuka setelah ada yang perlu diperiksa. */
const LANJUT = ['signup_log', 'activity_log', 'user_mgmt', 'account_deletions'];
const SETIAP = 60_000;

const KeamananAdmin: React.FC = () => {
  const { bukaMenu, bolehMenu } = useAdmin();
  const [isi, setIsi] = useState<{ data: KeamananServer; pada: number } | null>(null);
  const [online, setOnline] = useState<OnlineUsersResult | null>(null);
  const [gagal, setGagal] = useState(false);
  const [sibuk, setSibuk] = useState(true);
  const [pilih, setPilih] = useState<string | null>(null);

  const muat = useCallback(async () => {
    setSibuk(true);
    try {
      setIsi({ data: await mintaKeamanan(), pada: Date.now() });
      setGagal(false);
    } catch {
      setGagal(true);
    } finally {
      setSibuk(false);
    }
    getOnlineUsers().then(setOnline).catch(() => setOnline(null));
  }, []);
  useEffect(() => {
    void muat();
    const ulang = setInterval(() => { if (!document.hidden) void muat(); }, SETIAP);
    return () => clearInterval(ulang);
  }, [muat]);

  const jendela = useMemo(() => (isi ? kelompokAktif(isi.data.sesi, isi.pada) : []), [isi]);
  const total = jendela.reduce((n, j) => n + j.nilai, 0);
  const aktif = jendela.find((j) => j.kunci === pilih) ?? [...jendela].reverse().find((j) => j.nilai > 0) ?? jendela[jendela.length - 1];
  const orang = kalimatOnline(online);
  const lanjut = LANJUT.filter(bolehMenu);

  if (!isi) {
    return (
      <div className="mj-wadah mj-hal">
        {gagal
          ? <Grup><Kosong gagal ikon="lock" judul="Data keamanan belum bisa dimuat" isi="Periksa koneksi internet Anda, lalu coba lagi." tombol={{ label: 'Coba lagi', onPilih: () => void muat(), utama: true, sibuk }} /></Grup>
          : <Kerangka angka baris={3} label="Memuat data keamanan" />}
      </div>
    );
  }
  return (
    <div className="mj-wadah mj-hal">
      {gagal && <GagalSegar isi="Data terbaru belum bisa dimuat. Yang tampil adalah data terakhir." label="Coba lagi" onUlang={() => void muat()} />}
      <AngkaRingkas
        label="Ringkasan keamanan"
        angka={[
          { id: 'kini', label: 'Sedang aktif', nilai: String(isi.data.aktif), ket: '5 menit terakhir' },
          { id: 'hari', label: 'Aktif sehari ini', nilai: String(total), ket: '24 jam terakhir' },
          { id: 'akhir', label: 'Terakhir ada yang aktif', nilai: isi.data.terakhir ? kapan(isi.data.terakhir, false, isi.pada) : 'Belum ada' },
        ]}
      />
      <section className="mj-lbr" aria-labelledby="aman-jam">
        <header>
          <div><h2 id="aman-jam">Kapan orang terakhir aktif</h2><p>{orang || 'Setiap orang dihitung sekali, di jam terakhir aplikasinya dibuka.'}</p></div>
          <button type="button" className="mj-bulat" onClick={() => void muat()} disabled={sibuk} aria-label="Perbarui"><RefreshCw size={18} className={sibuk ? 'mj-putar' : ''} aria-hidden /></button>
        </header>
        {total > 0 && aktif ? (
          <>
            <p className="mj-batang__baca" aria-live="polite"><b>{aktif.nilai} orang</b><span>{aktif.panjang}</span></p>
            <GrafikBulan bulan={jendela} aktif={aktif.kunci} onPilih={setPilih} label="Orang menurut jam terakhir aktif" teks={(n) => `${n} orang`} />
          </>
        ) : <p className="mj-sepi">Belum ada yang membuka aplikasi dalam 24 jam terakhir.</p>}
      </section>
      {lanjut.length > 0 && (
        <Grup judul="Periksa lebih jauh">
          {lanjut.map((id) => <Baris key={id} ikon={MENU[id].ikon} judul={MENU[id].label} ket={MENU[id].ket} onBuka={() => bukaMenu(id)} />)}
        </Grup>
      )}
      <p className="mj-sepi">Percobaan masuk mitra yang ditolak ada di Log pendaftaran. Untuk aplikasi lain, catatannya ada di Supabase Auth.</p>
    </div>
  );
};

export default KeamananAdmin;

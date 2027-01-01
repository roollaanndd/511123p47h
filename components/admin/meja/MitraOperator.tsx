// Menu Mitra untuk Operator: mencari mitra, melihat datanya, dan memeriksa foto
// verifikasinya. Tier, komisi, saldo, dan akses akun tetap di Admin.
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { daftarMitra } from '../../../services/adminBerkas';
import { berkasMitra, type MitraDaftar } from '../../../services/berkasAdmin';
import { matchesAgentQuery } from '../agentDirectory';
import { Baris, GagalSegar, Grup, Halaman, Kerangka, Kosong, KotakCari, SaringKeping } from '../../shared/meja/Halaman';
import { Data, Tombol } from '../../shared/meja/Meja';
import Lembar from '../../shared/meja/Lembar';
import { tanggal } from '../../shared/meja/format';
import { FotoVerifikasi } from './FotoVerifikasi';

type Saring = 'semua' | 'menunggu' | 'aktif';
const LANGKAH = 40;
const statusMitra = (m: MitraDaftar) => (m.verified ? 'Aktif' : berkasMitra(m).perlu ? 'Perlu diperiksa' : berkasMitra(m).status);

const MitraOperator: React.FC<{ onBerkas: (id: string) => void }> = ({ onBerkas }) => {
  const [daftar, setDaftar] = useState<MitraDaftar[] | null>(null);
  const [gagal, setGagal] = useState(false);
  const [cari, setCari] = useState('');
  const [saring, setSaring] = useState<Saring>('semua');
  const [batas, setBatas] = useState(LANGKAH);
  const [buka, setBuka] = useState<MitraDaftar | null>(null);

  const muat = useCallback(async () => {
    setGagal(false);
    try { setDaftar(await daftarMitra()); } catch { setGagal(true); }
  }, []);
  useEffect(() => { void muat(); }, [muat]);
  useEffect(() => { setBatas(LANGKAH); }, [cari, saring]);

  const semua = useMemo(() => daftar ?? [], [daftar]);
  const cocok = useMemo(
    () => semua.filter((m) => (saring === 'semua' || (saring === 'aktif') === !!m.verified) && matchesAgentQuery(m, cari)),
    [semua, saring, cari],
  );
  const tutup = useCallback(() => setBuka(null), []);
  const aktif = semua.filter((m) => m.verified).length;

  return (
    <Halaman judul="Mitra" ket="Data mitra dan foto verifikasinya. Tier, komisi, dan akses akun diurus Admin." idJudul="mitra-operator">
      {gagal && daftar && <GagalSegar isi="Daftar mitra belum bisa diperbarui." label="Coba lagi" onUlang={() => void muat()} />}
      {daftar === null ? (
        gagal
          ? <Grup><Kosong gagal ikon="network" judul="Daftar mitra belum bisa dimuat" isi="Periksa koneksi internet Anda, lalu coba lagi." tombol={{ label: 'Coba lagi', onPilih: () => void muat(), utama: true }} /></Grup>
          : <Kerangka label="Memuat daftar mitra" />
      ) : (
        <>
          <KotakCari nilai={cari} onUbah={setCari} petunjuk="Cari nama, kode, atau nomor HP" labelHapus="Hapus pencarian" />
          <SaringKeping<Saring>
            label="Saring mitra" nilai={saring} semua="semua" onPilih={setSaring}
            pilihan={[{ id: 'semua', label: 'Semua' }, { id: 'menunggu', label: 'Belum disetujui', hitung: semua.length - aktif }, { id: 'aktif', label: 'Aktif', hitung: aktif }]}
          />
          {cocok.length === 0
            ? <Grup><Kosong ikon="network" judul={semua.length ? 'Tidak ada mitra yang cocok' : 'Belum ada mitra'} isi={semua.length ? 'Ubah kata pencarian atau saringannya.' : 'Mitra yang mendaftar langsung muncul di sini.'} /></Grup>
            : (
              <Grup judul="Mitra" hitung={cocok.length}>
                {cocok.slice(0, batas).map((m) => (
                  <Baris
                    key={m.id} ikon="profile" judul={m.name || 'Tanpa nama'} ket={[m.agent_code, m.phone].filter(Boolean).join(' · ') || m.email}
                    status={statusMitra(m)} nada={m.verified ? 'ok' : 'emas'} onBuka={() => setBuka(m)}
                  />
                ))}
                {cocok.length > batas && <div className="mj-aksi" style={{ padding: 14 }}><Tombol onClick={() => setBatas((n) => n + LANGKAH)}>Tampilkan lagi</Tombol></div>}
              </Grup>
            )}
        </>
      )}
      <Lembar
        buka={!!buka} onTutup={tutup} judul={buka?.name || 'Mitra'} labelTutup="Tutup" sisi
        kaki={buka && !buka.verified ? <Tombol jenis="utama" onClick={() => { const id = berkasMitra(buka).id; tutup(); onBerkas(id); }}>Buka pendaftarannya</Tombol> : undefined}
      >
        {buka && (
          <>
            <Data baris={[
              ['Status', statusMitra(buka)], ['Kode mitra', buka.agent_code], ['Telepon', buka.phone], ['Email', buka.email],
              ['Mendaftar', tanggal(buka.created_at)], ['Nomor perjanjian', buka.agreement?.agreement_no ?? (buka.agreement?.accepted_at ? 'Sudah ditandatangani' : 'Belum ditandatangani')],
            ]} />
            <FotoVerifikasi agentId={buka.id} />
          </>
        )}
      </Lembar>
    </Halaman>
  );
};

export default MitraOperator;

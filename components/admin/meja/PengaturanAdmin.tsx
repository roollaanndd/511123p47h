// Pengaturan Admin (v2.96.0): salinan data yang terkunci kata sandi dan menu
// yang tampil untuk tiap peran.
//
// Yang dihapus dari versi lama: katalog produk, saklar modul, dan logo. Ketiganya
// hanya tersimpan di browser yang dipakai, jadi mitra dan nasabah tidak pernah
// melihat perubahannya. Produk diatur di Produk dan harga.
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Download, Plus } from 'lucide-react';
import { UserRole } from '../../../types';
import { defaultPermissionsFor, PERMISSION_MENU_IDS, SP_ROLE_PERMISSIONS_KEY } from '../navigation';
import { downloadBackup, listBackups, MIN_BACKUP_PASSPHRASE, performBackup, type BackupMeta } from '../../../services/backupService';
import { bacaAkses, samaIsi, type AksesPeran } from '../../../services/keamananAdmin';
import { Baris, Grup, Kerangka, Kosong } from '../../shared/meja/Halaman';
import { Galat, Tombol } from '../../shared/meja/Meja';
import { PaperIcon } from '../../shared/meja/ikon';
import { tanggalJam, ukuranFile } from '../../shared/meja/format';
import Lembar from '../../shared/meja/Lembar';
import { useToast } from '../../ui/Toast';
import { MENU, SUSUNAN } from './menuAdmin';

/* ── Salinan data ────────────────────────────────────────────────────────── */

const BuatSalinan: React.FC<{ buka: boolean; onTutup: () => void; onJadi: (ukuran: number) => void }> = ({ buka, onTutup, onJadi }) => {
  const [sandi, setSandi] = useState('');
  const [ulang, setUlang] = useState('');
  const [sibuk, setSibuk] = useState(false);
  const [galat, setGalat] = useState('');
  useEffect(() => { if (!buka) { setSandi(''); setUlang(''); setGalat(''); } }, [buka]);
  const beda = ulang.length > 0 && sandi !== ulang;
  const siap = sandi.length >= MIN_BACKUP_PASSPHRASE && sandi === ulang;
  const tutup = () => { if (!sibuk) onTutup(); };

  const kirim = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!siap || sibuk) return;
    setSibuk(true); setGalat('');
    const hasil = await performBackup(sandi);
    setSibuk(false);
    if (hasil.success) { onJadi(hasil.sizeBytes); onTutup(); return; }
    console.error('performBackup:', hasil.error);
    setGalat('Salinan belum tersimpan. Periksa koneksi Anda, lalu coba lagi.');
  };

  return (
    <Lembar
      buka={buka} onTutup={tutup} judul="Buat salinan data" labelTutup="Tutup"
      kaki={<Tombol jenis="utama" type="submit" form="form-salinan" sibuk={sibuk} disabled={!siap}>{sibuk ? 'Membuat salinan…' : 'Buat salinan'}</Tombol>}
    >
      <form id="form-salinan" className="mj-langkah__isi" onSubmit={kirim}>
        <p>Salinan dikunci dengan kata sandi yang Anda buat di sini. Tanpa kata sandi itu, isinya tidak bisa dibuka lagi, juga oleh tim SurePath.</p>
        <label className="mj-isian">
          <span>Kata sandi salinan</span>
          <input type="password" autoComplete="new-password" value={sandi} onChange={(e) => setSandi(e.target.value)} aria-describedby="salinan-syarat" />
          <small id="salinan-syarat">{sandi && sandi.length < MIN_BACKUP_PASSPHRASE ? `Kurang ${MIN_BACKUP_PASSPHRASE - sandi.length} karakter lagi` : `Paling sedikit ${MIN_BACKUP_PASSPHRASE} karakter`}</small>
        </label>
        <label className="mj-isian">
          <span>Tulis sekali lagi</span>
          <input type="password" autoComplete="new-password" value={ulang} onChange={(e) => setUlang(e.target.value)} aria-invalid={beda || undefined} aria-describedby={beda ? 'salinan-beda' : undefined} />
          {beda && <span id="salinan-beda" className="mj-salah">Kedua kata sandi belum sama.</span>}
        </label>
        {galat && <Galat>{galat}</Galat>}
      </form>
    </Lembar>
  );
};

const SalinanData: React.FC = () => {
  const toast = useToast();
  const [daftar, setDaftar] = useState<BackupMeta[] | null>(null);
  const [gagal, setGagal] = useState(false);
  const [buat, setBuat] = useState(false);
  const [unduh, setUnduh] = useState<number | null>(null);

  const muat = useCallback(async () => {
    try { setDaftar(await listBackups()); setGagal(false); }
    catch (e) { console.error('listBackups:', e); setGagal(true); }
  }, []);
  useEffect(() => { void muat(); }, [muat]);
  const tutup = useCallback(() => setBuat(false), []);

  const ambil = async (b: BackupMeta) => {
    setUnduh(b.id);
    try { await downloadBackup(b.id); }
    catch (e) { console.error('downloadBackup:', e); toast.error('Salinan belum bisa diunduh. Coba lagi.'); }
    finally { setUnduh(null); }
  };
  const lama = !!daftar?.some((b) => b.backup_type === 'AUTO');

  return (
    <>
      <section className="mj-lbr" aria-labelledby="atur-salinan">
        <header>
          <div>
            <h2 id="atur-salinan">Salinan data</h2>
            <p>{daftar?.length ? `Terakhir dibuat ${tanggalJam(daftar[0].created_at)}.` : 'Semua data penting dalam satu file yang terkunci kata sandi.'}</p>
          </div>
          <Tombol kecil jenis="utama" onClick={() => setBuat(true)}><Plus size={17} aria-hidden />Buat salinan</Tombol>
        </header>
      </section>
      {daftar === null
        ? gagal
          ? <Grup><Kosong gagal ikon="download" judul="Daftar salinan belum bisa dimuat" isi="Periksa koneksi internet Anda, lalu coba lagi." tombol={{ label: 'Coba lagi', onPilih: () => void muat(), utama: true }} /></Grup>
          : <Kerangka baris={2} label="Memuat daftar salinan" />
        : daftar.length === 0
          ? <Grup><Kosong ikon="download" judul="Belum ada salinan" isi="Salinan yang Anda buat muncul di sini dan bisa diunduh kapan saja." /></Grup>
          : (
            <Grup judul="Tersimpan" hitung={daftar.length}>
              {daftar.map((b) => (
                <Baris
                  key={b.id} ikon="lock" judul={tanggalJam(b.created_at)}
                  ket={[`${b.tables_list?.length ?? 0} tabel`, ukuranFile(b.backup_size_bytes)].filter(Boolean).join(', ')}
                  status={b.backup_type === 'AUTO' ? 'Otomatis' : 'Terkunci'} nada={b.backup_type === 'AUTO' ? 'emas' : 'ok'}
                  samping aksi={<Tombol kecil sibuk={unduh === b.id} onClick={() => void ambil(b)} aria-label={`Unduh salinan ${tanggalJam(b.created_at)}`}><Download size={17} aria-hidden /><span>Unduh</span></Tombol>}
                />
              ))}
              {lama && <p className="mj-sepi">Salinan bertanda Otomatis dibuat versi lama. Perlakukan filenya seperti data pribadi, karena bisa jadi tidak terkunci.</p>}
            </Grup>
          )}
      <BuatSalinan buka={buat} onTutup={tutup} onJadi={(n) => { toast.success(`Salinan tersimpan (${ukuranFile(n)}). Simpan kata sandinya di tempat aman.`); void muat(); }} />
    </>
  );
};

/* ── Menu tiap peran ─────────────────────────────────────────────────────── */

const PERAN: Array<{ id: string; label: string }> = [
  { id: UserRole.ADMIN, label: 'Admin' },
  { id: UserRole.FINANCE, label: 'Staf keuangan' },
  { id: UserRole.FINANCE_MANAGER, label: 'Manajer keuangan' },
  { id: UserRole.FINANCE_DIRECTOR, label: 'Direktur keuangan' },
];
const SAH = new Set(PERMISSION_MENU_IDS.map((m) => m.id));
const BAWAAN: AksesPeran = Object.fromEntries(PERAN.map((p) => [p.id, defaultPermissionsFor(p.id)]));
/** Order polis punya dua id lama untuk satu layar yang sama; di sini satu baris. */
const KEMBAR = ['policy_orders', 'approvals'];
const idBaris = (id: string) => (id === KEMBAR[0] ? KEMBAR : [id]);
const KELOMPOK = SUSUNAN.map(({ grup, isi }) => ({
  grup: grup || 'Utama',
  menu: isi.flatMap((x) => (typeof x === 'string' ? [x] : x.anak)).filter((id) => SAH.has(id) && id !== KEMBAR[1]),
}));
const JUMLAH = KELOMPOK.reduce((n, k) => n + k.menu.length, 0);
const terpilih = (menu: string[], id: string) => idBaris(id).some((x) => menu.includes(x));

const MenuPeran: React.FC = () => {
  const toast = useToast();
  const awal = useMemo(() => { let isi: string | null = null; try { isi = localStorage.getItem(SP_ROLE_PERMISSIONS_KEY); } catch { /* penyimpanan browser tertutup */ } return bacaAkses(isi, BAWAAN); }, []);
  const [simpan, setSimpan] = useState<AksesPeran>(awal);
  const [akses, setAkses] = useState<AksesPeran>(awal);
  const [peran, setPeran] = useState<string>(PERAN[0].id);
  const menu = akses[peran];
  const berubah = PERAN.filter((p) => !samaIsi(akses[p.id], simpan[p.id]));
  const nama = PERAN.find((p) => p.id === peran)!.label;

  const ganti = (id: string) => setAkses((lama) => {
    const kini = lama[peran];
    const kembar = idBaris(id);
    if (terpilih(kini, id)) return { ...lama, [peran]: kini.filter((x) => !kembar.includes(x)) };
    const bawaan = kembar.filter((x) => BAWAAN[peran].includes(x));
    return { ...lama, [peran]: [...kini, ...(bawaan.length ? bawaan : [id])] };
  });
  const terapkan = () => {
    // Hanya peran yang berbeda dari bawaan yang disimpan, supaya menu baru tetap
    // muncul sendiri untuk peran yang tidak pernah diubah.
    const beda = Object.fromEntries(PERAN.filter((p) => !samaIsi(akses[p.id], BAWAAN[p.id])).map((p) => [p.id, akses[p.id]]));
    try {
      if (Object.keys(beda).length) localStorage.setItem(SP_ROLE_PERMISSIONS_KEY, JSON.stringify(beda));
      else localStorage.removeItem(SP_ROLE_PERMISSIONS_KEY);
    } catch {
      toast.error('Browser ini menolak menyimpan. Pilihan belum tersimpan.');
      return;
    }
    window.dispatchEvent(new Event('sp-admin-perms-changed'));
    setSimpan(akses);
    toast.success('Pilihan menu tersimpan.');
  };

  return (
    <>
      <section className="mj-lbr" aria-labelledby="atur-menu">
        <header><div><h2 id="atur-menu">Menu tiap peran</h2><p>Merapikan menu yang tampil di browser ini saja. Boleh tidaknya membuka data tetap diputuskan server.</p></div></header>
        <div className="mj-geser" role="group" aria-label="Peran">
          {PERAN.map((p) => <button key={p.id} type="button" aria-pressed={p.id === peran} onClick={() => setPeran(p.id)}>{p.label}</button>)}
        </div>
        <div className="mj-akses">
          {KELOMPOK.map((k) => (
            <fieldset key={k.grup}>
              <legend>{k.grup}</legend>
              {k.menu.map((id) => {
                const tetap = id === 'dashboard';
                return (
                  <label key={id} className="mj-centang">
                    <input type="checkbox" checked={tetap || terpilih(menu, id)} disabled={tetap} onChange={() => ganti(id)} />
                    <PaperIcon name={MENU[id].ikon} size={26} />
                    <span>{MENU[id].label}{tetap && <small>Selalu tampil</small>}</span>
                  </label>
                );
              })}
            </fieldset>
          ))}
        </div>
        <div className="mj-simpan">
          <span aria-live="polite">{berubah.length ? `Belum disimpan: ${berubah.map((p) => p.label).join(', ')}.` : ''}</span>
          {!samaIsi(menu, BAWAAN[peran]) && <Tombol jenis="polos" onClick={() => setAkses({ ...akses, [peran]: [...BAWAAN[peran]] })}>Kembalikan {nama} ke bawaan</Tombol>}
          <Tombol jenis="utama" disabled={!berubah.length} onClick={terapkan}>Simpan pilihan</Tombol>
        </div>
      </section>
      <p className="mj-sepi">{nama} melihat {KELOMPOK.reduce((n, k) => n + k.menu.filter((id) => id === 'dashboard' || terpilih(menu, id)).length, 0)} dari {JUMLAH} menu. Master Admin selalu melihat semuanya.</p>
    </>
  );
};

const PengaturanAdmin: React.FC<{ peran: string }> = ({ peran }) => (
  <div className="mj-wadah mj-hal">
    {peran === UserRole.MASTER_ADMIN
      ? <><SalinanData /><MenuPeran /></>
      : <Grup><Kosong ikon="lock" judul="Hanya untuk Master Admin" isi="Minta Master Admin bila ada pengaturan yang perlu diubah." /></Grup>}
  </div>
);

export default PengaturanAdmin;

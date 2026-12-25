// Profil perusahaan asuransi — kartu yang dilihat mitra dan klien B2B saat
// memilih asuransi, kontak, tampilan, pemasangan aplikasi, dan keluar.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Check, LogOut, Plus, Upload, X } from 'lucide-react';
import {
  getInsurerDashboard, insurerLogout, updateInsurerProfile, uploadInsurerProfileLogo, type InsurerProfile as DataProfil,
} from '../../services/insurerService';
import { APP_VERSION } from '../../src/version';
import { useConfirmDialog, useToast } from '../ui';
import { Baris, Grup, Halaman, Kerangka, Kosong } from '../shared/meja/Halaman';
import { PaperIcon } from '../shared/meja/ikon';
import { tanggal } from '../shared/meja/format';
import { Tombol } from '../shared/meja/Meja';
import InsurerFaqSection from './InsurerFaqSection';

interface Props {
  authToken: string;
  onLogout: () => void;
  insurerName: string;
  darkMode: boolean;
  onToggleDark: () => void;
}

const BATAS_INFO = 400;
const BATAS_POIN = 4;
interface Isian { info: string; poin: string[]; nama: string; email: string; telepon: string }
const dariProfil = (p: DataProfil): Isian => {
  const poin = Array.isArray(p.highlight_bullets) ? p.highlight_bullets.filter(Boolean) : [];
  return { info: p.description ?? '', poin: poin.length ? poin : [''], nama: p.pic_name ?? '', email: p.pic_email ?? '', telepon: p.pic_phone ?? '' };
};
const rapi = (x: Isian): Isian => ({ info: x.info.trim(), poin: x.poin.map((b) => b.trim()).filter(Boolean).slice(0, BATAS_POIN), nama: x.nama.trim(), email: x.email.trim(), telepon: x.telepon.trim() });
const sama = (a: Isian, b: Isian) => JSON.stringify(rapi(a)) === JSON.stringify(rapi(b));

type AcaraPasang = Event & { prompt: () => void; userChoice: Promise<{ outcome: string }> };
/** Tombol pasang hanya ada bila browser menawarkannya; Safari memakai menu Bagikan. */
function usePasang() {
  const [acara, setAcara] = useState<AcaraPasang | null>(null);
  const [terpasang, setTerpasang] = useState(() => window.matchMedia?.('(display-mode: standalone)').matches || (window.navigator as { standalone?: boolean }).standalone === true);
  useEffect(() => {
    const siap = (e: Event) => { e.preventDefault(); setAcara(e as AcaraPasang); };
    const jadi = () => { setAcara(null); setTerpasang(true); };
    window.addEventListener('beforeinstallprompt', siap);
    window.addEventListener('appinstalled', jadi);
    return () => { window.removeEventListener('beforeinstallprompt', siap); window.removeEventListener('appinstalled', jadi); };
  }, []);
  const pasang = async () => { if (!acara) return; acara.prompt(); await acara.userChoice; setAcara(null); };
  return { bisa: !!acara, terpasang, pasang };
}

const Logo: React.FC<{ url?: string | null; nama: string }> = ({ url, nama }) => (
  <span className="mj-logo">{url ? <img src={url} alt={`Logo ${nama}`} /> : <PaperIcon name="bank" size={34} />}</span>
);

const InsurerProfile: React.FC<Props> = ({ authToken, onLogout, insurerName, darkMode, onToggleDark }) => {
  const toast = useToast();
  const confirm = useConfirmDialog();
  const { bisa, terpasang, pasang } = usePasang();
  const [profil, setProfil] = useState<DataProfil | null>(null);
  const [sampai, setSampai] = useState<string | null>(null);
  const [gagal, setGagal] = useState(false);
  const [tersimpan, setTersimpan] = useState<Isian | null>(null);
  const [isian, setIsian] = useState<Isian | null>(null);
  const [sibuk, setSibuk] = useState(false);
  const [mengunggah, setMengunggah] = useState(false);
  const berkasLogo = useRef<HTMLInputElement>(null);

  const muat = useCallback(async () => {
    setGagal(false);
    try {
      const d = await getInsurerDashboard(authToken);
      const x = dariProfil(d.insurer);
      setProfil(d.insurer); setSampai(d.token_expires_at ?? null); setTersimpan(x); setIsian(x);
    } catch (e) { console.error('InsurerProfile:', e); setGagal(true); }
  }, [authToken]);
  useEffect(() => { void muat(); }, [muat]);

  const ubah = (x: Partial<Isian>) => setIsian((v) => (v ? { ...v, ...x } : v));
  const gantiLogo = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setMengunggah(true);
    try {
      const url = await uploadInsurerProfileLogo(authToken, file);
      setProfil((p) => (p ? { ...p, logo_url: url } : p));
      toast.success('Logo diganti. Kartu Anda di Agent App dan Portal B2B ikut berubah.');
    } catch (err) { toast.error(err instanceof Error ? err.message : 'Logo belum terunggah. Coba lagi.'); }
    finally { setMengunggah(false); }
  };
  const simpan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isian || sibuk) return;
    const x = rapi(isian);
    setSibuk(true);
    try {
      const baru = await updateInsurerProfile(authToken, { description: x.info || null, highlight_bullets: x.poin, pic_name: x.nama || null, pic_email: x.email || null, pic_phone: x.telepon || null });
      setProfil(baru);
      const simpanan = { ...x, poin: x.poin.length ? x.poin : [''] };
      setTersimpan(simpanan); setIsian(simpanan);
      toast.success('Profil tersimpan. Kartu Anda di Agent App dan Portal B2B ikut berubah.');
    } catch (err) { toast.error(err instanceof Error ? err.message : 'Profil belum tersimpan. Coba lagi.'); }
    finally { setSibuk(false); }
  };
  const keluar = async () => {
    const ok = await confirm({
      title: 'Keluar dari Portal Asuransi?', description: 'Akses di tab ini langsung dicabut. Untuk masuk lagi, minta kode baru ke email kantor Anda.',
      confirmLabel: 'Keluar', variant: 'danger',
    });
    if (!ok) return;
    // Token juga dicabut di server. Sesi di sini tetap berakhir walau panggilannya gagal.
    insurerLogout(authToken).catch(() => {});
    sessionStorage.removeItem('SUREPATH_INSURER_TOKEN');
    sessionStorage.removeItem('SUREPATH_INSURER_NAME');
    onLogout();
  };

  const nama = profil?.name ?? insurerName;
  const berubah = !!isian && !!tersimpan && !sama(isian, tersimpan);
  const poinTampil = isian ? rapi(isian).poin.slice(0, 3) : [];

  return (
    <Halaman judul="Profil perusahaan" idJudul="insurer-profile-title" ket="Yang Anda isi di sini tampil saat mitra dan klien memilih asuransi">
      {gagal && !isian ? (
        <Grup><Kosong gagal ikon="profile" judul="Profil belum bisa dimuat" isi="Periksa koneksi internet Anda, lalu coba lagi." tombol={{ label: 'Coba lagi', onPilih: () => void muat(), utama: true }} /></Grup>
      ) : !isian || !tersimpan ? <Kerangka label="Memuat profil" /> : (
        <div className="mj-kolom" data-kolom="isi">
          <form className="mj-lbr" onSubmit={(e) => void simpan(e)} aria-labelledby="ins-profil-kartu">
            <header><div><h2 id="ins-profil-kartu">Kartu Anda</h2><p>Logo, info singkat, dan keunggulan yang dibaca sebelum orang memilih.</p></div></header>
            <div className="mj-diri" data-tombol>
              <Logo url={profil?.logo_url} nama={nama} />
              <div><h3>{nama}</h3><p>PNG, JPG, atau WebP. Foto besar diperkecil sendiri.</p></div>
              <input ref={berkasLogo} type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => void gantiLogo(e)} hidden />
              <Tombol kecil onClick={() => berkasLogo.current?.click()} sibuk={mengunggah}>{!mengunggah && <Upload size={16} aria-hidden />}{profil?.logo_url ? 'Ganti logo' : 'Unggah logo'}</Tombol>
            </div>
            <label className="mj-isian">
              <span className="mj-isian__k">Info singkat<i>{isian.info.length}/{BATAS_INFO}</i></span>
              <textarea rows={3} maxLength={BATAS_INFO} value={isian.info} onChange={(e) => ubah({ info: e.target.value })} placeholder="Contoh: 450 bengkel rekanan di 34 provinsi dan derek 24 jam." />
            </label>
            <fieldset className="mj-isian">
              <legend>Keunggulan, paling banyak {BATAS_POIN}</legend>
              {isian.poin.map((poin, i) => (
                // Urutan poin adalah identitasnya; tidak ada id dari server.
                <div key={i} className="mj-poin">
                  <input type="text" maxLength={120} value={poin} aria-label={`Keunggulan ${i + 1}`} placeholder={i ? '' : 'Contoh: Klaim diputuskan dalam 2 hari kerja'} onChange={(e) => ubah({ poin: isian.poin.map((x, j) => (j === i ? e.target.value : x)) })} />
                  {isian.poin.length > 1 && <button type="button" className="mj-bulat" data-polos onClick={() => ubah({ poin: isian.poin.filter((_, j) => j !== i) })} aria-label={`Hapus keunggulan ${i + 1}`}><X size={18} aria-hidden /></button>}
                </div>
              ))}
              {isian.poin.length < BATAS_POIN && <div><Tombol kecil jenis="polos" onClick={() => ubah({ poin: [...isian.poin, ''] })}><Plus size={16} aria-hidden />Tambah keunggulan</Tombol></div>}
            </fieldset>
            <header><div><h2>Kontak</h2><p>Orang yang dihubungi SurePath untuk urusan harian.</p></div></header>
            <div className="mj-form">
              <label className="mj-isian" data-lebar>Nama<input type="text" autoComplete="name" value={isian.nama} onChange={(e) => ubah({ nama: e.target.value })} /></label>
              <label className="mj-isian">Email<input type="email" autoComplete="email" value={isian.email} onChange={(e) => ubah({ email: e.target.value })} /></label>
              <label className="mj-isian">Telepon atau WhatsApp<input type="tel" autoComplete="tel" value={isian.telepon} onChange={(e) => ubah({ telepon: e.target.value })} /></label>
            </div>
            <div className="mj-simpan">
              <span role="status">{berubah ? 'Ada perubahan yang belum disimpan' : ''}</span>
              {berubah && <Tombol jenis="polos" onClick={() => setIsian(tersimpan)} disabled={sibuk}>Batalkan perubahan</Tombol>}
              <Tombol type="submit" jenis="utama" disabled={!berubah} sibuk={sibuk}>Simpan perubahan</Tombol>
            </div>
          </form>
          <aside className="mj-tumpuk">
            <section className="mj-lbr mj-pratinjau" aria-labelledby="ins-pratinjau">
              <header><div><h2 id="ins-pratinjau">Begini kartu Anda terlihat</h2><p>Di Agent App dan Portal B2B</p></div></header>
              <div>
                <div className="mj-diri"><Logo url={profil?.logo_url} nama={nama} /><div><h3>{nama}</h3><p>{isian.info.trim() || 'Info singkat Anda tampil di sini.'}</p></div></div>
                {poinTampil.length > 0 && <ul>{poinTampil.map((p) => <li key={p}><Check size={15} aria-hidden />{p}</li>)}</ul>}
              </div>
            </section>
            <Grup judul="Portal ini">
              <Baris ikon={darkMode ? 'sun' : 'moon'} judul={darkMode ? 'Mode terang' : 'Mode gelap'} ket="Hanya di perangkat ini" onBuka={onToggleDark} />
              <Baris ikon="phone" judul={terpasang ? 'Sudah terpasang' : 'Pasang di layar utama'}
                ket={terpasang ? 'Buka portal dari ikonnya' : bisa ? 'Buka portal langsung dari ikonnya' : 'Di iPhone: Bagikan, lalu Tambahkan ke Layar Utama. Di Android: menu Chrome, lalu Tambahkan ke layar utama'}
                aksi={bisa && !terpasang && <Tombol kecil onClick={() => void pasang()}>Pasang</Tombol>} />
              <Baris ikon="lock" judul="Sesi masuk" ket={sampai ? `Berlaku sampai ${tanggal(sampai)} selama tab ini terbuka` : 'Berlaku selama tab ini terbuka'} aksi={<Tombol kecil onClick={() => void keluar()}><LogOut size={16} aria-hidden />Keluar</Tombol>} />
            </Grup>
            <p className="mj-hal__catatan">SurePath v{APP_VERSION}, PT Ruang Proteksi Indonesia</p>
          </aside>
        </div>
      )}
      <InsurerFaqSection />
    </Halaman>
  );
};

export default InsurerProfile;

// Profil & Keamanan — data perusahaan, kontak, dan perlindungan akun B2B.
import React, { useCallback, useEffect, useState } from 'react';
import { KeyRound, LogOut } from 'lucide-react';
import { Language } from '../../types';
import { getB2BProfile, updateB2BProfile, type SpUser } from '../../services/supabaseService';
import ChangePasswordModal from '../shared/ChangePasswordModal';
import { useToast } from '../ui/Toast';
import { Baris, Grup, Halaman, Kerangka, Kosong } from '../shared/meja/Halaman';
import { Tombol } from '../shared/meja/Meja';

interface Props {
  client: any;
  clientId: string;
  lang: Language;
  onLogout: () => void;
  masterView?: boolean;
  onNavigate?: (section: string) => void;
}

type Isian = Pick<SpUser, 'name' | 'phone' | 'company_name' | 'company_reg_no' | 'company_industry'>;
const KOLOM: Array<{ kunci: keyof Isian; id: string; en: string; jenis?: string; otomatis?: string; lebar?: boolean }> = [
  { kunci: 'company_name', id: 'Nama perusahaan', en: 'Company name', otomatis: 'organization', lebar: true },
  { kunci: 'company_reg_no', id: 'Nomor registrasi perusahaan', en: 'Company registration number' },
  { kunci: 'company_industry', id: 'Bidang usaha', en: 'Industry' },
  { kunci: 'name', id: 'Nama kontak', en: 'Contact name', otomatis: 'name' },
  { kunci: 'phone', id: 'Telepon kontak', en: 'Contact phone', jenis: 'tel', otomatis: 'tel' },
];
const huruf = (nama: string) => nama.trim().split(/\s+/).slice(0, 2).map((w) => w[0] ?? '').join('').toUpperCase() || 'B2B';
const ambil = (s: Partial<SpUser> | null | undefined): Isian => ({
  name: s?.name ?? '', phone: s?.phone ?? '', company_name: s?.company_name ?? '', company_reg_no: s?.company_reg_no ?? '', company_industry: s?.company_industry ?? '',
});

const B2BProfile: React.FC<Props> = ({ client, clientId, lang, onLogout, masterView, onNavigate }) => {
  const en = lang === Language.EN;
  const t = useCallback((id: string, eng: string) => (en ? eng : id), [en]);
  const toast = useToast();
  const [tersimpan, setTersimpan] = useState<Isian | null>(null);
  const [isian, setIsian] = useState<Isian>(ambil(null));
  const [gagal, setGagal] = useState(false);
  const [sibuk, setSibuk] = useState(false);
  const [sandi, setSandi] = useState(false);
  const [versi, setVersi] = useState(0);
  const [email, setEmail] = useState<string>(client?.email ?? '');

  useEffect(() => {
    if (masterView || !clientId) return;
    let hidup = true;
    setGagal(false);
    getB2BProfile(clientId)
      .then((data) => { if (hidup) { const x = ambil(data ?? client); setTersimpan(x); setIsian(x); if (data?.email) setEmail(data.email); } })
      // Formulir kosong tidak boleh tampil saat data gagal dimuat: menyimpannya akan menghapus isinya.
      .catch(() => { if (hidup) setGagal(true); });
    return () => { hidup = false; };
    // Profil klien di sesi ini tidak berubah selama layar terbuka.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clientId, masterView, versi]);

  const berubah = !!tersimpan && KOLOM.some((k) => (isian[k.kunci] ?? '') !== (tersimpan[k.kunci] ?? ''));
  const simpan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!berubah || sibuk) return;
    setSibuk(true);
    const ok = await updateB2BProfile(clientId, isian);
    setSibuk(false);
    if (ok) { setTersimpan(isian); toast.success(t('Profil tersimpan.', 'Profile saved.')); }
    else toast.error(t('Profil belum tersimpan. Coba lagi.', 'The profile was not saved. Try again.'));
  };

  const keluar = <Tombol jenis="polos" onClick={onLogout}><LogOut size={17} aria-hidden />{t('Keluar dari akun ini', 'Log out')}</Tombol>;

  if (masterView) {
    const nama = client?.name || 'Master Admin';
    return (
      <Halaman judul={t('Profil', 'Profile')} sempit>
        <section className="mj-lbr">
          <div className="mj-diri"><i aria-hidden="true">{huruf(nama)}</i><div><h2>{nama}</h2><p>{email}</p></div></div>
          <p>{t('Anda memantau portal ini sebagai Master Admin. Semua order, pengajuan, dan penawaran klien terlihat, tetapi tidak bisa diubah dari sini.', 'You are monitoring this portal as Master Admin. Every client order, request, and quote is visible, but nothing can be changed from here.')}</p>
          <div className="mj-aksi">{keluar}</div>
        </section>
      </Halaman>
    );
  }

  const nama = tersimpan?.company_name?.trim() || client?.company_name || t('Perusahaan Anda', 'Your company');
  return (
    <Halaman judul={t('Profil & Keamanan', 'Profile & Security')} idJudul="b2b-profile-title">
      {gagal ? (
        <Grup><Kosong gagal ikon="profile" judul={t('Profil belum bisa dimuat', 'The profile could not load')} isi={t('Periksa koneksi internet Anda, lalu coba lagi.', 'Check your connection, then try again.')} tombol={{ label: t('Coba lagi', 'Try again'), onPilih: () => setVersi((v) => v + 1), utama: true }} /></Grup>
      ) : !tersimpan ? <Kerangka baris={5} label={t('Memuat profil', 'Loading profile')} /> : (
        <div className="mj-kolom" data-kolom="isi">
          <form className="mj-lbr" onSubmit={(e) => void simpan(e)} aria-labelledby="b2b-profil-data">
            <header><div><h2 id="b2b-profil-data">{t('Data perusahaan', 'Company details')}</h2><p>{t('Dipakai di order, pengajuan, dan polis Anda berikutnya.', 'Used on your next orders, requests, and policies.')}</p></div></header>
            <div className="mj-form">
              {KOLOM.map((k) => (
                <label key={k.kunci} className="mj-isian" data-lebar={k.lebar || undefined}>
                  {en ? k.en : k.id}
                  <input type={k.jenis ?? 'text'} autoComplete={k.otomatis} value={isian[k.kunci] ?? ''} onChange={(e) => setIsian((x) => ({ ...x, [k.kunci]: e.target.value }))} />
                </label>
              ))}
            </div>
            <div className="mj-simpan">
              <span role="status">{berubah ? t('Ada perubahan yang belum disimpan', 'You have unsaved changes') : ''}</span>
              {berubah && <Tombol jenis="polos" onClick={() => setIsian(tersimpan)} disabled={sibuk}>{t('Batalkan perubahan', 'Undo changes')}</Tombol>}
              <Tombol type="submit" jenis="utama" disabled={!berubah} sibuk={sibuk}>{t('Simpan perubahan', 'Save changes')}</Tombol>
            </div>
          </form>
          <aside className="mj-tumpuk">
            <section className="mj-lbr" aria-label={t('Akun', 'Account')}>
              <div className="mj-diri"><i aria-hidden="true">{huruf(nama)}</i><div><h2>{nama}</h2><p>{email}</p></div></div>
              <p>{t('Email untuk masuk hanya bisa diganti oleh SurePath.', 'Only SurePath can change the sign-in email.')}</p>
            </section>
            <Grup judul={t('Keamanan', 'Security')}>
              <Baris ikon="lock" judul={t('Kata sandi', 'Password')} ket={t('Ganti bila ada yang mungkin mengetahuinya', 'Change it if someone else may know it')}
                aksi={email && <Tombol kecil onClick={() => setSandi(true)}><KeyRound size={16} aria-hidden />{t('Ganti', 'Change')}</Tombol>} />
              <Baris ikon="moon" judul={t('Keluar sendiri', 'Automatic sign-out')} ket={t('Setelah 30 menit tidak dipakai, dengan peringatan 5 menit sebelumnya', 'After 30 minutes without use, with a warning 5 minutes before')} />
              {onNavigate && <Baris ikon="history" judul={t('Riwayat aktivitas', 'Activity log')} ket={t('Semua kejadian di akun Anda', 'Everything that happened in your account')} onBuka={() => onNavigate('audit')} />}
            </Grup>
            <div className="mj-aksi">{keluar}</div>
          </aside>
        </div>
      )}
      {sandi && email && <ChangePasswordModal email={email} lang={lang} onClose={() => setSandi(false)} />}
    </Halaman>
  );
};

export default B2BProfile;

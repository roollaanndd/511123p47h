// Notifikasi: setiap baris membuka berkasnya, bukan daftar umum.
import React from 'react';
import { CheckCheck } from 'lucide-react';
import Lembar from './Lembar';
import { PaperIcon, type PaperIconName } from './ikon';

export interface Kabar {
  id: string;
  judul: string;
  isi: string;
  kapan: string;
  baru: boolean;
  ikon: PaperIconName;
  onBuka: () => void;
}

const LembarKabar: React.FC<{
  buka: boolean;
  onTutup: () => void;
  kabar: Kabar[];
  memuat?: boolean;
  gagal?: boolean;
  onUlang?: () => void;
  onBacaSemua?: () => void;
  en?: boolean;
}> = ({ buka, onTutup, kabar, memuat, gagal, onUlang, onBacaSemua, en }) => {
  const t = (id: string, eng: string) => (en ? eng : id);
  const adaBaru = kabar.some((k) => k.baru);
  return (
    <Lembar
      buka={buka} onTutup={onTutup} sisi judul={t('Notifikasi', 'Notifications')} labelTutup={t('Tutup', 'Close')}
      kaki={adaBaru && onBacaSemua ? <button type="button" className="mj-b" onClick={onBacaSemua}><CheckCheck size={18} aria-hidden />{t('Tandai semua sudah dibaca', 'Mark all as read')}</button> : undefined}
    >
      {memuat && !kabar.length ? (
        <div className="mj-skel" role="status" aria-label={t('Memuat notifikasi', 'Loading notifications')}>
          {[0, 1, 2, 3].map((i) => <i key={i} style={{ height: 62 }} />)}
        </div>
      ) : gagal && !kabar.length ? (
        <div className="mj-kosong" role="alert">
          <h2>{t('Notifikasi belum bisa dimuat', 'Notifications could not load')}</h2>
          <p>{t('Periksa koneksi internet Anda, lalu coba lagi.', 'Check your connection, then try again.')}</p>
          {onUlang && <button type="button" className="mj-b" data-jenis="utama" onClick={onUlang}>{t('Coba lagi', 'Try again')}</button>}
        </div>
      ) : !kabar.length ? (
        <div className="mj-kosong">
          <PaperIcon name="bell" size={72} />
          <h2>{t('Belum ada kabar', 'No news yet')}</h2>
          <p>{t('Setiap perubahan di berkas Anda akan muncul di sini.', 'Every change to your records will show here.')}</p>
        </div>
      ) : (
        <div className="mj-kartu" data-rata>
          {kabar.map((k) => (
            <button key={k.id} type="button" className="mj-brs" onClick={k.onBuka}>
              <PaperIcon name={k.ikon} size={36} />
              <span className="mj-brs__t"><b>{k.judul}</b><small>{k.isi}</small><small>{k.kapan}</small></span>
              {k.baru && <i className="mj-ttk" role="img" aria-label={t('Belum dibaca', 'Unread')} />}
            </button>
          ))}
        </div>
      )}
    </Lembar>
  );
};

export default LembarKabar;

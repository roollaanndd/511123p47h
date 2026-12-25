// InsurerAppShortcut.tsx — Master Admin membuka Portal Asuransi (v2.18.4, sejak
// v2.91.0 berupa lembar yang dibuka dari rel menu atau pencarian).
//
// /insurerapp tidak memakai sesi Supabase: aksesnya token bearer per
// perusahaan asuransi (sp_insurer_auth_tokens). Jadi Master Admin tidak bisa
// "pindah aplikasi" seperti ke portal lain. Pintasan ini memakai aksi yang
// sudah ada, `admin_generate_insurer_token` (gerbang isCoreAdmin, tercatat di
// sp_admin_notifications), lalu membuka /insurerapp?token=… di tab baru.
// Token tidak disimpan di tab admin; tab baru menyimpannya di sessionStorage
// miliknya sendiri, dan route insurer langsung membersihkannya dari URL.
import React, { useCallback, useEffect, useState } from 'react';
import { ExternalLink } from 'lucide-react';
import { callGateway } from '../../services/db';
import Lembar from '../shared/meja/Lembar';
import { Galat, Tombol } from '../shared/meja/Meja';

interface InsurerRow { id: string; name: string; code?: string | null; logo_url?: string | null }

const InsurerAppShortcut: React.FC<{ buka: boolean; onTutup: () => void }> = ({ buka, onTutup }) => {
  const [asuransi, setAsuransi] = useState<InsurerRow[] | null>(null);
  const [galat, setGalat] = useState<string | null>(null);
  const [sibuk, setSibuk] = useState<string | null>(null);

  const muat = useCallback(() => {
    setGalat(null);
    callGateway('list_active_insurers', {}).then(({ data, error }) => {
      if (error) { setGalat('Daftar asuransi belum bisa dimuat.'); return; }
      setAsuransi((data ?? []) as InsurerRow[]);
    });
  }, []);
  useEffect(() => { if (buka && !asuransi) muat(); }, [buka, asuransi, muat]);

  const bukaSebagai = async (ins: InsurerRow) => {
    // Tab dibuka lebih dulu (sinkron dengan klik) supaya tidak diblokir
    // pemblokir pop-up; alamatnya diisi setelah token jadi.
    const tab = window.open('about:blank', '_blank');
    setSibuk(ins.id);
    setGalat(null);
    const { data, error } = await callGateway('admin_generate_insurer_token', { insurer_id: ins.id });
    setSibuk(null);
    if (error || !data?.token) {
      tab?.close();
      if (error) console.error('InsurerAppShortcut:', error);
      setGalat('Portal Asuransi belum bisa dibuka. Coba lagi.');
      return;
    }
    const url = `/insurerapp?token=${encodeURIComponent(String(data.token))}`;
    if (tab) { tab.opener = null; tab.location.href = url; } else { window.location.href = url; }
    onTutup();
  };

  return (
    <Lembar buka={buka} onTutup={onTutup} judul="Buka Portal Asuransi" labelTutup="Tutup">
      <p>Pilih perusahaannya. Portalnya terbuka di tab baru dengan akses 7 hari, dan tercatat di notifikasi admin.</p>
      {galat && <Galat>{galat}</Galat>}
      {galat && !asuransi && <div className="mj-aksi"><Tombol onClick={muat}>Coba lagi</Tombol></div>}
      {!asuransi && !galat && <div className="mj-skel" role="status" aria-label="Memuat asuransi">{[0, 1, 2, 3].map(i => <i key={i} style={{ height: 54, borderRadius: 14 }} />)}</div>}
      {asuransi?.length === 0 && <p>Belum ada perusahaan asuransi yang aktif.</p>}
      {!!asuransi?.length && (
        <div className="mj-pilihan">
          {asuransi.map(ins => (
            <button key={ins.id} type="button" disabled={!!sibuk} aria-busy={sibuk === ins.id} onClick={() => { void bukaSebagai(ins); }}>
              <span className="mj-pilihan__logo">{ins.logo_url ? <img src={ins.logo_url} alt="" loading="lazy" /> : <b aria-hidden="true">{ins.name.charAt(0)}</b>}</span>
              <span>{ins.name}</span>
              <ExternalLink size={17} aria-hidden />
            </button>
          ))}
        </div>
      )}
    </Lembar>
  );
};

export default InsurerAppShortcut;

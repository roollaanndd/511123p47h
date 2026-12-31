// Foto verifikasi mitra di Admin: KTP, selfie dengan KTP, dan buku tabungan.
// Mitra mengunggahnya sebelum penarikan pertama. Pindahan dari aplikasi
// Operator yang lama; Admin dulu tidak punya tempat memeriksanya.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { getStaffAgentKyc, reviewAgentKycDoc, type AgentKycDocType, type AgentKycDocView, type StaffAgentKyc } from '../../../services/agentKyc';
import { Galat, Seksi, Tombol } from '../../shared/meja/Meja';
import { DaftarDok, Memuat } from '../../shared/meja/Dokumen';
import { Catatan } from '../../shared/meja/Isian';
import { tanggalJam } from '../../shared/meja/format';
import { useToast } from '../../ui/Toast';

const STATUS: Record<string, string> = { SUBMITTED: 'Perlu diperiksa', APPROVED: 'Diterima', REJECTED: 'Ditolak' };
const ALASAN = ['Fotonya buram', 'Tulisannya tidak terbaca', 'Nama berbeda dengan KTP', 'Bukan dokumen yang diminta'];
const keterangan = (d: AgentKycDocView, lama: boolean) => (lama
  ? 'Foto pendaftaran, ada di atas'
  : [d.status ? STATUS[d.status] : 'Belum diunggah', d.uploaded_at ? tanggalJam(d.uploaded_at) : ''].filter(Boolean).join(', '));

export const FotoVerifikasi: React.FC<{ agentId: string }> = ({ agentId }) => {
  const toast = useToast();
  const [isi, setIsi] = useState<StaffAgentKyc | null>(null);
  const [gagal, setGagal] = useState(false);
  const [tolak, setTolak] = useState<AgentKycDocType | null>(null);
  const [alasan, setAlasan] = useState('');
  const [sibuk, setSibuk] = useState<AgentKycDocType | null>(null);
  const [galat, setGalat] = useState('');
  const kini = useRef(agentId);
  kini.current = agentId;

  const muat = useCallback(async () => {
    setGagal(false);
    const r = await getStaffAgentKyc(agentId).catch(() => null);
    if (kini.current !== agentId) return;
    if (r) setIsi(r); else setGagal(true);
  }, [agentId]);
  useEffect(() => { setIsi(null); setTolak(null); void muat(); }, [muat]);

  const putus = async (d: AgentKycDocView, terima: boolean) => {
    setSibuk(d.type); setGalat('');
    const r = await reviewAgentKycDoc({ agent_id: agentId, doc_type: d.type, decision: terima ? 'APPROVED' : 'REJECTED', reason: terima ? undefined : alasan.trim() });
    setSibuk(null);
    if (!r.ok) { setGalat('Keputusan belum tersimpan. Coba lagi.'); return; }
    toast.success(terima ? `${d.label} diterima.` : `${d.label} ditolak. Mitra sudah menerima alasannya.`);
    setTolak(null); setAlasan('');
    void muat();
  };

  return (
    <Seksi judul="Foto verifikasi">
      {gagal && !isi ? (
        <><Galat>Foto verifikasi belum bisa dimuat.</Galat><div className="mj-aksi"><Tombol kecil onClick={() => void muat()}>Coba lagi</Tombol></div></>
      ) : !isi ? <Memuat label="Memuat foto verifikasi" /> : (
        <>
          <p>{isi.complete ? 'Ketiga fotonya sudah lengkap.' : `${isi.missing.length} dari 3 foto belum lengkap. Mitra belum bisa menarik saldo sampai semuanya ada.`}</p>
          {isi.docs.map((d) => {
            const lama = d.type === 'ktp' && isi.legacy_ktp;
            const url = isi.urls[d.type] ?? null;
            return (
              <div key={d.type}>
                <DaftarDok kosong="" dok={[{ id: d.type, nama: d.label, ket: keterangan(d, lama), url, foto: true, tanpaTautan: keterangan(d, lama) }]} />
                {d.status === 'REJECTED' && d.reject_reason && <blockquote><small>Alasan yang dibaca mitra</small>{d.reject_reason}</blockquote>}
                {url && isi.can_review && d.status !== 'APPROVED' && tolak !== d.type && (
                  <div className="mj-aksi" style={{ margin: '4px 0 12px' }}>
                    <Tombol kecil jenis="utama" sibuk={sibuk === d.type} onClick={() => void putus(d, true)} aria-label={`Terima ${d.label}`}>Terima</Tombol>
                    <Tombol kecil disabled={sibuk !== null} onClick={() => { setTolak(d.type); setAlasan(''); setGalat(''); }} aria-label={`Tolak ${d.label}`}>Tolak</Tombol>
                  </div>
                )}
                {tolak === d.type && (
                  <div style={{ marginBottom: 12 }}>
                    <Catatan label={`Kenapa ${d.label} ditolak?`} pilihan={ALASAN} nilai={alasan} onUbah={setAlasan} contoh="Paling sedikit 5 huruf. Mitra membaca kalimat yang sama." />
                    <div className="mj-aksi">
                      <Tombol kecil jenis="bahaya" sibuk={sibuk === d.type} disabled={alasan.trim().length < 5} onClick={() => void putus(d, false)}>Ya, tolak foto</Tombol>
                      <Tombol kecil disabled={sibuk !== null} onClick={() => setTolak(null)}>Kembali</Tombol>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
          <Galat>{galat}</Galat>
        </>
      )}
    </Seksi>
  );
};

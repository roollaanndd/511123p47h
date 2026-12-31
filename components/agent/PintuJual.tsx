// Pintu Jual (v2.113.0): satu tempat untuk menjual, menghitung, dan membuat
// penawaran. Layar pertamanya kartu Foto STNK milik alur beli; bagian ini
// berada di bawahnya, untuk mitra yang kliennya baru tanya harga.
//
// Dulu jalan-jalan ini tersebar di Beranda (ubin Hitung cepat, Kalkulator,
// Kutipan PDF, Bagikan, kartu produk) dan di tiga tab di atas layar jual.
import React from 'react';
import { Language } from '../../types';
import { AgRow, type AgIconName, type AgTone } from './ui/kit';

interface Props {
  lang: Language;
  jenis: 'CAR' | 'MOTORCYCLE';
  /** Nama produk selain kendaraan yang sudah bisa dijual. Kosong = barisnya tidak tampil. */
  produkLain: string[];
  onNavigate: (tujuan: string) => void;
}

const PintuJual: React.FC<Props> = ({ lang, jenis, produkLain, onNavigate }) => {
  const t = (en: string, id: string) => (lang === Language.EN ? en : id);
  const jalan: Array<{ id: string; ikon: AgIconName; nada: AgTone; judul: string; isi: string }> = [
    // Hitung cepat membandingkan produk mobil; motor memakai kalkulator tarif.
    ...(jenis === 'CAR' ? [{ id: 'quick', ikon: 'spark' as const, nada: 'sun' as const, judul: t('Quick quote', 'Hitung cepat'), isi: t('Photograph the STNK, every insurer’s premium shows', 'Foto STNK, premi tiap asuransi langsung muncul') }] : []),
    { id: jenis === 'CAR' ? 'quotes:quote' : 'quotes:MOTORCYCLE', ikon: 'quote', nada: 'leaf', judul: t('Make a PDF quote', 'Buat penawaran PDF'), isi: t('With your name on it, ready for WhatsApp', 'Memakai nama Anda, siap dikirim lewat WhatsApp') },
    { id: 'quotes:calc', ikon: 'calculator', nada: 'jade', judul: t('OJK rate calculator', 'Kalkulator tarif OJK'), isi: t('An estimate, no client data needed', 'Perkiraan premi, tanpa data nasabah') },
    ...(produkLain.length ? [{ id: 'quotes:buy', ikon: 'policy' as const, nada: 'forest' as const, judul: t('Other products', 'Produk lain'), isi: produkLain.join(', ') }] : []),
  ];
  return (
    <section className="agb-jalan" aria-labelledby="agb-jalan-judul">
      <h2 id="agb-jalan-judul" className="ag-title">{t('Client only asking for a price?', 'Klien baru tanya harga?')}</h2>
      <div className="agb-jalan__kartu">
        {jalan.map((j) => <AgRow key={j.id} icon={j.ikon} tone={j.nada} title={j.judul} subtitle={j.isi} onClick={() => onNavigate(j.id)} />)}
      </div>
    </section>
  );
};

export default PintuJual;

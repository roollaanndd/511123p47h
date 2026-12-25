// Dua hal yang diminta tepat saat dipakai (v2.93.0), bukan saat mendaftar:
//
//   sebelum order pertama        perjanjian, NIK, dan nomor HP
//   saat penawaran pertama dikirim   nama dan nomor WhatsApp
//
// Layar penjualan cukup memanggil `beforeOrder` atau `askContact`; yang
// menentukan apa yang masih kurang adalah PartnerReadyProvider. Di luar portal
// (uji, pratinjau) semuanya langsung jalan. Server tetap penjaga setiap order.
import { createContext, useContext } from 'react';

export interface PartnerContact {
  name: string;
  /** 08…, atau kosong bila belum diisi. */
  phone: string;
}

export interface PartnerReady {
  /** Nama dan nomor yang tampil di penawaran. */
  contact: PartnerContact;
  /** Jalankan `run` setelah syarat order lengkap; bila belum, lembarnya terbuka dulu. */
  beforeOrder: (run: () => void) => void;
  /** Nama dan nomornya masih perlu ditanya sebelum penawaran dikirim. */
  asksContact: boolean;
  /** Tanyakan sekali, lalu jalankan `run`; mengirim tanpa nomor juga boleh. */
  askContact: (run: (contact: PartnerContact) => void) => void;
  /** Lengkapi lebih awal dari kartu "Lengkapi akun", tanpa menunggu order. */
  complete: (what: 'agreement' | 'phone') => void;
}

const NOTHING_TO_ASK: PartnerReady = {
  contact: { name: '', phone: '' },
  beforeOrder: run => run(),
  asksContact: false,
  askContact: run => run({ name: '', phone: '' }),
  complete: () => { /* di luar portal tidak ada lembarnya */ },
};

export const PartnerReadyContext = createContext<PartnerReady>(NOTHING_TO_ASK);
export const usePartnerReady = (): PartnerReady => useContext(PartnerReadyContext);

/**
 * Atribut tautan "Kirim ke WhatsApp". Biasanya tautan biasa; hanya pengiriman
 * pertama yang berhenti dulu untuk menanyakan nama dan nomor mitra.
 */
export function whatsAppLink(ready: PartnerReady, urlFor: (contact: PartnerContact) => string) {
  return {
    href: urlFor(ready.contact),
    target: '_blank',
    rel: 'noopener noreferrer',
    onClick: (e: { preventDefault: () => void }) => {
      if (!ready.asksContact) return;
      e.preventDefault();
      ready.askContact(contact => { window.open(urlFor(contact), '_blank', 'noopener,noreferrer'); });
    },
  };
}

export interface OrderNeeds {
  agreement: boolean;
  phone: boolean;
  /** Datanya lengkap, tetapi server masih menunggu persetujuan operator. */
  operator: boolean;
}

/**
 * Yang masih kurang sebelum mitra ini boleh membuat order.
 * `agreementOk` null = belum diketahui, dan tidak dianggap kurang: pengecekan
 * yang gagal tidak boleh menuduh mitra belum menandatangani.
 */
export function orderNeeds(s: { agreementOk: boolean | null; phone: string | null | undefined; pending: boolean; canOrder: boolean }): OrderNeeds {
  const agreement = s.agreementOk === false;
  // Mitra lama yang sudah aktif tidak ditanya nomor HP di tengah penjualan.
  const phone = s.pending && s.phone !== undefined && !String(s.phone ?? '').trim();
  return { agreement, phone, operator: !agreement && !phone && s.pending && !s.canOrder };
}

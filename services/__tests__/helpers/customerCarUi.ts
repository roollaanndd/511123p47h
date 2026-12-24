// Menjalankan pembelian mobil nasabah lewat layarnya, seperti nasabah mengisinya.
import { act, fireEvent, screen, waitFor } from '@testing-library/react';

const settle = () => act(async () => { await new Promise((r) => setTimeout(r, 30)); });
const type = (el: Element, value: string) => fireEvent.change(el, { target: { value } });
const click = async (name: string | RegExp) => {
  const button = await waitFor(() => {
    const b = screen.getByRole('button', { name }) as HTMLButtonElement;
    if (b.disabled) throw new Error(`Tombol ${name} belum bisa dipakai`);
    return b;
  });
  fireEvent.click(button);
  await settle();
};

const SWITCH = { new: /^Mobil baru/, ev: /^Mobil listrik/, leasing: /^Masih kredit/ };
const EXTRA = {
  authorized: /Bengkel resmi/, flood: /Banjir/, earthquake: /Gempa/, srcc: /Kerusuhan/, terrorism: /Terorisme/,
};
const PHOTO = {
  front: 'Foto depan', back: 'Foto belakang', right: 'Foto sisi kanan', left: 'Foto sisi kiri', interior: 'Foto dashboard',
};

export const ui = {
  use: (value: string) => type(screen.getByLabelText('Dipakai untuk apa'), value),
  toggle: (key: keyof typeof SWITCH) => fireEvent.click(screen.getByRole('switch', { name: SWITCH[key] })),
  leasing: (value: string) => type(screen.getByLabelText('Nama perusahaan pembiayaan'), value),
  bstk: (value: string) => type(screen.getByLabelText('Tanggal serah terima dari dealer'), value),
  vehicle: (v: { brand: string; model: RegExp; year?: number; price?: string; plate: string; vin: string; engine: string }) => {
    type(screen.getByLabelText('Merek'), v.brand);
    const model = screen.getByLabelText('Tipe');
    type(model, [...model.querySelectorAll('option')].find((o) => v.model.test(o.textContent ?? ''))!.value);
    if (v.year) type(screen.getByLabelText('Tahun pembuatan'), String(v.year));
    if (v.price) type(screen.getByLabelText('Harga mobil saat ini (Rp)'), v.price);
    type(screen.getByLabelText('Plat nomor'), v.plate);
    type(screen.getByLabelText('Nomor rangka'), v.vin);
    type(screen.getByLabelText('Nomor mesin'), v.engine);
  },
  next: () => click('Lanjut'),
  back: () => click('Kembali'),
  coverage: (_type: 'TLO') => fireEvent.click(screen.getByRole('radio', { name: /TLO/ })),
  tpl: (limit: number) => fireEvent.click(screen.getByRole('radio', { name: new RegExp(`Rp ${limit / 1e6} juta`) })),
  extra: (id: keyof typeof EXTRA) => fireEvent.click(screen.getByRole('checkbox', { name: EXTRA[id] })),
  promo: async (code: string) => { type(screen.getByLabelText(/tulis kodenya/), code); await click('Pakai'); },
  insurer: async (name: string) => { fireEvent.click(await screen.findByText(name)); await settle(); },
  kyc: (k: { name: string; ktp: string; phone: string; email: string; address: string }) => {
    type(screen.getByLabelText('Nama lengkap'), k.name);
    type(screen.getByLabelText('NIK'), k.ktp);
    type(screen.getByLabelText('Nomor HP'), k.phone);
    type(screen.getByLabelText('Email'), k.email);
    type(screen.getByLabelText('Alamat'), k.address);
  },
  period: (start: string, years: number) => {
    type(screen.getByLabelText('Mulai berlaku'), start);
    fireEvent.click(screen.getByRole('radio', { name: `${years} tahun` }));
  },
  photos: async (slots: (keyof typeof PHOTO)[]) => {
    for (const slot of slots) {
      fireEvent.change(screen.getByLabelText(PHOTO[slot]), { target: { files: [new File([slot], `${slot}.png`, { type: 'image/png' })] } });
      await settle();
    }
  },
  analyze: () => click('Nilai foto'),
  submit: () => click('Kirim pengajuan'),
};

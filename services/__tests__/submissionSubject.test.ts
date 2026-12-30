// Aturan pemilik (30 Des 2026): subjek setiap email pengajuan menyebut nama
// tertanggung dan nomor order, supaya penerima tahu pengajuan mana. NIK dan
// NPWP tidak pernah masuk subjek.
import { describe, expect, it } from 'vitest';
import { EMAIL_CATALOG, renderCatalogEmail, sampleVars, submissionSubject } from '../../supabase/functions/_shared/emailCatalog';

const PENGAJUAN = EMAIL_CATALOG.filter((d) => d.submission);

describe('subjek email pengajuan', () => {
  it('mencakup pengajuan baru, permintaan, penolakan, persetujuan, polis terbit, dan pembayaran', () => {
    expect(PENGAJUAN.map((d) => d.key)).toEqual(expect.arrayContaining([
      'insurer-review', 'insurer-new-order', 'insurer-order-resubmitted', 'admin-new-order', 'admin-order-update', 'agent-order-fix',
      'insurer-reminder', 'payment-received', 'policy-approved', 'policy-issued', 'order-rejected', 'agent-order-update', 'agent-payment-received',
    ]));
  });

  it.each(PENGAJUAN.map((d) => [d.key, d] as const))('%s menyebut nama, pelat, dan nomor order tepat sekali', (_key, def) => {
    const vars = { ...sampleVars(def), nasabah: 'Dorman Siregar', plat: 'B 1234 XYZ', no_order: 'ORD-2026-0142' };
    const { subject } = renderCatalogEmail(def, undefined, vars);
    for (const isi of ['Dorman Siregar', 'B 1234 XYZ', 'ORD-2026-0142']) expect(subject.split(isi), subject).toHaveLength(2);
    expect(subject).not.toMatch(/\{\{|\d{16}/);
    expect(subject).not.toMatch(/[\r\n]/);
  });

  it('tetap berlaku saat Admin mengganti subjeknya', () => {
    const def = PENGAJUAN[0];
    const vars = { ...sampleVars(def), nasabah: 'Dorman Siregar', plat: '', no_order: 'ORD-7' };
    expect(renderCatalogEmail(def, { subject: 'Halo' }, vars).subject).toBe('Halo: Dorman Siregar · ORD-7');
  });

  it('tidak mengulang yang sudah ada, tanpa membedakan huruf besar', () => {
    expect(submissionSubject('Pengajuan DORMAN SIREGAR', { nasabah: 'Dorman Siregar', plat: '', no_order: 'ORD-7' })).toBe('Pengajuan DORMAN SIREGAR: ORD-7');
  });

  it('NIK atau NPWP yang diketik di kolom nama tidak ikut ke subjek', () => {
    for (const nomor of ['3174010101900001', '3174 0101 0190 0001', '01.234.567.8-901.000']) {
      for (const def of PENGAJUAN) {
        const { subject } = renderCatalogEmail(def, { subject: 'Pengajuan {{nasabah}}' }, { ...sampleVars(def), nasabah: `Budi ${nomor}`, plat: 'B 1234 XYZ', no_order: 'ORD-7' });
        expect(subject.replace(/\D/g, ''), subject).toBe('12347');
        expect(subject).toContain('Budi');
      }
    }
  });

  it('baris baru di nama tidak bisa menambah kepala email', () => {
    expect(submissionSubject('Ditolak', { nasabah: 'Budi\r\nBcc: x@contoh.id', plat: '', no_order: 'ORD-7' })).not.toMatch(/[\r\n]/);
  });
});

// accounting-api: pemeriksaan masukan, masuk ulang, berkas, dan pesan galat.
import { describe, expect, it, vi } from 'vitest';
import { BATAS_BERKAS, jalankan, jenisBerkas, kodeGalat, NAMA_AKSI, PERAN_BUKU, PERLU_MASUK_ULANG, Tolak, type Konteks } from '../../supabase/functions/_shared/accounting/aksi';

const ID = '00000000-0000-4000-8000-000000000001', HASH = 'a'.repeat(64);
const byte = (s: string) => new TextEncoder().encode(s);
const CSV = 'No Rekening : 1234564821\nTanggal,Keterangan,Debit,Kredit,Saldo\n2026-12-01,"BIAYA ADM","10,000.00","","90,000.00"\n2026-12-02,"SETORAN","","50,000.00","140,000.00"\n';
function siapkan(berkas: Record<string, Uint8Array> = {}, umurMasuk = 10) {
  const isi = new Map(Object.entries(berkas));
  const rpc = vi.fn(async (nama: string, _arg: Record<string, unknown>): Promise<unknown> => {
    if (nama === 'sp_acc_api_overview') return { banks: [{ id: ID, name: 'Contoh', last4: '4821', bank_code: 'CTH', active: true }], settings: { direct_bank_limit: 500_000 } };
    if (nama === 'sp_acc_api_bank_lines') return { total: 0, rows: [] };
    if (nama === 'sp_acc_api_open_items') return [];
    if (nama === 'sp_acc_api_settings') return { insurers: [] };
    if (nama === 'sp_acc_api_import_statement') return { statement_id: ID, lines: 2, new: 2, skipped: 0 };
    if (nama === 'sp_acc_api_save_suggestions') return 0;
    return ID;
  });
  const pindah = vi.fn(async (a: string, b: string) => { isi.set(b, isi.get(a)!); isi.delete(a); });
  const k: Konteks = { actor: ID, umurMasuk, rpc: rpc as unknown as Konteks['rpc'], sidik: async () => HASH, uuid: () => ID,
    berkas: { tiketUnggah: async () => 'tiket', unduh: async (p) => { const b = isi.get(p); if (!b) throw new Tolak('ACC_FILE_INVALID'); return b; }, tautan: async (p) => `https://contoh.test/${p}`, pindah } };
  return { k, rpc, pindah, isi };
}
const kode = async (p: Promise<unknown>) => p.then(() => 'lolos', (e) => kodeGalat(e).kode);

describe('siapa dan kapan', () => {
  it('OPERATOR dan admin asuransi tidak punya jalan masuk', () => { expect([...PERAN_BUKU]).toEqual(['MASTER_ADMIN', 'ADMIN', 'FINANCE', 'FINANCE_MANAGER', 'FINANCE_DIRECTOR']); });
  it('langkah penting menuntut masuk ulang setelah 15 menit, dan sebelum menyentuh database', async () => {
    const { k, rpc } = siapkan({}, 15 * 60 + 1);
    for (const a of PERLU_MASUK_ULANG) expect(await kode(jalankan(k, a, {}))).toBe('REAUTH_REQUIRED');
    expect(rpc).not.toHaveBeenCalled();
    expect(await kode(jalankan({ ...k, umurMasuk: Infinity }, 'request_decide', {}))).toBe('REAUTH_REQUIRED');
    expect(await kode(jalankan({ ...k, umurMasuk: -5 }, 'request_decide', {}))).toBe('REAUTH_REQUIRED');
  });
  it('setiap panggilan database membawa pelakunya dari sesi, bukan dari kiriman', async () => {
    const { k, rpc } = siapkan();
    await jalankan(k, 'requests', { p_actor: 'orang-lain', actor: 'orang-lain', status: 'MENUNGGU' });
    expect(rpc).toHaveBeenCalledWith('sp_acc_api_requests', { p_actor: ID, p_status: 'MENUNGGU' });
  });
  it('nama tindakan dari luar daftar ditolak, termasuk milik Object', async () => {
    const { k } = siapkan();
    for (const a of ['', 'constructor', '__proto__', 'sp_acc_sync', 'toString']) expect(await kode(jalankan(k, a, {}))).toBe('UNKNOWN_ACTION');
    expect(NAMA_AKSI.length).toBeGreaterThan(20);
  });
});

describe('masukan', () => {
  it('menolak bentuk yang salah sebelum sampai ke database', async () => {
    const { k, rpc } = siapkan();
    const coba: Array<[string, unknown]> = [['match', { line: 'x', aksi: 'TAHAN' }], ['match', { line: ID, aksi: 'HAPUS' }], ['match', { line: ID, aksi: 'PASANGKAN', items: [{ id: ID, amount: '100' }] }], ['ledger', { code: "1111' or 1=1", from: '2026-01-01', to: '2026-01-31' }],
      ['balances', { from: '2026-02-30', to: '2026-03-01' }], ['balances', { from: '2026-1-1', to: null }], ['by', { from: '2026-01-01', to: '2026-01-31', dim: 'RAHASIA' }], ['request_decide', { id: ID, decision: 'SETUJU', hash: 'x' }], ['request_create', { kind: 'HAPUS', date: '2026-01-01', memo: 'abc', payload: {}, client_key: 'kunci-1234' }],
      ['set_insurer_terms', { insurer_id: ID, premium_to: 'SUREPATH', commission_mode: 'TERPISAH', vat_rate: 2 }], ['add_bank_account', { name: 'Contoh', bank_code: 'BCA', number: '12', purpose: 'TITIPAN' }], ['balances', []], ['balances', 'teks']];
    for (const [a, p] of coba) expect(await kode(jalankan(k, a, p)), a).not.toBe('lolos');
    expect(rpc).not.toHaveBeenCalled();
  });
  it('nomor rekening penuh tidak pernah sampai ke database', async () => {
    const { k, rpc } = siapkan();
    await jalankan(k, 'add_bank_account', { name: 'Titipan', bank_code: 'bca', number: '001 122 4821', purpose: 'TITIPAN' });
    expect(rpc.mock.calls[0][1]).toEqual({ p_actor: ID, p_name: 'Titipan', p_bank_code: 'BCA', p_last4: '4821', p_number_hash: HASH, p_purpose: 'TITIPAN' });
  });
  it('jumlah baris yang diminta dibatasi', async () => {
    const { k, rpc } = siapkan();
    await jalankan(k, 'journals', { from: '2026-01-01', to: '2026-12-31', limit: 1e9, offset: -4 });
    expect(rpc.mock.calls[0][1]).toMatchObject({ p_limit: 500, p_offset: 0, p_kind: null, p_search: null });
  });
});

describe('berkas', () => {
  it('mengenali berkas dari isinya, bukan dari namanya', () => {
    expect(jenisBerkas(byte('%PDF-1.7 ...'))).toBe('pdf');
    expect(jenisBerkas(byte(CSV))).toBe('csv');
    expect(jenisBerkas(byte('  <html><script>1</script>'))).toBeNull();
    expect(jenisBerkas(new Uint8Array([0x4d, 0x5a, 0, 0, 3]))).toBeNull();
    expect(jenisBerkas(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe('jpg');
    expect(jenisBerkas(new Uint8Array())).toBeNull();
  });
  it('tiket unggah hanya untuk jenis dan ukuran yang boleh', async () => {
    const { k } = siapkan();
    expect(await jalankan(k, 'upload_ticket', { purpose: 'BUKTI', size: 1000, type: 'image/png' })).toEqual({ path: `masuk/${ID}.png`, token: 'tiket' });
    expect(await kode(jalankan(k, 'upload_ticket', { purpose: 'MUTASI', size: 1000, type: 'image/png' }))).toBe('ACC_FILE_INVALID');
    expect(await kode(jalankan(k, 'upload_ticket', { purpose: 'BUKTI', size: 1000, type: 'image/svg+xml' }))).toBe('ACC_FILE_INVALID');
    expect(await kode(jalankan(k, 'upload_ticket', { purpose: 'BUKTI', size: BATAS_BERKAS + 1, type: 'image/png' }))).toBe('ACC_FILE_TOO_LARGE');
  });
  it('bukti yang isinya bukan jenis yang diaku ditolak, dan jalur berkas orang lain tidak bisa dipakai', async () => {
    const { k, rpc } = siapkan({ [`masuk/${ID}.pdf`]: byte('<html>') });
    const dasar = { kind: 'BEBAN', date: '2026-12-01', memo: 'Sewa', payload: {}, client_key: 'kunci-1234' };
    for (const document of [`masuk/${ID}.pdf`, 'mutasi/rahasia.pdf', `masuk/../mutasi/${ID}.pdf`, `dokumen/${ID}.pdf`]) expect(await kode(jalankan(k, 'request_create', { ...dasar, document }))).toBe('ACC_FILE_INVALID');
    expect(rpc).not.toHaveBeenCalled();
  });
  it('CSV dibaca ulang di server: angka kiriman browser tidak dipercaya', async () => {
    const path = `masuk/${ID}.csv`, { k, rpc, pindah } = siapkan({ [path]: byte(CSV) });
    const r = await jalankan(k, 'import_statement', { bank: ID, path, file_name: 'mutasi.csv', statement: { from: '2020-01-01', to: '2020-01-01', opening: 1, closing: 2, format: 'UMUM', lines: [] } });
    const kirim = rpc.mock.calls.find(([n]) => n === 'sp_acc_api_import_statement')![1];
    expect(kirim).toMatchObject({ p_opening: 100_000, p_closing: 140_000, p_from: '2026-12-01', p_to: '2026-12-02', p_sha256: HASH });
    expect(pindah).toHaveBeenCalledWith(path, `mutasi/${ID}/${HASH.slice(0, 32)}.csv`);
    expect(r).toEqual({ lines: 2, new: 2, skipped: 0, suggested: 0 });
  });
  it('mutasi rekening lain ditolak', async () => {
    const path = `masuk/${ID}.csv`, { k } = siapkan({ [path]: byte(CSV.replace('1234564821', '1234560000')) });
    expect(await kode(jalankan(k, 'import_statement', { bank: ID, path, file_name: 'mutasi.csv', statement: {} }))).toBe('ACC_BANK_MISMATCH');
  });
});

describe('galat', () => {
  it('hanya kode sendiri yang keluar, pesan database tidak', () => {
    expect(kodeGalat({ message: 'ACC_SELF_APPROVAL' })).toEqual({ kode: 'ACC_SELF_APPROVAL', status: 403, dikenal: true });
    expect(kodeGalat({ message: 'duplicate key value violates unique constraint "sp_acc_requests_client_key"' })).toEqual({ kode: 'GAGAL', status: 500, dikenal: false });
    expect(kodeGalat(new Error('connect ECONNREFUSED 10.0.0.1'))).toMatchObject({ kode: 'GAGAL' });
    expect(kodeGalat(null)).toMatchObject({ kode: 'GAGAL' });
  });
});

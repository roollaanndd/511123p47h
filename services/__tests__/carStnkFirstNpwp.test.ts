// v2.105.0 — alur beli mobil Apps Mitra: STNK dulu, mobil baru tanpa STNK cukup
// BAST/BSTK, mobil baru yang sudah ber-STNK tetap wajib foto, nasabah
// perusahaan memakai NPWP, dan penilaian foto (peringkat, kondisi awal,
// cakupan baca antar foto, duplikat berkas persis).
//
// Semua data di sini contoh buatan (NIK, NPWP, plat, nama), bukan data nasabah.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  OONA_BINDER_PRESETS,
  evaluateUnderwriting,
  workingDaysBetween,
  type UwInput,
} from '../../supabase/functions/_shared/underwriting';
import {
  formatNpwp,
  isValidNpwp,
  looksLikeCompanyName,
  sanitizeInsured,
  validateInsuredKyc,
} from '../../supabase/functions/_shared/insuredKyc';
import {
  EXACT_HASH_SOURCE,
  exactHashFromSha,
  mergeSetReads,
  setReadGroups,
} from '../../supabase/functions/verify-survey-photos/logic';
import {
  PASS_THRESHOLD,
  RATING_BANDS,
  damageNotesFrom,
  ratingFor,
} from '../../supabase/functions/_shared/surveyPhotoRules';

const root = resolve(__dirname, '../..');
const read = (p: string) => readFileSync(resolve(root, p), 'utf8');

const AS_OF = new Date('2026-12-10T05:00:00Z');
const COMP = OONA_BINDER_PRESETS.COMPREHENSIVE;
const newCar = (over: Partial<UwInput> = {}): UwInput => ({
  make: 'Toyota', year: 2026, sumInsured: 350_000_000, vehicleClass: 'PASSENGER', useCategory: 'PRIVATE',
  isBrandNew: true, bstkDate: '2026-12-07', isEv: false, isSportCar: false, asOf: AS_OF, ...over,
});

describe('mobil baru: BAST/BSTK saja hanya bila belum punya STNK', () => {
  it('tanpa STNK dan BSTK dalam batas OONA: tanpa foto', () => {
    const r = evaluateUnderwriting(COMP, newCar({ hasStnk: false }));
    expect(r.survey).toBe('NON_SURVEY');
    expect(r.findings.map((f) => f.code)).toContain('NON_SURVEY');
  });

  it('sudah punya STNK: foto wajib walau BSTK masih baru', () => {
    const r = evaluateUnderwriting(COMP, newCar({ hasStnk: true }));
    expect(r.survey).toBe('PHOTOS');
    expect(r.findings.map((f) => f.code)).toContain('BRAND_NEW_HAS_STNK');
    expect(r.decision).toBe('ACCEPT');
  });

  it('tanpa keterangan STNK: perilaku lama tetap (order lama, wizard nasabah)', () => {
    expect(evaluateUnderwriting(COMP, newCar()).survey).toBe('NON_SURVEY');
  });

  it('tanpa STNK tetapi BSTK lewat 7 hari kerja: aturan asuransi tetap minta foto', () => {
    expect(evaluateUnderwriting(COMP, newCar({ hasStnk: false, bstkDate: '2026-11-20' })).survey).toBe('PHOTOS');
  });

  it('asuransi tanpa aturan underwriting tetap minta foto', () => {
    expect(evaluateUnderwriting(null, newCar({ hasStnk: false })).survey).toBe('PHOTOS');
  });
});

describe('nasabah perusahaan: NPWP pengganti KTP', () => {
  const company = {
    holder_type: 'COMPANY' as const,
    name: 'PT Contoh Maju Sejahtera',
    phone: '081200000001',
    npwp: '012345678901000',
    email: 'admin@contoh.test',
  };

  it('NPWP 15 atau 16 digit diterima, angka sama semua ditolak', () => {
    expect(isValidNpwp('01.234.567.8-901.000')).toBe(true);
    expect(isValidNpwp('0123456789012345')).toBe(true);
    expect(isValidNpwp('12345')).toBe(false);
    expect(isValidNpwp('000000000000000')).toBe(false);
    expect(formatNpwp('012345678901000')).toBe('01.234.567.8-901.000');
  });

  it('perusahaan lolos tanpa NIK, tanggal lahir dan pekerjaan', () => {
    const r = validateInsuredKyc(company);
    expect(r.ok).toBe(true);
    expect(r.errors).toEqual({});
  });

  it('perusahaan tanpa NPWP ditolak dengan pesan NPWP', () => {
    const r = validateInsuredKyc({ ...company, npwp: '' });
    expect(r.ok).toBe(false);
    expect(r.errors.npwp).toMatch(/NPWP/);
    expect(r.errors.nik).toBeUndefined();
  });

  it('perorangan tetap wajib NIK, tanggal lahir dan pekerjaan', () => {
    const r = validateInsuredKyc({ name: 'Budi Contoh', phone: '081200000002', email: 'budi@contoh.test' });
    expect(r.errors.nik).toBeDefined();
    expect(r.errors.birth_date).toBeDefined();
    expect(r.errors.occupation).toBeDefined();
  });

  it('sanitizeInsured membuang NIK dan tanggal lahir untuk perusahaan, dan NPWP untuk perorangan', () => {
    const c = sanitizeInsured({ ...company, nik: '3171010101900001', birth_date: '1990-01-01', occupation: 'Wiraswasta' });
    expect(c).toMatchObject({ holder_type: 'COMPANY', npwp: '012345678901000' });
    expect(c?.nik).toBeUndefined();
    expect(c?.birth_date).toBeUndefined();
    const p = sanitizeInsured({ holder_type: 'PERSONAL', name: 'Budi', npwp: '012345678901000' });
    expect(p?.npwp).toBeUndefined();
  });

  it('nama pemilik STNK berbadan usaha dikenali', () => {
    expect(looksLikeCompanyName('PT. CONTOH MAJU')).toBe(true);
    expect(looksLikeCompanyName('CV Sumber Contoh')).toBe(true);
    expect(looksLikeCompanyName('Koperasi Contoh Bersama')).toBe(true);
    expect(looksLikeCompanyName('CONTOH INDONESIA TBK')).toBe(true);
    expect(looksLikeCompanyName('BUDI PRATAMA')).toBe(false);
    expect(looksLikeCompanyName('PUTRI CONTOH')).toBe(false);
  });

  it('server menerima NPWP untuk perusahaan dan tidak menyimpan NPWP di kolom NIK', () => {
    const src = read('supabase/functions/data-gateway/actions/orders.ts');
    expect(src).toContain("insured?.holder_type === 'COMPANY'");
    expect(src).toContain('isValidNpwp(insured?.npwp');
    expect(src).toContain('client_ktp:        companyHolder ? null');
    expect(src).toContain("case 'get_order_capabilities'");
    expect(src).toContain('hasStnk: typeof uw.has_stnk');
  });

  it('wizard hanya menawarkan perusahaan bila server mendukungnya', () => {
    const src = read('components/agent/VehicleUnderwritingWizard.tsx');
    expect(src).toContain('getOrderCapabilities()');
    expect(src).toContain('<HolderTypeSwitch value={holderType}');
    expect(src).toContain("identityKind: companyHolder ? 'NPWP' : 'KTP'");
  });
});

describe('wizard: STNK dulu, mobil baru tanpa STNK, berkas gagal terlihat', () => {
  const src = read('components/agent/VehicleUnderwritingWizard.tsx');
  it('nama pemilik STNK mengisi nama pemegang polis dan mendeteksi PT', () => {
    expect(src).toContain('looksLikeCompanyName(owner)');
    expect(src).toContain("setCustomerInput((prev) => (prev.name.trim() ? prev : { ...prev, name: owner }))");
  });
  it('mobil baru tanpa STNK tidak butuh plat dan cukup BAST', () => {
    expect(src).toContain('Mobil baru, belum ada STNK?');
    expect(src).toContain('const nonSurveySkip = nonSurvey && brandNewNoStnk && photoCount === 0;');
    expect(src).toContain('(brandNewNoStnk || (vehicleDetails.plateCode && vehicleDetails.plateNum && vehicleDetails.plateSuffix))');
    expect(src).toContain('has_stnk: uwProfile.isBrandNew ? !noStnkYet : true');
  });
  it('dokumen yang gagal diunggah tampil di layar order terkirim', () => {
    expect(src).toContain('setAttachFailed(res.failed)');
    expect(src).toContain('belum terunggah:');
  });
});

describe('peringkat foto A sampai E dan kondisi awal kendaraan', () => {
  it('peringkat mengikuti skor dan status tanpa mengubah batas lulus', () => {
    expect(PASS_THRESHOLD).toBe(80);
    expect(ratingFor('LOLOS', 100)?.rating).toBe('A');
    expect(ratingFor('LOLOS', 95)?.rating).toBe('A');
    expect(ratingFor('LOLOS', 94)?.rating).toBe('B');
    expect(ratingFor('LOLOS', 88)?.rating).toBe('B');
    expect(ratingFor('LOLOS', 87)?.rating).toBe('C');
    expect(ratingFor('LOLOS', 80)?.rating).toBe('C');
    expect(ratingFor('DITOLAK', 79)?.rating).toBe('D');
    expect(ratingFor('DITOLAK', 0, true)?.rating).toBe('E');
    expect(ratingFor('BELUM_DAPAT_DINILAI', 90)).toBeNull();
    expect(RATING_BANDS.map((b) => b.rating)).toEqual(['A', 'B', 'C', 'D', 'E']);
  });

  it('skor sama selalu peringkat sama', () => {
    for (let s = 0; s <= 100; s++) {
      expect(ratingFor('LOLOS', s)?.rating).toBe(ratingFor('LOLOS', s)?.rating);
    }
  });

  it('kerusakan dicatat sebagai kondisi awal', () => {
    const notes = damageNotesFrom([
      { code: 'DAMAGE_LIGHT', slot: 'front', detail: 'Baret halus di bumper depan' },
      { code: 'DAMAGE_MEDIUM', slot: 'left', detail: 'Penyok di pintu kiri' },
      { code: 'NO_TIMESTAMP', slot: 'back', detail: '' },
    ]);
    expect(notes).toEqual([
      { slot: 'front', severity: 'RINGAN', detail: 'Baret halus di bumper depan' },
      { slot: 'left', severity: 'SEDANG', detail: 'Penyok di pintu kiri' },
    ]);
  });
});

describe('baca antar foto mencakup keempat sisi', () => {
  const p = (slot: 'front' | 'back' | 'right' | 'left' | 'interior') => ({ slot });
  it('kelompok pertama tetap depan, belakang, kanan; kelompok kedua memuat kiri', () => {
    const g = setReadGroups([p('interior'), p('left'), p('right'), p('back'), p('front')]);
    expect(g.map((x) => x.map((y) => y.slot))).toEqual([
      ['front', 'back', 'right'],
      ['left', 'front', 'back'],
    ]);
  });
  it('tanpa foto kiri hanya satu kelompok; kurang dari dua foto luar tidak dibaca', () => {
    expect(setReadGroups([p('front'), p('back'), p('right')]).length).toBe(1);
    expect(setReadGroups([p('front'), p('interior')]).length).toBe(0);
  });
  it('gabungan mengambil temuan terberat dan buktinya', () => {
    const a = { differentVehicle: 'TIDAK' as const, differentVehicleEvidence: '', differentLocation: 'MUNGKIN' as const, differentLocationEvidence: 'Lantai berbeda' };
    const b = { differentVehicle: 'TIDAK' as const, differentVehicleEvidence: '', differentLocation: 'JELAS' as const, differentLocationEvidence: 'Kiri di jalan, lainnya di garasi' };
    expect(mergeSetReads([a, b])).toMatchObject({ differentLocation: 'JELAS', differentLocationEvidence: 'Kiri di jalan, lainnya di garasi' });
    expect(mergeSetReads([a, null])).toEqual(a);
    expect(mergeSetReads([null, null])).toBeNull();
  });
});

describe('duplikat berkas persis tanpa pustaka gambar', () => {
  it('sidik 64 bit dari SHA-256 stabil dan bertanda', () => {
    const sha = 'ffffffffffffffff0123456789abcdef0123456789abcdef0123456789abcdef';
    expect(exactHashFromSha(sha)).toBe(-1n);
    expect(exactHashFromSha(sha)).toBe(exactHashFromSha(sha));
    expect(exactHashFromSha('bukan-sha')).toBeNull();
  });
  it('sidik persis disimpan terpisah dan tidak dibandingkan dengan hash visual', () => {
    const src = read('supabase/functions/verify-survey-photos/index.ts');
    expect(EXACT_HASH_SOURCE).toBe('SURVEY_SHA');
    expect(src).toContain(".neq('source_type', EXACT_HASH_SOURCE)");
    expect(src).toContain('exactHashFromSha(p.sha256)');
    expect(src).toContain("source_type: EXACT_HASH_SOURCE");
  });
});

describe('v2.105.0 — BSTK hari ini menurut tanggal Jakarta', () => {
  it('BSTK hari ini (WIB) tidak terbaca di masa depan pada 00.00 sampai 07.00 WIB', () => {
    // 31 Des 2026 02.00 WIB = 30 Des 2026 19.00 UTC.
    const asOf = new Date('2026-12-30T19:00:00Z');
    expect(workingDaysBetween('2026-12-31', asOf)).toBe(0);
    expect(evaluateUnderwriting(OONA_BINDER_PRESETS.COMPREHENSIVE, {
      year: 2026, sumInsured: 250_000_000, isBrandNew: true, bstkDate: '2026-12-31', hasStnk: false, asOf,
    } as any).survey).toBe('NON_SURVEY');
  });
  it('tanggal setelah hari ini (WIB) tetap ditolak sebagai masa depan', () => {
    const asOf = new Date('2026-12-30T19:00:00Z');
    expect(workingDaysBetween('2027-01-01', asOf)).toBe(-1);
  });
});


describe('v2.107.0 — pilihan "Sudah punya STNK?" langsung menghitung ulang', () => {
  it('uwInput bergantung pada noStnkYet, jadi foto langsung wajib saat mitra memilih sudah ber-STNK', () => {
    const src = readFileSync(resolve(__dirname, '../../components/agent/VehicleUnderwritingWizard.tsx'), 'utf8');
    const memo = src.slice(src.indexOf('const uwInput = useMemo('));
    const deps = memo.slice(memo.indexOf('}), ['), memo.indexOf(']);') + 1);
    expect(deps).toContain('noStnkYet');
  });
});

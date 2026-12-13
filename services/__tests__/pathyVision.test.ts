// Analisa foto kendaraan oleh Pathy + perbaikan penyebab "tidak berfungsi".
//
// Uji pertama di bawah adalah inti dari laporan pemilik 21 Okt 2026:
// compressImageBase64() dipanggil SEBELUM permintaan AI dikirim, dan dulu
// promise-nya hanya diselesaikan di onload/onerror. Kalau dua-duanya tidak
// pernah menyala, `await` tidak pernah kembali: spinner menyala terus, NOL
// permintaan keluar, dan tidak ada error sama sekali. Bukti produksinya:
// `ai-proxy` nol invokasi dalam 24 jam padahal fiturnya dilaporkan tidak jalan.
//
// jsdom tidak memuat data URL, jadi di sini onload/onerror memang tidak pernah
// menyala — lingkungan ujinya persis mereproduksi kasus gantung itu.
// v2.26.0: penilaian kini lewat pemeriksaan awal di server (skor dihitung kode
// dari tabel poin tetap). Uji ini memalsukan persiapan foto dan panggilan
// server, lalu memastikan hasilnya tetap tercatat sebagai pekerjaan Pathy.
import { describe, it, expect, vi, beforeEach } from 'vitest';

const requestSurveyPreflight = vi.fn();
const prepareSurveyPhoto = vi.fn();
const recordPathyTurn = vi.fn();

vi.mock('../surveyPhotoMeta', () => ({
  prepareSurveyPhoto: (...a: unknown[]) => prepareSurveyPhoto(...a),
}));
vi.mock('../surveyPhotoVerification', () => ({
  requestSurveyPreflight: (...a: unknown[]) => requestSurveyPreflight(...a),
}));
vi.mock('../pathyLog', () => ({
  recordPathyTurn: (...a: unknown[]) => recordPathyTurn(...a),
}));

const EMPTY_META = { takenAt: null, software: null, make: null, model: null, gps: null, aiMarkers: [], fileName: null, mime: 'image/jpeg' };

function score(status: 'LOLOS' | 'DITOLAK' | 'BELUM_DAPAT_DINILAI', value: number, deductions: unknown[] = []) {
  return {
    version: 'skor-foto-v1', prompt_version: 'pathy-photo-v1', status, score: value, threshold: 80,
    deductions, summary: `Skor ${value}.`, reference_time: '2026-12-13T00:00:00.000Z',
    missing_slots: [], unread_slots: [],
  };
}

beforeEach(() => {
  requestSurveyPreflight.mockReset();
  recordPathyTurn.mockReset();
  prepareSurveyPhoto.mockReset();
  prepareSurveyPhoto.mockResolvedValue({ dataUrl: 'data:image/jpeg;base64,AAA', meta: EMPTY_META });
});

describe('pathyAnalyzeVehiclePhotos', () => {
  const foto = [{ id: 'front', data: 'data:image/jpeg;base64,AAA' }];
  const kendaraan = { brand: 'Toyota', model: 'Avanza', color: 'Hitam', plate: 'B 1234 XY' };

  it('mengirim foto + data STNK ke pemeriksaan awal dan memetakan skor LOLOS', async () => {
    requestSurveyPreflight.mockResolvedValue({ success: true, data: score('LOLOS', 95) });
    const { pathyAnalyzeVehiclePhotos } = await import('../pathyVision');
    const hasil = await pathyAnalyzeVehiclePhotos(foto, kendaraan);

    expect(hasil.success).toBe(true);
    expect(hasil.auditVerdict).toBe('CLEAN');
    expect(hasil.score).toBe(95);
    const [photos, vehicle] = requestSurveyPreflight.mock.calls[0];
    expect(photos).toEqual([{ slot: 'front', data: 'data:image/jpeg;base64,AAA', meta: { photo: EMPTY_META } }]);
    expect(vehicle).toMatchObject({ plate: 'B 1234 XY', color: 'Hitam', make: 'Toyota' });
    const turn = recordPathyTurn.mock.calls[0][0];
    expect(turn.question).toContain('Toyota Avanza');
    expect(turn.answer).toContain('CLEAN');
    expect(turn.answer).toContain('95');
    expect(turn.degraded).toBe(false);
    expect(turn.toolsUsed).toEqual(['vehicle_photo_survey']);
  });

  it('skor di bawah 80 menjadi REJECTED dengan alasan yang bisa dibaca', async () => {
    requestSurveyPreflight.mockResolvedValue({
      success: true,
      data: score('DITOLAK', 70, [{ code: 'EDIT_SOFTWARE', label: 'Diolah aplikasi edit', detail: 'Snapseed', points: -30, hard: false, slot: 'front' }]),
    });
    const { pathyAnalyzeVehiclePhotos } = await import('../pathyVision');
    const hasil = await pathyAnalyzeVehiclePhotos(foto, kendaraan);
    expect(hasil.auditVerdict).toBe('REJECTED');
    expect(hasil.rejectionReason).toContain('70');
    expect(recordPathyTurn.mock.calls[0][0].answer).toContain('Diolah aplikasi edit -30');
  });

  it('mencatat kegagalan sebagai degraded DAN menyimpan sebabnya', async () => {
    requestSurveyPreflight.mockResolvedValue({ success: false, error: 'Pemeriksaan gagal: 401 Unauthorized' });
    const { pathyAnalyzeVehiclePhotos } = await import('../pathyVision');
    const hasil = await pathyAnalyzeVehiclePhotos(foto, kendaraan);

    expect(hasil.success).toBe(false);
    const turn = recordPathyTurn.mock.calls[0][0];
    expect(turn.degraded).toBe(true);
    // Sebab yang bisa ditindaklanjuti, bukan "AI tidak tersedia".
    expect(turn.answer).toContain('401 Unauthorized');
  });

  it('tetap memulangkan hasil penilaian walau perekaman gagal', async () => {
    requestSurveyPreflight.mockResolvedValue({ success: true, data: score('BELUM_DAPAT_DINILAI', 85) });
    recordPathyTurn.mockImplementation(() => { throw new Error('rekaman mati'); });
    const { pathyAnalyzeVehiclePhotos } = await import('../pathyVision');
    // Rekaman tidak boleh pernah menggagalkan penilaian yang sudah berhasil.
    await expect(pathyAnalyzeVehiclePhotos(foto, kendaraan)).resolves.toMatchObject({ success: true, auditVerdict: 'REVIEW_REQUIRED' });
  });

  it('jalan tanpa konteks STNK', async () => {
    requestSurveyPreflight.mockResolvedValue({ success: true, data: score('LOLOS', 100) });
    const { pathyAnalyzeVehiclePhotos } = await import('../pathyVision');
    await pathyAnalyzeVehiclePhotos(foto);
    expect(requestSurveyPreflight.mock.calls[0][1]).toBeUndefined();
    expect(recordPathyTurn.mock.calls[0][0].question).toContain('tanpa konteks STNK');
  });
});

import React from 'react';
import { Camera, Check, Loader2, X } from 'lucide-react';
import { validateVehiclePhoto } from '../../services/geminiService';
import { extractStnkOcr } from '../../services/stnkOcr';
import { readSurveyPhotoFile } from '../../services/surveyPhotoMeta';
import { formatPoints, type SurveyDeduction, type SurveyScore } from '../../services/surveyPhotoVerification';
import { PASS_THRESHOLD, SURVEY_AI_DISCLAIMER, SURVEY_AI_DISCLAIMER_TITLE } from '../../supabase/functions/_shared/surveyPhotoRules';
import SurveySlotGuide, { type SurveyGuideSide } from '../agent/purchase/SurveySlotGuide';
import { Button, Mascot } from '../ui';
import { DocumentPhoto, Notice, Section } from './parts';

type PhotoState = Record<string, { status: 'LOADING' | 'VALID' | 'INVALID'; msg?: string }>;

interface StepSurveyProps {
  survey: any;
  setSurvey: (s: any) => void;
  setStnkResult: (r: any) => void;
  loading: boolean;
  setLoading: (l: boolean) => void;
  loadingType: 'KTP' | 'STNK' | 'SURVEY' | null;
  setLoadingType: (t: 'KTP' | 'STNK' | 'SURVEY' | null) => void;
  photoValidation: PhotoState;
  setPhotoValidation: React.Dispatch<React.SetStateAction<PhotoState>>;
  vehicle: any;
  /** Pesan dari useSurveyAnalysis. */
  analysisError: string | null;
  onPhotosChange: () => void;
  onAnalyze: () => void;
}

const SLOTS: { id: string; label: string; desc: string; side: SurveyGuideSide }[] = [
  { id: 'front', label: 'Depan', desc: 'Sisi depan mobil', side: 'front' },
  { id: 'back', label: 'Belakang', desc: 'Sisi belakang mobil', side: 'back' },
  { id: 'right', label: 'Sisi kanan', desc: 'Samping kanan', side: 'right' },
  { id: 'left', label: 'Sisi kiri', desc: 'Samping kiri', side: 'left' },
  { id: 'interior', label: 'Dashboard', desc: 'Bagian dalam mobil', side: 'dashboard' },
];
const slotLabel = (id: string | null) => SLOTS.find((s) => s.id === id)?.label ?? null;

const VERDICT = {
  CLEAN: { tone: 'ok', title: 'Foto memenuhi syarat', text: 'Anda bisa lanjut ke langkah berikutnya.' },
  REJECTED: { tone: 'error', title: 'Foto belum memenuhi syarat', text: `Ganti foto yang bermasalah dengan foto baru dari kamera, lalu nilai lagi. Pengajuan bisa lanjut setelah nilainya ${PASS_THRESHOLD} atau lebih.` },
  REVIEW_REQUIRED: { tone: 'warn', title: 'Sebagian foto belum terbaca', text: 'Ganti foto yang kurang jelas lalu nilai lagi. Anda juga bisa lanjut: tim kami memeriksa fotonya dulu, dan pembayaran dibuka setelah disetujui.' },
  MANUAL_REQUIRED: { tone: 'warn', title: 'Foto belum bisa dinilai otomatis', text: 'Coba nilai lagi. Anda juga bisa lanjut: tim kami memeriksa fotonya dulu, dan pembayaran dibuka setelah disetujui.' },
} as const;

const Deduction: React.FC<{ d: SurveyDeduction }> = ({ d }) => (
  <li className="flex items-start justify-between gap-4 py-3">
    <div className="min-w-0">
      <p className="text-sm font-medium text-ds-ink">{slotLabel(d.slot) ? `${slotLabel(d.slot)}: ` : ''}{d.label}</p>
      {d.detail && <p className="mt-0.5 text-xs leading-normal text-ds-ink3">{d.detail}</p>}
    </div>
    <span className={`shrink-0 whitespace-nowrap text-sm font-bold tabular-nums ${d.hard ? 'text-rose-700 dark:text-rose-300' : 'text-ds-ink2'}`}>
      {d.hard || d.points === null ? 'Ditolak' : `${formatPoints(d)} poin`}
    </span>
  </li>
);

const StepSurvey: React.FC<StepSurveyProps> = ({
  survey, setSurvey, setStnkResult, loading, setLoading, loadingType, setLoadingType,
  photoValidation, setPhotoValidation, vehicle, analysisError, onPhotosChange, onAnalyze,
}) => {
  const [stnkError, setStnkError] = React.useState<string | null>(null);

  const handleStnkUpload = (file: File) => {
    setStnkError(null);
    setLoading(true);
    setLoadingType('STNK');
    const reader = new FileReader();
    reader.onload = async () => {
      const base64 = reader.result as string;
      const mimeType = base64.split(';')[0].split(':')[1] || 'image/jpeg';
      try {
        const response = await extractStnkOcr(base64, mimeType);
        const hasReadableFields = Boolean(response.plate || response.brand || response.vin || response.engineNo);
        if (response.status !== 'ERROR' && hasReadableFields) {
          setSurvey((prev: any) => ({ ...prev, stnk: base64 }));
          setStnkResult({
            ownerName: response.ownerName || 'TIDAK TERDETEKSI',
            plate: response.plate || 'TIDAK TERDETEKSI',
            vin: response.vin || 'TIDAK TERDETEKSI',
            engine: response.engineNo || 'TIDAK TERDETEKSI',
            color: response.color || 'TIDAK TERDETEKSI',
            year: response.year?.toString() || vehicle.year.toString(),
            status: response.status,
            confidence: response.confidence,
            notes: response.notes,
            source: response.source,
          });
        } else {
          setStnkError(response.notes || 'STNK belum terbaca. Pastikan tulisannya jelas dan tidak terpotong, lalu foto ulang.');
        }
      } finally {
        setLoading(false);
        setLoadingType(null);
      }
    };
    reader.readAsDataURL(file);
  };

  const handlePhotoUpload = async (file: File, slotId: string, slotLabel: string) => {
    if (!file) return;
    onPhotosChange();
    // v2.26.0 — baca berkas asli sekali: nama berkas, tanggal ambil, GPS dan
    // penanda AI dicatat sebelum foto dikompres (lihat surveyPhotoMeta).
    let base64: string;
    try {
      base64 = (await readSurveyPhotoFile(file)).dataUrl;
    } catch {
      setPhotoValidation(prev => ({ ...prev, [slotId]: { status: 'INVALID', msg: 'Foto tidak bisa dibaca. Coba pilih foto lain.' } }));
      return;
    }
    // Optimistic update. Foto berganti = hasil penilaian lama tidak berlaku
    // lagi, supaya foto yang lolos tidak bisa ditukar setelah dinilai.
    setSurvey((prev: any) => ({
      ...prev,
      photos: { ...prev.photos, [slotId]: base64 },
      ...(prev.verdict ? { verdict: '', score: 0, scoreDetail: null, rejectionReason: '', detailedIssues: [], underwritingReport: '' } : {}),
    }));
    
    if (file.size > 10 * 1024 * 1024) {
       setPhotoValidation(prev => ({ 
           ...prev, 
           [slotId]: { status: 'INVALID', msg: 'Ukuran foto lebih dari 10 MB. Pilih foto yang lebih kecil.' } 
       }));
       return;
    }

    const img = new Image();
    img.src = base64;
    img.onload = async () => {
        if (img.width < 600 || img.height < 400) {
           setPhotoValidation(prev => ({ 
               ...prev, 
               [slotId]: { status: 'INVALID', msg: 'Foto terlalu kecil. Pakai foto asli dari kamera.' } 
           }));
           return;
        }

        setPhotoValidation(prev => ({ ...prev, [slotId]: { status: 'LOADING' } }));

        try {
          const result = await validateVehiclePhoto(base64, slotLabel);
          setPhotoValidation(prev => ({ 
            ...prev, 
            [slotId]: { 
              status: result.valid ? 'VALID' : 'INVALID',
              msg: result.issue
            } 
          }));
        } catch {
          // A failed AI check is not evidence that the photo is valid.
          setPhotoValidation(prev => ({
            ...prev,
            [slotId]: { status: 'INVALID', msg: 'Foto belum bisa diperiksa. Periksa koneksi, lalu ganti foto.' }
          }));
        }
    };
  };

  const removePhoto = (slotId: string) => {
    const photos = { ...survey.photos };
    delete photos[slotId];
    onPhotosChange();
    setSurvey({ ...survey, photos, score: 0, verdict: '', scoreDetail: null });
    setPhotoValidation(prev => { const next = { ...prev }; delete next[slotId]; return next; });
  };

  const capturedCount = Object.keys(survey.photos).length;
  const analyzing = loading && loadingType === 'SURVEY';
  // Hasilnya muncul di bawah foto, jadi bawa layar ke sana saat penilaian
  // dimulai dan selesai.
  const result = React.useRef<HTMLDivElement>(null);
  const wasAnalyzing = React.useRef(false);
  React.useEffect(() => {
    if (analyzing !== wasAnalyzing.current) result.current?.scrollIntoView?.({ behavior: 'smooth', block: 'center' });
    wasAnalyzing.current = analyzing;
  }, [analyzing]);
  const verdict = VERDICT[survey.verdict as keyof typeof VERDICT];
  const score: SurveyScore | null = survey.scoreDetail ?? null;
  const scored = survey.verdict === 'CLEAN' || survey.verdict === 'REJECTED';

  return (
    <>
      <Section title="Foto STNK">
        <DocumentPhoto
          name="STNK"
          hint={survey.stnk ? 'Foto STNK sudah ada. Ganti bila kurang jelas.' : 'Foto seluruh halaman STNK, tulisannya harus terbaca.'}
          preview={survey.stnk}
          busy={loading && loadingType === 'STNK'}
          onPick={handleStnkUpload}
          onRemove={() => setSurvey({ ...survey, stnk: null })}
        />
        {stnkError && <div className="mt-4"><Notice tone="error">{stnkError}</Notice></div>}
      </Section>

      <Section
        title="Foto mobil"
        hint="Ambil lima foto dengan kamera, di tempat terang, seluruh mobil terlihat. Foto dari 5 hari terakhir masih bisa dipakai."
        action={<span className="shrink-0 whitespace-nowrap rounded-full bg-ds-card2 px-3 py-1 text-xs font-bold tabular-nums text-ds-ink2">{capturedCount} dari 5</span>}
      >
        <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {SLOTS.map((slot) => {
            const photo = survey.photos[slot.id];
            const state = photoValidation[slot.id];
            const invalid = state?.status === 'INVALID';
            const pick = (
              <input
                type="file"
                accept="image/*"
                aria-label={`Foto ${slot.label.toLowerCase()}`}
                disabled={analyzing}
                className="absolute inset-0 cursor-pointer opacity-0"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (file) void handlePhotoUpload(file, slot.id, slot.desc);
                }}
              />
            );
            return (
              <li key={slot.id} className="last:col-span-2 sm:last:col-span-1">
                <div className={`relative aspect-[4/3] overflow-hidden rounded-xl border focus-within:ring-2 focus-within:ring-emerald-700/40 ${
                  photo ? (invalid ? 'border-2 border-rose-600' : 'border-ds-border') : 'border-dashed border-ds-border-strong bg-ds-card2 hover:border-ds-green'
                } ${slot.id === 'interior' ? 'max-sm:aspect-[8/3]' : ''}`}>
                  {photo ? (
                    <>
                      <img src={photo} alt={`Foto ${slot.label.toLowerCase()}`} className="absolute inset-0 h-full w-full object-cover" />
                      {pick}
                      <span className="pointer-events-none absolute bottom-2 left-2 inline-flex items-center gap-1 rounded-full bg-neutral-900/80 px-2 py-1 text-xs font-medium text-white">
                        {state?.status === 'LOADING' && <Loader2 size={14} className="animate-spin" aria-hidden />}
                        {state?.status === 'VALID' && <Check size={14} aria-hidden />}
                        {state?.status === 'LOADING' ? 'Memeriksa' : slot.label}
                      </span>
                      {!analyzing && (
                        <button type="button" onClick={() => removePhoto(slot.id)} aria-label={`Hapus foto ${slot.label.toLowerCase()}`} className="absolute right-0 top-0 flex h-11 w-11 items-center justify-center">
                          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-neutral-900/80 text-white"><X size={16} aria-hidden /></span>
                        </button>
                      )}
                    </>
                  ) : (
                    <div className="flex h-full flex-col items-center justify-center gap-1 text-center">
                      <SurveySlotGuide side={slot.side} className="h-10 w-16 text-ds-ink3" />
                      <span className="inline-flex items-center gap-1.5 text-sm font-medium text-ds-ink"><Camera size={16} strokeWidth={1.75} aria-hidden className="text-ds-green" />{slot.label}</span>
                      {pick}
                    </div>
                  )}
                </div>
                {invalid && <p role="alert" className="mt-1.5 text-xs font-medium leading-normal text-rose-700 dark:text-rose-300">{state?.msg || 'Foto kurang jelas.'} Pilih fotonya untuk mengganti.</p>}
              </li>
            );
          })}
        </ul>
      </Section>

      <div ref={result} className="space-y-4 empty:hidden">
        {analyzing && (
          <div role="status" className="flex items-center gap-4 rounded-2xl border border-ds-border bg-ds-card p-4">
            <Mascot pose="think" size={64} />
            <div>
              <p className="text-base font-bold text-ds-ink">Pathy sedang menilai foto</p>
              <p className="mt-1 text-sm leading-normal text-ds-ink2">Mencocokkan plat, warna, dan kondisi mobil. Tunggu sebentar, jangan tutup halaman ini.</p>
            </div>
          </div>
        )}

        {!analyzing && !verdict && analysisError && <Notice tone="error">{analysisError}</Notice>}

        {!analyzing && verdict && (
          <>
            <Notice
              tone={verdict.tone}
              title={scored ? `${verdict.title}: nilai ${survey.score} dari 100` : verdict.title}
              action={survey.verdict !== 'CLEAN' && <Button variant="secondary" onClick={onAnalyze}>Nilai lagi</Button>}
            >
              {survey.verdict === 'MANUAL_REQUIRED' && analysisError ? `${analysisError} ` : ''}{verdict.text}
              {survey.verdict === 'REJECTED' && survey.rejectionReason && <span className="mt-2 block">{survey.rejectionReason}</span>}
            </Notice>
            {survey.verdict !== 'MANUAL_REQUIRED' && (
              <Section title="Rincian penilaian" hint={`Nilai awal 100, dikurangi poin untuk setiap temuan. Batas lulus ${score?.threshold ?? PASS_THRESHOLD}.`}>
                {score?.deductions?.length
                  ? <ul className="divide-y divide-ds-border border-y border-ds-border">{score.deductions.map((d, i) => <Deduction key={`${d.code}-${d.slot ?? ''}-${i}`} d={d} />)}</ul>
                  : <p className="text-sm text-ds-ink2">{scored ? 'Tidak ada pengurangan poin.' : 'Belum ada nilai karena sebagian foto belum terbaca.'}</p>}
                {score?.unread_slots?.length ? <p className="mt-3 text-sm text-ds-ink2">Belum terbaca: {score.unread_slots.map((s) => slotLabel(s) ?? s).join(', ')}.</p> : null}
                <p className="mt-4 text-xs leading-normal text-ds-ink3"><span className="font-bold">{SURVEY_AI_DISCLAIMER_TITLE}.</span> {SURVEY_AI_DISCLAIMER}</p>
              </Section>
            )}
          </>
        )}
      </div>
    </>
  );
};

export default StepSurvey;

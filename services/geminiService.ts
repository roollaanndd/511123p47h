import { wrapUserContent, UNTRUSTED_INPUT_NOTICE } from './promptSafety';
import { supabase } from './db';

// ─── Model constants — swap any of these to change the model used ─────────────
const VISION_MODEL  = 'openai/gpt-4o-mini';              // OCR, photo validation, damage
const SURVEY_MODEL  = 'openai/gpt-4o';                   // multi-image underwriting
const TEXT_MODEL    = 'anthropic/claude-3.5-haiku-20241022'; // product explainer
export const CHAT_MODEL = 'anthropic/claude-3.5-haiku-20241022'; // health chatbot

// ─── Proxy through Supabase edge function — keeps OpenRouter key server-side ──
const AI_PROXY_URL  = `${import.meta.env.VITE_SUPABASE_URL as string}/functions/v1/ai-proxy`;
const SUPABASE_ANON = import.meta.env.VITE_SUPABASE_ANON_KEY as string;
const AI_PROXY_TIMEOUT_MS = 60_000;

export interface AiProxyMessage {
  role: 'system' | 'user' | 'assistant';
  content: string | Array<{ type: 'text'; text: string } | { type: 'image_url'; image_url: { url: string } }>;
}

export interface AiProxyRequest {
  model: string;
  messages: AiProxyMessage[];
  max_tokens?: number;
  temperature?: number;
  response_format?: { type: 'json_object' | 'text' };
}

/** Extract a human-readable error message from flat or nested OpenRouter error payloads. */
export function extractAiErrorMessage(body: any, status: number): string {
  const raw =
    typeof body?.error === 'string'
      ? body.error
      : typeof body?.error?.message === 'string'
        ? body.error.message
        : typeof body?.message === 'string'
          ? body.message
          : '';
  if (status === 401) {
    return raw || 'Sesi login berakhir (401). Silakan login ulang untuk menggunakan fitur AI.';
  }
  if (status === 402 || /insufficient credits|never purchased credits/i.test(raw)) {
    return 'Kredit AI OpenRouter habis (HTTP 402). Silakan isi ulang kredit di openrouter.ai/settings/credits.';
  }
  if (status === 429) {
    return raw || 'Batas permintaan AI tercapai (429). Coba lagi dalam beberapa menit.';
  }
  if (status === 503) {
    return raw || 'Layanan AI belum dikonfigurasi (503).';
  }
  return raw || `AI proxy error (HTTP ${status})`;
}

/**
 * Direct fetch to `ai-proxy` with ONLY CORS-safe headers (`Authorization`,
 * `apikey`, `Content-Type`).
 *
 * Previously this file instantiated `new OpenAI({ dangerouslyAllowBrowser: true })`,
 * which in `openai@6.x` injects `x-stainless-*` headers on every request and
 * appends `/chat/completions` — causing browsers to fail CORS preflight against
 * Supabase Edge Functions before the function is even reached.
 */
export async function callAiProxy(payload: AiProxyRequest): Promise<{ choices: Array<{ message?: { content?: string | null } }>; model?: string; usage?: any }> {
  let { data: { session } } = await supabase.auth.getSession();
  const expiresAtMs = session?.expires_at ? session.expires_at * 1000 : 0;
  if (!session || (expiresAtMs && expiresAtMs - Date.now() < 60_000)) {
    try {
      const refreshed = await supabase.auth.refreshSession?.();
      if (refreshed?.data?.session) session = refreshed.data.session;
    } catch {
      /* fall through and try existing session token if any */
    }
  }
  const token = session?.access_token;
  if (!token) {
    throw new Error('Silakan login terlebih dahulu untuk memakai fitur AI.');
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), AI_PROXY_TIMEOUT_MS);
  try {
    const res = await fetch(AI_PROXY_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
        apikey: SUPABASE_ANON,
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(extractAiErrorMessage(body, res.status));
    }
    return body;
  } catch (e: any) {
    if (e?.name === 'AbortError') {
      throw new Error('Permintaan analisa AI melebihi batas waktu (60 detik). Coba lagi.', { cause: e });
    }
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

// Strip markdown code-fences that some models add around JSON
function parseJSON(text: string): any {
  const cleaned = text.replace(/^```(?:json)?\s*/i, '').replace(/\s*```\s*$/i, '').trim();
  return JSON.parse(cleaned);
}

// Build an image_url content part from a base64 data URL or raw base64
function imageContent(base64: string, defaultMime = 'image/jpeg') {
  const mime = base64.startsWith('data:')
    ? base64.split(';')[0].split(':')[1]
    : defaultMime;
  const raw = base64.includes(',') ? base64.split(',')[1] : base64;
  return { type: 'image_url' as const, image_url: { url: `data:${mime};base64,${raw}` } };
}

// ─── Interfaces (unchanged) ───────────────────────────────────────────────────

export interface ClaimPart {
  namaPart: string;
  kondisi: string;
  tindakan: 'Perbaiki' | 'Ganti';
  estimasiBiaya: number;
}

export interface ClaimAnalysisData {
  severity: 'Ringan' | 'Sedang' | 'Berat' | 'Total Loss';
  totalEstimasi: number;
  rincianPart: ClaimPart[];
  aiInsight: string;
  technicalReasoning: string;
  rekomendasiBengkel: string;
  nextSteps: string[];
  photoId?: string;
}

export interface HealthClaimData {
  hospitalName: string;
  patientName: string;
  treatmentDate: string;
  totalAmount: number;
  diagnosisSummary: string;
  billingItems: { item: string; cost: number }[];
  isOriginalDocument: boolean;
  confidenceScore: number;
}

export interface ProductExplanation {
  summary: string;
  benefits: { title: string; desc: string }[];
  dataProtection: string;
  claimProcess: string;
}

export interface DocumentSummary {
  policyNumber: string;
  incidentDate: string;
  keyPoints: string[];
  riskAssessment: string;
}

export interface DamageIssue {
  part: string;
  description: string;
  severity: 'Minor' | 'Moderate' | 'Severe';
  scorePenalty: number;
}

export interface PhotoFlag {
  id: string;
  status: 'OK' | 'FRAUD_DETECTED' | 'AI_GENERATED' | 'EDITED_IMAGE' | 'POOR_QUALITY' | 'NOT_MATCHING' | 'DARK_PHOTO';
  reason: string;
}

export interface SurveyAnalysisResult {
  success: boolean;
  score?: number;
  summary?: string;
  detailedIssues?: DamageIssue[];
  photoFlags?: PhotoFlag[];
  auditVerdict?: 'CLEAN' | 'REVIEW_REQUIRED' | 'REJECTED';
  rejectionReason?: string;
  underwritingReport?: string;
  error?: string;
  isDirty?: boolean;
  cleanlinessComment?: string;
  isAiGenerated?: boolean;
  isEdited?: boolean;
  manipulationIndicators?: string[];
  identityMatchScore?: number;
  bodyConditionScore?: number;
  paintConditionScore?: number;
  glassConditionScore?: number;
  interiorConditionScore?: number;
  fraudRiskScore?: number;
  fraudAnalysis?: string;
  recommendations?: string[];
  /** v2.26.0: skor tetap dari server (rincian potongan poin). */
  scoreDetail?: import('./surveyPhotoVerification').SurveyScore;
}

// ─── Image compression ────────────────────────────────────────────────────────

/**
 * Downscale a phone photo before it goes anywhere near the network.
 *
 * Exported because stnk-ocr (the primary STNK path) was posting the raw
 * camera capture: a modern phone photo is 4-12 MB, which is ~5.5-16 MB once
 * base64-encoded and JSON-stringified into a request body. That is large
 * enough to exhaust the Android WebView (the app appears to close itself)
 * and large enough to be rejected by the edge function before the model ever
 * sees the image — which reads to the user as "the AI cannot read my STNK".
 */
/**
 * FIX v2.6.1 — fungsi ini dulu bisa MENGGANTUNG SELAMANYA.
 *
 * Promise-nya hanya diselesaikan di `onload` atau `onerror`. Kalau dua-duanya
 * tidak pernah menyala — terjadi pada sebagian browser untuk HEIC/HEIF dari
 * iPhone, berkas rusak, atau data URL yang terpotong — `await` di pemanggilnya
 * tidak pernah kembali. Akibatnya: spinner menyala terus, TIDAK ADA satu pun
 * permintaan keluar ke AI, dan tidak ada error di mana pun.
 *
 * Itu cocok dengan bukti produksi 21 Okt 2026: `ai-proxy` tercatat **nol**
 * invokasi dalam 24 jam padahal fitur analisa foto dilaporkan "tidak
 * berfungsi" — permintaannya memang tidak pernah dikirim.
 *
 * Sekarang promise-nya dijamin selesai: satu penjaga `settle` sekali-pakai,
 * plus timeout. Gagal kompresi bukan alasan membatalkan analisa, jadi
 * fallback-nya tetap gambar asli — yang penting pemanggilnya JALAN TERUS.
 */
const COMPRESS_TIMEOUT_MS = 10_000;

export async function compressImageBase64(base64: string, maxWidthPx = 1024): Promise<string> {
  return new Promise(resolve => {
    let done = false;
    const settle = (value: string) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      resolve(value);
    };
    // Jaring terakhir: apa pun yang terjadi pada decoder gambar browser,
    // promise ini TETAP selesai.
    const timer = setTimeout(() => settle(base64), COMPRESS_TIMEOUT_MS);

    const img = new Image();
    img.onload = () => {
      try {
        const scale = Math.min(1, maxWidthPx / img.width);
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (!ctx) { settle(base64); return; }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        settle(canvas.toDataURL('image/jpeg', 0.82));
      } catch {
        // canvas bisa melempar (mis. gambar sangat besar, tainted canvas).
        settle(base64);
      }
    };
    img.onerror = () => settle(base64);
    img.src = base64.startsWith('data:') ? base64 : `data:image/jpeg;base64,${base64}`;
  });
}

// ─── Functions ────────────────────────────────────────────────────────────────

export const analyzeHealthReceipt = async (base64Image: string): Promise<{ success: boolean; data?: HealthClaimData; error?: string }> => {
  try {
    const res = await callAiProxy({
      model: VISION_MODEL,
      messages: [{
        role: 'user',
        content: [
          { type: 'text', text: `Anda adalah auditor klaim asuransi kesehatan senior. Analisa kuitansi medis atau tagihan rumah sakit ini.
Ekstrak data ke dalam JSON dengan struktur tepat:
{
  "hospitalName": "nama rumah sakit atau klinik",
  "patientName": "nama pasien",
  "treatmentDate": "tanggal perawatan (YYYY-MM-DD)",
  "totalAmount": number,
  "diagnosisSummary": "ringkasan diagnosa",
  "billingItems": [{ "item": "nama layanan", "cost": number }],
  "isOriginalDocument": boolean,
  "confidenceScore": number
}
Gunakan Bahasa Indonesia. Jika data tidak ada, gunakan null. Kembalikan JSON saja, tanpa teks lain.` },
          imageContent(base64Image),
        ],
      }],
    });
    const text = res.choices[0]?.message?.content ?? '';
    if (!text) throw new Error('Empty response');
    return { success: true, data: parseJSON(text) };
  } catch (e) {
    console.error('analyzeHealthReceipt error:', e);
    return { success: false, error: 'Gagal menganalisa kuitansi medis.' };
  }
};

// Generates a plain-language product overview for the landing page explainer.
//
// This output is shown to the public, so the prompt is deliberately constrained:
// no invented numbers, prices, settlement times, coverage limits or security
// claims. Anything a customer could act on financially must come from the
// policy, not from a generated paragraph — the UI labels the result as an
// automatically generated summary and points to the product page for terms.
export const explainProductAI = async (productName: string, lang: 'ID' | 'EN'): Promise<{ success: boolean; data?: ProductExplanation; error?: string }> => {
  try {
    const res = await callAiProxy({
      model: TEXT_MODEL,
      messages: [{
        role: 'user',
        content: `You write plain, honest product summaries for SurePath, an Indonesian insurance platform that distributes policies from OJK-licensed insurers. Summarise this product for a prospective customer:
${wrapUserContent(productName)}

Write in clear, everyday language. No marketing hype, no futuristic or technical jargon.

HARD RULES — a violation makes the output unusable:
- Do NOT state any number: no prices, premiums, percentages, coverage limits, processing times, or settlement durations.
- Do NOT promise or guarantee an outcome, an approval, or a payout.
- Do NOT invent product features, partners, certifications, or security technologies.
- Do NOT claim SurePath is an insurer. SurePath distributes policies issued by OJK-licensed insurance companies.
- Describe only what is generally true of this type of insurance product. If you are unsure about a detail, leave it out.
- State that the actual terms, benefits and exclusions follow the issued policy.

Return JSON only:
{
  "summary": "2-3 sentences on what this product protects and who it suits",
  "benefits": [{ "title": "short benefit name", "desc": "one plain sentence, no numbers" }],
  "dataProtection": "one sentence: data is sent over an encrypted connection, access is restricted, and it is used only to process the policy or claim",
  "claimProcess": "2 sentences on how a claim is generally submitted and reviewed, stating that the insurer makes the final decision"
}

Language: ${lang === 'ID' ? 'Bahasa Indonesia' : 'English'}. Return JSON only.

${UNTRUSTED_INPUT_NOTICE}`,
      }],
    });
    const text = res.choices[0]?.message?.content ?? '';
    if (!text) throw new Error('Empty response');
    return { success: true, data: parseJSON(text) };
  } catch (e) {
    console.error('explainProductAI error:', e);
    return { success: false, error: 'Ringkasan produk tidak dapat dimuat saat ini.' };
  }
};

export const analyzeClaimPhoto = async (base64Image: string): Promise<{ success: boolean; data?: ClaimAnalysisData; error?: string }> => {
  try {
    const res = await callAiProxy({
      model: VISION_MODEL,
      messages: [{
        role: 'user',
        content: [
          { type: 'text', text: `Lakukan audit investigasi kerusakan kendaraan secara mendalam dari foto ini. Anda adalah Investigator Klaim Neural SurePath.

1. Identifikasi SETIAP panel terdampak (Bumper, Lampu, Fender, dll).
2. Berikan kondisi spesifik (Goresan dalam >10cm, Retak, Penyok struktural).
3. Tentukan tindakan: 'Perbaiki' atau 'Ganti'.
4. Estimasi harga dalam Rupiah (IDR).
5. TOTAL ESTIMASI = jumlah semua rincian.

Return JSON only:
{
  "severity": "Ringan|Sedang|Berat|Total Loss",
  "totalEstimasi": number,
  "rincianPart": [{ "namaPart": string, "kondisi": string, "tindakan": "Perbaiki|Ganti", "estimasiBiaya": number }],
  "aiInsight": "analisa singkat max 2 kalimat",
  "technicalReasoning": "alasan tindakan",
  "rekomendasiBengkel": "Authorized/Partner",
  "nextSteps": ["langkah-langkah"]
}` },
          imageContent(base64Image),
        ],
      }],
    });
    const text = res.choices[0]?.message?.content ?? '';
    if (!text) throw new Error('Empty response');
    return { success: true, data: parseJSON(text) };
  } catch (e) {
    console.error('analyzeClaimPhoto error:', e);
    return { success: false, error: 'Gagal menghubungkan ke Neural Vision Engine.' };
  }
};

export const summarizeClaimDocument = async (base64Doc: string): Promise<{ success: boolean; data?: DocumentSummary; error?: string }> => {
  try {
    const res = await callAiProxy({
      model: VISION_MODEL,
      messages: [{
        role: 'user',
        content: [
          { type: 'text', text: 'Ringkas dokumen klaim ini. Return JSON only: { "policyNumber": string, "incidentDate": string, "keyPoints": string[], "riskAssessment": string }' },
          imageContent(base64Doc),
        ],
      }],
    });
    const text = res.choices[0]?.message?.content ?? '';
    if (!text) throw new Error('Empty response');
    return { success: true, data: parseJSON(text) };
  } catch {
    return { success: false, error: 'AI Error' };
  }
};

export const extractStnkData = async (base64: string, mimeType: string = 'image/jpeg'): Promise<{ success: boolean; data?: any }> => {
  try {
    const compressed = await compressImageBase64(base64, 1200);
    const res = await callAiProxy({
      model: VISION_MODEL,
      messages: [{
        role: 'user',
        content: [
          { type: 'text', text: `Lakukan OCR presisi tinggi pada dokumen STNK (Surat Tanda Nomor Kendaraan) Indonesia ini.

Ekstrak data seakurat mungkin:
1. owner: Nama Pemilik
2. plate: Nomor Polisi (Format: B 1234 XYZ)
3. brand: Merk (TOYOTA, HONDA, dll)
4. model: Tipe/Model (AVANZA 1.3 G, dll)
5. color: Warna Kendaraan
6. year: Tahun Pembuatan
7. vin: Nomor Rangka / NIK — SANGAT PENTING
8. engine: Nomor Mesin — SANGAT PENTING
9. status: 'OK' jika dokumen terlihat asli, 'UNCLEAR' jika blur/terpotong

Return JSON only: { "owner": string, "plate": string, "brand": string, "model": string, "color": string, "year": string, "vin": string, "engine": string, "status": string }` },
          imageContent(compressed, mimeType),
        ],
      }],
    });
    const text = res.choices[0]?.message?.content ?? '';
    if (!text) throw new Error('Empty response');
    return { success: true, data: parseJSON(text) };
  } catch (e) {
    console.error('extractStnkData error:', e);
    return { success: false };
  }
};

export const validateVehiclePhoto = async (base64: string, slotLabel: string): Promise<{ valid: boolean; issue?: string }> => {
  try {
    const compressed = await compressImageBase64(base64, 800);
    const res = await callAiProxy({
      model: VISION_MODEL,
      messages: [{
        role: 'user',
        content: [
          { type: 'text', text: `You are an Auto Insurance AI Forensic Auditor. Validate this photo for slot "${slotLabel}".

Check:
1. Is it a real photograph of a car/vehicle (NOT an AI-generated/CGI render, NOT a photo of a monitor/phone screen, NOT obviously Photoshopped/manipulated)?
2. Is it clear and visible (not pitch black or blurry)?
3. Is lighting adequate?
4. Does it roughly match slot "${slotLabel}"? (loose check)

Return JSON only: { "valid": boolean, "issue": "Brief reason in Indonesian (max 6 words) if invalid, or null" }
Examples of issue: "Foto buram", "Bukan mobil", "Terlalu gelap", "Terindikasi gambar AI / editan", "Foto dari layar monitor/HP"` },
          imageContent(compressed),
        ],
      }],
    });
    const text = res.choices[0]?.message?.content ?? '';
    if (!text) throw new Error('Empty response');
    return parseJSON(text);
  } catch (e) {
    console.error('validateVehiclePhoto error:', e);
    return { valid: true }; // non-blocking fallback
  }
};

export const analyzeVehicleSurvey = async (
  images: { id: string; data: string }[],
  expectedData?: { brand: string; model: string; color: string; plate: string }
): Promise<SurveyAnalysisResult> => {
  try {
    const contextBlock = expectedData
      ? `KONTEKS KENDARAAN YANG DIASURANSIKAN:
- Merk   : ${expectedData.brand}
- Model  : ${expectedData.model}
- Warna  : ${expectedData.color}
- Plat   : ${expectedData.plate}`
      : 'KONTEKS KENDARAAN: tidak tersedia — lakukan analisa tanpa verifikasi identitas.';

    const prompt = `Anda adalah Surveyor Asuransi Senior & Auditor Forensik Foto di PT Ruang Proteksi Indonesia (SurePath). Lakukan inspeksi pra-asuransi (Pre-Insurance Vehicle Survey) secara menyeluruh dan teliti terhadap ${images.length} foto kendaraan berikut.

${contextBlock}

INSTRUKSI — Nilai 6 dimensi secara independen:

1. VERIFIKASI IDENTITAS (identityMatchScore 0-100)
   - Cocokkan merk, model, warna, dan plat nomor di foto dengan data di atas
   - Score 100 = semua persis cocok
   - Score 0 = tidak cocok sama sekali / tidak terbaca
   - Jika merk/plat jelas berbeda → auditVerdict WAJIB REJECTED

2. DETEKSI FRAUD, MANIPULASI DIGITAL (EDITED) & GAMBAR BUATAN AI (AI-GENERATED) (fraudRiskScore 0-100; semakin tinggi = semakin berisiko)
   Periksa SETIAP foto untuk tanda kecurangan berikut:
   a) GAMBAR BUATAN AI / SINTETIS (Midjourney, DALL-E, Flux, Sora, Imagen, Stable Diffusion, generative fill):
      - Huruf/angka plat nomor atau tulisan logo/emblem kendaraan terdistorsi, bengkok, atau tidak sesuai font plat Indonesia asli
      - Tekstur cat, bodi, kulit, atau aspal terlalu halus/licin seperti CGI/plastik (waxy sheen)
      - Refleksi di kaca/cat tidak konsisten dengan lingkungan sekitar atau secara fisika mustahil
      - Detail kecil meleleh/asimetris: jeruji velg, baut roda, kisi grille, kaca spion, lampu utama, atau garis latar belakang bengkok
      - Watermark/ikon generator AI di sudut gambar
   b) FOTO EDITAN DIGITAL / MANIPULASI (Photoshop, clone-stamp, healing brush, inpainting):
      - Bayangan atau arah cahaya tidak konsisten antar panel
      - Halo blur/sharpen tidak wajar atau blok kompresi JPEG berbeda di sekitar area bodi/goresan/penyok
      - Pola clone-stamp berulang untuk menutupi baret/penyok, atau plat nomor ditempel/dihapus secara digital
      - Warna/noise satu panel berbeda tidak wajar dibanding panel sebelahnya
   c) Foto layar / foto-dalam-foto: tampak piksel layar, moire, cahaya tidak alami, refleksi monitor/HP
   d) Foto stok atau unduhan internet: background studio terlalu bersih, watermark, bukan foto inspeksi nyata
   e) Inkonsistensi antar foto: latar belakang atau cuaca/cahaya sangat berbeda padahal satu sesi survei
   f) Nomor plat tidak terbaca atau sengaja ditutup/buram
   ATURAN WAJIB:
   - Jika salah satu foto terindikasi kuat AI-generated → isAiGenerated = true, fraudRiskScore ≥ 80, beri photoFlag status "AI_GENERATED", dan auditVerdict WAJIB "REJECTED".
   - Jika salah satu foto terindikasi kuat diedit/dimanipulasi → isEdited = true, fraudRiskScore ≥ 75, beri photoFlag status "EDITED_IMAGE", dan auditVerdict WAJIB "REJECTED".
   Score 0-20 = Aman, 21-50 = Perlu perhatian, 51-100 = Indikasi kuat fraud/manipulasi/AI

3. KONDISI BODI EKSTERIOR (bodyConditionScore 0-100)
   - Periksa bumper depan & belakang, semua pintu, fender, kap mesin, atap, side skirt
   - Cari: goresan (scratch), penyok (dent), lecet, karat, deformasi struktural, lipatan bodi
   - Score 100 = mulus sempurna, 0 = kerusakan parah / struktural

4. KONDISI CAT (paintConditionScore 0-100)
   - Keseragaman warna cat di semua panel (deteksi repaint sebagian)
   - Oksidasi, baret halus (swirl marks), cat terkelupas / mengelupas
   - Score 100 = cat original mulus, 0 = cat rusak / banyak repaint

5. KONDISI KACA (glassConditionScore 0-100)
   - Kaca depan (windshield), belakang, samping kiri & kanan
   - Retak (crack), chip, baret dalam, atau tambalan kaca
   - Score 100 = kaca sempurna, 0 = kaca retak / tidak layak

6. KONDISI INTERIOR / DASHBOARD (interiorConditionScore 0-100)
   - Dashboard, konsol tengah, jok, trim pintu, plafon
   - Indikator lampu check engine atau airbag menyala (jika terlihat)
   - Score 100 = interior bersih sempurna, 0 = rusak parah

PERHITUNGAN SKOR TOTAL (score 0-100):
score = (bodyConditionScore × 0.30) + (paintConditionScore × 0.20) + (identityMatchScore × 0.25) + (glassConditionScore × 0.15) + (interiorConditionScore × 0.10)
Kurangi score sebesar (fraudRiskScore × 0.3) jika fraudRiskScore > 30

VERDICT:
- CLEAN             : score ≥ 80 DAN fraudRiskScore ≤ 20 DAN identityMatchScore ≥ 90 DAN !isAiGenerated DAN !isEdited
- REVIEW_REQUIRED   : score 65-79 ATAU fraudRiskScore 21-50
- REJECTED          : score < 65 ATAU fraudRiskScore > 50 ATAU identityMatchScore < 70 ATAU isAiGenerated ATAU isEdited

Return JSON only (tidak ada teks di luar JSON):
{
  "score": number,
  "identityMatchScore": number,
  "bodyConditionScore": number,
  "paintConditionScore": number,
  "glassConditionScore": number,
  "interiorConditionScore": number,
  "fraudRiskScore": number,
  "isAiGenerated": boolean,
  "isEdited": boolean,
  "manipulationIndicators": ["daftar temuan spesifik manipulasi/AI jika ada, kosong [] jika asli"],
  "fraudAnalysis": "deskripsi analisa keaslian, potensi editan digital, dan deteksi AI-generated (2-3 kalimat Bahasa Indonesia)",
  "summary": "kesimpulan underwriting 2-3 kalimat (Bahasa Indonesia)",
  "underwritingReport": "laporan naratif faktual lengkap (Bahasa Indonesia)",
  "isDirty": boolean,
  "cleanlinessComment": "komentar kebersihan kendaraan",
  "detailedIssues": [{ "part": string, "description": string, "severity": "Minor|Moderate|Severe", "scorePenalty": number }],
  "photoFlags": [{ "id": string, "status": "OK|FRAUD_DETECTED|AI_GENERATED|EDITED_IMAGE|POOR_QUALITY|NOT_MATCHING|DARK_PHOTO", "reason": string }],
  "auditVerdict": "CLEAN|REVIEW_REQUIRED|REJECTED",
  "rejectionReason": "alasan spesifik jika REJECTED, atau null",
  "recommendations": ["rekomendasi tindak lanjut 1", "rekomendasi 2"]
}`;

    const compressedImages = await Promise.all(images.map(async img => ({
      ...img,
      data: await compressImageBase64(img.data, 768),
    })));
    const imagesParts = compressedImages.map(img => imageContent(img.data));

    const res = await callAiProxy({
      model: SURVEY_MODEL,
      messages: [{
        role: 'user',
        content: [{ type: 'text', text: prompt }, ...imagesParts],
      }],
      max_tokens: 2000,
    });

    const text = res.choices[0]?.message?.content ?? '';
    if (!text) throw new Error('Empty response');
    const data = parseJSON(text);

    const flagsWithIds = data.photoFlags?.map((flag: any, index: number) => ({
      ...flag,
      id: images[index]?.id ?? `img_${index}`,
    }));

    return { success: true, ...data, photoFlags: flagsWithIds };
  } catch (e) {
    // Sebabnya DIBAWA ke pemanggil, tidak diganti pesan generik.
    // Versi lama selalu memulangkan "Gagal menghubungkan ke Neural Engine."
    // untuk sebab apa pun — sesi habis, model ditolak, rate limit, JSON tak
    // terbaca — sehingga laporan "analisa AI tidak berfungsi" datang tanpa satu
    // petunjuk pun, dan harus ditelusuri dari nol. Itu memakan waktu berjam-jam
    // pada 21 Okt 2026.
    console.error('analyzeVehicleSurvey error:', e);
    const sebab = String((e as Error)?.message ?? e).slice(0, 200);
    return { success: false, error: `Analisa Pathy gagal: ${sebab}` };
  }
};

export const extractKtpData = async (base64: string): Promise<{ success: boolean; data?: any }> => {
  try {
    const res = await callAiProxy({
      model: VISION_MODEL,
      messages: [{
        role: 'user',
        content: [
          { type: 'text', text: `Analyze this Indonesian KTP (identity card). Extract:
- Full Name (Nama) — uppercase
- NIK — exactly 16 digits, numeric only
- Full Address (Alamat) — uppercase

Return JSON only: { "name": string|null, "nik": string|null, "address": string|null }` },
          imageContent(base64),
        ],
      }],
    });
    const text = res.choices[0]?.message?.content ?? '';
    if (!text) throw new Error('Empty response');
    return { success: true, data: parseJSON(text) };
  } catch (e) {
    console.error('extractKtpData error:', e);
    return { success: false };
  }
};

/**
 * Classify and read ANY document the user photographs.
 *
 * Pathy's attachment button used to accept exactly two things — STNK and KTP —
 * and the user had to say which was which before taking the photo. Everyone
 * else's chat app takes a picture of anything, so this one is expected to as
 * well. This classifies first, then extracts what that kind of document
 * actually carries, so a driving licence, a policy schedule or a workshop
 * invoice all become structured fields instead of an apology.
 *
 * The image is compressed client-side first: these are phone photos, and the
 * full-resolution version buys no accuracy at OCR sizes.
 */
export const extractDocumentData = async (
  base64: string,
): Promise<{ success: boolean; data?: any }> => {
  try {
    const compressed = await compressImageBase64(base64, 1280);
    const res = await callAiProxy({
      model: VISION_MODEL,
      messages: [{
        role: 'user',
        content: [
          { type: 'text', text: `Kamu membaca dokumen milik nasabah asuransi Indonesia. Klasifikasikan lalu ekstrak isinya.

doc_type harus salah satu dari:
- "STNK"    : Surat Tanda Nomor Kendaraan
- "KTP"     : Kartu Tanda Penduduk
- "SIM"     : Surat Izin Mengemudi
- "POLIS"   : polis / ikhtisar / sertifikat asuransi
- "INVOICE" : invoice, kuitansi, estimasi biaya bengkel/rumah sakit
- "DOC"     : dokumen lain, termasuk foto kerusakan kendaraan atau surat

fields: pasangan key-value datar (string atau angka saja, TANPA objek bersarang).
Pakai key snake_case yang lazim untuk jenis dokumennya, contoh:
- STNK    : owner_name, plate, brand, model, variant, year, color, vin, engine_no, cylinder_cc, region, expiry_date
- KTP     : name, nik, address, dob, gender
- SIM     : name, sim_number, sim_class, address, expiry_date
- POLIS   : policy_number, insurer_name, insured_name, coverage_type, sum_insured, start_date, end_date
- INVOICE : vendor_name, invoice_number, invoice_date, total_amount, customer_name
- DOC     : deskripsikan apa adanya (document_title, subject, date, dst.)

Aturan:
- HANYA tulis yang benar-benar terbaca di gambar. Yang tidak terbaca: hilangkan key-nya, jangan menebak.
- Angka rupiah sebagai angka polos tanpa titik/koma. Tanggal sebagai YYYY-MM-DD bila jelas.
- label: nama dokumen yang manusiawi dan singkat dalam Bahasa Indonesia, maks 6 kata.
- notes: catatan singkat Bahasa Indonesia bila ada yang buram/terpotong. Kosongkan bila tidak ada.
- confidence: 0..1 seberapa yakin kamu pada hasil bacanya.

Balas HANYA JSON: { "doc_type": string, "label": string, "confidence": number, "fields": object, "notes": string }` },
          imageContent(compressed),
        ],
      }],
    });
    const text = res.choices[0]?.message?.content ?? '';
    if (!text) throw new Error('Empty response');
    return { success: true, data: parseJSON(text) };
  } catch (e) {
    console.error('extractDocumentData error:', e);
    return { success: false };
  }
};

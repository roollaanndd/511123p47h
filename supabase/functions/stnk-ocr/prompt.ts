// ─────────────────────────────────────────────────────────────────────────────
// stnk-ocr/prompt.ts — the STNK extraction prompt, its model settings and the
// reply parser.
//
// Moved out of index.ts (v2.65.0) without changing the prompt text, so that the
// AI eval suite in evals/ (promptfoo) tests exactly what production sends. No
// Deno-only imports: Node (Vitest, promptfoo) loads this file as is.
// ─────────────────────────────────────────────────────────────────────────────

export interface StnkOcrResponse {
  status: 'OK' | 'PARTIAL' | 'UNCLEAR' | 'ERROR';
  confidence: number;
  fields: Record<string, string>;
  notes?: string;
}

/** Model settings for one STNK read (vision model, deterministic-ish). */
export const STNK_OCR_PARAMS = { temperature: 0.1, maxTokens: 900 } as const;

export const STNK_EXTRACTION_PROMPT = `You are a senior OCR engine specialised in Indonesian vehicle registration documents (STNK / Surat Tanda Nomor Kendaraan).

Perform high-precision OCR on this STNK image. Extract every field you can read with confidence. If a field is obscured, blurry, or not present, return an empty string for it — do NOT guess.

Return STRICT JSON ONLY (no markdown fences, no prose) with this exact shape:

{
  "status": "OK" | "PARTIAL" | "UNCLEAR",
  "confidence": 0.0-1.0,
  "fields": {
    "owner_name":        "Nama Pemilik (as printed)",
    "plate":             "B 1234 XYZ format (uppercase, single space between groups)",
    "brand":             "Merk Kendaraan (TOYOTA, HONDA, etc.)",
    "model":             "Tipe/Model (AVANZA 1.3 G, etc.)",
    "variant":           "Sub-variant if printed (e.g. 1.3 E CVT)",
    "color":             "Warna",
    "year":              "4-digit year of manufacture",
    "vin":               "Nomor Rangka / NIK — 17 chars, uppercase, NO letters I/O/Q",
    "engine_no":         "Nomor Mesin — alphanumeric, uppercase",
    "fuel":              "BENSIN | DIESEL | HYBRID | LISTRIK | LPG",
    "cylinder_cc":       "Cylinder capacity in cc (digits only)",
    "chassis_type":      "Jenis Chassis (e.g. SEDAN, MPV, SUV, PICKUP)",
    "registration_date": "Tanggal Registrasi (dd-mm-yyyy)",
    "expiry_date":       "Berlaku Hingga (dd-mm-yyyy)",
    "region":            "Provinsi / Wilayah (e.g. DKI Jakarta, Jawa Barat)"
  },
  "notes": "Brief Indonesian note about quality issues or anything ambiguous (max 1 sentence, or empty string)"
}

Rules:
- "status" = "OK" when ALL of: plate, brand, model, year, vin, engine_no are readable.
- "status" = "PARTIAL" when some required fields are missing but the document is clearly an STNK.
- "status" = "UNCLEAR" when the image is blurry, rotated, partially captured, or not an STNK at all.
- "confidence" is your overall self-assessed confidence (0.0 to 1.0) for the readable fields.
- For "plate": preserve the standard format with single spaces (e.g. "B 1234 ABC", "AB 123 CD"). Remove any leading/trailing whitespace.
- For "vin": remove whitespace and dashes only when the characters are clearly readable. Never substitute I/O/Q or any other character based on a guess. If a character is ambiguous, return an empty VIN (or the clearly readable portion only if the schema permits it) and explain the ambiguity in "notes".
- For "fuel": normalise to the canonical BENSIN/DIESEL/HYBRID/LISTRIK/LPG values. If the document says "Premium" or "Pertamax", use "BENSIN".
- For dates: use dd-mm-yyyy format. If only yyyy-mm-dd is visible, convert to dd-mm-yyyy.
- If the image is rotated, mentally rotate it before extracting.
- Output JSON ONLY. Do not include any text outside the JSON object.`;

/**
 * Turns the model's raw reply into the response shape, or null when the reply
 * is not a JSON object. Same normalisation index.ts has always applied.
 */
export function parseStnkOcrContent(content: string): StnkOcrResponse | null {
  const cleaned = content
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```\s*$/i, '')
    .trim();
  // deno-lint-ignore no-explicit-any
  let parsed: any;
  try {
    parsed = JSON.parse(cleaned);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
  return {
    status: parsed.status ?? 'PARTIAL',
    confidence: typeof parsed.confidence === 'number'
      ? Math.max(0, Math.min(1, parsed.confidence))
      : 0.5,
    fields: parsed.fields ?? {},
    notes: parsed.notes ?? '',
  };
}

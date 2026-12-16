// ─── WACRM Collection — AI membantu memetakan kolom Excel ──────────────────
//
// Aturan privasi: yang dikirim ke AI hanya JUDUL kolom dan BENTUK nilai
// (lihat valueShape di wacrmCollectionImport.ts), tidak pernah nama, nomor
// HP, nomor kontrak, atau nominal debitur. AI hanya MENYARANKAN pemetaan;
// validasi baris tetap dikerjakan kode (validateRows).

import { callAiProxy } from './geminiService';
import { UNTRUSTED_INPUT_NOTICE, wrapUserContent } from './promptSafety';
import {
  COLLECTION_FIELDS,
  type CollectionField,
  type ColumnMapping,
} from './wacrmCollectionImport';

const AI_MAPPER_MODEL = 'anthropic/claude-3.5-haiku-20241022';

const FIELD_KEYS = new Set<string>(COLLECTION_FIELDS.map((f) => f.field));

export function buildAiMappingPrompt(
  headers: string[],
  shapes: Record<string, string[]>,
  alreadyMapped: ColumnMapping,
): { system: string; user: string } {
  const schema = COLLECTION_FIELDS
    .map((f) => `- ${f.field}: ${f.label}${f.required ? ' (wajib)' : ''}, tipe ${f.kind}`)
    .join('\n');
  const taken = Object.entries(alreadyMapped)
    .map(([field, m]) => `${field} = "${m?.header}"`)
    .join('; ') || '(belum ada)';
  const columns = headers
    .map((h) => `"${h}": ${JSON.stringify(shapes[h] ?? [])}`)
    .join('\n');
  const system = [
    'Kamu membantu memetakan kolom file Excel data debitur multifinance ke skema tetap.',
    'Kamu hanya melihat judul kolom dan bentuk nilai (bukan isi data).',
    'Jawab HANYA JSON: {"mapping": [{"field": "<kunci skema>", "header": "<judul kolom persis>", "confidence": 0..1}]}.',
    'Satu judul kolom paling banyak dipakai satu field. Jangan menebak bila ragu; lewati saja.',
    'Skema:',
    schema,
    UNTRUSTED_INPUT_NOTICE,
  ].join('\n');
  const user = [
    `Sudah dipetakan oleh aturan: ${taken}. Petakan field lain yang masih kosong.`,
    'Kolom file (judul: bentuk nilai):',
    wrapUserContent(columns),
  ].join('\n');
  return { system, user };
}

/**
 * Ambil hanya saran yang sah dari jawaban AI: field dikenal, judul benar-benar
 * ada di file, belum dipakai, confidence dibatasi 0.5–0.95 (AI tidak pernah
 * "pasti").
 */
export function sanitizeAiMapping(
  raw: unknown,
  headers: string[],
  base: ColumnMapping,
): ColumnMapping {
  const out: ColumnMapping = { ...base };
  const headerSet = new Set(headers);
  const used = new Set(Object.values(base).map((m) => m?.header));
  const list = (raw as { mapping?: unknown })?.mapping;
  if (!Array.isArray(list)) return out;
  for (const item of list) {
    const field = String((item as { field?: unknown })?.field ?? '');
    const header = String((item as { header?: unknown })?.header ?? '');
    const conf = Number((item as { confidence?: unknown })?.confidence);
    if (!FIELD_KEYS.has(field) || !headerSet.has(header) || used.has(header)) continue;
    if (out[field as CollectionField]) continue;
    if (!Number.isFinite(conf) || conf < 0.5) continue;
    out[field as CollectionField] = { header, confidence: Math.min(conf, 0.95), source: 'ai' };
    used.add(header);
  }
  return out;
}

export async function suggestMappingWithAi(
  headers: string[],
  shapes: Record<string, string[]>,
  base: ColumnMapping,
): Promise<ColumnMapping> {
  const { system, user } = buildAiMappingPrompt(headers, shapes, base);
  const res = await callAiProxy({
    model: AI_MAPPER_MODEL,
    messages: [
      { role: 'system', content: system },
      { role: 'user', content: user },
    ],
    max_tokens: 600,
    temperature: 0,
    response_format: { type: 'json_object' },
  });
  const text = res.choices?.[0]?.message?.content ?? '';
  let parsed: unknown = null;
  try {
    parsed = JSON.parse(String(text).replace(/^```(?:json)?|```$/g, '').trim());
  } catch {
    throw new Error('Jawaban AI tidak terbaca. Petakan kolom secara manual.');
  }
  return sanitizeAiMapping(parsed, headers, base);
}

// verify-survey-photos — verifikasi foto survei order kendaraan dengan AI.
//
// Dipanggil setelah foto survei order diarsipkan (services/orderDocuments.ts)
// atau oleh admin dari Order Polis ("Jalankan verifikasi AI").
//
// Per foto (bucket privat order-documents, diunduh dengan service role):
//   1. Hash rata-rata 8x8 + cari foto serupa di sp_photo_hashes (order lain
//      atau klaim) — pola fraud paling umum: satu foto dipakai berulang.
//   2. Baca AI (penyedia AI yang sama dengan analyze-claim-photos, lewat
//      signed URL 5 menit): sudut sesuai slot, buram/gelap/terpotong, plat dan
//      nomor rangka, kerusakan, foto layar/edit/buatan AI/unduhan.
//   3. Data perangkat (tanggal ambil, aplikasi edit) dibaca KLIEN dari berkas
//      asli sebelum dikompres dan disimpan di sp_documents.meta.exif. Ini
//      "dilaporkan perangkat", bukan bukti; hanya menambah alasan cek.
//
// Hasil disimpan di sp_policy_orders.vehicle_details.photo_verification
// (tanpa kolom atau tabel baru). AI tidak pernah menolak: hasilnya LOLOS atau
// PERLU_CEK_UNDERWRITER, dan yang kedua masuk antrean admin + notifikasi.

import { createClient } from 'npm:@supabase/supabase-js@2';
import { corsHeaders } from '../_shared/cors.ts';
import { verifyAuth } from '../_shared/auth.ts';
import { inspectWithPrompt } from '../_shared/pathyVision.ts';
import { resolveAiProvider } from '../_shared/aiProvider.ts';
import { sanitizeUwRules } from '../_shared/underwriting.ts';
import {
  SURVEY_SLOTS, SLOT_LABEL,
  buildOverall, buildPhotoVerdict, buildPrompt, normalizeAiRead, sanitizeExif, slotFromDoc,
  type PhotoAiRead, type PhotoDuplicate, type PhotoVerification, type SurveySlot,
} from './logic.ts';

const BUCKET = 'order-documents';
const MAX_PHOTO_BYTES = 8 * 1024 * 1024;
const HAMMING_DUPLICATE_THRESHOLD = 6;
const RATE_LIMIT_PER_HOUR = 20;
const RATE_LIMIT_ACTION = 'verify_survey_photos';
const VERSION = 1;

function json(body: unknown, status: number, cors: Record<string, string>): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
}

async function computeAverageHash(bytes: Uint8Array): Promise<bigint | null> {
  try {
    const { Image } = await import('npm:imagescript@1.3.0');
    const img = await Image.decode(bytes);
    img.resize(8, 8);
    img.saturation(0);
    const values: number[] = [];
    let sum = 0;
    for (let y = 0; y < 8; y++) {
      for (let x = 0; x < 8; x++) {
        const [r, g, b] = Image.colorToRGBA(img.getPixelAt(x + 1, y + 1));
        const grey = (r + g + b) / 3;
        values.push(grey);
        sum += grey;
      }
    }
    const avg = sum / values.length;
    let hash = 0n;
    for (const v of values) hash = (hash << 1n) | (v >= avg ? 1n : 0n);
    // bigint kolom Postgres bertanda: geser ke rentang signed 64-bit.
    return BigInt.asIntN(64, hash);
  } catch (e) {
    console.error('verify-survey-photos hash failed:', e);
    return null;
  }
}

function hammingDistance(a: bigint, b: bigint): number {
  let x = BigInt.asUintN(64, a ^ b);
  let count = 0;
  while (x > 0n) { count += Number(x & 1n); x >>= 1n; }
  return count;
}

async function checkRateLimit(db: any, identifier: string): Promise<boolean> {
  const now = new Date();
  const hourBucket = now.toISOString().slice(0, 13).replace('T', '-');
  try {
    const { error: insErr } = await db.from('sp_rate_limits').insert({
      identifier, action: RATE_LIMIT_ACTION, hour_bucket: hourBucket, request_count: 1, last_request: now.toISOString(),
    });
    if (!insErr) return true;
    const { data, error } = await db.rpc('increment_rate_limit', {
      p_identifier: identifier, p_action: RATE_LIMIT_ACTION, p_hour_bucket: hourBucket,
    });
    return !error && (data ?? 1) <= RATE_LIMIT_PER_HOUR;
  } catch {
    return false;
  }
}

/**
 * Sambungkan hasil foto ke keputusan underwriting server (uw_server):
 * foto perlu dicek → temuan REFER (rujuk ke underwriter). Tidak pernah
 * menaikkan ke DECLINE dan tidak pernah menurunkan temuan lain.
 */
function withPhotoReferral(uw: unknown, flagged: boolean, firstReason?: string): Record<string, unknown> | null {
  if (!uw || typeof uw !== 'object') return null;
  const u = uw as Record<string, unknown>;
  const findings = (Array.isArray(u.findings) ? u.findings : [])
    .filter((f: any) => f?.code !== 'PHOTO_AI_REVIEW');
  if (flagged) {
    findings.push({
      code: 'PHOTO_AI_REVIEW',
      severity: 'REFER',
      message: `Verifikasi AI foto survei: perlu dicek underwriter${firstReason ? ` (${String(firstReason).slice(0, 160)})` : ''}.`,
    });
  }
  const decision = findings.some((f: any) => f?.severity === 'DECLINE')
    ? 'DECLINE'
    : findings.some((f: any) => f?.severity === 'REFER') ? 'REFER' : 'ACCEPT';
  return { ...u, findings, decision };
}

Deno.serve(async (req) => {
  const CORS = corsHeaders(req.headers.get('origin'));
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ success: false, error: 'Method not allowed' }, 405, CORS);

  const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? '';
  const ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
  const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';

  const { caller, errorResponse } = await verifyAuth(req, SUPABASE_URL, ANON_KEY, SERVICE_KEY, CORS);
  if (errorResponse) return errorResponse;
  if (!caller) return json({ success: false, error: 'Unauthorized' }, 401, CORS);

  const db = createClient(SUPABASE_URL, SERVICE_KEY);

  let orderNumber = '';
  try {
    const body = await req.json() as { order_number?: unknown };
    orderNumber = String(body.order_number ?? '').trim();
  } catch { /* ditangani di bawah */ }
  if (!orderNumber || orderNumber.length > 60 || !/^[A-Za-z0-9_-]+$/.test(orderNumber)) {
    return json({ success: false, error: 'order_number tidak valid' }, 400, CORS);
  }

  // ── Order + kepemilikan ──────────────────────────────────────────────────
  const { data: order, error: ordErr } = await db.from('sp_policy_orders')
    .select('id, order_number, agent_id, client_id, client_name, insurer_id, coverage_type, vehicle_type, vehicle_details, created_at, status')
    .eq('order_number', orderNumber)
    .maybeSingle();
  if (ordErr) {
    console.error('verify-survey-photos order lookup:', ordErr.code);
    return json({ success: false, error: 'Gagal membaca order' }, 500, CORS);
  }
  if (!order) return json({ success: false, error: 'Order tidak ditemukan' }, 404, CORS);

  if (!caller.isAdmin) {
    // id profil (sp_users.id) bisa berbeda dari auth id pada akun lama.
    const ownerIds = new Set<string>([caller.authId]);
    const { data: byId } = await db.from('sp_users').select('id').eq('id', caller.authId).maybeSingle();
    if (byId?.id) ownerIds.add(String(byId.id));
    if (!byId && caller.email) {
      const { data: authUser } = await db.auth.admin.getUserById(caller.authId);
      if (authUser?.user?.email_confirmed_at) {
        const { data: byEmail } = await db.from('sp_users').select('id').eq('email', caller.email).maybeSingle();
        if (byEmail?.id) ownerIds.add(String(byEmail.id));
      }
    }
    const isOwner = ownerIds.has(String(order.agent_id)) || (order.client_id != null && ownerIds.has(String(order.client_id)));
    if (!isOwner) return json({ success: false, error: 'Forbidden: bukan pemilik order ini' }, 403, CORS);
  }

  if (!(await checkRateLimit(db, `user:${caller.authId}`))) {
    return json({ success: false, error: 'Terlalu banyak permintaan verifikasi. Coba lagi dalam 1 jam.' }, 429, CORS);
  }

  // ── Foto survei yang terdaftar ───────────────────────────────────────────
  const { data: docs, error: docErr } = await db.from('sp_documents')
    .select('path, meta, created_at')
    .eq('entity_type', 'policy_order')
    .eq('entity_id', order.order_number)
    .eq('bucket', BUCKET)
    .in('doc_type', ['SURVEY_PHOTO', 'VEHICLE_PHOTO'])
    .order('created_at', { ascending: false });
  if (docErr) {
    console.error('verify-survey-photos docs lookup:', docErr.code);
    return json({ success: false, error: 'Gagal membaca dokumen order' }, 500, CORS);
  }

  // Satu foto per slot (yang terbaru), path wajib di folder order ini.
  const bySlot = new Map<SurveySlot, { path: string; meta: unknown }>();
  for (const d of docs ?? []) {
    const path = String(d.path ?? '');
    if (!path.startsWith(`${order.order_number}/`) || path.includes('..')) continue;
    const slot = slotFromDoc(d.meta, path);
    if (slot && !bySlot.has(slot)) bySlot.set(slot, { path, meta: d.meta });
  }

  const vd = (order.vehicle_details ?? {}) as Record<string, any>;
  const nonSurvey = vd.uw_server?.survey === 'NON_SURVEY' || vd.uw?.survey === 'NON_SURVEY';
  if (bySlot.size === 0 && nonSurvey) {
    return json({ success: true, skipped: 'NON_SURVEY', message: 'Mobil baru tanpa survei foto (BSTK).' }, 200, CORS);
  }

  // Jumlah foto minimum dari aturan underwriting produk (bila diatur).
  let minPhotos = SURVEY_SLOTS.length;
  if (order.insurer_id && order.vehicle_type === 'CAR') {
    const { data: prodRows } = await db.from('sp_insurer_products')
      .select('vehicle_coverage, uw_rules')
      .eq('insurer_id', order.insurer_id)
      .eq('product_type', 'CAR')
      .eq('is_active', true);
    const row = (prodRows ?? []).find((r: any) => r.vehicle_coverage === order.coverage_type) ?? (prodRows ?? [])[0];
    const rules = row?.uw_rules ? sanitizeUwRules(row.uw_rules) : null;
    if (rules?.min_photos && rules.min_photos > 0) minPhotos = Math.min(SURVEY_SLOTS.length, rules.min_photos);
  }
  const requiredSlots: SurveySlot[] = bySlot.size >= minPhotos
    ? [...bySlot.keys()]
    : SURVEY_SLOTS.slice(0, Math.max(minPhotos, bySlot.size));

  const providerCfg = await resolveAiProvider(db);
  if (!providerCfg) console.error('verify-survey-photos: AI provider not configured');

  const expectedPlate = typeof vd.plate === 'string' ? vd.plate : null;
  const expectedChassis = typeof vd.chassis === 'string' ? vd.chassis : null;

  // Kandidat duplikat: satu kali baca untuk semua foto, tanpa order ini.
  const { data: hashRows } = await db.from('sp_photo_hashes')
    .select('photo_hash, source_type, source_id')
    .neq('source_id', order.id)
    .order('created_at', { ascending: false })
    .limit(5000);

  const entries = [...bySlot.entries()].sort((a, b) => SURVEY_SLOTS.indexOf(a[0]) - SURVEY_SLOTS.indexOf(b[0]));
  const newHashes: { photo_hash: string; photo_url: string }[] = [];

  const photos: PhotoVerification[] = await Promise.all(entries.map(async ([slot, doc]) => {
    let bytes: Uint8Array | null = null;
    try {
      const { data: blob, error } = await db.storage.from(BUCKET).download(doc.path);
      if (error) throw error;
      if (blob && blob.size <= MAX_PHOTO_BYTES) bytes = new Uint8Array(await blob.arrayBuffer());
    } catch (e) {
      console.error('verify-survey-photos download failed:', slot, e);
    }

    let duplicate: PhotoDuplicate = { isDuplicate: false };
    const hash = bytes ? await computeAverageHash(bytes) : null;
    if (hash !== null) {
      newHashes.push({ photo_hash: hash.toString(), photo_url: `/storage/v1/object/${BUCKET}/${doc.path}` });
      for (const c of hashRows ?? []) {
        try {
          const dist = hammingDistance(hash, BigInt((c as any).photo_hash));
          if (dist <= HAMMING_DUPLICATE_THRESHOLD) {
            duplicate = {
              isDuplicate: true,
              matchedSourceType: (c as any).source_type,
              matchedSourceId: (c as any).source_id,
              similarity: Math.round(((64 - dist) / 64) * 100),
            };
            break;
          }
        } catch { /* baris rusak dilewati */ }
      }
    }

    let ai: PhotoAiRead | null = null;
    if (providerCfg && bytes) {
      try {
        const { data: signed } = await db.storage.from(BUCKET).createSignedUrl(doc.path, 300);
        if (signed?.signedUrl) {
          ai = normalizeAiRead(await inspectWithPrompt(providerCfg, signed.signedUrl, buildPrompt(slot), 900));
        }
      } catch (e) {
        console.error('verify-survey-photos AI failed:', slot, e);
      }
    }

    const exif = sanitizeExif((doc.meta as any)?.exif);
    const verdict = buildPhotoVerdict({
      slot, ai, exif, duplicate,
      orderCreatedAt: order.created_at ?? null,
      expectedPlate, expectedChassis,
    });
    return { slot, label: SLOT_LABEL[slot], path: doc.path, ai, exif, duplicate, ...verdict };
  }));

  const overall = buildOverall({ photos, requiredSlots, expectedPlate, expectedChassis });

  // ── Simpan hash survei order ini (idempoten: ganti yang lama) ────────────
  try {
    await db.from('sp_photo_hashes').delete().eq('source_type', 'SURVEY').eq('source_id', order.id);
    if (newHashes.length > 0) {
      await db.from('sp_photo_hashes').insert(newHashes.map((h) => ({
        photo_hash: h.photo_hash, source_type: 'SURVEY', source_id: order.id, photo_url: h.photo_url,
      })));
    }
  } catch (e) {
    console.error('verify-survey-photos hash persist failed:', e);
  }

  const result = {
    version: VERSION,
    checked_at: new Date().toISOString(),
    checked_by_role: caller.isAdmin ? 'ADMIN' : 'OWNER',
    ai_available: Boolean(providerCfg),
    status: overall.status,
    reasons: overall.reasons,
    missing_slots: overall.missingSlots,
    plate: overall.plate,
    chassis: overall.chassis,
    damages: overall.damages,
    counts: overall.counts,
    photos: photos.map((p) => ({
      slot: p.slot,
      label: p.label,
      path: p.path,
      status: p.status,
      reasons: p.reasons,
      notes: p.notes,
      plate_match: p.plateMatch,
      chassis_match: p.chassisMatch,
      exif: p.exif,
      duplicate: p.duplicate,
      ai: p.ai,
    })),
  };

  // Baca ulang vehicle_details tepat sebelum menulis agar perubahan lain
  // (mis. orders_attach_documents) tidak tertimpa.
  const { data: fresh } = await db.from('sp_policy_orders').select('vehicle_details').eq('id', order.id).maybeSingle();
  const freshVd = ((fresh?.vehicle_details ?? vd) ?? {}) as Record<string, unknown>;
  const prevStatus = (freshVd.photo_verification as any)?.status ?? null;
  const nextVd: Record<string, unknown> = { ...freshVd, photo_verification: result };
  const uwNext = withPhotoReferral(freshVd.uw_server, overall.status === 'PERLU_CEK_UNDERWRITER', overall.reasons[0]);
  if (uwNext) nextVd.uw_server = uwNext;
  const { error: updErr } = await db.from('sp_policy_orders')
    .update({ vehicle_details: nextVd, updated_at: new Date().toISOString() })
    .eq('id', order.id);
  if (updErr) {
    console.error('verify-survey-photos persist failed:', updErr.code);
    return json({ success: false, error: 'Gagal menyimpan hasil verifikasi' }, 500, CORS);
  }

  if (overall.status === 'PERLU_CEK_UNDERWRITER' && prevStatus !== 'PERLU_CEK_UNDERWRITER') {
    db.from('sp_admin_notifications').insert({
      type: 'SURVEY_PHOTO_REVIEW',
      title: 'Foto survei perlu dicek underwriter',
      body: `${order.order_number} (${order.client_name ?? '-'}): ${overall.reasons[0] ?? 'perlu dicek'}`.slice(0, 300),
      order_id: order.id,
      read: false,
      metadata: { order_id: order.id, order_number: order.order_number, reasons: overall.reasons.slice(0, 5) },
    }).then(() => {}, () => {});
  }

  // Pemilik order (agen/nasabah) hanya menerima status dan alasan kualitas;
  // rincian sinyal kecurangan hanya untuk admin/underwriter.
  if (!caller.isAdmin) {
    return json({
      success: true,
      data: {
        status: overall.status,
        counts: overall.counts,
        missing_slots: overall.missingSlots,
      },
    }, 200, CORS);
  }
  return json({ success: true, data: result }, 200, CORS);
});

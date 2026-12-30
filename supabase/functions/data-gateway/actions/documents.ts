// documents.ts — document registry actions.
//
// Order uploads pass through this authenticated action for signature checks,
// image re-encoding and ownership enforcement. The separate registry action
// records metadata; downloads use signed URLs after access validation.

import { writeOrder } from './orderWrite.ts';
import type { GatewayContext, ActionResult } from './types.ts';

import { safeError } from '../../_shared/errorMap.ts';
import { stripAgentEarnings } from '../../_shared/fieldFilter.ts';
import { matchesFileSignature, normalizeRasterImage } from '../../_shared/fileUploadSecurity.ts';
import { isB2BStaff } from '../../_shared/b2bAccess.ts';
const json = (body: unknown, status = 200): ActionResult => ({ status, body });

// Bucket yang boleh ditandatangani lewat gateway. order-documents adalah
// bucket privat tanpa policy SELECT klien; agent-docs & policy-documents
// sudah punya policy sendiri, tetapi lewat gateway pemeriksaannya seragam.
const SIGNABLE_BUCKETS = new Set(['order-documents', 'agent-docs', 'policy-documents']);

// Tipe dokumen yang boleh dilampirkan ke order. KTP pemegang polis dan
// BSTK (berita acara serah terima mobil baru) ikut diarsipkan sejak v2.35.0.
// BSTK belum punya doc_type sendiri di constraint DB, jadi disimpan sebagai
// OTHER dengan meta.kind = 'BSTK'.
const ORDER_DOC_TYPES = new Set(['STNK', 'VEHICLE_PHOTO', 'SURVEY_PHOTO', 'SURVEY_AUDIT_REPORT', 'KTP', 'OTHER']);

const SIGNED_URL_TTL = 300; // detik

interface DocInput {
  doc_type?: unknown;
  bucket?: unknown;
  path?: unknown;
  url?: unknown;
  mime_type?: unknown;
  size_bytes?: unknown;
  meta?: unknown;
}

// FIX v2.7.56 (audit): URL dokumen diikat ke origin storage platform — parsing
// URL, bukan substring. Substring `includes()` menerima host eksternal mana
// pun (https://attacker.example/storage/v1/object/...) yang kemudian dirender
// sebagai bukti dokumen oleh admin/insurer.
const SUPABASE_HOST = (() => {
  try { return new URL(Deno.env.get('SUPABASE_URL') ?? 'https://invalid.invalid').host; }
  catch { return 'invalid.invalid'; }
})();

function validStorageObjectUrl(raw: string): boolean {
  if (raw.length > 2048) return false;
  let u: URL;
  try { u = new URL(raw); } catch { return false; }
  return u.protocol === 'https:'
    && u.host === SUPABASE_HOST
    && u.pathname.startsWith('/storage/v1/object/');
}

function sanitizeDocInput(raw: DocInput): { error?: string; row?: Record<string, unknown> } {
  const docType = String(raw.doc_type ?? '');
  if (!ORDER_DOC_TYPES.has(docType)) return { error: `doc_type tidak diizinkan: ${docType}` };

  const bucket = String(raw.bucket ?? '');
  if (bucket !== 'order-documents') return { error: `bucket tidak diizinkan: ${bucket}` };

  const path = String(raw.path ?? '');
  if (!path || path.includes('..') || !path.includes('/')) return { error: 'path tidak valid' };

  const url = raw.url == null ? null : String(raw.url);
  if (url) {
    if (!validStorageObjectUrl(url)) {
      return { error: 'url harus https URL objek storage platform ini' };
    }
  }

  const mime = raw.mime_type == null ? null : String(raw.mime_type).slice(0, 100);
  let size: number | null = null;
  if (raw.size_bytes != null) {
    const n = Number(raw.size_bytes);
    if (!Number.isFinite(n) || n < 0 || n > 20 * 1024 * 1024) return { error: 'size_bytes tidak wajar' };
    size = Math.round(n);
  }

  let meta: Record<string, unknown> = {};
  if (raw.meta != null) {
    if (typeof raw.meta !== 'object' || Array.isArray(raw.meta)) return { error: 'meta harus objek' };
    meta = raw.meta as Record<string, unknown>;
    if (JSON.stringify(meta).length > 4096) return { error: 'meta terlalu besar' };
  }

  return {
    row: {
      doc_type: docType,
      bucket,
      path,
      url,
      mime_type: mime,
      size_bytes: size,
      meta,
    },
  };
}

/** Slot foto depan juga menjadi wajah utama order (vehicle_image_url). */
function isFrontPhoto(row: Record<string, unknown>): boolean {
  return row.doc_type === 'VEHICLE_PHOTO'
    && String((row.meta as any)?.slot ?? '') === 'front';
}

export async function handleDocumentsAction(action: string, ctx: GatewayContext): Promise<ActionResult | null> {
  const { db, params, caller } = ctx;

  switch (action) {

    // User and admin uploads pass through trusted validation before storage.
    // Callers supply an entity, never a storage path or object name.
    case 'upload_validated_document': {
      if (!caller.spUser) return json({ error: 'No profile' }, 403);
      const bucket = String(params.bucket ?? '');
      const entityId = String(params.entity_id ?? '').trim();
      const mime = String(params.mime_type ?? '').toLowerCase();
      const encoded = typeof params.file_b64 === 'string' ? params.file_b64 : '';
      const maxBytes = bucket === 'b2b-documents' ? 10 * 1024 * 1024
        : bucket === 'website-assets' && params.asset_type === 'section' ? 5 * 1024 * 1024
        : 4 * 1024 * 1024;
      if (!['order-documents', 'vehicle-images', 'claim-photos', 'policy-documents', 'agent-docs', 'b2b-documents', 'website-assets', 'insurer-logos'].includes(bucket) || !entityId) {
        return json({ error: 'Unggahan atau entitas tidak valid' }, 400);
      }
      if (!/^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/.test(entityId)) return json({ error: 'Entitas tidak valid' }, 400);
      if (!encoded || encoded.length > Math.ceil(maxBytes / 3) * 4 + 8 || !(await ctx.checkRateLimit(`file-upload:${caller.ownerId}`, 40))) {
        return json({ error: 'Berkas terlalu besar atau terlalu sering diunggah.' }, 429);
      }
      let bytes: Uint8Array;
      try {
        const binary = atob(encoded);
        bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
      } catch { return json({ error: 'Berkas tidak terbaca.' }, 400); }
      const isRaster = mime.startsWith('image/');
      if (bytes.length > maxBytes) return json({ error: `Berkas melebihi batas ${maxBytes / 1024 / 1024} MB.` }, 400);
      const normalized = isRaster
        ? await normalizeRasterImage(bytes, mime, { maxBytes, maxPixels: 12_000_000 })
        : null;
      if (isRaster && !normalized) return json({ error: 'Berkas bukan gambar valid atau ukurannya tidak didukung.' }, 400);
      if (!isRaster) {
        const allowedNonRaster = mime === 'application/pdf'
          || (bucket === 'b2b-documents' && [
            'application/zip', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            'application/vnd.ms-excel', 'text/csv',
          ].includes(mime));
        if (!allowedNonRaster || !matchesFileSignature(bytes, mime)) {
          return json({ error: 'Format atau isi berkas tidak valid.' }, 400);
        }
      }
      if ((bucket === 'vehicle-images' || bucket === 'claim-photos') && !isRaster) {
        return json({ error: 'Bucket ini hanya menerima gambar.' }, 400);
      }
      if (bucket === 'agent-docs' && !isRaster && mime !== 'application/pdf') return json({ error: 'Dokumen agen harus berupa gambar atau PDF.' }, 400);
      if (bucket === 'policy-documents' && isRaster) return json({ error: 'Dokumen polis harus PDF.' }, 400);
      if (['website-assets', 'insurer-logos'].includes(bucket) && !isRaster) return json({ error: 'Aset branding harus berupa gambar.' }, 400);
      if (bucket === 'b2b-documents' && !isRaster && ![
        'application/pdf', 'application/zip', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'application/vnd.ms-excel', 'text/csv',
      ].includes(mime)) return json({ error: 'Format lampiran B2B tidak didukung.' }, 400);

      const storedBytes = normalized?.bytes ?? bytes;
      const storedMime = normalized?.mime ?? mime;
      const ext = normalized?.ext ?? (mime === 'application/pdf' ? 'pdf'
        : mime === 'application/zip' ? 'zip'
        : mime === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' ? 'xlsx'
        : mime === 'application/vnd.ms-excel' ? 'xls' : 'csv');
      let path: string;
      if (bucket === 'claim-photos') {
        if (!caller.ownerIds.includes(entityId) && !caller.isAdmin) return json({ error: 'Forbidden' }, 403);
        path = `${entityId}/${crypto.randomUUID()}.${ext}`;
      } else if (bucket === 'agent-docs') {
        if (!caller.ownerIds.includes(entityId) && !caller.isAdmin) return json({ error: 'Forbidden' }, 403);
        const documentKind = String(params.document_kind ?? 'ktp');
        path = documentKind === 'agreement'
          ? `${entityId}/agreement-${crypto.randomUUID()}.${ext}`
          : `${entityId}/ktp-${crypto.randomUUID()}.${ext}`;
      } else if (bucket === 'b2b-documents') {
        if (!caller.ownerIds.includes(entityId) && !isB2BStaff(caller)) return json({ error: 'Forbidden' }, 403);
        const namespace = String(params.namespace ?? 'bulk-source');
        const slot = String(params.slot ?? 'file').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 32) || 'file';
        const recordId = String(params.record_id ?? '').trim();
        if (namespace === 'submission') {
          if (!/^[0-9a-f-]{36}$/i.test(recordId)) return json({ error: 'Submission tidak valid' }, 400);
          const { data: submission } = await db.from('sp_b2b_submissions').select('id, client_id').eq('id', recordId).maybeSingle();
          if (!submission || String(submission.client_id) !== entityId) return json({ error: 'Submission tidak ditemukan' }, 404);
          path = `${entityId}/${recordId}/${slot}-${crypto.randomUUID()}.${ext}`;
        } else if (namespace === 'vehicle-photo') {
          if (!isRaster) return json({ error: 'Foto kendaraan harus berupa gambar.' }, 400);
          path = `${entityId}/vehicle-photos/${slot}-${crypto.randomUUID()}.${ext}`;
        } else if (namespace === 'unit-document') {
          path = `${entityId}/unit-documents/${slot}-${crypto.randomUUID()}.${ext}`;
        } else if (namespace === 'bulk-source') {
          path = `${entityId}/bulk-source/${slot}-${crypto.randomUUID()}.${ext}`;
        } else return json({ error: 'Jenis unggahan B2B tidak dikenal.' }, 400);
      } else if (bucket === 'website-assets' || bucket === 'insurer-logos') {
        if (!caller.isCoreAdmin || caller.insurerId) return json({ error: 'Forbidden' }, 403);
        const assetKey = entityId.replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 48);
        if (bucket === 'insurer-logos') {
          const { data: insurer } = await db.from('sp_insurers').select('id').eq('id', entityId).maybeSingle();
          if (!insurer) return json({ error: 'Insurer tidak ditemukan' }, 404);
          path = `${assetKey}/logo-${crypto.randomUUID()}.${ext}`;
        } else {
          const assetType = String(params.asset_type ?? 'section');
          const folder = assetType === 'portal-icon' ? 'app-icons' : assetType === 'logo' ? 'logo' : 'sections';
          path = `${folder}/${assetKey}-${crypto.randomUUID()}.${ext}`;
        }
      } else {
        const idLike = /^[0-9a-f]{8}-[0-9a-f-]{27,}$/i.test(entityId);
        const { data: order, error } = await db.from('sp_policy_orders')
          .select('id, order_number, agent_id, client_id')
          .eq(idLike ? 'id' : 'order_number', entityId).maybeSingle();
        if (error) { const e = safeError(error); return json(e.body, e.status); }
        if (!order) return json({ error: 'Order tidak ditemukan' }, 404);
        const ownsOrder = caller.ownerIds.includes(String(order.agent_id ?? ''))
          || (order.client_id != null && caller.ownerIds.includes(String(order.client_id)));
        if (!ownsOrder && !caller.isAdmin) return json({ error: 'Forbidden' }, 403);
        const folder = String(order.order_number || order.id);
        path = bucket === 'vehicle-images'
          ? `${folder}/vehicle-${crypto.randomUUID()}.${ext}`
          : bucket === 'policy-documents'
            ? `${folder}/policy-${crypto.randomUUID()}.${ext}`
            : `${folder}/${crypto.randomUUID()}.${ext}`;
      }
      const { error: uploadErr } = await db.storage.from(bucket).upload(path, storedBytes, {
        contentType: storedMime, upsert: false,
      });
      if (uploadErr) { console.error('[documents] validated file upload failed:', uploadErr.message); return json({ error: 'Unggahan gagal disimpan.' }, 500); }
      const { data: publicData } = db.storage.from(bucket).getPublicUrl(path);
      let signedUrl: string | null = null;
      if (bucket === 'b2b-documents') {
        const { data: signed } = await db.storage.from(bucket).createSignedUrl(path, 60 * 24 * 60 * 60);
        signedUrl = signed?.signedUrl ?? null;
      }
      const url = ['vehicle-images', 'policy-documents', 'website-assets', 'insurer-logos'].includes(bucket) ? publicData.publicUrl
        : `${Deno.env.get('SUPABASE_URL')}/storage/v1/object/${bucket}/${path}`;
      return json({ data: { path, url, signed_url: signedUrl, size_bytes: storedBytes.length, mime: storedMime } });
    }

    // ── Daftarkan dokumen order + tulis URL ke vehicle_details ─────────────
    case 'orders_attach_documents': {
        if (!caller.spUser) return json({ error: 'No profile' }, 403);
        const orderNumber = String(params.order_number ?? '').trim();
        if (!orderNumber) return json({ error: 'order_number required' }, 400);

        const { data: order, error: ordErr } = await db.from('sp_policy_orders')
          .select('id, order_number, agent_id, client_id, status, vehicle_details, vehicle_image_url')
          .eq('order_number', orderNumber)
          .maybeSingle();
        if (ordErr) { const _err = safeError(ordErr); return json(_err.body, _err.status); }
        if (!order) return json({ error: 'Order not found' }, 404);

        const isOwner = caller.ownerIds.includes(String(order.agent_id))
          || (order.client_id != null && caller.ownerIds.includes(String(order.client_id)));
        if (!isOwner && !caller.isAdmin) return json({ error: 'Forbidden: bukan pemilik order ini' }, 403);
        // Asuransi menyetujui berdasarkan dokumen yang sudah dilihatnya.
        if (!caller.isAdmin && ['APPROVED', 'ISSUED', 'CANCELLED'].includes(String(order.status))) {
          return json({ error: 'Order ini sudah diputuskan. Kirim dokumen tambahannya ke tim SurePath.', code: 'ORDER_DECIDED' }, 409);
        }

        const rawDocs = Array.isArray(params.docs) ? (params.docs as DocInput[]) : [];
        if (rawDocs.length === 0) return json({ error: 'docs required' }, 400);
        if (rawDocs.length > 12) return json({ error: 'Maksimal 12 dokumen per panggilan' }, 400);

        const rows: Record<string, unknown>[] = [];
        for (const raw of rawDocs) {
          const { error, row } = sanitizeDocInput(raw);
          if (error || !row) return json({ error: error ?? 'dokumen tidak valid' }, 400);
          // Path wajib berada di folder nomor order ini.
          if (!String(row.path).startsWith(`${orderNumber}/`)) {
            return json({ error: `path harus diawali ${orderNumber}/` }, 403);
          }
          rows.push(row);
        }

        // 1) Registry (idempoten per bucket+path — duplikat diperbarui URL-nya).
        const registryRows = rows.map((r) => ({
          entity_type: 'policy_order',
          entity_id: String(order.order_number ?? order.id),
          doc_type: r.doc_type,
          bucket: r.bucket,
          path: r.path,
          url: r.url,
          mime_type: r.mime_type,
          size_bytes: r.size_bytes,
          uploaded_by: caller.ownerId,
          uploaded_by_role: caller.role,
          meta: r.meta,
        }));
        const { error: regErr } = await db.from('sp_documents')
          .upsert(registryRows, { onConflict: 'bucket,path' });
        if (regErr) { const _err = safeError(regErr); return json(_err.body, _err.status); }

        // 2) Tulis URL ke vehicle_details agar 5 portal pembaca lama langsung
        //    menampilkan dokumen tanpa perubahan apa pun di sisi mereka.
        //    Lewat writeOrder: vehicle_details juga ditulis keputusan asuransi dan
        //    perbaikan mitra, jadi berkas tidak boleh menimpa tulisan yang lebih baru.
        const front = rows.find((r) => isFrontPhoto(r));
        const frontUrl = front
          ? (front.url as string | null) ?? `/storage/v1/object/order-documents/${front.path}`
          : null;
        const written = await writeOrder(db, order.id, async (fresh) => {
          const vd: Record<string, unknown> = {
            ...((fresh.vehicle_details ?? {}) as Record<string, unknown>),
          };
          for (const r of rows) {
            const canonical = r.url as string | null
              ?? `/storage/v1/object/order-documents/${r.path}`;
            switch (r.doc_type) {
              case 'STNK':
                vd.stnk_url = canonical;
                break;
              case 'SURVEY_AUDIT_REPORT':
                vd.survey_report_url = canonical;
                break;
              case 'KTP':
                vd.ktp_url = canonical;
                break;
              case 'OTHER':
                if (String((r.meta as any)?.kind ?? '') === 'BSTK') vd.bstk_url = canonical;
                else if (String((r.meta as any)?.kind ?? '') === 'PRIOR_POLICY') vd.prior_policy_url = canonical;
                break;
              case 'SURVEY_PHOTO': {
                const arr = Array.isArray(vd.survey_photos) ? [...(vd.survey_photos as unknown[])] : [];
                const slot = String((r.meta as any)?.slot ?? `photo-${arr.length + 1}`);
                const entry = { slot, url: canonical };
                const idx = arr.findIndex((p: any) => p?.slot === slot);
                if (idx >= 0) arr[idx] = entry; else arr.push(entry);
                vd.survey_photos = arr;
                break;
              }
              case 'VEHICLE_PHOTO': {
                const arr = Array.isArray(vd.survey_photos) ? [...(vd.survey_photos as unknown[])] : [];
                const slot = String((r.meta as any)?.slot ?? `photo-${arr.length + 1}`);
                const entry = { slot, url: canonical };
                const idx = arr.findIndex((p: any) => p?.slot === slot);
                if (idx >= 0) arr[idx] = entry; else arr.push(entry);
                vd.survey_photos = arr;
                break;
              }
            }
          }

          // Foto survei berubah → hasil verifikasi AI lama tidak berlaku lagi.
          // verify-survey-photos dijalankan ulang oleh klien/admin setelahnya.
          if (rows.some((r) => r.doc_type === 'SURVEY_PHOTO' || r.doc_type === 'VEHICLE_PHOTO')) {
            delete vd.photo_verification;
          }
          return { patch: { vehicle_details: vd, ...(frontUrl ? { vehicle_image_url: frontUrl } : {}) } };
        });
        if (!written.ok) {
          if ('stop' in written) return written.stop;
          const _err = safeError(written.error); return json(_err.body, _err.status);
        }

        // Nasabah order mitra tidak menerima permintaan asuransi dan jejak perbaikannya.
        const [seen] = caller.isAdmin ? [written.after] : stripAgentEarnings([written.after], caller.ownerIds);
        return json({
          data: {
            attached: rows.length,
            vehicle_details: seen.vehicle_details,
            vehicle_image_url: written.after.vehicle_image_url ?? null,
          },
        });
      }

    // ── Terbitkan signed URL setelah validasi akses ─────────────────────────
    case 'documents_signed_url': {
        if (!caller.spUser) return json({ error: 'No profile' }, 403);
        const bucket = String(params.bucket ?? '');
        const path = String(params.path ?? '');
        if (!SIGNABLE_BUCKETS.has(bucket)) return json({ error: `bucket tidak diizinkan: ${bucket}` }, 400);
        if (!path || path.includes('..') || !path.includes('/')) return json({ error: 'path tidak valid' }, 400);

        let allowed = caller.isAdmin;

        if (!allowed && bucket === 'order-documents') {
          // Folder pertama = nomor order; pemilik order boleh mengunduh.
          const orderNumber = path.split('/')[0];
          const { data: order } = await db.from('sp_policy_orders')
            .select('agent_id, client_id')
            .eq('order_number', orderNumber)
            .maybeSingle();
          allowed = !!order && (
            caller.ownerIds.includes(String(order.agent_id))
            || (order.client_id != null && caller.ownerIds.includes(String(order.client_id)))
          );
        }

        if (!allowed && (bucket === 'agent-docs' || bucket === 'policy-documents')) {
          // agent-docs: folder = id pemilik; policy-documents: folder = nomor order.
          const folder = path.split('/')[0];
          if (bucket === 'agent-docs') {
            allowed = caller.ownerIds.includes(folder);
          } else {
            const { data: order } = await db.from('sp_policy_orders')
              .select('agent_id, client_id')
              .eq('order_number', folder)
              .maybeSingle();
            allowed = !!order && (
              caller.ownerIds.includes(String(order.agent_id))
              || (order.client_id != null && caller.ownerIds.includes(String(order.client_id)))
            );
          }
        }

        if (!allowed) return json({ error: 'Forbidden' }, 403);

        const { data, error } = await db.storage.from(bucket).createSignedUrl(path, SIGNED_URL_TTL);
        // Pesan storage mentah tidak dikirim ke klien (bisa memuat path/bucket internal).
        if (error || !data) { const _err = safeError(error ?? new Error('Gagal menerbitkan signed URL')); return json(_err.body, _err.status); }
        return json({ data: { signed_url: data.signedUrl, expires_in: SIGNED_URL_TTL } });
      }

    // ── Daftar dokumen terdaftar (admin: semua; pemilik: miliknya) ─────────
    case 'documents_list': {
        if (!caller.spUser) return json({ error: 'No profile' }, 403);
        const entityType = params.entity_type ? String(params.entity_type) : null;
        const entityId = params.entity_id ? String(params.entity_id) : null;
        const docType = params.doc_type ? String(params.doc_type) : null;
        const limit = Math.min(Number(params.limit ?? 200) || 200, 500);

        // Admin boleh mendaftar semua; non-admin hanya miliknya sendiri,
        // atau dokumen sebuah order yang dimilikinya.
        if (!caller.isAdmin) {
          if (entityType === 'policy_order' && entityId) {
            const { data: order } = await db.from('sp_policy_orders')
              .select('agent_id, client_id')
              .eq('order_number', entityId)
              .maybeSingle();
            const isOwner = !!order && (
              caller.ownerIds.includes(String(order.agent_id))
              || (order.client_id != null && caller.ownerIds.includes(String(order.client_id)))
            );
            if (!isOwner) return json({ error: 'Forbidden' }, 403);
          } else {
            return json({ error: 'Forbidden: admin only' }, 403);
          }
        }

        let q = db.from('sp_documents').select('*').order('created_at', { ascending: false }).limit(limit);
        if (entityType) q = q.eq('entity_type', entityType);
        if (entityId)  q = q.eq('entity_id', entityId);
        if (docType)   q = q.eq('doc_type', docType);
        const { data, error } = await q;
        if (error) { const _err = safeError(error); return json(_err.body, _err.status); }
        return json({ data });
      }

    // ── Arsipkan PDF perjanjian mitra yang dibuat klien saat persetujuan ────
    case 'agreements_attach_pdf': {
        if (!caller.spUser) return json({ error: 'No profile' }, 403);
        const agreementId = String(params.agreement_id ?? '');
        const bucket = String(params.bucket ?? '');
        const path = String(params.path ?? '');
        const url = params.url == null ? null : String(params.url);
        if (!agreementId) return json({ error: 'agreement_id required' }, 400);
        if (bucket !== 'agent-docs') return json({ error: 'bucket tidak diizinkan' }, 400);
        if (!path.startsWith(`${caller.ownerId}/`)) return json({ error: 'path harus di folder milik Anda' }, 403);
        if (url && !validStorageObjectUrl(url)) {
          return json({ error: 'url tidak valid' }, 400);
        }

        const { data: agreement } = await db.from('sp_agent_agreements')
          .select('id, agent_id')
          .eq('id', agreementId)
          .maybeSingle();
        if (!agreement) return json({ error: 'Agreement not found' }, 404);
        if (!caller.ownerIds.includes(String(agreement.agent_id))) return json({ error: 'Forbidden' }, 403);

        const { error: updErr } = await db.from('sp_agent_agreements')
          .update({ pdf_bucket: bucket, pdf_path: path, pdf_url: url })
          .eq('id', agreementId);
        if (updErr) { const _err = safeError(updErr); return json(_err.body, _err.status); }

        const { error: regErr } = await db.from('sp_documents').upsert({
          entity_type: 'agreement',
          entity_id: agreementId,
          doc_type: 'AGREEMENT_PDF',
          bucket,
          path,
          url,
          mime_type: 'application/pdf',
          uploaded_by: caller.ownerId,
          uploaded_by_role: caller.role,
          meta: { source: 'acceptance_gate' },
        }, { onConflict: 'bucket,path' });
        if (regErr) { const _err = safeError(regErr); return json(_err.body, _err.status); }

        return json({ data: { success: true } });
      }

    default:
      return null; // Not handled by this module
  }
}

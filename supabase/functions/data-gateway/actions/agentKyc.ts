// agentKyc.ts — foto verifikasi Mitra (v2.44.0).
//
// Mitra mengunggah sendiri foto KTP, selfie dengan KTP dan foto buku tabungan.
// Foto diminta setelah transaksi pertama dan wajib sebelum pencairan komisi
// (gerbang ada di wallet.ts → agent_request_withdrawal). Pendaftaran awal tetap
// cukup data: nama, NIK, email.
//
// Penyimpanan memakai yang sudah ada: bucket privat `kyc-documents` dan kolom
// sp_users.kyc_docs. Tidak ada migrasi.
//
// Siapa boleh melihat foto: staf SurePath yang meninjau Mitra atau menyetujui
// pencairan. INSURANCE_ADMIN TIDAK termasuk — perusahaan asuransi tidak boleh
// melihat data pribadi agen, hanya kode agennya.

import type { GatewayContext, ActionResult } from './types.ts';
import { safeError } from '../../_shared/errorMap.ts';
import { normalizeRasterImage } from '../../_shared/fileUploadSecurity.ts';
import {
  agentKycState, checkAgentKycUpload, isAgentKycDocType, AGENT_KYC_LABEL,
  type AgentKycDocEntry,
} from '../../_shared/agentKyc.ts';

const json = (body: unknown, status = 200): ActionResult => ({ status, body });

const KYC_ACTIONS = new Set([
  'agent_kyc_status', 'agent_upload_kyc_file',
  'staff_get_agent_kyc', 'staff_review_agent_kyc',
]);

/** Boleh melihat foto (tinjau Mitra atau setujui pencairan). */
const KYC_VIEW_ROLES = ['MASTER_ADMIN', 'ADMIN', 'OPERATOR', 'FINANCE', 'FINANCE_MANAGER', 'FINANCE_DIRECTOR'];
/** Boleh menerima atau menolak foto. */
const KYC_REVIEW_ROLES = ['MASTER_ADMIN', 'ADMIN', 'OPERATOR'];

const SIGNED_URL_TTL = 300; // 5 menit

/** Apakah Mitra sudah punya transaksi pertama (order yang dibayar atau terbit). */
async function hasFirstTransaction(db: any, ids: string[]): Promise<boolean> {
  if (!ids.length) return false;
  const { data, error } = await db.from('sp_policy_orders')
    .select('id')
    .in('agent_id', ids)
    .or('paid_at.not.is.null,status.in.(PAID,ISSUED)')
    .limit(1);
  if (error) return false;
  return Array.isArray(data) && data.length > 0;
}

function decodeBase64(b64: string): Uint8Array | null {
  try {
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  } catch {
    return null;
  }
}

export async function handleAgentKycAction(
  action: string,
  ctx: GatewayContext,
): Promise<ActionResult | null> {
  if (!KYC_ACTIONS.has(action)) return null;
  const { db, params, caller, checkRateLimit } = ctx;

  switch (action) {
    // ── Mitra: status foto sendiri ─────────────────────────────────────────
    case 'agent_kyc_status': {
      if (!caller.spUser) return json({ error: 'No SurePath profile' }, 403);
      if (caller.role !== 'AGENT') return json({ error: 'Forbidden: agent only' }, 403);
      const state = agentKycState(caller.spUser.kyc_docs, caller.spUser.ktp_document_url);
      const firstTx = await hasFirstTransaction(db, caller.ownerIds);
      return json({
        data: {
          ...state,
          first_transaction_done: firstTx,
          // Mitra perlu diingatkan setelah transaksi pertama; wajib saat cair.
          needed_now: firstTx && !state.complete,
        },
      });
    }

    // ── Mitra: unggah satu foto ────────────────────────────────────────────
    case 'agent_upload_kyc_file': {
      if (!caller.spUser) return json({ error: 'No SurePath profile' }, 403);
      if (caller.role !== 'AGENT') return json({ error: 'Forbidden: agent only' }, 403);
      if (!(await checkRateLimit(`kyc-up:${caller.ownerId}`, 20))) {
        return json({ error: 'Terlalu banyak unggahan dalam satu jam. Coba lagi nanti.', code: 'RATE_LIMITED' }, 429);
      }
      const docType = String(params.doc_type ?? '');
      const mime = String(params.mime ?? '');
      const size = Number(params.size ?? 0);
      const b64 = String(params.file_b64 ?? '');
      // 3 MB mentah ≈ 4 MB base64. Tolak sebelum decode supaya tidak boros memori.
      if (b64.length > 4_300_000) return json({ error: 'Foto terlalu besar. Maksimum 3 MB.' }, 400);
      const bytes = decodeBase64(b64);
      if (!bytes) return json({ error: 'Foto tidak terbaca. Coba unggah lagi.' }, 400);

      const check = checkAgentKycUpload({ docType, mime, size, bytes });
      if ('error' in check) return json({ error: check.error, code: 'VALIDATION_FAILED' }, 400);

      const normalized = await normalizeRasterImage(bytes, mime, { maxBytes: 3 * 1024 * 1024, maxPixels: 12_000_000, maxEdge: 2400 });
      if (!normalized) return json({ error: 'Berkas bukan gambar valid atau ukurannya tidak didukung.' }, 400);

      const userId = String(caller.spUser.id ?? caller.ownerId);
      const path = `${userId}/${docType}/${crypto.randomUUID()}.${normalized.ext}`;
      const { error: upErr } = await db.storage.from('kyc-documents')
        .upload(path, normalized.bytes, { contentType: normalized.mime, upsert: false });
      if (upErr) {
        console.error('[agentKyc] upload failed:', upErr.message);
        return json({ error: 'Foto gagal disimpan. Coba lagi.' }, 500);
      }

      // Baca ulang kyc_docs terbaru (bukan dari sesi) supaya dua unggahan
      // berurutan tidak saling menimpa.
      const { data: fresh, error: readErr } = await db.from('sp_users')
        .select('kyc_docs').eq('id', userId).maybeSingle();
      if (readErr || !fresh) {
        await db.storage.from('kyc-documents').remove([path]).catch(() => {});
        return json({ error: 'Profil tidak ditemukan.' }, 404);
      }
      const docs = (fresh.kyc_docs ?? {}) as Record<string, AgentKycDocEntry & Record<string, unknown>>;
      const previous = docs[docType]?.path;
      const next = {
        ...docs,
        [docType]: {
          path,
          size_bytes: normalized.bytes.length,
          mime: normalized.mime,
          uploaded_at: new Date().toISOString(),
          uploaded_by: 'self',
          status: 'SUBMITTED',
          reject_reason: null,
        },
      };
      const { error: updErr } = await db.from('sp_users').update({ kyc_docs: next }).eq('id', userId);
      if (updErr) {
        await db.storage.from('kyc-documents').remove([path]).catch(() => {});
        const e = safeError(updErr);
        return json(e.body, e.status);
      }
      // Foto lama untuk jenis yang sama tidak dipakai lagi: hapus supaya
      // data pribadi tidak menumpuk di penyimpanan.
      if (previous && previous !== path && previous.startsWith(`${userId}/`)) {
        await db.storage.from('kyc-documents').remove([previous]).catch(() => {});
      }
      const state = agentKycState(next, caller.spUser.ktp_document_url);
      return json({ data: { doc_type: docType, ...state } });
    }

    // ── Staf: lihat foto Mitra ─────────────────────────────────────────────
    case 'staff_get_agent_kyc': {
      if (!KYC_VIEW_ROLES.includes(caller.role ?? '')) return json({ error: 'Forbidden' }, 403);
      const agentId = String(params.agent_id ?? '').trim();
      if (!agentId) return json({ error: 'agent_id wajib diisi' }, 400);
      const { data: agent, error } = await db.from('sp_users')
        .select('id, role, kyc_docs, ktp_document_url').eq('id', agentId).maybeSingle();
      if (error) { const e = safeError(error); return json(e.body, e.status); }
      if (!agent || agent.role !== 'AGENT') return json({ error: 'Mitra tidak ditemukan' }, 404);

      const state = agentKycState(agent.kyc_docs, agent.ktp_document_url);
      const docs = (agent.kyc_docs ?? {}) as Record<string, AgentKycDocEntry>;
      const urls: Record<string, string | null> = {};
      for (const view of state.docs) {
        const p = docs[view.type]?.path;
        if (!p) { urls[view.type] = null; continue; }
        const { data: signed } = await db.storage.from('kyc-documents').createSignedUrl(p, SIGNED_URL_TTL);
        urls[view.type] = signed?.signedUrl ?? null;
      }
      return json({
        data: {
          ...state,
          urls,
          // Foto KTP lama dari Profil disimpan di tempat lain; klien
          // membukanya lewat resolveDocumentUrl seperti sebelumnya.
          legacy_ktp: !docs.ktp?.path && !!agent.ktp_document_url,
          can_review: KYC_REVIEW_ROLES.includes(caller.role ?? ''),
        },
      });
    }

    // ── Staf: terima atau tolak satu foto ──────────────────────────────────
    case 'staff_review_agent_kyc': {
      if (!KYC_REVIEW_ROLES.includes(caller.role ?? '')) return json({ error: 'Forbidden' }, 403);
      const agentId = String(params.agent_id ?? '').trim();
      const docType = String(params.doc_type ?? '');
      const decision = String(params.decision ?? '').toUpperCase();
      const reason = String(params.reason ?? '').trim().slice(0, 300);
      if (!agentId || !isAgentKycDocType(docType)) return json({ error: 'agent_id dan doc_type wajib benar' }, 400);
      if (decision !== 'APPROVED' && decision !== 'REJECTED') return json({ error: 'Keputusan tidak dikenal' }, 400);
      if (decision === 'REJECTED' && reason.length < 5) {
        return json({ error: 'Tulis alasan penolakan supaya Mitra tahu apa yang perlu diperbaiki.' }, 400);
      }
      if (agentId === caller.ownerId) return json({ error: 'Tidak bisa meninjau foto sendiri' }, 403);

      const { data: agent, error } = await db.from('sp_users')
        .select('id, role, kyc_docs').eq('id', agentId).maybeSingle();
      if (error) { const e = safeError(error); return json(e.body, e.status); }
      if (!agent || agent.role !== 'AGENT') return json({ error: 'Mitra tidak ditemukan' }, 404);
      const docs = (agent.kyc_docs ?? {}) as Record<string, Record<string, unknown>>;
      const entry = docs[docType];
      if (!entry?.path) return json({ error: 'Foto belum diunggah' }, 404);

      const next = {
        ...docs,
        [docType]: {
          ...entry,
          status: decision,
          reject_reason: decision === 'REJECTED' ? reason : null,
          reviewed_at: new Date().toISOString(),
          reviewed_by: caller.ownerId,
        },
      };
      const { error: updErr } = await db.from('sp_users').update({ kyc_docs: next }).eq('id', agentId);
      if (updErr) { const e = safeError(updErr); return json(e.body, e.status); }

      if (decision === 'REJECTED') {
        db.from('sp_notifications').insert({
          agent_id: agentId,
          type: 'KYC_PHOTO_REJECTED',
          title: `${AGENT_KYC_LABEL[docType]} perlu diunggah ulang`,
          body: `Alasan: ${reason}. Buka Dompet untuk mengunggah foto baru.`,
          read: false,
          metadata: { doc_type: docType },
        }).then(() => {}, () => {});
      }
      return json({ data: agentKycState(next) });
    }
  }
  return null;
}

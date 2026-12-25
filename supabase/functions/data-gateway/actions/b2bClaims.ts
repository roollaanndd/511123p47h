// b2bClaims.ts — klaim unit armada oleh klien B2B (v2.90.0).
//
//   b2b_claim_units    unit di order yang polisnya sudah terbit
//   b2b_list_claims    klaim milik klien ini (atau semua klien untuk staf SurePath)
//   b2b_submit_claim   lapor klaim untuk satu unit
//   b2b_answer_claim   jawab permintaan dokumen dari asuransi
//   b2b_claim_photos   foto klaim, ditandatangani 5 menit
//
// Kepemilikan selalu dihitung dari profil pemanggil: id klien, asuransi, nomor
// polis, dan nama tertanggung diambil dari order, bukan dari kiriman browser.
import type { ActionResult, GatewayContext } from './types.ts';
import { safeError } from '../../_shared/errorMap.ts';
import { isB2BStaff } from '../../_shared/b2bAccess.ts';
import { jakartaTodayISO } from '../../_shared/insuredKyc.ts';
import { claimPhotoPath, claimPhotoUrls } from '../../_shared/insurerClaimView.ts';
import { logB2BActivity } from '../../_shared/b2bActivityLog.ts';
import {
  B2B_CLAIM_BATCH_SELECT, B2B_CLAIM_SELECT, B2B_CLAIM_TYPES, B2B_CLAIM_UNIT_SELECT, BATAS_KLAIM_B2B, KLAIM_TERBUKA,
  catatanPemeriksa, fotoMilikPemohon, fotoWajib, periksaKejadian, polaCariUnit, susunKronologi, tambahJawaban,
  toB2BClaim, toB2BClaimUnit,
} from '../../_shared/b2bClaim.ts';

type Baris = Record<string, any>;
const ok = (data: unknown): ActionResult => ({ status: 200, body: { data } });
const err = (message: string, status = 400): ActionResult => ({ status, body: { error: message } });
const gagalDb = (e: unknown): ActionResult => { const x = safeError(e); return err(x.body.error, x.status); };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const HALAMAN = 1000;
const UNIT_MAKS = 3000;

// `Deno` ada di runtime edge function, tidak di vitest dan program tsc web.
const alamatSimpan = (): string =>
  (globalThis as { Deno?: { env: { get(k: string): string | undefined } } }).Deno?.env.get('SUPABASE_URL') ?? '';
const hostSimpan = (): string => { try { return new URL(alamatSimpan()).host; } catch { return ''; } };
const urlFoto = (path: string): string => `${alamatSimpan()}/storage/v1/object/claim-photos/${path}`;

/** Id profil klien B2B, atau null bila pemanggil bukan klien B2B. */
function idKlien(caller: GatewayContext['caller']): string | null {
  return caller.spUser && caller.spUser.role === 'B2B_CLIENT' && caller.spUser.id ? String(caller.spUser.id) : null;
}

/** Order dan unit untuk sekumpulan klaim, sekali ambil. */
async function lampirkan(db: any, rows: Baris[]): Promise<{ order: Map<string, Baris>; unit: Map<string, Baris> }> {
  const order = new Map<string, Baris>();
  const unit = new Map<string, Baris>();
  const idOrder = [...new Set(rows.map((r) => r.b2b_batch_id).filter(Boolean).map(String))];
  const idUnit = [...new Set(rows.map((r) => r.b2b_item_id).filter(Boolean).map(String))];
  for (let i = 0; i < Math.max(idOrder.length, idUnit.length); i += 200) {
    const [o, u] = await Promise.all([
      idOrder.slice(i, i + 200).length ? db.from('sp_b2b_batches').select(B2B_CLAIM_BATCH_SELECT).in('id', idOrder.slice(i, i + 200)) : { data: [] },
      idUnit.slice(i, i + 200).length ? db.from('sp_b2b_batch_items').select(B2B_CLAIM_UNIT_SELECT).in('id', idUnit.slice(i, i + 200)) : { data: [] },
    ]);
    if (o.error) throw o.error;
    if (u.error) throw u.error;
    for (const x of o.data ?? []) order.set(String(x.id), x);
    for (const x of u.data ?? []) unit.set(String(x.id), x);
  }
  return { order, unit };
}

/** Klaim yang boleh dibuka pemanggil: miliknya sendiri, atau klaim B2B mana pun untuk staf SurePath. */
async function klaimPemanggil(ctx: GatewayContext, id: unknown, select: string): Promise<Baris | null> {
  if (!UUID.test(String(id ?? ''))) return null;
  let q = ctx.db.from('sp_claims').select(select).eq('id', String(id)).not('b2b_batch_id', 'is', null).is('deleted_at', null);
  if (!isB2BStaff(ctx.caller)) q = q.in('user_id', ctx.caller.ownerIds);
  const { data, error } = await q.maybeSingle();
  if (error) throw error;
  return data ?? null;
}

export async function handleB2BClaimsAction(action: string, ctx: GatewayContext): Promise<ActionResult | null> {
  const { db, params, caller } = ctx;

  switch (action) {
    case 'b2b_claim_units': {
      const klien = idKlien(caller);
      if (!klien) return err('Khusus akun klien B2B.', 403);
      const { data: orders, error: oErr } = await db.from('sp_b2b_batches').select(B2B_CLAIM_BATCH_SELECT)
        .eq('client_id', klien).eq('status', 'ISSUED').order('issued_at', { ascending: false }).limit(200);
      if (oErr) return gagalDb(oErr);
      const byId = new Map<string, Baris>(((orders ?? []) as Baris[]).map((o) => [String(o.id), o]));
      const satu = String(params.batch_id ?? '');
      const ids = satu ? (byId.has(satu) ? [satu] : []) : [...byId.keys()];
      if (!ids.length) return ok({ units: [], lengkap: true });

      const pola = polaCariUnit(params.q);
      const rows: Baris[] = [];
      const maks = pola ? 100 : UNIT_MAKS;
      let lengkap = false;
      while (rows.length < maks) {
        const ambil = Math.min(HALAMAN, maks - rows.length);
        let q = db.from('sp_b2b_batch_items').select(B2B_CLAIM_UNIT_SELECT).in('batch_id', ids);
        // `pola` hanya berisi huruf, angka dan %, jadi aman di dalam filter .or().
        if (pola) q = q.or(['plate_no', 'nasabah_name', 'make', 'model', 'policy_number'].map((k) => `${k}.ilike.${pola}`).join(','));
        const { data, error } = await q.order('batch_id').order('row_no').range(rows.length, rows.length + ambil - 1);
        if (error) return gagalDb(error);
        rows.push(...(data ?? []));
        if ((data ?? []).length < ambil) { lengkap = true; break; }
      }
      return ok({ units: rows.map((u) => toB2BClaimUnit(u, byId.get(String(u.batch_id)))), lengkap });
    }

    case 'b2b_list_claims': {
      const semua = params.all === true && isB2BStaff(caller);
      if (!semua && !idKlien(caller)) return err('Khusus akun klien B2B.', 403);
      let q = db.from('sp_claims').select(B2B_CLAIM_SELECT).not('b2b_batch_id', 'is', null).is('deleted_at', null);
      if (!semua) q = q.in('user_id', caller.ownerIds);
      const { data, error } = await q.order('created_at', { ascending: false }).limit(500);
      if (error) return gagalDb(error);
      const rows = (data ?? []) as Baris[];
      try {
        const { order, unit } = await lampirkan(db, rows);
        return ok({ claims: rows.map((r) => toB2BClaim(r, unit.get(String(r.b2b_item_id)) ?? null, order.get(String(r.b2b_batch_id)) ?? null)) });
      } catch (e) { return gagalDb(e); }
    }

    case 'b2b_submit_claim': {
      const klien = idKlien(caller);
      if (!klien) return err('Khusus akun klien B2B.', 403);
      if (!(await ctx.checkRateLimit(`b2b-claim:${klien}`, 30))) return err('Terlalu banyak laporan klaim dalam satu jam. Coba lagi nanti.', 429);

      const itemId = String(params.item_id ?? '');
      if (!UUID.test(itemId)) return err('Pilih unit yang diklaim.', 400);
      const { data: unit, error: uErr } = await db.from('sp_b2b_batch_items').select(B2B_CLAIM_UNIT_SELECT).eq('id', itemId).maybeSingle();
      if (uErr) return gagalDb(uErr);
      const { data: order, error: oErr } = unit
        ? await db.from('sp_b2b_batches').select(B2B_CLAIM_BATCH_SELECT).eq('id', unit.batch_id).eq('client_id', klien).maybeSingle()
        : { data: null, error: null };
      if (oErr) return gagalDb(oErr);
      if (!unit || !order) return err('Unit tidak ditemukan di order Anda.', 404);
      if (order.status !== 'ISSUED') return err('Polis unit ini belum terbit, jadi belum bisa diklaim.', 409);

      const perkiraan = params.amount_estimated === null || params.amount_estimated === undefined || params.amount_estimated === '' ? null : Number(params.amount_estimated);
      const isian = {
        jenis: String(params.claim_type ?? '').toUpperCase(), tanggal: String(params.incident_date ?? ''), jam: String(params.incident_time ?? ''),
        lokasi: String(params.location ?? ''), cerita: String(params.chronology ?? ''), perkiraan,
      };
      const dataUnit = toB2BClaimUnit(unit, order);
      const galat = Object.values(periksaKejadian(isian, { mulai: dataUnit.mulai, akhir: dataUnit.akhir }, jakartaTodayISO()))[0];
      if (galat) return err(galat.id, 400);
      const foto = fotoMilikPemohon(params.photo_urls, hostSimpan(), caller.ownerIds, BATAS_KLAIM_B2B.fotoMaks);
      if (!foto.ok) return err('Ada foto yang tidak dikenal. Unggah ulang fotonya, lalu coba lagi.', 400);
      if (!foto.paths.length && fotoWajib(isian.jenis)) return err('Tambahkan paling sedikit satu foto kejadian.', 400);

      // Laporan yang sama terkirim dua kali (sambungan lambat, dua tab) tidak menjadi dua klaim.
      const { data: kembar, error: kErr } = await db.from('sp_claims').select('id, claim_number')
        .eq('b2b_item_id', itemId).eq('incident_date', isian.tanggal).eq('claim_type', isian.jenis)
        .neq('status', 'REJECTED').is('deleted_at', null).limit(1);
      if (kErr) return gagalDb(kErr);
      if (kembar?.[0]) return err(`Kejadian ini sudah dilaporkan dengan nomor ${kembar[0].claim_number ?? kembar[0].id}.`, 409);

      const kronologi = susunKronologi(isian.cerita, isian.jam);
      const urls = foto.paths.map(urlFoto);
      const row: Baris = {
        user_id: caller.ownerId, client_id: klien, b2b_batch_id: order.id, b2b_item_id: itemId, insurer_id: order.insurer_id ?? null,
        claim_type: isian.jenis, product_type: unit.vehicle_class === 'MOTORCYCLE' ? 'MOTOR' : unit.vehicle_class === 'HEAVY_EQUIPMENT' ? 'ALAT_BERAT' : 'MOBIL',
        client_name: dataUnit.nama ?? order.company_name, policy_number: dataUnit.policy_number,
        incident_date: isian.tanggal, location: isian.lokasi.trim(), chronology: kronologi, description: kronologi,
        amount_estimated: perkiraan === null ? null : Math.round(perkiraan), photos: urls, photo_urls: urls, status: 'SUBMITTED',
      };

      // Pemeriksaan foto otomatis hanya dipakai bila dihitung server untuk foto
      // yang persis sama. Hasilnya untuk SurePath, tidak dikirim ke klien.
      let analisis: Baris | null = null;
      if (urls.length && UUID.test(String(params.analysis_id ?? ''))) {
        const { data } = await db.from('sp_claim_photo_analyses').select('*').eq('id', String(params.analysis_id)).in('user_id', caller.ownerIds)
          .is('consumed_at', null).gte('created_at', new Date(Date.now() - 3_600_000).toISOString()).maybeSingle();
        const punya = ((data?.photo_urls ?? []) as string[]).map((u) => claimPhotoPath(String(u), hostSimpan())).sort().join('|');
        if (data && punya === [...foto.paths].sort().join('|')) {
          analisis = data;
          Object.assign(row, { ai_fraud_score: data.fraud_score ?? null, ai_fraud_verdict: data.fraud_verdict ?? null, ai_photo_reports: data.photo_reports ?? null, ai_analyzed_at: data.created_at ?? null });
        }
      }

      const { data: saved, error } = await db.from('sp_claims').insert(row).select(B2B_CLAIM_SELECT).single();
      if (error) return gagalDb(error);

      if (analisis) {
        const a = analisis;
        db.from('sp_claim_photo_analyses').update({ consumed_at: new Date().toISOString() }).eq('id', a.id).then(() => {}, () => {});
        const jejak = ((a.photo_urls ?? []) as string[]).map((url, i) => ({ photo_hash: a.photo_hashes?.[i] ?? null, source_type: 'CLAIM', source_id: saved.id, photo_url: url })).filter((x) => x.photo_hash != null);
        if (jejak.length) db.from('sp_photo_hashes').insert(jejak).then(() => {}, () => {});
      }
      const jenis = B2B_CLAIM_TYPES.find((t) => t.code === isian.jenis)?.id ?? 'Klaim';
      const pelat = dataUnit.pelat ?? dataUnit.kendaraan ?? '';
      db.from('sp_admin_notifications').insert({
        type: 'NEW_CLAIM', title: `Klaim armada baru: ${order.company_name}`,
        body: [jenis, pelat, order.batch_number, order.insurer_name ?? 'belum ada asuransi'].filter(Boolean).join(' · '),
        read: false, metadata: { claim_id: saved.id, batch_id: order.id, source: 'B2B' },
      }).then(() => {}, () => {});
      if (row.ai_fraud_verdict && row.ai_fraud_verdict !== 'CLEAN') {
        db.from('sp_admin_notifications').insert({
          type: 'CLAIM_FRAUD_ALERT', title: 'Foto klaim armada perlu dilihat langsung',
          body: `${order.company_name} · ${saved.claim_number ?? saved.id} · skor ${row.ai_fraud_score}/100`,
          read: false, metadata: { claim_id: saved.id, fraud_score: row.ai_fraud_score, fraud_verdict: row.ai_fraud_verdict },
        }).then(() => {}, () => {});
      }
      logB2BActivity(db, {
        clientId: klien, batchId: order.id, batchNumber: order.batch_number, actorRole: caller.role, actorEmail: caller.email,
        action: 'claim_submitted', summary: `Klaim ${jenis.toLowerCase()} dilaporkan (${saved.claim_number ?? 'baru'}).`,
        detail: { claim_id: saved.id, claim_number: saved.claim_number ?? null, claim_type: isian.jenis, photo_count: urls.length }, ip: ctx.reqIp, userAgent: ctx.reqUserAgent,
      });
      return ok({ claim: toB2BClaim(saved, unit, order) });
    }

    case 'b2b_answer_claim': {
      const klien = idKlien(caller);
      if (!klien) return err('Khusus akun klien B2B.', 403);
      if (!(await ctx.checkRateLimit(`b2b-claim-answer:${klien}`, 60))) return err('Terlalu banyak jawaban dalam satu jam. Coba lagi nanti.', 429);
      let cur: Baris | null;
      try { cur = await klaimPemanggil(ctx, params.claim_id, `${B2B_CLAIM_SELECT}, photos`); } catch (e) { return gagalDb(e); }
      if (!cur) return err('Klaim tidak ditemukan.', 404);
      const tanya = catatanPemeriksa(cur.adjuster_notes);
      if (!(KLAIM_TERBUKA as readonly string[]).includes(cur.status) || !tanya) return err('Tidak ada permintaan yang menunggu jawaban di klaim ini.', 409);

      const jawab = String(params.answer ?? '').trim();
      if (jawab.length > BATAS_KLAIM_B2B.jawabMaks) return err(`Jawaban paling panjang ${BATAS_KLAIM_B2B.jawabMaks} huruf.`, 400);
      const lama = claimPhotoUrls(cur);
      const foto = fotoMilikPemohon(params.photo_urls, hostSimpan(), caller.ownerIds, BATAS_KLAIM_B2B.fotoTotal);
      if (!foto.ok) return err('Ada foto yang tidak dikenal. Unggah ulang fotonya, lalu coba lagi.', 400);
      const baru = foto.paths.map(urlFoto).filter((u) => !lama.includes(u));
      if (lama.length + baru.length > BATAS_KLAIM_B2B.fotoTotal) return err(`Satu klaim paling banyak ${BATAS_KLAIM_B2B.fotoTotal} foto. Anda masih bisa menambah ${Math.max(0, BATAS_KLAIM_B2B.fotoTotal - lama.length)}.`, 400);
      if (jawab.length < BATAS_KLAIM_B2B.jawabMin && !baru.length) return err('Tulis jawaban atau tambahkan foto.', 400);

      const kini = new Date().toISOString();
      const kronologi = tambahJawaban(cur.chronology, { teks: tanya, pada: cur.updated_at ?? kini, asuransi: Boolean(cur.insurer_id) }, { teks: jawab, foto: baru.length, pada: kini });
      if (kronologi.length > BATAS_KLAIM_B2B.kronologiTotal) return err('Percakapan di klaim ini sudah terlalu panjang. Hubungi SurePath untuk melanjutkan.', 409);
      const semua = [...lama, ...baru];
      // Bersyarat: dua jawaban yang terkirim bersamaan tidak saling menimpa.
      const { data: saved, error } = await db.from('sp_claims')
        .update({ chronology: kronologi, adjuster_notes: null, photo_urls: semua, photos: semua, updated_at: kini })
        .eq('id', cur.id).in('status', [...KLAIM_TERBUKA]).not('adjuster_notes', 'is', null)
        .select(B2B_CLAIM_SELECT).maybeSingle();
      if (error) return gagalDb(error);
      if (!saved) return err('Permintaan ini baru saja dijawab atau diputuskan. Muat ulang halamannya.', 409);

      let lampiran: Awaited<ReturnType<typeof lampirkan>>;
      try { lampiran = await lampirkan(db, [saved]); } catch (e) { return gagalDb(e); }
      const order = lampiran.order.get(String(saved.b2b_batch_id)) ?? null;
      db.from('sp_admin_notifications').insert({
        type: 'CLAIM_CLIENT_ANSWER', title: `Klien menjawab permintaan klaim ${saved.claim_number ?? ''}`.trim(),
        body: [order?.company_name, baru.length ? `${baru.length} foto baru` : 'jawaban tertulis'].filter(Boolean).join(' · '),
        read: false, metadata: { claim_id: saved.id, batch_id: saved.b2b_batch_id, source: 'B2B' },
      }).then(() => {}, () => {});
      logB2BActivity(db, {
        clientId: klien, batchId: saved.b2b_batch_id, batchNumber: order?.batch_number ?? null, actorRole: caller.role, actorEmail: caller.email,
        action: 'claim_answered', summary: `Permintaan dokumen klaim ${saved.claim_number ?? ''} dijawab.`.replace('  ', ' '),
        detail: { claim_id: saved.id, photo_count: baru.length }, ip: ctx.reqIp, userAgent: ctx.reqUserAgent,
      });
      return ok({ claim: toB2BClaim(saved, lampiran.unit.get(String(saved.b2b_item_id)) ?? null, order) });
    }

    case 'b2b_claim_photos': {
      if (!idKlien(caller) && !isB2BStaff(caller)) return err('Khusus akun klien B2B.', 403);
      let cur: Baris | null;
      try { cur = await klaimPemanggil(ctx, params.claim_id, 'id, photo_urls, photos'); } catch (e) { return gagalDb(e); }
      if (!cur) return err('Klaim tidak ditemukan.', 404);
      const bucket = db.storage.from('claim-photos');
      const photos = await Promise.all(claimPhotoUrls(cur).map(async (u, i) => {
        const p = claimPhotoPath(u, hostSimpan());
        const { data } = p ? await bucket.createSignedUrl(p, 300) : { data: null };
        return { index: i + 1, signed_url: data?.signedUrl ?? null };
      }));
      return ok({ photos });
    }

    default:
      return null;
  }
}

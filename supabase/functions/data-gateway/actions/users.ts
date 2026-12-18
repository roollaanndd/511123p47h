// users.ts — 10 actions
// Auto-generated from data-gateway/index.ts split
import type { GatewayContext, ActionResult } from './types.ts';
import { isUntrustedEmail, deriveTier } from '../../_shared/trust.ts';
import { linkOrdersToNewCustomer } from './clientLink.ts';
import { getActiveTncVersion } from './b2bSettings.ts';
import { sanitizeReferralCode, pickUplineMatch } from '../../_shared/referral.ts';
import { generateUniqueUserCode } from '../../_shared/referral.ts';

// json() helper — returns ActionResult (main index.ts converts to Response)
import { safeError } from '../../_shared/errorMap.ts';
import { escapeTelegramHtml } from '../../_shared/fieldFilter.ts';
import { stripUserSecrets, canUseEmailIdentity, normaliseIdentityEmail } from '../../_shared/identity.ts';
const json = (body: unknown, status = 200): ActionResult => ({ status, body });

export async function handleUsersAction(action: string, ctx: GatewayContext): Promise<ActionResult | null> {
  // Only the context fields this module actually uses. The generated split
  // destructured all of them; the unused names are dead weight (and tsc flags
  // them now that the unit tests pull this module into the type program).
  const { db, params, caller, sendTelegram } = ctx;

  switch (action) {
    case 'upload_my_avatar': {
        if (!caller.spUser || caller.spUser.role !== 'AGENT') return json({ error: 'Forbidden' }, 403);
        if (!(await ctx.checkRateLimit(`avatar-upload:${caller.ownerId}`, 10))) {
          return json({ error: 'Terlalu banyak unggahan foto profil. Coba lagi nanti.', code: 'RATE_LIMITED' }, 429);
        }

        // This server-side limit is authoritative; client checks only improve UX.
        const encoded = typeof params.image_b64 === 'string' ? params.image_b64 : '';
        if (!encoded || encoded.length > 2_800_000 || !/^[A-Za-z0-9+/]+={0,2}$/.test(encoded)) {
          return json({ error: 'Foto profil tidak valid atau terlalu besar. Maksimum 2 MB.' }, 400);
        }

        let bytes: Uint8Array;
        try {
          const binary = atob(encoded);
          bytes = new Uint8Array(binary.length);
          for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
        } catch {
          return json({ error: 'Foto profil tidak terbaca.' }, 400);
        }
        if (!bytes.length || bytes.length > 2 * 1024 * 1024 || bytes[0] !== 0xff || bytes[1] !== 0xd8) {
          return json({ error: 'Unggah foto JPEG yang valid, maksimum 2 MB.' }, 400);
        }

        // Bound decoded pixels before invoking the image decoder to limit memory use.
        let dimensions: { width: number; height: number } | null = null;
        for (let i = 2; i + 9 < bytes.length;) {
          if (bytes[i] !== 0xff) { i++; continue; }
          while (bytes[i] === 0xff) i++;
          const marker = bytes[i++];
          if (marker === 0xd8 || marker === 0xd9 || (marker >= 0xd0 && marker <= 0xd7) || marker === 0x01) continue;
          if (i + 1 >= bytes.length) break;
          const segmentLength = (bytes[i] << 8) | bytes[i + 1];
          if (segmentLength < 2 || i + segmentLength > bytes.length) break;
          if ([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf].includes(marker)) {
            if (segmentLength < 8) break;
            dimensions = { height: (bytes[i + 3] << 8) | bytes[i + 4], width: (bytes[i + 5] << 8) | bytes[i + 6] };
            break;
          }
          i += segmentLength;
        }
        if (!dimensions || dimensions.width < 1 || dimensions.height < 1 || dimensions.width * dimensions.height > 8_000_000) {
          return json({ error: 'Ukuran piksel foto tidak didukung.' }, 400);
        }

        let normalized: Uint8Array;
        try {
          // Decode and encode on the server. The saved JPEG contains only decoded pixels,
          // so appended payloads and image metadata are discarded.
          // @ts-ignore -- Deno resolves the npm: specifier; root tsc does not.
          const { Image } = await import('npm:imagescript@1.3.0');
          const image = await Image.decode(bytes);
          const scale = Math.min(1, 400 / Math.max(image.width, image.height));
          image.resize(Math.max(1, Math.round(image.width * scale)), Math.max(1, Math.round(image.height * scale)));
          normalized = await image.encodeJPEG(82);
        } catch {
          return json({ error: 'Berkas bukan foto yang valid.' }, 400);
        }

        const userId = String(caller.spUser.id);
        const path = `${userId}/avatar-${crypto.randomUUID()}.jpg`;
        const { error: uploadErr } = await db.storage.from('agent-profiles').upload(path, normalized, {
          contentType: 'image/jpeg', upsert: false,
        });
        if (uploadErr) {
          console.error('[users] avatar upload failed:', uploadErr.message);
          return json({ error: 'Foto profil gagal disimpan. Coba lagi.' }, 500);
        }

        const { data: publicData } = db.storage.from('agent-profiles').getPublicUrl(path);
        const profilePhotoUrl = `${publicData.publicUrl}?t=${Date.now()}`;
        const { data: updatedProfile, error: profileErr } = await db.from('sp_users').update({
          profile_photo_url: profilePhotoUrl,
          updated_at: new Date().toISOString(),
        }).eq('id', userId).select('id').maybeSingle();
        if (profileErr || !updatedProfile) {
          await db.storage.from('agent-profiles').remove([path]).catch(() => {});
          if (!profileErr) return json({ error: 'Profil tidak ditemukan.' }, 404);
          const _err = safeError(profileErr);
          return json(_err.body, _err.status);
        }

        // Remove only the caller's prior object in this bucket; legacy or external URLs are untouched.
        const previousUrl = String(caller.spUser.profile_photo_url ?? '');
        try {
          const previous = new URL(previousUrl);
          const storageBase = new URL(String((globalThis as any).Deno?.env.get('SUPABASE_URL') ?? ''));
          const prefix = '/storage/v1/object/public/agent-profiles/';
          if (previous.origin === storageBase.origin && previous.pathname.startsWith(prefix)) {
            const previousPath = decodeURIComponent(previous.pathname.slice(prefix.length));
            if (previousPath.startsWith(`${userId}/`) && !previousPath.split('/').some((part) => part === '..')) {
              await db.storage.from('agent-profiles').remove([previousPath]).catch(() => {});
            }
          }
        } catch { /* malformed or legacy URL: leave it alone */ }

        return json({ data: { profile_photo_url: profilePhotoUrl } });
      }

    case 'get_my_profile': {
        if (!caller.spUser) return json({ error: 'No SurePath profile linked to this account' }, 404);
        // Tier kepercayaan ikut dikembalikan supaya klien tidak perlu menyalin
        // aturan gerbang (termasuk masa tenggang akun lama) untuk memutuskan
        // fitur mana yang dikunci. Satu sumber kebenaran: _shared/trust.ts.
        const verdict = deriveTier({
          email: caller.email,
          emailConfirmedAt: caller.emailConfirmedAt,
          spUser: caller.spUser,
        });
        // v2.9.16: hash/salt PIN adalah rahasia server — jangan pernah ikut
        // dalam profil yang dikirim ke browser. Klien hanya butuh statusnya.
        const safeProfile: Record<string, any> = { ...caller.spUser };
        delete safeProfile.pin_hash;
        delete safeProfile.pin_salt;
        safeProfile.pin_configured = Boolean(caller.spUser.pin_hash && caller.spUser.pin_salt);
        return json({
          data: {
            ...safeProfile,
            trust_tier: verdict.tier,
            trust_grandfathered: verdict.grandfathered,
            trust_reasons: verdict.alasan,
          },
        });
      }

    case 'accept_agreement': {
        if (!caller.spUser) return json({ error: 'No profile' }, 403);
        const fullName = String(params.full_name ?? '').trim();
        const ktpNumber = String(params.ktp_number ?? '').trim();
        if (fullName.length < 3) return json({ error: 'Name too short' }, 400);
        if (!/^[0-9]{16}$/.test(ktpNumber)) return json({ error: 'KTP must be 16 digits' }, 400);

        // FIX 2026-11-05: doc_version used to be hardcoded here. It now
        // tracks whatever version is published via the CMS T&C editor
        // (admin_publish_tnc_document, actions/b2bSettings.ts) — publishing a
        // new version means a mitra who already signed the old one is
        // correctly treated as not-yet-accepted for the new text.
        const docVersion = await getActiveTncVersion(db);

        const { data: existing } = await db
          .from('sp_agent_agreements')
          .select('id')
          .in('agent_id', caller.ownerIds)
          .eq('doc_version', docVersion)
          .maybeSingle();
        if (existing) return json({ error: 'ALREADY_ACCEPTED' }, 409);

        const { data: agreement, error: agErr } = await db
          .from('sp_agent_agreements')
          .insert({
            agent_id: caller.ownerId,
            doc_version: docVersion,
            full_name: fullName,
            ktp_number: ktpNumber,
            user_agent: String(params.user_agent ?? '').slice(0, 255) || null,
          })
          .select()
          .single();
        if (agErr) {
          console.error('accept_agreement error:', agErr);
          { const _err = safeError(agErr); return json(_err.body, _err.status); }
        }
        // Sinkronkan tc_accepted agar agen yang sudah menyetujui perjanjian
        // tidak diminta lagi menyetujui modal T&C.
        // v2.44.0: verifikasi awal cukup data. NIK yang diisi di perjanjian
        // disalin ke profil (hanya jika profil belum punya), supaya daftar
        // langkah mitra dan operator melihat NIK tanpa meminta foto dulu.
        const profilePatch: Record<string, unknown> = {};
        if (caller.spUser.tc_accepted !== true) {
          profilePatch.tc_accepted = true;
          profilePatch.tc_accepted_at = new Date().toISOString();
        }
        if (!/^[0-9]{16}$/.test(String(caller.spUser.ktp ?? ''))) {
          profilePatch.ktp = ktpNumber;
        }
        if (Object.keys(profilePatch).length > 0) {
          await db.from('sp_users').update(profilePatch).eq('id', caller.spUser.id);
        }
        return json({ data: agreement });
      }

    case 'get_my_agreement': {
        // 2026-11-23 — dua bug yang dilaporkan owner:
        //   1. Admin yang membuka app mitra (mode pantau) diminta menandatangani
        //      Perjanjian Kemitraan, padahal kontrak itu hanya untuk mitra.
        //   2. Kegagalan query disamakan dengan "belum menandatangani", sehingga
        //      mitra yang sudah setuju ditanya lagi setiap kali pengecekan gagal.
        // Karena itu jawabannya kini eksplisit: `required` (apakah perjanjian
        // berlaku untuk peran ini), `data` (rekaman versi aktif), dan error
        // sungguhan bila query gagal — bukan data:null palsu.
        if (!caller.spUser) return json({ data: null, required: false, active_version: null });
        const role = String(caller.spUser.role ?? '').toUpperCase();
        if (role !== 'AGENT') return json({ data: null, required: false, active_version: null });

        const docVersion = await getActiveTncVersion(db);
        const { data: ag, error: agErr } = await db
          .from('sp_agent_agreements')
          .select('*')
          .in('agent_id', caller.ownerIds)
          .eq('doc_version', docVersion)
          .maybeSingle();
        if (agErr) { const _err = safeError(agErr); return json(_err.body, _err.status); }
        return json({ data: ag ?? null, required: true, active_version: docVersion });
      }

    case 'ensure_profile': {
        // ROLE STICKINESS INVARIANT (v1.52.0):
        // Once a user has a profile row, their role is IMMUTABLE through this
        // endpoint. If the client sends a role param that disagrees with the
        // stored role, we ignore the param and return the stored profile.
        // The only path to change a role is admin_update_user (audited).
        //
        // FIX v1.49.2: Handle Google OAuth login for existing users.
        // When a user registers with email/password, sp_users.id = auth.users.id.
        // When they later login with Google, Supabase creates a NEW auth.users.id
        // (different UUID). The .or(id, email) lookup in index.ts should find
        // the existing row by email, but if it doesn't (case sensitivity, timing),
        // we need to explicitly look up by email and UPDATE the id to match
        // the new auth ID, rather than INSERTING a duplicate row.
        const reqRoleRaw = String(params.role ?? '').toUpperCase();

        if (caller.spUser) {
          if (reqRoleRaw && reqRoleRaw !== String(caller.spUser.role ?? '').toUpperCase()) {
            console.warn(
              `[ensure_profile] role-change attempt ignored — user=${caller.authId} ` +
              `stored=${caller.spUser.role} requested=${reqRoleRaw} email=${caller.email}`
            );
          }
          return json({ data: stripUserSecrets(caller.spUser), existed: true });
        }

        // Pertahanan berlapis — HANYA untuk profil baru.
        //
        // Sengaja diletakkan SESUDAH cabang "profil sudah ada" di atas.
        // ensure_profile dipanggil di SETIAP login, jadi menolak lebih awal
        // akan mengunci enam akun berdomain mencurigakan yang sudah terlanjur
        // ada di produksi — pengguna lama tidak boleh terdampak, prinsip yang
        // sama dengan grandfathering di _shared/trust.ts.
        //
        // Validasi di klien bisa dilewati dengan memanggil API langsung, jadi
        // pendaftaran baru tetap diperiksa di sini.
        if (isUntrustedEmail(caller.email)) {
          return json({
            error: 'Gunakan alamat email sungguhan — domain tersebut tidak bisa menerima email.',
            code: 'UNTRUSTED_EMAIL_DOMAIN',
          }, 403);
        }

        // Legacy profile whose id is an old auth id (email/password account
        // now signing in with Google). v2.18.6 (audit, CRITICAL): this used
        // .ilike(), where `_` and `%` are wildcards, so signing up as
        // `john_doe@x.com` matched `john.doe@x.com` and re-keyed THAT profile
        // (role included) to the newcomer. Now: exact address only, and only
        // when the auth provider has confirmed the caller owns it.
        const identityEmail = normaliseIdentityEmail(caller.email);
        let existingByEmail: Record<string, any> | null = null;
        if (identityEmail && canUseEmailIdentity(caller.emailConfirmedAt)) {
          const { data: byEmail } = await db.from('sp_users')
            .select('*')
            .eq('email', identityEmail)
            .maybeSingle();
          existingByEmail = byEmail ?? null;
        } else if (identityEmail) {
          // Unconfirmed address that already belongs to a profile: do not
          // create a duplicate and do not merge — ask for confirmation.
          const { data: taken } = await db.from('sp_users')
            .select('id').eq('email', identityEmail).maybeSingle();
          if (taken) {
            return json({
              error: 'Konfirmasi email Anda terlebih dahulu sebelum masuk.',
              code: 'EMAIL_NOT_CONFIRMED',
            }, 409);
          }
        }

        if (existingByEmail) {
          if (reqRoleRaw && reqRoleRaw !== String(existingByEmail.role ?? '').toUpperCase()) {
            console.warn(
              `[ensure_profile] role-change attempt ignored (by-email) — user=${caller.authId} ` +
              `stored=${existingByEmail.role} requested=${reqRoleRaw} email=${caller.email}`
            );
          }
          // User already exists (registered with email/password, now logging
          // in with Google). Update their auth ID to the new Google auth ID
          // so future lookups work correctly. Preserve all existing data,
          // ESPECIALLY the role — never touch it here.
          const { data: updated, error: updErr } = await db.from('sp_users')
            .update({
              id: caller.authId,
              updated_at: new Date().toISOString(),
            })
            .eq('id', existingByEmail.id)
            .select()
            .maybeSingle();

          if (updErr) {
            // If update fails (e.g. FK constraint), return the existing profile
            // with the old ID — the app will still work for this session
            console.warn('ensure_profile: failed to update auth ID:', updErr.message);
            return json({ data: stripUserSecrets(existingByEmail), existed: true });
          }
          if (updated) return json({ data: stripUserSecrets(updated), existed: true });
          return json({ data: stripUserSecrets(existingByEmail), existed: true });
        }

        // No existing user — create new profile.
        //
        // The account type must be stated, never assumed. This used to fall
        // back to 'CUSTOMER' when neither the caller nor the signup metadata
        // named a role, so any client that called ensure_profile without one
        // silently minted a customer — which is exactly how brand-new Google/
        // OTP signups skipped the account-type picker and landed in the
        // customer app. Refusing here keeps that from being reintroduced by a
        // future caller; the client is expected to answer with a role
        // (RoleSelectionScreen) and call again.
        const meta = (caller.userMetadata ?? {}) as Record<string, unknown>;
        const metaRoleRaw = String(meta.role ?? '').toUpperCase();
        const reqRole = reqRoleRaw || metaRoleRaw;
        if (!reqRole) {
          return json({
            error: 'ROLE_REQUIRED: account type must be chosen before a profile can be created',
            code: 'ROLE_REQUIRED',
          }, 409);
        }
        const role = reqRole === 'AGENT' ? 'AGENT' : 'CUSTOMER';
        // v2.8.9 — kode diverifikasi unik sebelum dipakai (lihat
        // _shared/referral.ts): benturan kode lama membuat lookup upline
        // gagal senyap dan referral tidak masuk downline.
        const agentCode = await generateUniqueUserCode(db, role as 'AGENT' | 'CUSTOMER');
        const insertRow: Record<string, unknown> = {
          id: caller.authId,
          email: caller.email,
          name: String(params.name ?? meta.name ?? caller.email.split('@')[0]),
          phone: String(params.phone ?? meta.phone ?? ''),
          ktp: params.ktp ?? meta.ktp ?? null,
          address: params.address ?? meta.address ?? null,
          role,
          trust_score: role === 'AGENT' ? 80 : 85,
          verified: role !== 'AGENT',
          agent_code: agentCode,
        };
        if (role === 'AGENT') {
          insertRow.commission_rate = 0.1;
          insertRow.monthly_target = 50000000;
        }
        // Referral linkage — code travels in signup metadata (survives the
        // email-confirmation flow, even on another device) or explicit param.
        // Matches the upline's referral_code OR agent_code.
        // SECURITY: refCode is sanitized (alphanumeric + dash only, max 32 chars)
        // so it's safe to interpolate into the PostgREST .or() string filter.
        // The array form .or([{...}, {...}]) is NOT supported by the Supabase
        // JS client — it only accepts a string. Using the array form causes a
        // silent crash that breaks registration.
        //
        // v2.8.9 — lookup kini mengambil SEMUA kandidat (bukan maybeSingle()
        // yang gagal senyap saat kode dicocokkan lebih dari satu baris) dan
        // pemenang dipilih deterministik di _shared/referral.ts; pencocokan
        // juga case-insensitive.
        const refCode = sanitizeReferralCode(params.referral_code ?? meta.referral_code);
        if (refCode) {
          const { data: uplineCandidates, error: uplineErr } = await db
            .from('sp_users')
            .select('id, agent_code, referral_code')
            .or(`agent_code.ilike.${refCode},referral_code.ilike.${refCode}`)
            .neq('id', caller.authId)
            .order('created_at', { ascending: true })
            .limit(5);
          if (!uplineErr) {
            const upline = pickUplineMatch(uplineCandidates, refCode);
            if (upline) insertRow.upline_id = upline.id;
          }
        }
        const { data, error } = await db.from('sp_users').insert(insertRow).select().single();
        if (error) { const _err = safeError(error); return json(_err.body, _err.status); }

        // ── Polis yang sudah dijual sebelum nasabahnya punya akun ──────────
        //
        // Agen menjual, nasabah mendaftar belakangan. Tanpa langkah ini
        // ordernya tetap tidak bertuan dan /custapp-nya kosong meski polisnya
        // ada. Emailnya dari sesi yang sudah diverifikasi, bukan dari params,
        // dan hanya order yang belum bertuan yang disentuh — aturan lengkapnya
        // di clientLink.ts.
        let linkedOrders = 0;
        // v2.18.6: adopt orphan orders only for a confirmed address.
        if (role === 'CUSTOMER' && canUseEmailIdentity(caller.emailConfirmedAt)) {
          linkedOrders = await linkOrdersToNewCustomer(db, String((data as any).id), caller.email);
          if (linkedOrders > 0) {
            console.log(`[ensure_profile] ${linkedOrders} order ditautkan ke nasabah baru ${(data as any).id}`);
          }
        }

        // Auto-notify admins of new registration (non-blocking, best-effort)
        const roleLabel = role === 'AGENT' ? 'Agen' : 'Customer';
        db.from('sp_admin_notifications').insert({
          type: `NEW_${role}`,
          title: `${roleLabel} Baru Mendaftar`,
          body: `${String(insertRow.name)} (${caller.email}) baru saja mendaftar sebagai ${roleLabel.toLowerCase()}.`,
          read: false,
          metadata: { user_id: (data as any).id, role, email: caller.email },
        }).then(() => {}, () => {});
        // Telegram push to admin team
        const tgTime = new Date().toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' });
        sendTelegram(
          `Akun ${roleLabel} Baru - SurePath\n\n` +
          `Nama: ${escapeTelegramHtml(insertRow.name)}\n` +
          `Email: ${escapeTelegramHtml(caller.email)}\n` +
          `HP: ${escapeTelegramHtml(insertRow.phone ?? '') || '-'}\n` +
          `Waktu: ${tgTime} WIB\n\n` +
          `Buka Admin Panel: https://myinsurepath.com/admin`
        );
        return json({ data: stripUserSecrets(data), existed: false, linked_orders: linkedOrders });
      }

    case 'apply_referral': {
        if (!caller.spUser) return json({ error: 'No profile' }, 403);
        // SECURITY: sanitize the code — PostgREST .or() string interpolation
        // is otherwise vulnerable to filter injection.
        // v2.8.9 — kandidat diambil semua (bukan maybeSingle yang gagal senyap
        // saat kode duplikat) dan pemenangnya deterministik; pencocokan
        // case-insensitive (ilike) diikuti pickUplineMatch di sisi JS.
        const code = sanitizeReferralCode(params.code);
        if (!code) return json({ error: 'Missing code' }, 400);
        if (caller.spUser.upline_id) return json({ data: { upline_id: caller.spUser.upline_id, already_set: true } });
        const { data: uplineCandidates, error: lookupErr } = await db
          .from('sp_users')
          .select('id, agent_code, referral_code')
          .or(`agent_code.ilike.${code},referral_code.ilike.${code}`)
          .neq('id', caller.spUser.id)
          .order('created_at', { ascending: true })
          .limit(5);
        if (lookupErr) { const _err = safeError(lookupErr); return json(_err.body, _err.status); }
        const upline = pickUplineMatch(uplineCandidates, code);
        if (!upline) return json({ error: 'Invalid referral code' }, 404);
        const { error } = await db
          .from('sp_users')
          .update({ upline_id: upline.id, updated_at: new Date().toISOString() })
          .eq('id', caller.spUser.id);
        if (error) { const _err = safeError(error); return json(_err.body, _err.status); }
        return json({ data: { upline_id: upline.id } });
      }

    case 'list_my_clients': {
        if (!caller.spUser) return json({ error: 'No profile' }, 403);
        const agentId = caller.isAdmin && params.agent_id ? params.agent_id : caller.spUser.id;
        const limit = Math.min(Math.max(1, Math.floor(Number(params.limit) || 200)), 500);
        const { data, error } = await db
          .from('sp_clients')
          .select('*')
          .eq('agent_id', agentId)
          .order('created_at', { ascending: false })
          .limit(limit);
        if (error) { const _err = safeError(error); return json(_err.body, _err.status); }
        return json({ data });
      }

    case 'update_fcm_token': {
        if (!caller.spUser) return json({ error: 'No profile' }, 403);
        const token = String(params.token ?? '').trim().slice(0, 512);
        if (!token) return json({ error: 'Missing token' }, 400);
        const { error: updErr } = await db
          .from('sp_users')
          .update({ fcm_token: token, updated_at: new Date().toISOString() })
          .eq('id', caller.spUser.id);
        if (updErr) { const _err = safeError(updErr); return json(_err.body, _err.status); }
        return json({ data: { ok: true } });
      }

    case 'update_my_profile': {
        if (!caller.spUser) return json({ error: 'No profile' }, 403);
        const SAFE_BASE = ['name', 'phone', 'address', 'ktp_document_url'];
        const SAFE_B2B  = ['company_name', 'company_reg_no', 'company_industry'];
        const MAX_LEN: Record<string, number> = {
          name: 120,
          phone: 32,
          address: 500,
          ktp_document_url: 500,
          company_name: 160,
          company_reg_no: 80,
          company_industry: 120,
        };
        const allowed = caller.spUser.role === 'B2B_CLIENT'
          ? [...SAFE_BASE, ...SAFE_B2B]
          : SAFE_BASE;
        const updates: Record<string, unknown> = { updated_at: new Date().toISOString() };
        for (const k of allowed) {
          if (!(k in params)) continue;
          const raw = params[k];
          if (raw === null || raw === '') {
            updates[k] = null;
            continue;
          }
          if (typeof raw !== 'string') {
            return json({ error: `Field ${k} tidak valid` }, 400);
          }
          const trimmed = raw.trim().slice(0, MAX_LEN[k] ?? 200);
          if (k === 'ktp_document_url') {
            try {
              const parsed = new URL(trimmed);
              if (parsed.protocol !== 'https:') {
                return json({ error: `URL ${k} harus menggunakan HTTPS` }, 400);
              }
            } catch {
              return json({ error: `URL ${k} tidak valid` }, 400);
            }
          }
          updates[k] = trimmed;
        }
        const { data, error } = await db.from('sp_users').update(updates).eq('id', caller.spUser.id).select().maybeSingle();
        if (error) { const _err = safeError(error); return json(_err.body, _err.status); }
        return json({ data: stripUserSecrets(data) });
      }

    case 'get_user_profile': {
        if (!caller.spUser) return json({ error: 'No profile' }, 403);
        const targetId = params.user_id ? String(params.user_id) : caller.spUser.id;
        if (targetId !== caller.spUser.id && !caller.isAdmin) return json({ error: 'Forbidden' }, 403);
        // Field perusahaan + alamat ikut dikembalikan supaya form profil B2B
        // dapat menampilkan data yang tersimpan; kolom sensitif (PIN, token)
        // tetap diabaikan.
        const { data, error } = await db.from('sp_users').select('id, email, name, phone, address, role, agent_code, tier, verified, commission_rate, company_name, company_reg_no, company_industry, profile_photo_url, created_at').eq('id', targetId).maybeSingle();
        if (error) { const _err = safeError(error); return json(_err.body, _err.status); }
        return json({ data });
      }

    case 'record_tc_acceptance': {
        if (!caller.spUser) return json({ error: 'No profile' }, 403);
        const refNumber = `TC-${new Date().getFullYear()}-${String(Math.floor(Math.random() * 1000000)).padStart(6, '0')}`;
        const tncVersion = params.tnc_version ? String(params.tnc_version) : await getActiveTncVersion(db);
        const { error: tcErr } = await db.from('sp_tnc_records').insert({
          user_id: caller.spUser.id,
          reference_number: refNumber,
          tnc_version: tncVersion,
          accepted_at: new Date().toISOString(),
        });
        if (tcErr) { const _err = safeError(tcErr); return json(_err.body, _err.status); }
        // Update sp_users tc_accepted fields
        await db.from('sp_users').update({
          tc_accepted: true,
          tc_accepted_at: new Date().toISOString(),
          tnc_ref_number: refNumber,
        }).eq('id', caller.spUser.id);
        return json({ data: { reference_number: refNumber } });
      }

    default:
      return null; // Not handled by this module
  }
}

// admin.ts — 13 actions
// Auto-generated from data-gateway/index.ts split
import type { GatewayContext, ActionResult } from './types.ts';

// json() helper — returns ActionResult (main index.ts converts to Response)
import { safeError } from '../../_shared/errorMap.ts';
import { stripUserSecrets, checkUserUpdateAuthority } from '../../_shared/identity.ts';
import { COMMISSION_CREATED_ACTION } from './wallet.ts';
import { redactBackupRows } from '../../_shared/fieldFilter.ts';
import { r2ConfigFromEnv } from '../../_shared/r2.ts';
import { purgeUserFiles } from './accountFilePurge.ts';
import { createInvitedAuthUser, sendAccountInvite } from './signupEmail.ts';
const json = (body: unknown, status = 200): ActionResult => ({ status, body });

export async function handleAdminAction(action: string, ctx: GatewayContext): Promise<ActionResult | null> {
  const { db, params, caller, sendTelegram, logActivity, checkRateLimit, RESEND_KEY } = ctx;

  switch (action) {
    // ── Jejak aktivitas (v2.5.14) ─────────────────────────────────────────
    // Dibaca CMS. Admin-only: isi tabel ini adalah siapa-melakukan-apa untuk
    // SELURUH pengguna, jadi aksesnya sama ketatnya dengan daftar pengguna.
    case 'admin_activity_log': {
        if (!caller.isAdmin) return json({ error: 'Forbidden: admin only' }, 403);
        const rawLimit = Number(params.limit ?? 200);
        const safeLimit = Number.isFinite(rawLimit) ? Math.max(1, Math.min(Math.trunc(rawLimit), 1000)) : 200;
        let q = db
          .from('sp_activity_log')
          .select('id, created_at, actor_id, actor_email, actor_role, action, target_id, status, http_status, duration_ms, param_keys, detail, ip, user_agent')
          .order('created_at', { ascending: false })
          .limit(safeLimit);
        if (params.actor_id) q = q.eq('actor_id', String(params.actor_id).slice(0, 64));
        if (params.actor_email) {
          const escapedEmail = String(params.actor_email).trim().slice(0, 120).replace(/[\\%_]/g, '\\$&');
          if (escapedEmail) q = q.ilike('actor_email', `%${escapedEmail}%`);
        }
        if (params.action_name) q = q.eq('action', String(params.action_name).slice(0, 80));
        if (params.status) q = q.eq('status', String(params.status).slice(0, 32));
        if (params.role) q = q.eq('actor_role', String(params.role).slice(0, 40));
        if (params.since) q = q.gte('created_at', String(params.since).slice(0, 40));
        const { data, error } = await q;
        if (error) { const _err = safeError(error); return json(_err.body, _err.status); }
        return json({ data });
      }

    // Ringkasan per pengguna: menjawab "siapa paling aktif dan sedang apa"
    // tanpa menarik ribuan baris ke browser.
    case 'admin_activity_summary': {
        if (!caller.isAdmin) return json({ error: 'Forbidden: admin only' }, 403);
        const sinceIso = String(
          params.since ?? new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString(),
        );
        const { data, error } = await db
          .from('sp_activity_log')
          .select('actor_id, actor_email, actor_role, action, status, created_at')
          .gte('created_at', sinceIso)
          .order('created_at', { ascending: false })
          .limit(5000);
        if (error) { const _err = safeError(error); return json(_err.body, _err.status); }

        const byUser = new Map<string, {
          actor_id: string | null; actor_email: string | null; actor_role: string | null;
          total: number; denied: number; last_seen: string; top_action: string;
          actions: Record<string, number>;
        }>();
        for (const r of (data ?? []) as Record<string, string>[]) {
          const key = r.actor_email || r.actor_id || 'anonim';
          let e = byUser.get(key);
          if (!e) {
            e = { actor_id: r.actor_id ?? null, actor_email: r.actor_email ?? null,
                  actor_role: r.actor_role ?? null, total: 0, denied: 0,
                  last_seen: r.created_at, top_action: r.action, actions: {} };
            byUser.set(key, e);
          }
          e.total += 1;
          if (r.status === 'DENIED') e.denied += 1;
          e.actions[r.action] = (e.actions[r.action] ?? 0) + 1;
          if (r.created_at > e.last_seen) e.last_seen = r.created_at;
        }
        const rows = [...byUser.values()].map(e => ({
          ...e,
          top_action: Object.entries(e.actions).sort((a, b) => b[1] - a[1])[0]?.[0] ?? '',
        })).sort((a, b) => b.total - a.total);
        return json({ data: rows, since: sinceIso });
      }

    case 'admin_list_users': {
        if (!caller.isAdmin) return json({ error: 'Forbidden: admin only' }, 403);
        const rawUserLimit = Number(params.limit ?? 200);
        const safeUserLimit = Number.isFinite(rawUserLimit) ? Math.max(1, Math.min(Math.trunc(rawUserLimit), 1000)) : 200;
        let q = db
          .from('sp_users')
          .select('id, email, name, phone, role, agent_code, tier, verified, commission_rate, allowed_apps, tc_accepted, tc_accepted_at, tnc_ref_number, created_at, profile_photo_url, ktp_document_url, is_suspended, upline_id, referral_code, address, ktp, trust_score, monthly_target')
          .order('created_at', { ascending: false })
          .limit(safeUserLimit);
        if (params.role) q = q.eq('role', params.role);
        const { data, error } = await q;
        if (error) { const _err = safeError(error); return json(_err.body, _err.status); }

        // Join each agent's latest signed agreement into the admin agent list.
        const agentIds = (data ?? []).filter((u: any) => u.role === 'AGENT').map((u: any) => u.id);
        const agreementByAgent: Record<string, any> = {};
        if (agentIds.length) {
          const { data: agreements } = await db.from('sp_agent_agreements')
            .select('agent_id, agreement_no, accepted_at, doc_version')
            .in('agent_id', agentIds)
            .order('accepted_at', { ascending: false });
          for (const agreement of agreements ?? []) {
            if (!agreementByAgent[agreement.agent_id]) agreementByAgent[agreement.agent_id] = agreement;
          }
        }
        const enriched = (data ?? []).map((u: any) => ({
          ...u,
          agreement_no: agreementByAgent[u.id]?.agreement_no ?? null,
          agreement_accepted_at: agreementByAgent[u.id]?.accepted_at ?? null,
          agreement_doc_version: agreementByAgent[u.id]?.doc_version ?? null,
        }));
        return json({ data: enriched });
      }

    case 'admin_get_user': {
        if (!caller.isAdmin) return json({ error: 'Forbidden: admin only' }, 403);
        if (!params.user_id) return json({ error: 'user_id required' }, 400);
        const { data, error } = await db.from('sp_users').select('*').eq('id', String(params.user_id)).maybeSingle();
        if (error) { const _err = safeError(error); return json(_err.body, _err.status); }
        return json({ data: stripUserSecrets(data) });
      }

    case 'admin_register_agent': {
        if (!caller.isAdmin) return json({ error: 'Forbidden: admin only' }, 403);
        if (checkRateLimit && !(await checkRateLimit(`admin-reg-agent:${caller.authId}`, 30))) {
          return json({ error: 'Terlalu banyak pendaftaran agen. Coba lagi nanti.' }, 429);
        }
        const regName = String(params.name ?? '').trim().slice(0, 120);
        const regEmail = String(params.email ?? '').trim().toLowerCase().slice(0, 180);
        const regPhone = String(params.phone ?? '').trim().slice(0, 32);
        if (!regName || !regEmail || !regPhone) return json({ error: 'name, email, phone required' }, 400);
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(regEmail)) {
          return json({ error: 'Format email tidak valid' }, 400);
        }
        const agentCode = 'SP-AGT-' + String(Math.floor(1000 + Math.random() * 9000));
        const { data, error } = await db.from('sp_users').insert({
          name: regName, email: regEmail, phone: regPhone,
          ktp: params.ktp ? String(params.ktp).trim().slice(0, 32) : null,
          address: params.address ? String(params.address).trim().slice(0, 500) : null,
          role: 'AGENT', agent_code: agentCode, commission_rate: 0.1,
          monthly_target: 50000000, trust_score: 80, verified: false,
        }).select().single();
        if (error) { const _err = safeError(error); return json(_err.body, _err.status); }
        logActivity(null, null, 'admin_register_agent', { target_id: data?.id, email: regEmail, agent_code: agentCode });
        return json({ data });
      }

    case 'admin_invite_user': {
        if (caller.role !== 'MASTER_ADMIN') return json({ error: 'Forbidden: MASTER_ADMIN only' }, 403);
        if (checkRateLimit && !(await checkRateLimit(`admin-invite:${caller.authId}`, 20))) {
          return json({ error: 'Terlalu banyak undangan pengguna. Coba lagi nanti.' }, 429);
        }
        const invEmail = String(params.email ?? '').trim().toLowerCase().slice(0, 180);
        if (!invEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(invEmail)) {
          return json({ error: 'Format email tidak valid' }, 400);
        }
        const ALLOWED_INVITE_ROLES = new Set([
          'CUSTOMER', 'AGENT', 'B2B_CLIENT',
          'INSURANCE_ADMIN', 'FINANCE', 'FINANCE_MANAGER', 'FINANCE_DIRECTOR',
          'OPERATOR', 'ADMIN', 'MASTER_ADMIN',
        ]);
        const invRole = String(params.role ?? 'ADMIN').trim().toUpperCase();
        if (!ALLOWED_INVITE_ROLES.has(invRole)) {
          return json({ error: `Peran tidak valid: ${invRole}` }, 400);
        }
        const invName = params.name ? String(params.name).trim().slice(0, 120) : invEmail.split('@')[0];
        // v2.18.6 — bukan inviteUserByEmail: surat undangan Supabase memakai
        // SMTP bawaan (tanpa SMTP kustom) dan tidak sampai. Akun dibuat
        // terkonfirmasi, lalu tautan buat-kata-sandi dikirim lewat Resend.
        const created = await createInvitedAuthUser(db, invEmail, { name: invName, role: invRole });
        if (created.error || !created.id) {
          const _err = safeError(created.error ?? new Error('Gagal membuat akun'));
          return json(_err.body, _err.status);
        }
        await db.from('sp_users').upsert({
          id: created.id,
          email: invEmail,
          name: invName,
          role: invRole,
        }, { onConflict: 'id' });
        const inviteEmail = await sendAccountInvite(ctx, {
          email: invEmail, name: invName, role: invRole,
          idempotencyKey: `account-invite:${created.id}`,
        });
        logActivity(null, null, 'admin_invite_user', { target_id: created.id, email: invEmail, role: invRole, invite_email: inviteEmail });
        return json({ data: { id: created.id, email: invEmail, invite_email: inviteEmail } });
      }

    case 'admin_update_user': {
        if (!caller.isCoreAdmin) return json({ error: 'Forbidden: core admin only' }, 403);
        if (!params.user_id) return json({ error: 'Missing user_id' }, 400);

        // ── Role escalation matrix ───────────────────────────────────────
        // Only MASTER_ADMIN can set MASTER_ADMIN or ADMIN roles.
        // ADMIN can set the other roles (FINANCE*, INSURANCE_ADMIN, AGENT, etc.)
        // No admin can change their own role (anti-self-escalation).
        // FINANCE_MANAGER / FINANCE / FINANCE_DIRECTOR / INSURANCE_ADMIN
        // cannot change role at all — they can only set tier/commission_rate.
        const VALID_ROLES = new Set([
          'CUSTOMER', 'AGENT', 'B2B_CLIENT',
          'INSURANCE_ADMIN', 'FINANCE', 'FINANCE_MANAGER', 'FINANCE_DIRECTOR',
          'OPERATOR', 'ADMIN', 'MASTER_ADMIN',
        ]);

        if ('role' in params && !VALID_ROLES.has(String(params.role))) {
          return json({ error: `Invalid role: ${String(params.role)}` }, 400);
        }
        // v2.18.6 (audit): the checks used to look only at the NEW role, so an
        // ADMIN could demote the MASTER_ADMIN (or another ADMIN) to CUSTOMER,
        // and the self-check compared only the auth id (legacy rows have a
        // different sp_users id). Rules now in _shared/identity.ts.
        {
          const { data: target, error: targetErr } = await db.from('sp_users')
            .select('id, role').eq('id', String(params.user_id)).maybeSingle();
          if (targetErr) { const _err = safeError(targetErr); return json(_err.body, _err.status); }
          if (!target) return json({ error: 'User not found' }, 404);
          const verdict = checkUserUpdateAuthority({
            callerRole: caller.role,
            callerIds: [caller.authId, ...(caller.ownerIds ?? [])],
            targetId: String(params.user_id),
            targetRole: target.role,
            newRole: 'role' in params ? String(params.role) : undefined,
          });
          if (!verdict.ok) return json({ error: verdict.error }, verdict.status);
        }

        // Tier changes go through the dedicated 'admin_assign_agent_tier' action
        // (actions/tiers.ts) so they run through the approval-request workflow —
        // block them here to prevent bypassing that gate.
        if ('tier' in params || 'tier_assigned_by' in params || 'tier_assigned_at' in params) {
          return json({ error: 'Use admin_assign_agent_tier to change an agent tier' }, 400);
        }

        // FIX v1.44.0 (pentest M2): removed 'verified' and 'commission_rate' from ALLOWED.
        // Operators could previously set verified:true (bypass admin_verify_agent audit)
        // and commission_rate:1.0 (100% commission) via this action.
        // Now: verified changes must go through admin_verify_agent (audited).
        // commission_rate changes must go through a new admin_set_commission_rate
        // action (restricted to MASTER_ADMIN/ADMIN/FINANCE_MANAGER).
        // tier* fields are already blocked above (line 108-110) — use admin_assign_agent_tier.
        const ALLOWED = ['role', 'name', 'phone', 'allowed_apps', 'address', 'ktp', 'profile_photo_url', 'ktp_document_url'];
        const updates: Record<string, unknown> = { updated_at: new Date().toISOString() };
        for (const k of ALLOWED) {
          if (k in params) updates[k] = params[k];
        }
        if (Object.keys(updates).length === 1) return json({ error: 'No valid fields to update' }, 400);
        const { data, error } = await db.from('sp_users').update(updates).eq('id', params.user_id).select().maybeSingle();
        if (error) { const _err = safeError(error); return json(_err.body, _err.status); }
        return json({ data: stripUserSecrets(data) });
      }

    // v2.41.0 (audit admin, Fase 1): aktif/nonaktifkan akun. Dulu tombol
    // "Nonaktifkan" mengirim is_suspended lewat admin_update_user, yang menolak
    // kolom itu, tetapi UI tetap menampilkan sukses. Kini aksi tersendiri:
    // aturan wewenang sama dengan ubah role, menulis sp_users.is_suspended,
    // memblokir akun auth, dan gerbang di index.ts menolak sesi yang masih
    // terbuka.
    case 'admin_set_user_suspended': {
        if (!caller.isCoreAdmin) return json({ error: 'Forbidden: core admin only' }, 403);
        const userId = String(params.user_id ?? '');
        if (!userId) return json({ error: 'Missing user_id' }, 400);
        if (typeof params.suspended !== 'boolean') return json({ error: 'suspended must be true or false' }, 400);
        const suspended = params.suspended;
        if (checkRateLimit && !(await checkRateLimit(`admin-suspend:${caller.authId}`, 30))) {
          return json({ error: 'Terlalu banyak perubahan status akun dalam satu jam. Coba lagi nanti.' }, 429);
        }
        const { data: target, error: targetErr } = await db.from('sp_users')
          .select('id, email, role, is_suspended').eq('id', userId).maybeSingle();
        if (targetErr) { const _err = safeError(targetErr); return json(_err.body, _err.status); }
        if (!target) return json({ error: 'User not found' }, 404);
        const verdict = checkUserUpdateAuthority({
          callerRole: caller.role,
          callerIds: [caller.authId, ...(caller.ownerIds ?? [])],
          targetId: userId,
          targetRole: target.role,
        });
        if (!verdict.ok) return json({ error: verdict.error }, verdict.status);

        const { data, error } = await db.from('sp_users')
          .update({ is_suspended: suspended, updated_at: new Date().toISOString() })
          .eq('id', userId).select('id, is_suspended').maybeSingle();
        if (error) { const _err = safeError(error); return json(_err.body, _err.status); }
        if (!data) return json({ error: 'User not found' }, 404);

        // Blokir/buka login. sp_users.id biasanya = auth id; baris lama bisa
        // berbeda, maka gerbang gateway tetap menjadi penjaga utama.
        let authBlocked = false;
        try {
          const { error: banErr } = await db.auth.admin.updateUserById(userId, { ban_duration: suspended ? '876000h' : 'none' });
          authBlocked = !banErr;
          if (banErr) console.error('admin_set_user_suspended: auth ban update failed', banErr.message);
        } catch (e) {
          console.error('admin_set_user_suspended: auth ban update failed', e instanceof Error ? e.name : 'unknown');
        }
        logActivity(null, null, 'admin_set_user_suspended', { target_id: userId, role: target.role, suspended, auth_updated: authBlocked });
        return json({ data: { id: data.id, is_suspended: data.is_suspended, auth_updated: authBlocked } });
      }

    // v2.41.0 (audit admin, Fase 1): tarif komisi cadangan per agen. Sejak
    // v1.44.0 commission_rate dikeluarkan dari admin_update_user, tetapi aksi
    // penggantinya tidak pernah dibuat, jadi kolom "Rate" di Daftar Mitra tidak
    // pernah tersimpan walau UI menampilkannya berubah.
    case 'admin_set_commission_rate': {
        const RATE_ROLES = ['MASTER_ADMIN', 'ADMIN', 'FINANCE_MANAGER'];
        if (!RATE_ROLES.includes(caller.role ?? '')) {
          return json({ error: 'Hanya MASTER_ADMIN, ADMIN atau FINANCE_MANAGER yang bisa mengubah tarif komisi' }, 403);
        }
        const agentId = String(params.agent_id ?? '');
        const rate = Number(params.rate);
        if (!agentId) return json({ error: 'Missing agent_id' }, 400);
        // Batas atas 50%: tarif cadangan dipakai bila produk tidak punya tarif
        // sendiri; nilai di atas itu hampir pasti salah ketik (0.5 vs 5).
        if (!Number.isFinite(rate) || rate < 0 || rate > 0.5) {
          return json({ error: 'Tarif harus antara 0% dan 50%' }, 400);
        }
        const { data: agent, error: agentErr } = await db.from('sp_users')
          .select('id, role, commission_rate').eq('id', agentId).maybeSingle();
        if (agentErr) { const _err = safeError(agentErr); return json(_err.body, _err.status); }
        if (!agent || agent.role !== 'AGENT') return json({ error: 'Agen tidak ditemukan' }, 404);
        const rounded = Math.round(rate * 10000) / 10000;
        const { data, error } = await db.from('sp_users')
          .update({ commission_rate: rounded, updated_at: new Date().toISOString() })
          .eq('id', agentId).select('id, commission_rate').maybeSingle();
        if (error) { const _err = safeError(error); return json(_err.body, _err.status); }
        logActivity(null, null, 'admin_set_commission_rate', { target_id: agentId, from: agent.commission_rate, to: rounded });
        return json({ data });
      }

    // Hapus pengguna — MASTER_ADMIN & ADMIN saja. Menghapus baris sp_users
    // sekaligus akun auth. Dilindungi dari penghapusan diri sendiri dan dari
    // penghapusan MASTER_ADMIN oleh non-MASTER_ADMIN (anti-privilege-escalation).
    // Baris money-trail (sp_commissions, sp_wallet_transactions, dsb.) dibiarkan;
    // yang dihapus hanya identitas login, jejak audit tetap terbaca by id.
    case 'admin_delete_user': {
        if (!caller.isAdmin) return json({ error: 'Forbidden: admin only' }, 403);
        const DELETE_ROLES = ['MASTER_ADMIN', 'ADMIN'];
        if (!DELETE_ROLES.includes(caller.role ?? '')) {
          return json({ error: 'Hanya ADMIN atau MASTER_ADMIN yang bisa menghapus pengguna' }, 403);
        }
        if (checkRateLimit && !(await checkRateLimit(`admin-del-user:${caller.authId}`, 15))) {
          return json({ error: 'Terlalu banyak penghapusan pengguna dalam satu jam. Coba lagi nanti.' }, 429);
        }
        if (!params.user_id) return json({ error: 'Missing user_id' }, 400);
        if (params.user_id === caller.authId || params.user_id === caller.spUser?.id) {
          return json({ error: 'Tidak bisa menghapus akun sendiri' }, 403);
        }
        const { data: target, error: fetchErr } = await db
          .from('sp_users')
          .select('id, name, email, role')
          .eq('id', params.user_id)
          .maybeSingle();
        if (fetchErr) { const _err = safeError(fetchErr); return json(_err.body, _err.status); }
        if (!target) return json({ error: 'Pengguna tidak ditemukan' }, 404);
        // SEC-16: aturan wewenang yang sama dengan mengubah dan menonaktifkan akun.
        const verdict = checkUserUpdateAuthority({
          callerRole: caller.role,
          callerIds: [caller.authId, ...(caller.ownerIds ?? [])],
          targetId: String(target.id),
          targetRole: target.role,
        });
        if (!verdict.ok) return json({ error: verdict.error }, verdict.status);
        // sp_users.id adalah sama dengan auth.users.id untuk akun paska-ensure_profile.
        // Jika ada pre-ensure_profile legacy (sp_users.id ≠ auth.id), hapus sp_users saja —
        // auth record mungkin tidak ketemu; biarkan silently fail.
        const { error: delProfileErr } = await db.from('sp_users').delete().eq('id', params.user_id);
        if (delProfileErr) { const _err = safeError(delProfileErr); return json(_err.body, _err.status); }
        await db.auth.admin.deleteUser(String(target.id)).catch(() => {});
        // Foto KTP dan berkas KYC ikut dihapus. Dilakukan setelah profil terhapus:
        // bila penghapusan profil ditolak basis data, berkasnya harus tetap ada.
        let filesDeleted = true;
        try {
          await purgeUserFiles(db, String(target.id), r2ConfigFromEnv());
        } catch (e) {
          filesDeleted = false;
          console.error('admin_delete_user: file purge failed', e instanceof Error ? e.message : 'unknown');
        }
        logActivity(null, null, 'admin_delete_user', { target_id: target.id, email: target.email, role: target.role, files_deleted: filesDeleted });
        return json({ data: { id: target.id, email: target.email, name: target.name, files_deleted: filesDeleted } });
      }

    case 'admin_stats': {
        if (!caller.isAdmin) return json({ error: 'Forbidden: admin only' }, 403);
        const [ordersRes, paymentsRes, agentsRes, commissionsRes] = await Promise.all([
          db.from('sp_policy_orders').select('status, total_premium, agent_id'),
          db.from('sp_payments').select('status, paid_amount'),
          db.from('sp_users').select('id, name').eq('role', 'AGENT'),
          db.from('sp_commissions').select('status, commission_amount').eq('status', 'PENDING'),
        ]);
        const orders = (ordersRes.data ?? []) as any[];
        const payments = (paymentsRes.data ?? []) as any[];
        const agents = (agentsRes.data ?? []) as any[];
        const commissions = (commissionsRes.data ?? []) as any[];
        const ordersByStatus: Record<string, number> = {};
        let totalPremiumIssued = 0;
        const agentPremiumMap: Record<string, { premium: number; orders: number }> = {};
        orders.forEach((o: any) => {
          ordersByStatus[o.status] = (ordersByStatus[o.status] ?? 0) + 1;
          if (o.status === 'ISSUED') totalPremiumIssued += o.total_premium ?? 0;
          if (o.agent_id) {
            if (!agentPremiumMap[o.agent_id]) agentPremiumMap[o.agent_id] = { premium: 0, orders: 0 };
            agentPremiumMap[o.agent_id].premium += o.total_premium ?? 0;
            agentPremiumMap[o.agent_id].orders += 1;
          }
        });
        const agentNameMap: Record<string, string> = {};
        agents.forEach((a: any) => { agentNameMap[a.id] = a.name; });
        const topAgents = Object.entries(agentPremiumMap)
          .map(([agent_id, v]) => ({ agent_id, name: agentNameMap[agent_id] ?? 'Agent', ...v }))
          .sort((a, b) => b.premium - a.premium).slice(0, 5);
        const totalPremiumPaid = payments.filter((p: any) => p.status === 'PAID').reduce((s: number, p: any) => s + (p.paid_amount ?? 0), 0);
        const pendingCommissions = commissions.reduce((s: number, c: any) => s + (c.commission_amount ?? 0), 0);
        return json({ data: { totalOrders: orders.length, ordersByStatus, totalPremiumIssued, totalPremiumPaid, activeAgents: agents.length, pendingCommissions, topAgents } });
      }

    case 'admin_financial_reports': {
        if (!caller.isFinanceAdmin) return json({ error: 'Forbidden: finance only' }, 403);
        const year = Number(params.year ?? new Date().getFullYear());
        const fromDate = new Date(year, 0, 1).toISOString();
        const toDate = new Date(year + 1, 0, 1).toISOString();
        const [ordersRes, commissionsRes, claimsRes] = await Promise.all([
          db.from('sp_policy_orders').select('total_premium, created_at').eq('status', 'ISSUED').gte('created_at', fromDate).lt('created_at', toDate),
          db.from('sp_commissions').select('commission_amount, created_at').gte('created_at', fromDate).lt('created_at', toDate),
          db.from('sp_claims').select('amount_approved, created_at').in('status', ['APPROVED', 'PAID']).gte('created_at', fromDate).lt('created_at', toDate),
        ]);
        return json({
          data: {
            orders: ordersRes.data ?? [],
            commissions: commissionsRes.data ?? [],
            claims: claimsRes.data ?? [],
          }
        });
      }

    case 'admin_list_commissions': {
        if (!caller.isFinanceAdmin) return json({ error: 'Forbidden: finance only' }, 403);
        const rawCommLimit = Number(params.limit ?? 1000);
        const safeCommLimit = Number.isFinite(rawCommLimit) ? Math.max(1, Math.min(Math.trunc(rawCommLimit), 2000)) : 1000;
        const { data, error } = await db.from('sp_commissions')
          .select('*, sp_users!agent_id(name)')
          .order('created_at', { ascending: false })
          .limit(safeCommLimit);
        if (error) { const _err = safeError(error); return json(_err.body, _err.status); }
        return json({ data });
      }

    case 'admin_update_commission': {
        // FIX v1.44.0 (pentest C2): require isFinanceAdmin (excludes OPERATOR)
        if (!caller.isFinanceAdmin) return json({ error: 'Forbidden: finance admin only' }, 403);
        if (!params.commission_id || !params.status) return json({ error: 'commission_id and status required' }, 400);
        const VALID = ['PENDING', 'PAID', 'CANCELLED'];
        if (!VALID.includes(String(params.status))) return json({ error: 'Invalid status' }, 400);
        const newStatus = String(params.status);
        const { data: before } = await db.from('sp_commissions').select('id, status, agent_id, order_id, commission_amount').eq('id', params.commission_id).maybeSingle();
        if (!before) return json({ error: 'Komisi tidak ditemukan' }, 404);
        // PAID bersifat final: uangnya sudah di dompet. Memundurkan status
        // membuka jalan untuk mengkredit komisi yang sama sekali lagi.
        if (before.status === 'PAID') {
          return newStatus === 'PAID'
            ? json({ data: before, already_credited: true })
            : json({ error: 'Komisi ini sudah dibayar dan tidak bisa diubah lagi.' }, 409);
        }

        // SEC-04: komisi hanya cair untuk polis yang sudah terbit DAN premi yang
        // sudah diterima, paling banyak sebesar komisi yang dihitung server.
        let creditedAtColumn = false;
        let alreadyCredited = false;
        if (newStatus === 'PAID') {
          if (before.status !== 'PENDING') return json({ error: 'Hanya komisi berstatus menunggu yang bisa dibayar.' }, 409);
          if (!before.order_id) {
            return json({ error: 'Komisi ini tidak terhubung ke order. Gunakan Kredit Manual (persetujuan Master Admin).', code: 'ORDER_NOT_SETTLED' }, 409);
          }
          // select('*'): commission_credited_at hanya ada di produksi, belum di migrasi repo.
          const { data: order, error: ordErr } = await db.from('sp_policy_orders').select('*').eq('id', String(before.order_id)).maybeSingle();
          if (ordErr) { const _err = safeError(ordErr); return json(_err.body, _err.status); }
          let paid = order?.payment_status === 'PAID';
          if (order && !paid) {
            const { data: payment } = await db.from('sp_payments').select('id').eq('order_id', order.id).eq('status', 'PAID').limit(1).maybeSingle();
            paid = !!payment;
          }
          if (!order || order.status !== 'ISSUED' || !paid) {
            return json({ error: 'Komisi baru bisa dibayar setelah polis terbit dan premi nasabah lunas.', code: 'ORDER_NOT_SETTLED' }, 409);
          }
          if (Number(before.commission_amount) > Number(order.commission_amount ?? 0)) {
            return json({ error: 'Nominal komisi melebihi komisi order ini. Batalkan, lalu catat ulang.', code: 'COMMISSION_EXCEEDS_ORDER' }, 409);
          }
          creditedAtColumn = 'commission_credited_at' in order;
          // v2.41.0: satu jalur kredit per komisi. Trigger produksi menandai
          // order lewat commission_credited_at; webhook mengkredit dengan
          // referensi order; tombol "Bayar" dengan referensi id komisi.
          alreadyCredited = !!order.commission_credited_at;
          if (!alreadyCredited) {
            const { data: prior, error: priorErr } = await db.from('sp_wallet_transactions')
              .select('id').eq('agent_id', String(before.agent_id)).eq('type', 'COMMISSION_CREDIT')
              .in('reference_id', [String(before.id), String(before.order_id)]).limit(1).maybeSingle();
            if (priorErr) { const _err = safeError(priorErr); return json(_err.body, _err.status); }
            alreadyCredited = !!prior;
          }
        }

        const nowIso = new Date().toISOString();
        // .eq('status', before.status): dari dua klik bersamaan hanya satu yang menang.
        const { data, error } = await db.from('sp_commissions')
          .update({ status: newStatus, ...(newStatus === 'PAID' ? { paid_at: nowIso } : {}) })
          .eq('id', before.id).eq('status', before.status).select().maybeSingle();
        if (error) { const _err = safeError(error); return json(_err.body, _err.status); }
        if (!data) return json({ error: 'Status komisi baru saja berubah. Muat ulang halaman.' }, 409);

        const reopenCommission = async () => {
          const { error: reopenErr } = await db.from('sp_commissions').update({ status: 'PENDING', paid_at: null }).eq('id', before.id);
          if (reopenErr) console.error('admin_update_commission: commission stuck as PAID without credit', before.id, reopenErr.code ?? 'unknown');
        };
        if (newStatus === 'PAID' && !alreadyCredited) {
          // Tandai order lebih dulu supaya trigger pelunasan di basis data tidak
          // mengkredit komisi yang sama; bila sudah ditandai pihak lain, berhenti.
          if (creditedAtColumn) {
            const { data: claimed, error: claimErr } = await db.from('sp_policy_orders')
              .update({ commission_credited_at: nowIso }).eq('id', before.order_id)
              .is('commission_credited_at', null).select('id').maybeSingle();
            if (claimErr) {
              await reopenCommission();
              const _err = safeError(claimErr); return json(_err.body, _err.status);
            }
            alreadyCredited = !claimed;
          }
          if (!alreadyCredited) {
            const { error: creditErr } = await db.rpc('credit_agent_wallet', {
              p_agent_id: data.agent_id,
              p_amount: Number(data.commission_amount),
              p_reference_id: String(data.id),
              p_reference_type: 'COMMISSION',
              p_description: `Komisi ${data.product_type ?? ''} — ${data.client_name ?? 'Nasabah'}`,
            });
            if (creditErr) {
              // Uang belum masuk: kembalikan status supaya bisa diulang, jangan
              // melaporkan "dibayar" untuk dompet yang tidak bertambah.
              console.error('admin_update_commission: credit_agent_wallet failed', creditErr.code ?? 'unknown');
              await reopenCommission();
              if (creditedAtColumn) {
                const { error: unclaimErr } = await db.from('sp_policy_orders').update({ commission_credited_at: null }).eq('id', before.order_id);
                if (unclaimErr) console.error('admin_update_commission: order still marked as credited', before.order_id, unclaimErr.code ?? 'unknown');
              }
              return json({ error: 'Dompet agen gagal dikredit. Komisi tetap menunggu, coba lagi.', code: 'WALLET_CREDIT_FAILED' }, 500);
            }
          }
        }
        logActivity(null, before.order_id ?? null, 'COMMISSION_STATUS_CHANGED', {
          actor_id: caller.ownerId, target_id: before.id, agent_id: before.agent_id,
          from: before.status, to: newStatus, amount: before.commission_amount, already_credited: alreadyCredited,
        });
        return json({ data, already_credited: alreadyCredited });
      }

    // ─── New: admin_create_commission (fixes RLS block when admin credits commission) ──
    // Service_role bypasses RLS so admin can credit commission to ANY agent.
    // Mirrors the Xendit webhook's full side-effect set (commission row + wallet credit + notification).
    case 'admin_create_commission': {
        // FIX v1.44.0 (pentest C2): require isFinanceAdmin (excludes OPERATOR)
        if (!caller.isFinanceAdmin) return json({ error: 'Forbidden: finance admin only' }, 403);
        if (checkRateLimit && !(await checkRateLimit(`admin-create-comm:${caller.authId}`, 30))) {
          return json({ error: 'Terlalu banyak pembuatan komisi dalam satu jam. Coba lagi nanti.' }, 429);
        }
        if (!params.agent_id) return json({ error: 'agent_id required' }, 400);
        const commAmount = Number(params.commission_amount);
        if (!Number.isFinite(commAmount) || commAmount <= 0 || commAmount > 5_000_000_000) {
          return json({ error: 'Nominal komisi tidak valid' }, 400);
        }
        // Audit 2026-12-13: a single finance user used to be able to create a
        // PAID commission for any id (instant wallet credit) and then approve
        // the withdrawal. Commissions created here are now always tied to a
        // real order of an AGENT and start PENDING; money only moves through
        // the payment webhook or the four-eyes manual-commission flow
        // (finance_request_manual_commission → MASTER_ADMIN).
        const VALID_COMM_STATUS = ['PENDING', 'CANCELLED'];
        const commStatus = String(params.status ?? 'PENDING').trim().toUpperCase();
        if (commStatus === 'PAID') {
          return json({ error: 'Komisi langsung lunas tidak diizinkan. Gunakan Komisi Manual (persetujuan Master Admin).' }, 400);
        }
        if (!VALID_COMM_STATUS.includes(commStatus)) {
          return json({ error: 'Status komisi tidak valid' }, 400);
        }
        if (!params.order_id) return json({ error: 'order_id required' }, 400);
        const { data: commOrder } = await db.from('sp_policy_orders')
          .select('id, agent_id, commission_amount').eq('id', String(params.order_id)).maybeSingle();
        if (!commOrder || !commOrder.agent_id || String(commOrder.agent_id) !== String(params.agent_id)) {
          return json({ error: 'Order tidak ditemukan untuk agen ini' }, 404);
        }
        // SEC-04: batasnya komisi yang dihitung server saat order dibuat.
        if (commAmount > Number(commOrder.commission_amount ?? 0)) {
          return json({ error: 'Nominal melebihi komisi order ini.', code: 'COMMISSION_EXCEEDS_ORDER' }, 400);
        }
        const { data: commAgent } = await db.from('sp_users')
          .select('role').eq('id', String(commOrder.agent_id)).maybeSingle();
        if (!commAgent || commAgent.role !== 'AGENT') {
          return json({ error: 'Komisi hanya untuk akun agen' }, 400);
        }
        const premAmount = Number(params.premium_amount ?? 0);
        const commRate = Number(params.commission_rate ?? 0);
        const discRate = params.discount_rate != null ? Number(params.discount_rate) : 0;
        const coinReward = params.coin_reward != null ? Number(params.coin_reward) : 0;
        if (
          !Number.isFinite(premAmount) || premAmount < 0 ||
          !Number.isFinite(commRate) || commRate < 0 || commRate > 1 ||
          !Number.isFinite(discRate) || discRate < 0 || discRate > 1 ||
          !Number.isFinite(coinReward) || coinReward < 0
        ) {
          return json({ error: 'Parameter numerik komisi tidak valid' }, 400);
        }

        // v2.22.1 — satu baris komisi per order. Bila webhook pembayaran
        // (atau penerbitan sebelumnya) sudah mencatat komisi order ini,
        // kembalikan baris itu tanpa membuat baris kedua.
        if (params.order_id) {
          const { data: existing } = await db.from('sp_commissions')
            .select('*').eq('order_id', String(params.order_id)).neq('status', 'CANCELLED')
            .limit(1).maybeSingle();
          if (existing) return json({ data: existing, already_recorded: true });
        }

        const insertRow: Record<string, unknown> = {
          agent_id:         String(params.agent_id),
          client_name:      params.client_name      ? String(params.client_name).slice(0, 200)    : null,
          policy_id:        params.policy_id        ? String(params.policy_id)                    : null,
          order_id:         params.order_id         ? String(params.order_id)                     : null,
          order_number:     params.order_number     ? String(params.order_number).slice(0, 100)   : null,
          product_type:     params.product_type     ? String(params.product_type).slice(0, 50)    : 'CAR',
          premium_amount:   premAmount,
          commission_amount:commAmount,
          commission_rate:  commRate,
          discount_rate:    discRate,
          coin_reward:      coinReward,
          status:           commStatus,
          created_at:       new Date().toISOString(),
        };

        const { data, error } = await db.from('sp_commissions').insert(insertRow).select().maybeSingle();
        if (error) { const _err = safeError(error); return json(_err.body, _err.status); }
        // Pembuat komisi tidak boleh menyetujui pencairannya (wallet.ts), jadi
        // catatan ini wajib tersimpan. Tanpa catatan, komisinya dibatalkan.
        const { error: auditErr } = await db.from('sp_insurer_activity_log').insert({
          insurer_id: null, order_id: String(params.order_id), action: COMMISSION_CREATED_ACTION,
          details: {
            actor_id: caller.ownerId, target_id: data?.id ?? null, agent_id: String(params.agent_id),
            commission_amount: commAmount, status: commStatus,
          },
        });
        if (auditErr) {
          console.error('admin_create_commission: audit write failed', auditErr.code ?? 'unknown');
          await db.from('sp_commissions').update({ status: 'CANCELLED' }).eq('id', data?.id);
          return json({ error: 'Komisi gagal dicatat. Coba lagi.' }, 500);
        }

        // Notify the agent
        if (data) {
          const c = data as any;
          db.from('sp_notifications').insert({
            agent_id: String(c.agent_id),
            type: 'COMMISSION_EARNED',
            title: 'Komisi Diperoleh',
            body: `Komisi Rp ${Number(c.commission_amount ?? 0).toLocaleString('id-ID')} untuk polis ${c.product_type ?? ''} ${c.client_name ?? ''} tercatat dan akan masuk ke dompet setelah pembayaran nasabah dikonfirmasi.`,
            read: false,
            metadata: { commission_id: c.id, amount: c.commission_amount, status: c.status },
          }).then(({ error: notifErr }: { error: { code?: string } | null }) => {
            if (notifErr) console.error('admin_create_commission: agent notification failed', notifErr.code ?? 'unknown');
          }, () => {});
        }
        return json({ data });
      }

    case 'admin_analytics_data': {
        if (!caller.isAdmin) return json({ error: 'Forbidden: admin only' }, 403);
        const now = new Date();
        const yearStart = new Date(now.getFullYear(), 0, 1).toISOString();
        const [ordersRes, agentsRes, claimsRes, paymentsRes] = await Promise.all([
          db.from('sp_policy_orders').select('status, total_premium, product_code, agent_id, created_at').gte('created_at', yearStart),
          db.from('sp_users').select('id, name').eq('role', 'AGENT').eq('verified', true),
          db.from('sp_claims').select('amount_estimated, amount_approved').gte('created_at', yearStart),
          db.from('sp_payments').select('status').gte('created_at', yearStart),
        ]);
        const failed = [ordersRes, agentsRes, claimsRes, paymentsRes].find((r) => r.error);
        if (failed) { const _err = safeError(failed.error); return json(_err.body, _err.status); }
        return json({ data: { orders: ordersRes.data ?? [], agents: agentsRes.data ?? [], claims: claimsRes.data ?? [], payments: paymentsRes.data ?? [] } });
      }

    case 'admin_financial_detail': {
        if (!caller.isFinanceAdmin) return json({ error: 'Forbidden: finance only' }, 403);
        const from = params.from ? String(params.from) : null;
        const to = params.to ? String(params.to) : null;
        let ordQ = db.from('sp_policy_orders').select('id, order_number, client_name, product_name, total_premium, discount_amount, net_premium, commission_amount, coin_reward, created_at, status').eq('status', 'ISSUED').order('created_at', { ascending: false });
        let comQ = db.from('sp_commissions').select('commission_amount, status, created_at');
        let payQ = db.from('sp_payments').select('paid_amount, status, created_at');
        let coinQ = db.from('sp_coin_ledger').select('coins, type, created_at');
        if (from && to) {
          ordQ = ordQ.gte('created_at', from).lte('created_at', to);
          comQ = comQ.gte('created_at', from).lte('created_at', to);
          payQ = payQ.gte('created_at', from).lte('created_at', to);
          coinQ = coinQ.gte('created_at', from).lte('created_at', to);
        }
        const { count: agentCount } = await db.from('sp_users').select('id', { count: 'exact', head: true }).eq('role', 'AGENT');
        const [ordRes, comRes, payRes, coinRes] = await Promise.all([ordQ, comQ, payQ, coinQ]);
        return json({ data: { orders: ordRes.data ?? [], commissions: comRes.data ?? [], payments: payRes.data ?? [], coins: coinRes.data ?? [], agent_count: agentCount ?? 0 } });
      }

    case 'admin_security_stats': {
        if (!caller.isAdmin) return json({ error: 'Forbidden: admin only' }, 403);
        const since5m = new Date(Date.now() - 5 * 60 * 1000).toISOString();
        const since24h = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
        const [activeSessRes, allSessRes, hourSessRes] = await Promise.all([
          db.from('sp_user_sessions').select('last_seen').gte('last_seen', since5m),
          db.from('sp_user_sessions').select('last_seen').order('last_seen', { ascending: false }).limit(1),
          db.from('sp_user_sessions').select('last_seen').gte('last_seen', since24h),
        ]);
        return json({ data: {
          activeSessionsCount: activeSessRes.data?.length ?? 0,
          lastLoginAt: (allSessRes.data?.[0] as any)?.last_seen ?? null,
          sessionsByHour: hourSessRes.data ?? [],
        }});
      }

    case 'admin_traffic_stats': {
        if (!caller.isAdmin) return json({ error: 'Forbidden: admin only' }, 403);
        const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
        const { data, error } = await db.from('sp_page_views').select('page, ts').gte('ts', since).order('ts', { ascending: true });
        if (error) { const _err = safeError(error); return json(_err.body, _err.status); }
        return json({ data: data ?? [] });
      }

    // ─── New: admin_backup_export (fixes broken backup system) ──────────────
    // Previously backupService.ts used anon-key client which returned empty results
    // after RLS tightening. This action uses service_role to export ALL rows from
    // ~35 critical tables.
    //
    // FIX v2.7.56 (audit): gerbang per-kapabilitas MASTER_ADMIN — bukan
    // caller.isAdmin. ADMIN_ROLES sengaja memuat peran staf berotoritas rendah
    // (OPERATOR, FINANCE, INSURANCE_ADMIN); dump seluruh tenant tidak boleh
    // sampai ke mereka (invarian yang sama dengan mitraAccounts.ts). Tabel
    // kredensial/sesi hidup dikeluarkan dari dump — token bisa di-mint ulang,
    // isi arsip backup tidak boleh jadi salinan kredensial. Setiap ekspor
    // menulis jejak audit yang di-await (bukan fire-and-forget).
    case 'admin_backup_export': {
        if (caller.role !== 'MASTER_ADMIN') {
          return json({ error: 'Forbidden: backup export hanya MASTER_ADMIN' }, 403);
        }
        if (checkRateLimit && !(await checkRateLimit(`admin-backup:${caller.authId}`, 5))) {
          return json({ error: 'Terlalu banyak permintaan ekspor backup. Coba lagi nanti.' }, 429);
        }
        const tables = [
          // Core entities
          'sp_users', 'sp_clients', 'sp_insurers', 'sp_insurer_products',
          // Orders & policies
          'sp_policy_orders', 'sp_policies', 'sp_quotes',
          // Financial
          'sp_payments', 'sp_commissions', 'sp_wallet_transactions',
          'sp_withdrawals', 'sp_agent_wallets', 'sp_coin_ledger', 'sp_transactions',
          // Claims
          'sp_claims', 'sp_endorsements', 'sp_renewals',
          // Agent network
          'sp_agent_agreements', 'sp_referral_rewards', 'sp_tier_config',
          // Notifications
          'sp_notifications', 'sp_admin_notifications',
          // Config
          'sp_insurer_api_configs', 'sp_insurer_activity_log',
          'sp_ojk_rate_sets', 'sp_promo_codes', 'sp_vehicle_overrides',
          'sp_product_configs',
          // Audit & compliance
          'sp_audit_log', 'sp_tnc_records',
          // B2B & Life
          'sp_b2b_submissions', 'sp_b2b_quotes', 'sp_life_applications',
          // Dikeluarkan (FIX v2.7.56): sp_review_tokens, sp_insurer_auth_tokens,
          // sp_user_sessions — kredensial/sesi hidup; mint ulang token jauh
          // lebih murah daripada bocor lewat arsip backup.
        ];
        const result: Record<string, any[]> = {};
        for (const t of tables) {
          try {
            const { data, error } = await db.from(t).select('*').order('created_at', { ascending: false }).limit(5000);
            // Rahasia (hash PIN, kredensial API insurer) tidak ikut arsip.
            if (!error) result[t] = redactBackupRows(t, data);
            else console.warn(`backup_export: skip ${t}:`, error.message);
          } catch (e) {
            console.warn(`backup_export: error on ${t}:`, e);
            result[t] = [];
          }
        }
        const exportedAt = new Date().toISOString();
        // Jejak audit eksplisit: aktor, tabel, jumlah baris per tabel.
        const rowCounts = Object.fromEntries(Object.entries(result).map(([k, v]) => [k, v.length]));
        await db.from('sp_insurer_activity_log').insert({
          insurer_id: null,
          order_id: null,
          action: 'ADMIN_BACKUP_EXPORT',
          details: { actor_email: caller.email, tables: Object.keys(result), row_counts: rowCounts, exported_at: exportedAt },
        }).then(() => {}, (e: unknown) => console.warn('backup_export: audit write failed:', (e as { message?: string })?.message ?? e));
        return json({ data: { tables: result, exportedAt } });
      }

    case 'admin_list_wa_logs': {
        if (!caller.isAdmin) return json({ error: 'Forbidden: admin only' }, 403);
        const rawLim = Number(params.limit ?? 50);
        const safeLim = Number.isFinite(rawLim) ? Math.max(1, Math.min(Math.trunc(rawLim), 100)) : 50;
        const { data, error } = await db
          .from('sp_wa_logs')
          .select('id, phone, message, event_type, status, response, sent_at')
          .order('sent_at', { ascending: false })
          .limit(safeLim);
        if (error) { const _err = safeError(error); return json(_err.body, _err.status); }
        return json({ data: data ?? [] });
      }

    default:
      return null; // Not handled by this module
  }
}

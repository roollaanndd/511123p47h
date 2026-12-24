// notifications.ts — 8 actions
// Auto-generated from data-gateway/index.ts split
import type { GatewayContext, ActionResult } from './types.ts';

// json() helper — returns ActionResult (main index.ts converts to Response)
import { safeError } from '../../_shared/errorMap.ts';
const json = (body: unknown, status = 200): ActionResult => ({ status, body });

/** sp_notifications tidak punya kolom order_id: nomor order disimpan di metadata. */
function withOrderId(params: Record<string, any>): Record<string, unknown> | null {
  const metadata = params.metadata && typeof params.metadata === 'object' && !Array.isArray(params.metadata) ? params.metadata : null;
  return params.order_id ? { ...metadata, order_id: String(params.order_id) } : metadata;
}

export async function handleNotificationsAction(action: string, ctx: GatewayContext): Promise<ActionResult | null> {
  const { db, params, caller, sendTelegram, logActivity, checkRateLimit, RESEND_KEY } = ctx;

  switch (action) {
    // FIX v1.50.0: notifications are inserted with agent_id = sp_users.id
    // (order flows) — reads/updates must match both owner ids or legacy
    // accounts never see their notifications.
    case 'get_my_notifications': {
        const { data, error } = await db
          .from('sp_notifications')
          .select('*')
          .in('agent_id', caller.ownerIds)
          .order('created_at', { ascending: false })
          .limit(50);
        if (error) { const _err = safeError(error); return json(_err.body, _err.status); }
        return json({ data });
      }

    case 'mark_my_notification_read': {
        if (!caller.spUser) return json({ error: 'No profile' }, 403);
        const notifId = String(params.notification_id ?? '');
        if (!notifId) return json({ error: 'notification_id required' }, 400);
        const { error } = await db.from('sp_notifications')
          .update({ read: true }).eq('id', notifId).in('agent_id', caller.ownerIds);
        if (error) { const _err = safeError(error); return json(_err.body, _err.status); }
        return json({ data: { success: true } });
      }

    case 'mark_all_my_notifications_read': {
        if (!caller.spUser) return json({ error: 'No profile' }, 403);
        const { error } = await db.from('sp_notifications')
          .update({ read: true }).in('agent_id', caller.ownerIds).eq('read', false);
        if (error) { const _err = safeError(error); return json(_err.body, _err.status); }
        return json({ data: { success: true } });
      }

    case 'create_notification': {
        if (!caller.spUser) return json({ error: 'No profile' }, 403);
        // FIX: previously this overwrote agent_id with caller.authId, which silently
        // misrouted every admin→agent notification to the admin's own feed.
        // Now: if caller is admin/staff AND params.agent_id is provided and points to someone else,
        // use that target. Otherwise default to self (for user-self notifications).
        const targetAgentId = (caller.isAdmin && params.agent_id && !caller.ownerIds.includes(String(params.agent_id)))
          ? String(params.agent_id)
          : caller.ownerId;
        const { data, error } = await db.from('sp_notifications').insert({
          agent_id: targetAgentId,
          type: String(params.type ?? 'SYSTEM'),
          title: String(params.title ?? ''),
          body: String(params.body ?? ''),
          read: false,
          metadata: withOrderId(params),
        }).select().maybeSingle();
        if (error) { const _err = safeError(error); return json(_err.body, _err.status); }
        return json({ data });
      }

    // ─── New: explicit admin→user notification (fixes mass-assignment + agent_id corruption) ──
    // Admin/staff-only. Strict allowlist of fields. Always uses params.agent_id as target.
    case 'admin_create_user_notification': {
        if (!caller.isAdmin) return json({ error: 'Forbidden: admin only' }, 403);
        if (!params.agent_id) return json({ error: 'agent_id required' }, 400);
        const { data, error } = await db.from('sp_notifications').insert({
          agent_id: String(params.agent_id),
          type: String(params.type ?? 'SYSTEM'),
          title: String(params.title ?? '').slice(0, 200),
          body: String(params.body ?? '').slice(0, 1000),
          read: false,
          metadata: withOrderId(params),
        }).select().maybeSingle();
        if (error) { const _err = safeError(error); return json(_err.body, _err.status); }
        return json({ data });
      }

    case 'admin_list_notifications': {
        if (!caller.isAdmin) return json({ error: 'Forbidden: admin only' }, 403);
        let q = db.from('sp_admin_notifications').select('*').order('created_at', { ascending: false }).limit(Number(params.limit ?? 50));
        if (params.unread_only) q = q.eq('read', false);
        const { data, error } = await q;
        if (error) { const _err = safeError(error); return json(_err.body, _err.status); }
        return json({ data });
      }

    case 'admin_mark_notification_read': {
        if (!caller.isAdmin) return json({ error: 'Forbidden: admin only' }, 403);
        if (!params.notification_id) return json({ error: 'notification_id required' }, 400);
        const { error } = await db.from('sp_admin_notifications').update({ read: true }).eq('id', params.notification_id);
        if (error) { const _err = safeError(error); return json(_err.body, _err.status); }
        return json({ data: { success: true } });
      }

    case 'admin_create_notification': {
        if (!caller.isAdmin) return json({ error: 'Forbidden: admin only' }, 403);
        // FIX: previously spread {...params, read: false} — mass-assignment risk.
        // Now use explicit allowlist (defense in depth).
        const { data, error } = await db.from('sp_admin_notifications').insert({
          type: String(params.type ?? 'SYSTEM'),
          title: String(params.title ?? '').slice(0, 200),
          body: String(params.body ?? '').slice(0, 1000),
          read: false,
          metadata: params.metadata ?? null,
        }).select().maybeSingle();
        if (error) { const _err = safeError(error); return json(_err.body, _err.status); }
        return json({ data });
      }

    case 'admin_mark_all_notifications_read': {
        if (!caller.isAdmin) return json({ error: 'Forbidden: admin only' }, 403);
        const { error: updErr } = await db.from('sp_admin_notifications').update({ read: true }).eq('read', false);
        if (updErr) { const _err = safeError(updErr); return json(_err.body, _err.status); }
        return json({ data: { success: true } });
      }

    default:
      return null; // Not handled by this module
  }
}

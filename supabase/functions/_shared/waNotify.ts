// supabase/functions/_shared/waNotify.ts
//
// Fire-and-forget helper to dispatch automated WhatsApp notifications from
// server-side Edge Functions (data-gateway, webhooks, crons) through the
// centralized `send-whatsapp` Edge Function (which uses ArnasDon/wacrm as
// primary transport with Fonnte fallback and honors admin automation toggles).

import { fetchWithTimeout } from './fetchWithTimeout.ts';
import { runInBackground } from './background.ts';

export interface AutomatedWaPayload {
  phone: string;
  message: string;
  event_type: string;
  contact_name?: string;
  template_name?: string;
  template_language?: string;
  template_params?: string[];
}

export function dispatchAutomatedWhatsApp(payload: AutomatedWaPayload): void {
  const phone = (payload.phone ?? '').trim();
  const message = (payload.message ?? '').trim();
  if (!phone || !message) return;

  const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? '';
  const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  if (!SUPABASE_URL || !SERVICE_KEY) return;

  runInBackground(
    fetchWithTimeout(
      `${SUPABASE_URL}/functions/v1/send-whatsapp`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${SERVICE_KEY}`,
        },
        body: JSON.stringify({
          phone,
          message,
          event_type: payload.event_type,
          ...(payload.contact_name ? { contact_name: payload.contact_name } : {}),
          ...(payload.template_name ? { template_name: payload.template_name } : {}),
          ...(payload.template_language ? { template_language: payload.template_language } : {}),
          ...(payload.template_params?.length ? { template_params: payload.template_params } : {}),
        }),
      },
      10_000,
    ),
    `waNotify:${payload.event_type}`,
  );
}

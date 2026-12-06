# SurePath ↔ wacrm (WhatsApp CRM) Integration

wacrm ([ArnasDon/wacrm](https://github.com/ArnasDon/wacrm)) is a self-hostable,
MIT-licensed WhatsApp CRM built on Next.js 16 + Supabase. This integration
makes wacrm the **WhatsApp-native sales and CRM layer for SurePath B2B apps**,
so fleet managers and corporate clients can communicate with SurePath agents
over WhatsApp.

---

## Architecture

```
┌─────────────────────────────────────────────────────────────────────┐
│                    SurePath Platform                                 │
│  (React 19 + Vite + Supabase + Edge Functions)                       │
│  • B2B Portal (/b2bapps)                                             │
│  • sp_b2b_submissions, sp_b2b_quotes                                 │
│  • Xendit payments, OJK rates                                        │
└─────────────────────────────────────────────────────────────────────┘
                              │ WhatsApp Cloud API
                              ▼
┌─────────────────────────────────────────────────────────────────────┐
│                    wacrm (forked, self-hosted)                       │
│  (Next.js 16 + Supabase + Tailwind)                                  │
│  • Shared inbox for B2B agents                                       │
│  • Contacts → B2B clients                                            │
│  • Pipelines → B2B deal stages                                       │
│  • Broadcasts → renewal reminders                                    │
│  • Automations → webhooks to SurePath gateway                        │
│  • Public API → SurePath sends WhatsApp messages                     │
└─────────────────────────────────────────────────────────────────────┘
                              │ WhatsApp
                              ▼
                       B2B Fleet Clients (Indonesia)
```

---

## Data Mapping

| SurePath Concept | wacrm Equivalent | Integration Point |
|-----------------|-----------------|-------------------|
| B2B Client (`sp_users` role=`B2B_CLIENT`) | wacrm Contact | `sp_wacrm_contact_links` table |
| B2B Submission (`sp_b2b_submissions`) | wacrm Deal (in Pipeline) | wacrm public API |
| B2B Quote (`sp_b2b_quotes`) | wacrm Deal value/stage | wacrm public API |
| Fleet Renewal Reminder | wacrm Broadcast (template) | `services/wacrmService.ts` |
| Inbound WhatsApp Message | wacrm webhook `message.received` | `wacrm-webhook` edge function |
| New Conversation | wacrm webhook `conversation.created` | `wacrm-webhook` edge function |

---

## Files Added

| File | Purpose |
|------|---------|
| `services/wacrmService.ts` | SurePath → wacrm public API client (contacts, messages, broadcasts, conversations) |
| `supabase/functions/wacrm-webhook/index.ts` | wacrm → SurePath webhook receiver (HMAC-verified, forwards to data-gateway) |
| `supabase/migrations/20261201_wacrm_integration.sql` | SurePath DB tables: `sp_wacrm_webhook_events`, `sp_wacrm_contact_links` |
| `supabase/functions/data-gateway/actions/misc.ts` | Added `wacrm_webhook_event` action handler |
| `.env.wacrm.example` | Environment variable template |
| `docs/WACRM_INTEGRATION.md` | This document |

---

## Setup Steps

### 1. Deploy wacrm

Fork and deploy wacrm separately (it is NOT part of the SurePath repo):

```bash
# Fork https://github.com/ArnasDon/wacrm to your org
# Deploy via Hostinger (one-click) or your own VPS/Docker
# See: https://wacrm.tech/docs/deployment-hostinger
```

wacrm needs its own Supabase project (or a separate schema in the same project).

### 2. Configure wacrm

In the wacrm dashboard:

1. **Connect WhatsApp** — Settings → WhatsApp, add your Meta Cloud API credentials (phone number ID, access token, verify token)
2. **Create API key** — Settings → API keys → New key. Grant scopes:
   - `contacts:read`, `contacts:write`
   - `messages:send`
   - `broadcasts:send`
   - `conversations:read`
3. **Create webhook** — Settings → Webhooks → New endpoint:
   - URL: `https://<your-supabase-project>.supabase.co/functions/v1/wacrm-webhook`
   - Events: `message.received`, `conversation.created`, `message.status_updated`
   - Copy the `secret` (shown once) — you'll need it for `WACRM_WEBHOOK_SECRET`

### 3. Add SurePath Environment Variables (Server-Side Secrets ONLY)

> **Security Requirement:** NEVER place `WACRM_API_KEY` in `VITE_*` or Vercel browser variables. Outbound wacrm calls must be proxied via a server-side Edge Function reading secrets from Supabase Vault/Secrets.

**Supabase Vault / Edge Function Secrets (never exposed to browser):**

| Variable | Example |
|----------|---------|
| `WACRM_BASE_URL` | `https://crm.surepath.ai` |
| `WACRM_API_KEY` | `wacrm_live_xxx...` (from wacrm Settings → API keys) |
| `WACRM_WEBHOOK_SECRET` | `whsec_xxx...` (from wacrm webhook config) |

### 4. Deploy Edge Functions

```bash
supabase login
supabase link --project-ref uyjgeteelnswphyzkjwi
supabase functions deploy wacrm-webhook --project-ref uyjgeteelnswphyzkjwi
```

When activating `wacrm-webhook`, declare `[functions.wacrm-webhook]` with `verify_jwt = false` in `supabase/config.toml` (it authenticates via HMAC-SHA256 using `WACRM_WEBHOOK_SECRET` and forwards to `data-gateway` using `Authorization: Bearer ${SERVICE_KEY}`).

### 5. Apply Database Migration

```bash
supabase db push
```

This creates:
- `sp_wacrm_webhook_events` — audit log + idempotency for wacrm webhooks
- `sp_wacrm_contact_links` — links SurePath B2B clients to wacrm contacts

---

## Usage

### From SurePath B2B Portal (agent sends WhatsApp)

```typescript
import { sendWacrmMessage, upsertWacrmContact } from '@/services/wacrmService';

// 1. Ensure the B2B client has a wacrm contact
const { contact, created } = await upsertWacrmContact({
  phone: '+6281234567890',  // E.164 format
  name: 'PT Fleet Manager',
  company: 'Fleet Logistics',
  tags: ['b2b-client', 'fleet'],
});

// 2. Send a WhatsApp message
const { result, error } = await sendWacrmMessage({
  to: '+6281234567890',
  text: 'Halo, polis armada Anda akan jatuh tempo minggu depan. Mau saya siapkan penawaran perpanjangan?',
  name: contact?.name,
});
```

### Launch a broadcast (renewal reminders)

```typescript
import { launchWacrmBroadcast } from '@/services/wacrmService';

const { broadcast, error } = await launchWacrmBroadcast({
  name: 'Renewal Reminder Q4 2026',
  templateName: 'renewal_reminder',
  templateLanguage: 'id_ID',
  recipients: [
    { to: '+6281234567890', params: ['Budi', '15 November 2026'] },
    { to: '+6281234567891', params: ['Siti', '20 November 2026'] },
  ],
});
```

### Verify wacrm connection

```typescript
import { verifyWacrmKey } from '@/services/wacrmService';

const { ok, account, scopes, error } = await verifyWacrmKey();
// ok: true if the API key is valid
// scopes: ['contacts:read', 'contacts:write', 'messages:send', ...]
```

---

## Webhook Events

wacrm sends these events to `https://<supabase>/functions/v1/wacrm-webhook`:

| Event | Fires When | SurePath Action |
|-------|-----------|-----------------|
| `message.received` | Inbound WhatsApp message from a contact | Creates `sp_admin_notifications` (type=`WA_MESSAGE_RECEIVED`) + logs to `sp_wacrm_webhook_events` |
| `conversation.created` | New conversation opened | Creates `sp_admin_notifications` (type=`WA_CONVERSATION_CREATED`) + logs to `sp_wacrm_webhook_events` |
| `message.status_updated` | Outbound message delivery status changed | Logs to `sp_wacrm_webhook_events` only |

All events are idempotent — duplicate deliveries are ignored via `webhook_event_id` uniqueness.

---

## Security

- **HMAC-SHA256 signature verification** on every inbound webhook (via `WACRM_WEBHOOK_SECRET`)
- **Replay protection** — timestamps older than 5 minutes are rejected
- **Idempotency** — `webhook_event_id` is UNIQUE; duplicates return `200 { status: 'duplicate' }`
- **No user JWT required** for the webhook — authenticated at the edge function level
- **RLS** on `sp_wacrm_webhook_events` and `sp_wacrm_contact_links` — service_role only for writes, B2B clients can read their own links

---

## Roadmap

| Phase | Item |
|-------|------|
| P0 | wacrm deployed + webhook verified + B2B agents can send WhatsApp from portal |
| P1 | Broadcasts for fleet renewal reminders (template-based) |
| P2 | wacrm pipeline ↔ SurePath B2B submission sync (deal stages map to submission status) |
| P3 | wacrm automations → SurePath webhooks (e.g., "deal won" → create policy order) |
| P4 | wacrm MCP server → AI agents manage B2B pipeline via Claude/Cursor |
| P5 | wacrm AI assistant trained on SurePath product catalog + OJK rates |

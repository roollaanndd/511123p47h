// platformControl.ts — Cross-platform live broadcast & operational switches
// managed from Admin Dashboard and synchronized across Customer, Agent, B2B,
// Operator, Insurer portals, and the Marketing Website.
//
// Backed by existing `sp_website_config` (`section_key = 'platform_broadcast'`),
// which already enforces `website_config_admin_write` (is_admin()) for writes
// and `website_config_public_read` for read-only delivery across all portals.

import { fetchWebsiteSection, upsertWebsiteSection } from './website';
import { safeExternalUrl } from './b2bSecurity';

export const PLATFORM_CONTROL_SECTION_KEY = 'platform_broadcast';
export const SP_PLATFORM_CONTROL_UPDATED = 'sp:platform-control-updated';

export type PlatformTarget =
  | 'customer'
  | 'agent'
  | 'b2b'
  | 'operator'
  | 'insurer'
  | 'website';

export type BroadcastTone = 'info' | 'promo' | 'warning' | 'maintenance';

export const ALL_PLATFORM_TARGETS: readonly PlatformTarget[] = [
  'customer',
  'agent',
  'b2b',
  'operator',
  'insurer',
  'website',
] as const;

export interface PlatformOperationalControls {
  /** Global toggle for Pathy AI Assistant availability across portals. */
  pathyEnabled: boolean;
  /** Soft maintenance notice for policy checkout / underwriting cut-off. */
  checkoutMaintenance: boolean;
  /** Short message displayed when checkout maintenance notice is enabled. */
  checkoutMaintenanceNote: string;
  /** Single-source escalation hotline / WhatsApp reference. */
  supportHotline: string;
}

export interface PlatformBroadcastConfig {
  enabled: boolean;
  tone: BroadcastTone;
  title: string;
  message: string;
  ctaLabel: string;
  ctaUrl: string;
  targets: PlatformTarget[];
  /** Optional ISO timestamp after which the broadcast stops showing automatically. */
  expiresAt: string | null;
  controls: PlatformOperationalControls;
  updatedAt?: string;
}

export const DEFAULT_PLATFORM_CONTROL: PlatformBroadcastConfig = {
  enabled: false,
  tone: 'info',
  title: '',
  message: '',
  ctaLabel: '',
  ctaUrl: '',
  targets: [...ALL_PLATFORM_TARGETS],
  expiresAt: null,
  controls: {
    pathyEnabled: true,
    checkoutMaintenance: false,
    checkoutMaintenanceNote: '',
    supportHotline: '',
  },
};

const VALID_TONES = new Set<BroadcastTone>(['info', 'promo', 'warning', 'maintenance']);
const VALID_TARGETS = new Set<PlatformTarget>(ALL_PLATFORM_TARGETS);

/**
 * Validates broadcast CTA URLs: allows safe relative app paths (`/produk`, etc.)
 * or HTTPS URLs verified via `safeExternalUrl`. Blocks `javascript:`, `data:`,
 * protocol-relative `//`, and non-localhost `http://`.
 */
export function sanitizePlatformCtaUrl(raw: string | null | undefined): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//') && !/[\r\n]/.test(trimmed)) {
    return trimmed;
  }
  return safeExternalUrl(trimmed);
}

/** Parses stored `sp_website_config` row into a normalized `PlatformBroadcastConfig`. */
export function parsePlatformControlRow(row: any | null | undefined): PlatformBroadcastConfig {
  if (!row) return { ...DEFAULT_PLATFORM_CONTROL, targets: [...ALL_PLATFORM_TARGETS], controls: { ...DEFAULT_PLATFORM_CONTROL.controls } };
  const extra = (row.extra_json && typeof row.extra_json === 'object') ? row.extra_json : {};
  const rawTone = String(extra.tone ?? 'info') as BroadcastTone;
  const tone: BroadcastTone = VALID_TONES.has(rawTone) ? rawTone : 'info';
  const rawTargets = Array.isArray(extra.targets) ? extra.targets : ALL_PLATFORM_TARGETS;
  const targets: PlatformTarget[] = Array.from(new Set<PlatformTarget>(
    rawTargets
      .map((t: unknown) => String(t).toLowerCase() as PlatformTarget)
      .filter((t: PlatformTarget) => VALID_TARGETS.has(t)),
  ));
  const rawControls = (extra.controls && typeof extra.controls === 'object') ? extra.controls : {};
  const expiresAt = typeof extra.expires_at === 'string' && extra.expires_at.trim()
    ? extra.expires_at.trim()
    : null;

  return {
    enabled: Boolean(row.is_visible),
    tone,
    title: String(row.headline ?? '').trim(),
    message: String(row.subtitle ?? '').trim(),
    ctaLabel: String(row.cta_text ?? '').trim(),
    ctaUrl: sanitizePlatformCtaUrl(extra.cta_url) ?? '',
    targets,
    expiresAt,
    controls: {
      pathyEnabled: rawControls.pathyEnabled !== false,
      checkoutMaintenance: rawControls.checkoutMaintenance === true,
      checkoutMaintenanceNote: String(rawControls.checkoutMaintenanceNote ?? '').trim(),
      supportHotline: String(rawControls.supportHotline ?? '').trim(),
    },
    updatedAt: typeof row.updated_at === 'string' ? row.updated_at : undefined,
  };
}

/** Returns true when a broadcast should actively display on the given target portal. */
export function isBroadcastActiveFor(
  config: PlatformBroadcastConfig | null | undefined,
  target: PlatformTarget,
  nowMs: number = Date.now(),
): boolean {
  if (!config || !config.enabled) return false;
  if (!config.targets.includes(target)) return false;
  if (!config.title.trim() && !config.message.trim()) return false;
  if (config.expiresAt) {
    const exp = new Date(config.expiresAt).getTime();
    if (Number.isFinite(exp) && nowMs > exp) return false;
  }
  return true;
}

/** Stable sessionStorage key so dismissing hides only the current broadcast version. */
export function broadcastDismissKey(config: PlatformBroadcastConfig): string {
  const stamp = config.updatedAt ?? `${config.title}:${config.message}`.slice(0, 48);
  return `sp_broadcast_dismissed_${stamp}`;
}

let cachedControl: { value: PlatformBroadcastConfig; fetchedAt: number } | null = null;
const CACHE_TTL_MS = 45_000;

export function clearPlatformControlCache(): void {
  cachedControl = null;
}

export async function fetchPlatformControl(force = false): Promise<PlatformBroadcastConfig> {
  if (!force && cachedControl && Date.now() - cachedControl.fetchedAt < CACHE_TTL_MS) {
    return cachedControl.value;
  }
  try {
    const row = await fetchWebsiteSection(PLATFORM_CONTROL_SECTION_KEY);
    const parsed = parsePlatformControlRow(row);
    cachedControl = { value: parsed, fetchedAt: Date.now() };
    return parsed;
  } catch {
    return cachedControl?.value ?? DEFAULT_PLATFORM_CONTROL;
  }
}

export async function savePlatformControl(
  config: PlatformBroadcastConfig,
): Promise<{ ok: true; data: PlatformBroadcastConfig } | { ok: false; error: string }> {
  const safeUrl = config.ctaUrl.trim() ? sanitizePlatformCtaUrl(config.ctaUrl) : '';
  if (config.ctaUrl.trim() && !safeUrl) {
    return { ok: false, error: 'URL CTA harus berupa link HTTPS yang valid atau path internal (/...).' };
  }
  const cleanTargets = config.targets.filter(t => VALID_TARGETS.has(t));
  const row = await upsertWebsiteSection({
    section_key: PLATFORM_CONTROL_SECTION_KEY,
    headline: config.title.trim().slice(0, 140),
    subtitle: config.message.trim().slice(0, 420),
    cta_text: config.ctaLabel.trim().slice(0, 48),
    is_visible: config.enabled,
    bg_type: 'none',
    extra_json: {
      tone: VALID_TONES.has(config.tone) ? config.tone : 'info',
      cta_url: safeUrl || null,
      targets: cleanTargets,
      expires_at: config.expiresAt || null,
      controls: {
        pathyEnabled: config.controls.pathyEnabled !== false,
        checkoutMaintenance: config.controls.checkoutMaintenance === true,
        checkoutMaintenanceNote: config.controls.checkoutMaintenanceNote.trim().slice(0, 260),
        supportHotline: config.controls.supportHotline.trim().slice(0, 40),
      },
    },
  });
  if (!row) {
    return { ok: false, error: 'Gagal menyimpan konfigurasi siaran platform. Periksa hak akses admin.' };
  }
  const saved = parsePlatformControlRow(row);
  cachedControl = { value: saved, fetchedAt: Date.now() };
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(SP_PLATFORM_CONTROL_UPDATED, { detail: saved }));
  }
  return { ok: true, data: saved };
}

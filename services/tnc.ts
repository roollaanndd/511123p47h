// services/tnc.ts — Terms & Conditions acceptance service.
//
// Manages user T&C acceptance via the data-gateway edge function.
// Results are cached in localStorage so the T&C modal only appears once
// per user (per app version).

import { callGateway } from './db';
import type { TncRecord } from './dbTypes';

const TC_ACCEPTED_KEY = 'sp_tc_accepted_ids';

/** Cache accepted user IDs in localStorage so we don't hit the gateway on every load. */
export function getCachedTcAcceptedIds(): string[] {
  try {
    const raw = localStorage.getItem(TC_ACCEPTED_KEY);
    if (!raw) return [];
    return JSON.parse(raw);
  } catch {
    return [];
  }
}

export function cacheTcAcceptedId(userId: string): void {
  try {
    const ids = getCachedTcAcceptedIds();
    if (!ids.includes(userId)) {
      ids.push(userId);
      localStorage.setItem(TC_ACCEPTED_KEY, JSON.stringify(ids));
    }
  } catch {
    // localStorage may be blocked in private browsing — ignore silently
  }
}

export function isTcCachedLocally(userId: string): boolean {
  return getCachedTcAcceptedIds().includes(userId);
}

/** Check if a user has accepted the T&C (via gateway + localStorage fallback). */
export async function getUserTcStatus(userId: string): Promise<boolean> {
  // LocalStorage cache first — avoids unnecessary gateway calls
  if (isTcCachedLocally(userId)) return true;

  try {
    const { data, error } = await callGateway('get_tc_acceptance', { user_id: userId });
    if (error || !data) return false;
    return data.accepted === true;
  } catch {
    return false;
  }
}

/** Record T&C acceptance for a user (via gateway + localStorage cache). */
export async function recordTcAcceptance(userId: string): Promise<string | null> {
  try {
    const { data, error } = await callGateway('accept_tc', { user_id: userId });
    if (error) return null;

    const reference = data?.reference_number ?? `TC-${userId}-${Date.now()}`;
    cacheTcAcceptedId(userId);
    return reference;
  } catch {
    return null;
  }
}

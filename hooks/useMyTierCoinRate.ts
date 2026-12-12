import { useEffect, useState } from 'react';
import { getMyTierProgress } from '../services/supabaseService';
import { resolveTierCoinRate } from '../supabase/functions/_shared/agentEarnings';
import { useTierDefinitions } from './useTierDefinitions';

// v2.21.1 — koin SurePath hanya mengikuti tarif koin tier agen (diatur di
// Admin → Tier & Promo). Hook ini memberi tarif tier si pemanggil untuk
// estimasi koin di layar beli; angka akhirnya tetap dihitung server saat
// order dibuat (create_policy_order), jadi estimasi tidak bisa dimanipulasi.
let cachedCode: string | null | undefined;
let inflight: Promise<string | null> | null = null;

function loadMyTierCode(): Promise<string | null> {
  if (cachedCode !== undefined) return Promise.resolve(cachedCode);
  if (!inflight) {
    // Promise.resolve().then: kegagalan sinkron juga jatuh ke .catch (estimasi = 0).
    inflight = Promise.resolve().then(() => getMyTierProgress())
      .then((p) => { cachedCode = p?.currentTier?.code ?? null; inflight = null; return cachedCode; })
      .catch(() => { inflight = null; return null; });
  }
  return inflight;
}

export function invalidateMyTierCoinRate(): void {
  cachedCode = undefined;
  inflight = null;
}

/** Tarif koin (0..1) dari tier agen yang sedang login. Tier tak dikenal → tier default. */
export function useMyTierCoinRate(enabled = true): number {
  const { tiers } = useTierDefinitions();
  const [code, setCode] = useState<string | null>(cachedCode ?? null);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    loadMyTierCode().then((c) => { if (!cancelled) setCode(c); });
    return () => { cancelled = true; };
  }, [enabled]);

  if (!enabled) return 0;
  return resolveTierCoinRate(tiers, code);
}

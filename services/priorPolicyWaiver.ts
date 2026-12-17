/**
 * v2.49.0 — "Masih punya copy polis sebelumnya?"
 *
 * Logikanya dipakai bersama wizard Agent App dan data-gateway, jadi tinggal di
 * supabase/functions/_shared/priorPolicyWaiver.ts. Berkas ini meneruskannya.
 */
export {
  DEFAULT_PRIOR_POLICY_INSURER,
  cleanInsurerList,
  cleanPriorInsurerName,
  effectivePriorInsurer,
  isDefaultPriorPolicyInsurer,
  matchAcceptedPriorInsurer,
  priorPolicySkipsPhotos,
  resolvePriorPolicyWaiver,
  sanitizePriorPolicyWaiver,
  type PriorPolicyProduct,
  type PriorPolicyWaiverConfig,
  type UwPriorPolicyWaiver,
} from '../supabase/functions/_shared/priorPolicyWaiver';

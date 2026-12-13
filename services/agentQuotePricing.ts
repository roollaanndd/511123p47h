/**
 * Insurer-specific quote adjustments for the agent's indicative motor quotation.
 *
 * The underlying vehicle tariff is calculated by the shared OJK rate engine.
 * Insurer product configuration then supplies its own policy cost, stamp duty,
 * commission-funded discount ceiling and product eligibility. This mirrors the
 * existing VehicleUnderwritingWizard rules; it does not invent a separate rate.
 */
import { applyInsurerFees } from './insurerFees';

export interface InsurerQuotePricingConfig {
  base_commission_rate?: number | null;
  max_discount_rate?: number | null;
  policy_cost?: number | null;
  stamp_duty?: number | null;
}

export interface VehiclePremiumInput {
  total: number;
  basePremium: number;
  addonPremium: number;
  adminFee: number;
  stampDuty: number;
  rate: number;
  addonsDetail: Record<string, number>;
}

export interface InsurerQuotePricing {
  /** Premi dasar + perluasan (tanpa biaya polis & materai). */
  tariffPremium: number;
  policyCost: number;
  insurerStampDuty: number;
  grossPremium: number;
  discountCapRate: number;
  discountRate: number;
  discountAmount: number;
  totalPremium: number;
}

const finiteNonNegative = (value: unknown): number => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? Math.max(0, parsed) : 0;
};

/** Keep the quote discount within the same commission-funded cap as underwriting. */
export function getInsurerQuoteDiscountCapPercent(config: InsurerQuotePricingConfig): number {
  const commissionRate = Math.min(0.25, finiteNonNegative(config.base_commission_rate));
  const configuredDiscount = finiteNonNegative(config.max_discount_rate);
  return Math.min(25, Math.max(0, Math.min(configuredDiscount, commissionRate)) * 100);
}

/**
 * Calculates the quote total with the same rules as the purchase flow
 * (VehicleUnderwritingWizard + create_policy_order):
 *  - insurer policy cost / stamp duty REPLACE the OJK default admin fee and
 *    stamp duty when configured (applyInsurerFees), so the quote never shows
 *    two stamp duties;
 *  - v2.28.0: the commission-funded discount applies to the premium only
 *    (base + extensions), the same base the server uses for commission and
 *    coins; policy cost and stamp duty are never discounted.
 */
export function calculateInsurerQuotePricing(
  breakdown: VehiclePremiumInput,
  config: InsurerQuotePricingConfig,
  requestedDiscountPercent: number,
): InsurerQuotePricing {
  const safe = {
    adminFee: finiteNonNegative(breakdown.adminFee),
    stampDuty: finiteNonNegative(breakdown.stampDuty),
    total: finiteNonNegative(breakdown.total),
  };
  const withFees = applyInsurerFees(safe, config);
  const tariffPremium = Math.max(0, safe.total - safe.adminFee - safe.stampDuty);
  const discountCapRate = getInsurerQuoteDiscountCapPercent(config) / 100;
  const requestedRate = Math.min(25, Math.max(0, finiteNonNegative(requestedDiscountPercent))) / 100;
  const discountRate = Math.min(requestedRate, discountCapRate);
  const grossPremium = withFees.total;
  const discountAmount = Math.round(tariffPremium * discountRate);

  return {
    tariffPremium,
    policyCost: withFees.adminFee,
    insurerStampDuty: withFees.stampDuty,
    grossPremium,
    discountCapRate,
    discountRate,
    discountAmount,
    totalPremium: Math.max(0, grossPremium - discountAmount),
  };
}

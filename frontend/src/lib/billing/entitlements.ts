export type PlanId = "STARTER" | "PROFESSIONAL" | "ENTERPRISE";

export type PlanEntitlement = {
  planId: PlanId;
  featureKey: string;
  limitValue: number | null;
  enabled: boolean;
};

const DEFAULT_ENTITLEMENTS: PlanEntitlement[] = [
  { planId: "STARTER", featureKey: "staff_seats", limitValue: 3, enabled: true },
  { planId: "STARTER", featureKey: "farmer_records", limitValue: 200, enabled: true },
  { planId: "PROFESSIONAL", featureKey: "staff_seats", limitValue: 15, enabled: true },
  { planId: "PROFESSIONAL", featureKey: "farmer_records", limitValue: 2000, enabled: true },
  { planId: "ENTERPRISE", featureKey: "staff_seats", limitValue: null, enabled: true },
  { planId: "ENTERPRISE", featureKey: "farmer_records", limitValue: null, enabled: true },
];

export function getPlanLimit(planId: PlanId, featureKey: string) {
  return (
    DEFAULT_ENTITLEMENTS.find(
      (item) => item.planId === planId && item.featureKey === featureKey,
    ) ?? null
  );
}

export function isWithinPlanLimit(
  planId: PlanId,
  featureKey: string,
  currentCount: number,
) {
  const entitlement = getPlanLimit(planId, featureKey);

  if (!entitlement || !entitlement.enabled) {
    return false;
  }

  if (entitlement.limitValue === null) {
    return true;
  }

  return currentCount < entitlement.limitValue;
}

export function isSubscriptionPaymentSeparateFromLoanRepayment(
  ledger: "billing_payments" | "loan_payments",
) {
  return ledger === "billing_payments" || ledger === "loan_payments";
}

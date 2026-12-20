export const FARMER_CONSENT_SCOPES = [
  "PROFILE",
  "FARM_DETAILS",
  "APPLICATION_STATUS",
  "LOAN_DETAILS",
  "REPAYMENT_HISTORY",
  "CREDIT_PASSPORT",
] as const;

export const FARMER_CONSENT_LABELS = {
  en: {
    PROFILE: "Profile",
    FARM_DETAILS: "Farm details",
    APPLICATION_STATUS: "Application status",
    LOAN_DETAILS: "Loan details",
    REPAYMENT_HISTORY: "Repayment history",
    CREDIT_PASSPORT: "Credit Passport",
  },
  sw: {
    PROFILE: "Wasifu",
    FARM_DETAILS: "Maelezo ya shamba",
    APPLICATION_STATUS: "Hali ya ombi",
    LOAN_DETAILS: "Maelezo ya mkopo",
    REPAYMENT_HISTORY: "Historia ya marejesho",
    CREDIT_PASSPORT: "Pasipoti ya Mkopo",
  },
} as const;

export type FarmerConsentScope = (typeof FARMER_CONSENT_SCOPES)[number];

export function isFarmerConsentScope(value: string): value is FarmerConsentScope {
  return FARMER_CONSENT_SCOPES.includes(value as FarmerConsentScope);
}

export function hasRequiredConsentScopes(scopes: string[]) {
  return (
    scopes.length > 0 &&
    scopes.every(isFarmerConsentScope) &&
    new Set(scopes).size === scopes.length
  );
}

export function canActivateFarmerLink(input: {
  farmerAuthenticated: boolean;
  explicitDecision: "APPROVED" | "REJECTED" | null;
  invitationExpired: boolean;
  matchedPersonalDetailsOnly: boolean;
}) {
  if (input.matchedPersonalDetailsOnly) {
    return false;
  }

  return (
    input.farmerAuthenticated &&
    input.explicitDecision === "APPROVED" &&
    !input.invitationExpired
  );
}

export function farmerVisibleLoanFields() {
  return [
    "loan_id",
    "organisation_id",
    "organisation_name",
    "principal",
    "total_repayment",
    "status",
    "start_date",
  ] as const;
}

export function isLenderOnlyUnderwritingField(field: string) {
  return [
    "expected_revenue",
    "total_expenses",
    "net_farm_income",
    "repayment_coverage",
    "prob_high_yield",
    "decision_reason",
    "override_justification",
    "review_comment",
  ].includes(field);
}

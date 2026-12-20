export type MobileAccountDestination =
  | "login"
  | "platform"
  | "lender"
  | "farmer"
  | "application"
  | "onboarding";

export function resolveMobileAccountDestination(input: {
  isAuthenticated: boolean;
  isPlatformAdmin: boolean;
  hasActiveOrganisationMembership: boolean;
  hasFarmerAccount: boolean;
}): MobileAccountDestination {
  if (!input.isAuthenticated) return "login";
  if (input.isPlatformAdmin) return "platform";
  if (input.hasActiveOrganisationMembership) return "lender";
  if (input.hasFarmerAccount) return "farmer";
  return "onboarding";
}

export function canMobileUserRecordLoanPayment(role: string) {
  return role === "ORG_ADMIN" || role === "LOAN_MANAGER";
}

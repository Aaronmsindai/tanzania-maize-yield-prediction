import { describe, expect, it } from "vitest";
import {
  canMobileUserRecordLoanPayment,
  resolveMobileAccountDestination,
} from "../../../../mobile/src/lib/account-routing";

describe("mobile shared account routing", () => {
  it("keeps farmer accounts separate from lender memberships", () => {
    expect(
      resolveMobileAccountDestination({
        isAuthenticated: true,
        isPlatformAdmin: false,
        hasActiveOrganisationMembership: false,
        hasFarmerAccount: true,
      }),
    ).toBe("farmer");
  });

  it("allows loan payment recording only for authorised lender roles", () => {
    expect(canMobileUserRecordLoanPayment("LOAN_MANAGER")).toBe(true);
    expect(canMobileUserRecordLoanPayment("AUDITOR")).toBe(false);
  });
});

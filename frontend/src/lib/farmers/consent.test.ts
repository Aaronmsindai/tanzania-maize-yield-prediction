import { describe, expect, it } from "vitest";
import {
  canActivateFarmerLink,
  farmerVisibleLoanFields,
  hasRequiredConsentScopes,
  isLenderOnlyUnderwritingField,
} from "./consent";

describe("farmer-authorised linking", () => {
  it("never activates a link from matching personal details alone", () => {
    expect(
      canActivateFarmerLink({
        farmerAuthenticated: true,
        explicitDecision: null,
        invitationExpired: false,
        matchedPersonalDetailsOnly: true,
      }),
    ).toBe(false);
  });

  it("requires farmer authentication and explicit approval", () => {
    expect(
      canActivateFarmerLink({
        farmerAuthenticated: false,
        explicitDecision: "APPROVED",
        invitationExpired: false,
        matchedPersonalDetailsOnly: false,
      }),
    ).toBe(false);

    expect(
      canActivateFarmerLink({
        farmerAuthenticated: true,
        explicitDecision: "APPROVED",
        invitationExpired: false,
        matchedPersonalDetailsOnly: false,
      }),
    ).toBe(true);
  });

  it("requires at least one valid consent scope", () => {
    expect(hasRequiredConsentScopes([])).toBe(false);
    expect(hasRequiredConsentScopes(["UNDERWRITING"])).toBe(false);
    expect(hasRequiredConsentScopes(["PROFILE", "CREDIT_PASSPORT"])).toBe(true);
    expect(hasRequiredConsentScopes(["PROFILE", "PROFILE"])).toBe(false);
    expect(hasRequiredConsentScopes(["LOAN_DETAILS"])).toBe(true);
  });

  it("keeps underwriting fields out of the farmer-visible loan contract", () => {
    expect(farmerVisibleLoanFields()).not.toContain("expected_revenue");
    expect(isLenderOnlyUnderwritingField("review_comment")).toBe(true);
    expect(isLenderOnlyUnderwritingField("principal")).toBe(false);
  });
});

import { describe, expect, it } from "vitest";
import { resolveAccountDestination } from "./routing";

describe("account routing isolation", () => {
  it("keeps organisation applicants out of the lender workspace", () => {
    expect(
      resolveAccountDestination({
        isAuthenticated: true,
        isPlatformAdmin: false,
        hasActiveOrganisationMembership: false,
        hasFarmerAccount: false,
        organisationApplicationStatus: "PENDING",
        hasPendingJoinRequest: false,
      }),
    ).toBe("/account/application");
  });

  it("keeps platform administrators on the platform console by default", () => {
    expect(
      resolveAccountDestination({
        isAuthenticated: true,
        isPlatformAdmin: true,
        hasActiveOrganisationMembership: true,
        hasFarmerAccount: false,
        organisationApplicationStatus: null,
        hasPendingJoinRequest: false,
      }),
    ).toBe("/platform");
  });

  it("does not grant workspace access from a farmer account alone", () => {
    expect(
      resolveAccountDestination({
        isAuthenticated: true,
        isPlatformAdmin: false,
        hasActiveOrganisationMembership: false,
        hasFarmerAccount: true,
        organisationApplicationStatus: null,
        hasPendingJoinRequest: false,
      }),
    ).toBe("/farmer");
  });
});

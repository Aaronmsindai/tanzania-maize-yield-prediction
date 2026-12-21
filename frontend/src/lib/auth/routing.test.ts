import { describe, expect, it } from "vitest";
import {
  canAccessLenderWorkspace,
  canAccessPlatformConsole,
  canReviewOrganisationApplications,
  isMissingRelationOrFunction,
  resolveAccountDestination,
} from "./routing";

const signedOut = {
  isAuthenticated: false,
  isPlatformAdmin: false,
  hasActiveOrganisationMembership: false,
  hasFarmerAccount: false,
  organisationApplicationStatus: null,
  hasPendingJoinRequest: false,
};

describe("resolveAccountDestination", () => {
  it("sends signed-out users to login", () => {
    expect(resolveAccountDestination(signedOut)).toBe("/login");
  });

  it("sends platform administrators to the platform console", () => {
    expect(
      resolveAccountDestination({
        ...signedOut,
        isAuthenticated: true,
        isPlatformAdmin: true,
      }),
    ).toBe("/platform");
  });

  it("does not treat organisation membership as platform administration", () => {
    expect(
      resolveAccountDestination({
        ...signedOut,
        isAuthenticated: true,
        hasActiveOrganisationMembership: true,
      }),
    ).toBe("/workspace");
  });

  it("sends lender staff with membership to the organisation workspace", () => {
    expect(
      resolveAccountDestination({
        ...signedOut,
        isAuthenticated: true,
        hasActiveOrganisationMembership: true,
        organisationApplicationStatus: "APPROVED",
      }),
    ).toBe("/workspace");
  });

  it("sends future farmer accounts to the farmer portal placeholder", () => {
    expect(
      resolveAccountDestination({
        ...signedOut,
        isAuthenticated: true,
        hasFarmerAccount: true,
      }),
    ).toBe("/farmer");
  });

  it("sends pending organisation applicants to the application status page", () => {
    expect(
      resolveAccountDestination({
        ...signedOut,
        isAuthenticated: true,
        organisationApplicationStatus: "PENDING",
      }),
    ).toBe("/account/application");
  });

  it("sends rejected organisation applicants to the application status page", () => {
    expect(
      resolveAccountDestination({
        ...signedOut,
        isAuthenticated: true,
        organisationApplicationStatus: "REJECTED",
      }),
    ).toBe("/account/application");
  });

  it("sends users with a pending join request to the access-request page", () => {
    expect(
      resolveAccountDestination({
        ...signedOut,
        isAuthenticated: true,
        hasPendingJoinRequest: true,
      }),
    ).toBe("/account/access-request");
  });

  it("sends authenticated users with no account path to onboarding", () => {
    expect(
      resolveAccountDestination({
        ...signedOut,
        isAuthenticated: true,
      }),
    ).toBe("/onboarding");
  });

  it("prefers lender membership over a farmer account", () => {
    expect(
      resolveAccountDestination({
        ...signedOut,
        isAuthenticated: true,
        hasActiveOrganisationMembership: true,
        hasFarmerAccount: true,
      }),
    ).toBe("/workspace");
  });
});

describe("permission helpers", () => {
  it("allows only authenticated platform administrators into the console", () => {
    expect(
      canAccessPlatformConsole({
        isAuthenticated: true,
        isPlatformAdmin: true,
      }),
    ).toBe(true);

    expect(
      canAccessPlatformConsole({
        isAuthenticated: true,
        isPlatformAdmin: false,
      }),
    ).toBe(false);

    expect(
      canReviewOrganisationApplications({
        isAuthenticated: false,
        isPlatformAdmin: true,
      }),
    ).toBe(false);
  });

  it("allows the lender workspace only with an active organisation membership", () => {
    expect(
      canAccessLenderWorkspace({
        isAuthenticated: true,
        hasActiveOrganisationMembership: true,
      }),
    ).toBe(true);

    expect(
      canAccessLenderWorkspace({
        isAuthenticated: true,
        hasActiveOrganisationMembership: false,
      }),
    ).toBe(false);
  });

  it("treats a missing platform-admin function as unavailable, not as authority", () => {
    expect(
      isMissingRelationOrFunction(
        { code: "PGRST202", message: "Could not find the function is_platform_admin" },
        "is_platform_admin",
      ),
    ).toBe(true);
  });
});

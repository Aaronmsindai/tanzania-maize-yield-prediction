import { describe, expect, it } from "vitest";
import { resolveOrganisationMemberships } from "./membership";

const memberships = [
  {
    organisation_id: "org-a",
    role: "CREDIT_OFFICER",
    status: "ACTIVE",
  },
  {
    organisation_id: "org-b",
    role: "ORG_ADMIN",
    status: "ACTIVE",
  },
  {
    organisation_id: "org-c",
    role: "ORG_ADMIN",
    status: "SUSPENDED",
  },
];

const organisations = [
  { id: "org-a", name: "Organisation A", status: "ACTIVE" },
  { id: "org-b", name: "Organisation B", status: "ACTIVE" },
  { id: "org-c", name: "Organisation C", status: "ACTIVE" },
  { id: "org-d", name: "Organisation D", status: "SUSPENDED" },
];

describe("resolveOrganisationMemberships", () => {
  it("returns only active memberships in active organisations", () => {
    const result = resolveOrganisationMemberships(
      memberships,
      organisations
    );

    expect(result.memberships).toHaveLength(2);
    expect(
      result.memberships.map((item) => item.organisationId)
    ).toEqual(["org-a", "org-b"]);
  });

  it("selects the requested organisation when membership is valid", () => {
    const result = resolveOrganisationMemberships(
      memberships,
      organisations,
      "org-b"
    );

    expect(result.selectedMembership).toEqual({
      organisationId: "org-b",
      organisationName: "Organisation B",
      role: "ORG_ADMIN",
    });
  });

  it("falls back to the first valid membership for a stale cookie", () => {
    const result = resolveOrganisationMemberships(
      memberships,
      organisations,
      "org-d"
    );

    expect(result.selectedMembership?.organisationId).toBe("org-a");
  });

  it("returns no selected organisation when no valid membership exists", () => {
    const result = resolveOrganisationMemberships(
      [],
      organisations,
      "org-a"
    );

    expect(result.memberships).toEqual([]);
    expect(result.selectedMembership).toBeNull();
  });
});

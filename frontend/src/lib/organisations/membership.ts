export type MembershipRecord = {
  organisation_id: string;
  role: string;
  status: string;
};

export type OrganisationRecord = {
  id: string;
  name: string;
  status: string;
};

export type ValidMembership = {
  organisationId: string;
  organisationName: string;
  role: string;
};

export function resolveOrganisationMemberships(
  memberships: MembershipRecord[],
  organisations: OrganisationRecord[],
  requestedOrganisationId?: string
) {
  const activeOrganisations = organisations.filter(
    (organisation) => organisation.status === "ACTIVE"
  );

  const validMemberships: ValidMembership[] = memberships
    .filter((membership) => membership.status === "ACTIVE")
    .flatMap((membership) => {
      const organisation = activeOrganisations.find(
        (item) => item.id === membership.organisation_id
      );

      return organisation
        ? [{
            organisationId: organisation.id,
            organisationName: organisation.name,
            role: membership.role,
          }]
        : [];
    });

  const selectedMembership =
    validMemberships.find(
      (membership) =>
        membership.organisationId === requestedOrganisationId
    ) ?? validMemberships[0];

  return {
    memberships: validMemberships,
    selectedMembership: selectedMembership ?? null,
  };
}

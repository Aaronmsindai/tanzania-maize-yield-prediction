export type ApplicationStatus = "PENDING" | "APPROVED" | "REJECTED";

export type AccountDestination =
  | "/login"
  | "/platform"
  | "/workspace"
  | "/farmer"
  | "/account/application"
  | "/account/access-request"
  | "/onboarding";

export type AccountRoutingInput = {
  isAuthenticated: boolean;
  isPlatformAdmin: boolean;
  hasActiveOrganisationMembership: boolean;
  hasFarmerAccount: boolean;
  organisationApplicationStatus: ApplicationStatus | null;
  hasPendingJoinRequest: boolean;
};

export function resolveAccountDestination(
  input: AccountRoutingInput,
): AccountDestination {
  if (!input.isAuthenticated) {
    return "/login";
  }

  if (input.isPlatformAdmin) {
    return "/platform";
  }

  if (input.hasActiveOrganisationMembership) {
    return "/workspace";
  }

  if (input.hasFarmerAccount) {
    return "/farmer";
  }

  if (
    input.organisationApplicationStatus === "PENDING" ||
    input.organisationApplicationStatus === "REJECTED" ||
    input.organisationApplicationStatus === "APPROVED"
  ) {
    return "/account/application";
  }

  if (input.hasPendingJoinRequest) {
    return "/account/access-request";
  }

  return "/onboarding";
}

export function canAccessPlatformConsole(input: {
  isAuthenticated: boolean;
  isPlatformAdmin: boolean;
}) {
  return input.isAuthenticated && input.isPlatformAdmin;
}

export function canReviewOrganisationApplications(input: {
  isAuthenticated: boolean;
  isPlatformAdmin: boolean;
}) {
  return canAccessPlatformConsole(input);
}

export function canAccessLenderWorkspace(input: {
  isAuthenticated: boolean;
  hasActiveOrganisationMembership: boolean;
}) {
  return input.isAuthenticated && input.hasActiveOrganisationMembership;
}

export function isFarmerAccountTableUnavailable(error: {
  code?: string;
  message?: string;
} | null) {
  return isMissingRelationOrFunction(error, "farmer_accounts");
}

export function isMissingRelationOrFunction(
  error: {
    code?: string;
    message?: string;
  } | null,
  name: string,
) {
  if (!error) {
    return false;
  }

  const message = (error.message ?? "").toLowerCase();
  const target = name.toLowerCase();

  return (
    error.code === "42P01" ||
    error.code === "42883" ||
    error.code === "PGRST202" ||
    error.code === "PGRST205" ||
    message.includes(target)
  );
}

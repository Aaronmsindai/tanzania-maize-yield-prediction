import "server-only";

import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import {
  isFarmerAccountTableUnavailable,
  isMissingRelationOrFunction,
  resolveAccountDestination,
  type AccountDestination,
  type ApplicationStatus,
} from "@/lib/auth/routing";

export type OrganisationApplicationRecord = {
  id: string;
  applicant_user_id: string;
  proposed_name: string;
  proposed_slug: string;
  proposed_country: string;
  status: ApplicationStatus;
  organisation_id: string | null;
  created_at: string;
  reviewed_at: string | null;
};

export type AccountContext = {
  userId: string;
  isPlatformAdmin: boolean;
  hasActiveOrganisationMembership: boolean;
  hasFarmerAccount: boolean;
  organisationApplication: OrganisationApplicationRecord | null;
  hasPendingJoinRequest: boolean;
  destination: AccountDestination;
};

function asApplicationStatus(value: string | null | undefined): ApplicationStatus | null {
  if (value === "PENDING" || value === "APPROVED" || value === "REJECTED") {
    return value;
  }

  return null;
}

export const loadAccountContext = cache(async (): Promise<AccountContext | null> => {
  const supabase = await createClient();

  const { data: claimsData, error: claimsError } =
    await supabase.auth.getClaims();

  const userId = claimsData?.claims?.sub;

  if (claimsError || typeof userId !== "string") {
    return null;
  }

  const { data: isPlatformAdmin, error: platformAdminError } =
    await supabase.rpc("is_platform_admin");

  if (
    platformAdminError &&
    !isMissingRelationOrFunction(platformAdminError, "is_platform_admin")
  ) {
    throw new Error("Unable to verify platform administrator access.");
  }

  const { data: memberships, error: membershipError } = await supabase
    .from("organisation_members")
    .select("organisation_id, status")
    .eq("user_id", userId)
    .eq("status", "ACTIVE");

  if (membershipError) {
    throw new Error("Unable to verify organisation memberships.");
  }

  let hasActiveOrganisationMembership = false;

  if (memberships?.length) {
    const organisationIds = memberships.map(
      (membership) => membership.organisation_id,
    );

    const { data: organisations, error: organisationError } = await supabase
      .from("organisations")
      .select("id, status")
      .in("id", organisationIds)
      .eq("status", "ACTIVE");

    if (organisationError) {
      throw new Error("Unable to verify organisation status.");
    }

    hasActiveOrganisationMembership = Boolean(organisations?.length);
  }

  const { data: applications, error: applicationError } = await supabase
    .from("organisation_applications")
    .select(
      "id, applicant_user_id, proposed_name, proposed_slug, proposed_country, status, organisation_id, created_at, reviewed_at",
    )
    .eq("applicant_user_id", userId)
    .order("created_at", { ascending: false })
    .limit(1);

  if (
    applicationError &&
    !isMissingRelationOrFunction(
      applicationError,
      "organisation_applications",
    )
  ) {
    throw new Error("Unable to load organisation application status.");
  }

  const latestApplication = applicationError
    ? null
    : applications?.[0] ?? null;
  const organisationApplication = latestApplication
    ? {
        ...latestApplication,
        status: asApplicationStatus(latestApplication.status) ?? "PENDING",
      }
    : null;

  const { data: joinRequests, error: joinRequestError } = await supabase
    .from("organisation_join_requests")
    .select("id, status")
    .eq("user_id", userId)
    .eq("status", "PENDING")
    .limit(1);

  if (joinRequestError) {
    throw new Error("Unable to load organisation access requests.");
  }

  let hasFarmerAccount = false;

  const farmerAccountResult = await supabase
    .from("farmer_accounts")
    .select("id")
    .eq("user_id", userId)
    .maybeSingle();

  if (farmerAccountResult.error) {
    if (!isFarmerAccountTableUnavailable(farmerAccountResult.error)) {
      throw new Error("Unable to verify farmer account status.");
    }
  } else {
    hasFarmerAccount = Boolean(farmerAccountResult.data);
  }

  const destination = resolveAccountDestination({
    isAuthenticated: true,
    isPlatformAdmin: platformAdminError ? false : Boolean(isPlatformAdmin),
    hasActiveOrganisationMembership,
    hasFarmerAccount,
    organisationApplicationStatus: organisationApplication?.status ?? null,
    hasPendingJoinRequest: Boolean(joinRequests?.length),
  });

  return {
    userId,
    isPlatformAdmin: platformAdminError ? false : Boolean(isPlatformAdmin),
    hasActiveOrganisationMembership,
    hasFarmerAccount,
    organisationApplication,
    hasPendingJoinRequest: Boolean(joinRequests?.length),
    destination,
  };
});

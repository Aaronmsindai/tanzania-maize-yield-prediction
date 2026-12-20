import "server-only";

import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { loadAccountContext } from "@/lib/auth/account-context";
import { resolveOrganisationMemberships } from "@/lib/organisations/membership";

const ACTIVE_ORGANISATION_COOKIE = "agri_active_organisation";

export const verifySession = cache(async () => {
  const supabase = await createClient();

  const { data: claimsData, error: claimsError } =
    await supabase.auth.getClaims();

  const userId = claimsData?.claims?.sub;

  if (claimsError || typeof userId !== "string") {
    redirect("/login");
  }

  const { data: memberships, error: membershipError } = await supabase
    .from("organisation_members")
    .select("organisation_id, role, status")
    .eq("user_id", userId)
    .eq("status", "ACTIVE");

  if (membershipError) {
    throw new Error("Unable to verify organisation memberships.");
  }

  if (!memberships?.length) {
    const account = await loadAccountContext();
    redirect(account?.destination ?? "/login");
  }

  const organisationIds = memberships.map(
    (membership) => membership.organisation_id,
  );

  const { data: organisations, error: organisationError } =
    await supabase
      .from("organisations")
      .select("id, name, status")
      .in("id", organisationIds)
      .eq("status", "ACTIVE");

  if (organisationError) {
    throw new Error("Unable to verify organisation status.");
  }

  const cookieStore = await cookies();
  const requestedOrganisationId = cookieStore.get(
    ACTIVE_ORGANISATION_COOKIE
  )?.value;

  const {
    memberships: validMemberships,
    selectedMembership,
  } = resolveOrganisationMemberships(
    memberships ?? [],
    organisations ?? [],
    requestedOrganisationId
  );

  if (!selectedMembership) {
    const account = await loadAccountContext();
    redirect(account?.destination ?? "/login");
  }

  return {
    userId,
    memberships: validMemberships,
    organisationId: selectedMembership.organisationId,
    organisationName: selectedMembership.organisationName,
    role: selectedMembership.role,
  };
});

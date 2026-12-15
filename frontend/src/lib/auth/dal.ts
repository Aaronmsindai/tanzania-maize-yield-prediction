import "server-only";

import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export const verifySession = cache(async () => {
  const supabase = await createClient();

  // Verify the authenticated Supabase user.
  const { data: claimsData, error: claimsError } =
    await supabase.auth.getClaims();

  const userId = claimsData?.claims?.sub;

  if (claimsError || typeof userId !== "string") {
    redirect("/login");
  }

  // Retrieve the user's active organisation membership.
  const { data: membership, error: membershipError } =
    await supabase
      .from("organisation_members")
      .select("organisation_id, role")
      .eq("user_id", userId)
      .eq("status", "ACTIVE")
      .maybeSingle();

  if (membershipError) {
    throw new Error("Unable to verify organisation membership.");
  }

  if (!membership) {
    redirect("/access-denied");
  }

  // Confirm that the organisation itself is active.
  const { data: organisation, error: organisationError } =
    await supabase
      .from("organisations")
      .select("id, name")
      .eq("id", membership.organisation_id)
      .eq("status", "ACTIVE")
      .maybeSingle();

  if (organisationError) {
    throw new Error("Unable to verify organisation status.");
  }

  if (!organisation) {
    redirect("/access-denied");
  }

  // Return only the information required by the application.
  return {
    userId,
    organisationId: organisation.id,
    organisationName: organisation.name,
    role: membership.role,
  };
});

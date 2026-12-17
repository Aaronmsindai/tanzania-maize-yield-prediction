import "server-only";

import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export const verifySession = cache(async () => {
  const supabase = await createClient();

  const { data: claimsData, error: claimsError } =
    await supabase.auth.getClaims();

  const userId = claimsData?.claims?.sub;

  if (claimsError || typeof userId !== "string") {
    redirect("/login");
  }

  const { data: membership, error: membershipError } =
    await supabase
      .from("organisation_members")
      .select("organisation_id, role, status")
      .eq("user_id", userId)
      .eq("status", "ACTIVE")
      .maybeSingle();

  if (membershipError) {
    throw new Error("Unable to verify organisation membership.");
  }

  if (!membership) {
    redirect("/access-denied");
  }

  const { data: organisation, error: organisationError } =
    await supabase
      .from("organisations")
      .select("id, name, status")
      .eq("id", membership.organisation_id)
      .eq("status", "ACTIVE")
      .maybeSingle();

  if (organisationError) {
    throw new Error("Unable to verify organisation status.");
  }

  if (!organisation) {
    redirect("/access-denied");
  }

  return {
    userId,
    organisationId: organisation.id,
    organisationName: organisation.name,
    role: membership.role,
  };
});

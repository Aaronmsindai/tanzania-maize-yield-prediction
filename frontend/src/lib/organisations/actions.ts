"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

const ACTIVE_ORGANISATION_COOKIE = "agri_active_organisation";

export async function selectOrganisation(organisationId: string) {
  if (!organisationId || typeof organisationId !== "string") {
    throw new Error("A valid organisation must be selected.");
  }

  const supabase = await createClient();

  const { data: claimsData, error: claimsError } =
    await supabase.auth.getClaims();

  const userId = claimsData?.claims?.sub;

  if (claimsError || typeof userId !== "string") {
    redirect("/login");
  }

  const { data: membership, error: membershipError } = await supabase
    .from("organisation_members")
    .select("organisation_id")
    .eq("user_id", userId)
    .eq("organisation_id", organisationId)
    .eq("status", "ACTIVE")
    .maybeSingle();

  if (membershipError) {
    throw new Error("Unable to verify organisation access.");
  }

  if (!membership) {
    throw new Error(
      "You do not have active membership in that organisation.",
    );
  }

  const { data: organisation, error: organisationError } =
    await supabase
      .from("organisations")
      .select("id")
      .eq("id", organisationId)
      .eq("status", "ACTIVE")
      .maybeSingle();

  if (organisationError) {
    throw new Error("Unable to verify organisation status.");
  }

  if (!organisation) {
    throw new Error("That organisation is not active.");
  }

  const cookieStore = await cookies();

  cookieStore.set(ACTIVE_ORGANISATION_COOKIE, organisationId, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });

  revalidatePath("/", "layout");

  return { success: true };
}

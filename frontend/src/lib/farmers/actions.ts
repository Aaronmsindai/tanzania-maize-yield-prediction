"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { verifySession } from "@/lib/auth/dal";
import { loadAccountContext } from "@/lib/auth/account-context";

export async function registerFarmerAccount(formData: FormData) {
  const supabase = await createClient();
  const { error } = await supabase.rpc("register_farmer_account", {
    p_full_name: String(formData.get("fullName") ?? ""),
    p_phone: String(formData.get("phone") ?? ""),
    p_preferred_language: String(formData.get("language") ?? "en"),
  });

  if (error) {
    throw new Error("Unable to create the farmer account.");
  }

  redirect("/farmer");
}

export async function updateFarmerProfile(formData: FormData) {
  const supabase = await createClient();
  const account = await loadAccountContext();

  if (!account?.hasFarmerAccount) {
    redirect("/continue");
  }

  const { error } = await supabase.rpc("update_own_farmer_profile", {
    p_full_name: String(formData.get("fullName") ?? ""),
    p_phone: String(formData.get("phone") ?? ""),
    p_preferred_language: String(formData.get("language") ?? "en"),
    p_national_id: String(formData.get("nationalId") ?? ""),
    p_date_of_birth: String(formData.get("dateOfBirth") ?? "") || null,
    p_region: String(formData.get("region") ?? ""),
    p_district: String(formData.get("district") ?? ""),
    p_village: String(formData.get("village") ?? ""),
  });

  if (error) {
    throw new Error("Unable to update the farmer profile.");
  }

  revalidatePath("/farmer/profile");
}

export async function respondToFarmerInvitation(formData: FormData) {
  const supabase = await createClient();
  const scopes = formData
    .getAll("scopes")
    .map((value) => String(value))
    .filter(Boolean);

  const { data, error } = await supabase.rpc("respond_to_farmer_link_invitation", {
    p_invitation_token: String(formData.get("token") ?? ""),
    p_decision: String(formData.get("decision") ?? ""),
    p_scopes: scopes.length > 0 ? scopes : undefined,
  });

  if (error) {
    throw new Error("Unable to respond to this invitation.");
  }

  if (data === "EXPIRED") {
    throw new Error("This invitation has expired.");
  }

  revalidatePath("/farmer/links");
}

export async function respondToBoundFarmerInvitation(formData: FormData) {
  const supabase = await createClient();
  const scopes = formData
    .getAll("scopes")
    .map((value) => String(value))
    .filter(Boolean);

  const { data, error } = await supabase.rpc("respond_to_bound_farmer_invitation", {
    p_invitation_id: String(formData.get("invitationId") ?? ""),
    p_decision: String(formData.get("decision") ?? ""),
    p_scopes: scopes.length > 0 ? scopes : undefined,
  });

  if (error) {
    throw new Error("Unable to respond to this invitation.");
  }

  if (data === "EXPIRED") {
    throw new Error("This invitation has expired.");
  }

  revalidatePath("/farmer/links");
}

export async function revokeFarmerLink(linkId: string) {
  const supabase = await createClient();
  const { error } = await supabase.rpc("revoke_farmer_organisation_link", {
    p_link_id: linkId,
  });

  if (error) {
    throw new Error("Unable to revoke this lender link.");
  }

  revalidatePath("/farmer/links");
}

export async function updateFarmerConsentScopes(formData: FormData) {
  const supabase = await createClient();
  const scopes = formData.getAll("scopes").map(String);
  const { error } = await supabase.rpc("update_own_farmer_consent_scopes", {
    p_link_id: String(formData.get("linkId") ?? ""),
    p_scopes: scopes,
  });

  if (error) {
    throw new Error("Unable to update the information shared with this lender.");
  }

  revalidatePath("/farmer/links");
}

export async function createFarmerInvitation(farmerId: number, phone: string) {
  await verifySession();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_farmer_link_invitation", {
    p_organisation_farmer_id: farmerId,
    p_invited_phone: phone,
    p_expires_in_hours: 72,
  });

  if (error) {
    throw new Error("Unable to create a farmer invitation.");
  }

  revalidatePath("/farmers");
  return data;
}

export async function reviewOrganisationFarmer(
  farmerId: number,
  decision: "VERIFIED" | "REJECTED",
) {
  await verifySession();
  const supabase = await createClient();
  const { error } = await supabase.rpc("review_organisation_farmer", {
    p_farmer_id: farmerId,
    p_decision: decision,
  });

  if (error) {
    throw new Error("Unable to review this farmer record.");
  }

  revalidatePath("/farmers");
}

"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { canReviewOrganisationApplications } from "@/lib/auth/routing";

export type PlatformApplicationReview = {
  id: string;
  applicant_user_id: string;
  applicant_name: string | null;
  applicant_email: string | null;
  proposed_name: string;
  proposed_slug: string;
  proposed_country: string;
  status: "PENDING" | "APPROVED" | "REJECTED";
  created_at: string;
};

async function requirePlatformAdmin() {
  const supabase = await createClient();

  const { data: claimsData, error: claimsError } =
    await supabase.auth.getClaims();

  const userId = claimsData?.claims?.sub;

  if (claimsError || typeof userId !== "string") {
    redirect("/login");
  }

  const { data: isPlatformAdmin, error: platformAdminError } =
    await supabase.rpc("is_platform_admin");

  if (platformAdminError) {
    redirect("/continue");
  }

  if (
    !canReviewOrganisationApplications({
      isAuthenticated: true,
      isPlatformAdmin: Boolean(isPlatformAdmin),
    })
  ) {
    redirect("/continue");
  }

  return supabase;
}

export async function listOrganisationApplicationsForReview() {
  const supabase = await requirePlatformAdmin();

  const listing = await supabase.rpc(
    "list_organisation_applications_for_review",
  );

  if (!listing.error && Array.isArray(listing.data)) {
    return listing.data as PlatformApplicationReview[];
  }

  const { data, error } = await supabase
    .from("organisation_applications")
    .select(
      "id, applicant_user_id, proposed_name, proposed_slug, proposed_country, status, created_at",
    )
    .order("created_at", { ascending: true });

  if (error) {
    throw new Error("Unable to load organisation applications.");
  }

  return (data ?? []).map((application) => ({
    ...application,
    applicant_name: null,
    applicant_email: null,
    status: application.status as PlatformApplicationReview["status"],
  }));
}

export async function reviewOrganisationApplication(
  applicationId: string,
  decision: "APPROVED" | "REJECTED",
) {
  if (!applicationId || typeof applicationId !== "string") {
    throw new Error("A valid application must be selected.");
  }

  if (decision !== "APPROVED" && decision !== "REJECTED") {
    throw new Error("Decision must be APPROVED or REJECTED.");
  }

  const supabase = await requirePlatformAdmin();

  const { error } = await supabase.rpc("review_organisation_application", {
    p_application_id: applicationId,
    p_decision: decision,
  });

  if (error) {
    throw new Error("Unable to review this organisation application.");
  }

  revalidatePath("/platform");
  revalidatePath("/platform/applications");

  return { success: true };
}

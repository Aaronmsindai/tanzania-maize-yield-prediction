"use server";

import { revalidatePath } from "next/cache";
import { verifySession } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";

async function requireOrganisationAdmin() {
  const session = await verifySession();

  if (session.role !== "ORG_ADMIN") {
    throw new Error("Organisation administrator permission required.");
  }

  return session;
}

export async function selectOrganisationPlan(formData: FormData) {
  const session = await requireOrganisationAdmin();
  const supabase = await createClient();
  const { error } = await supabase.rpc("select_organisation_plan", {
    p_organisation_id: session.organisationId,
    p_plan_id: String(formData.get("planId") ?? ""),
  });

  if (error) {
    throw new Error("Unable to select this subscription plan.");
  }

  revalidatePath("/billing");
}

export async function requestOrganisationInvoice() {
  const session = await requireOrganisationAdmin();
  const supabase = await createClient();
  const { error } = await supabase.rpc("request_organisation_subscription_invoice", {
    p_organisation_id: session.organisationId,
  });

  if (error) {
    throw new Error("Unable to request a subscription invoice.");
  }

  revalidatePath("/billing");
}

export async function refreshOrganisationSubscription() {
  const session = await requireOrganisationAdmin();
  const supabase = await createClient();
  const { error } = await supabase.rpc("refresh_organisation_subscription_status", {
    p_organisation_id: session.organisationId,
  });

  if (error) {
    throw new Error("Unable to refresh the subscription status.");
  }

  revalidatePath("/billing");
}

export async function cancelOrganisationSubscription() {
  const session = await requireOrganisationAdmin();
  const supabase = await createClient();
  const { error } = await supabase.rpc("cancel_organisation_subscription", {
    p_organisation_id: session.organisationId,
  });

  if (error) {
    throw new Error("Unable to cancel this subscription.");
  }

  revalidatePath("/billing");
}

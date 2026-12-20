"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { loadAccountContext } from "@/lib/auth/account-context";

async function requirePlatformAdmin() {
  const account = await loadAccountContext();

  if (!account) {
    redirect("/login");
  }

  if (!account.isPlatformAdmin) {
    redirect("/continue");
  }

  return createClient();
}

export async function createSubscriptionInvoice(organisationId: string) {
  const supabase = await requirePlatformAdmin();
  const { error } = await supabase.rpc("create_subscription_invoice", {
    p_organisation_id: organisationId,
  });

  if (error) {
    throw new Error("Unable to create a subscription invoice.");
  }

  revalidatePath("/platform/billing");
}

export async function recordSubscriptionPayment(formData: FormData) {
  const supabase = await requirePlatformAdmin();
  const { error } = await supabase.rpc("record_subscription_payment", {
    p_invoice_id: String(formData.get("invoiceId") ?? ""),
    p_amount_tzs: Number(formData.get("amount") ?? 0),
    p_method: String(formData.get("method") ?? ""),
    p_provider_reference: String(formData.get("reference") ?? ""),
  });

  if (error) {
    throw new Error("Unable to record the subscription payment.");
  }

  revalidatePath("/platform/billing");
}

export async function changeOrganisationPlan(formData: FormData) {
  const supabase = await requirePlatformAdmin();
  const { error } = await supabase.rpc("change_organisation_plan", {
    p_organisation_id: String(formData.get("organisationId") ?? ""),
    p_plan_id: String(formData.get("planId") ?? ""),
  });

  if (error) {
    throw new Error("Unable to change the organisation plan.");
  }

  revalidatePath("/platform/billing");
}

"use server";

import { revalidatePath } from "next/cache";
import { verifySession } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";

export async function saveDecisionRules(formData: FormData) {
  const session = await verifySession();

  if (session.role !== "ORG_ADMIN") {
    throw new Error("Only an organisation administrator can change decision rules.");
  }

  const coverage = Number(formData.get("minimumCoverage"));
  const supabase = await createClient();
  const { error } = await supabase.rpc("save_organisation_decision_rules", {
    p_organisation_id: session.organisationId,
    p_minimum_coverage: coverage,
    p_review_overdue: formData.get("reviewOverdue") === "on",
  });

  if (error) {
    throw new Error("Unable to save the organisation review rules.");
  }

  revalidatePath("/intelligence");
}

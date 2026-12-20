"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

export async function submitOwnLoanApplication(formData: FormData) {
  const supabase = await createClient();
  const { error } = await supabase.rpc("submit_own_loan_application", {
    p_organisation_id: String(formData.get("organisationId") ?? ""),
    p_loan_amount: Number(formData.get("amount") ?? 0),
    p_term_months: Number(formData.get("termMonths") ?? 0),
    p_interest_rate: Number(formData.get("interestRate") ?? 0),
    p_expected_revenue: Number(formData.get("revenue") ?? 0),
    p_total_expenses: Number(formData.get("expenses") ?? 0),
    p_loan_purpose: String(formData.get("purpose") ?? ""),
    p_season: String(formData.get("season") ?? ""),
    p_notes: String(formData.get("notes") ?? ""),
  });

  if (error) {
    throw new Error(error.message || "Unable to submit this loan application.");
  }

  revalidatePath("/farmer/loans");
  revalidatePath("/farmer/apply");
}

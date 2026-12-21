"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

function optionalNumber(value: FormDataEntryValue | null) {
  const text = String(value ?? "").trim();
  if (!text) return null;
  const parsed = Number(text);
  return Number.isFinite(parsed) ? parsed : null;
}

export async function submitOwnLoanApplication(formData: FormData) {
  const supabase = await createClient();
  const costs = {
    seeds: optionalNumber(formData.get("seedsCost")),
    fertilizer: optionalNumber(formData.get("fertilizerCost")),
    pesticide: optionalNumber(formData.get("pesticideCost")),
    labour: optionalNumber(formData.get("labourCost")),
    machinery: optionalNumber(formData.get("machineryCost")),
    irrigation: optionalNumber(formData.get("irrigationCost")),
    transport: optionalNumber(formData.get("transportCost")),
    other: optionalNumber(formData.get("otherCost")),
  };
  const breakdown = Object.values(costs).some((value) => value !== null);
  const expenses = breakdown
    ? Object.values(costs).reduce<number>((total, value) => total + (value ?? 0), 0)
    : Number(formData.get("expenses") ?? 0);

  const { error } = await supabase.rpc("submit_own_loan_application", {
    p_organisation_id: String(formData.get("organisationId") ?? ""),
    p_loan_amount: Number(formData.get("amount") ?? 0),
    p_term_months: Number(formData.get("termMonths") ?? 0),
    p_interest_rate: Number(formData.get("interestRate") ?? 0),
    p_expected_revenue: Number(formData.get("revenue") ?? 0),
    p_total_expenses: expenses,
    p_loan_purpose: String(formData.get("purpose") ?? ""),
    p_season: String(formData.get("season") ?? ""),
    p_notes: String(formData.get("notes") ?? ""),
    p_farm_id: String(formData.get("farmId") ?? "") || null,
    p_crop_id: String(formData.get("cropId") ?? "") || null,
    p_seeds_cost: costs.seeds,
    p_fertilizer_cost: costs.fertilizer,
    p_pesticide_cost: costs.pesticide,
    p_labour_cost: costs.labour,
    p_machinery_cost: costs.machinery,
    p_irrigation_cost: costs.irrigation,
    p_transport_cost: costs.transport,
    p_other_cost: costs.other,
  });

  if (error) {
    throw new Error(error.message || "Unable to submit this loan application.");
  }

  revalidatePath("/farmer/loans");
  revalidatePath("/farmer/apply");
}

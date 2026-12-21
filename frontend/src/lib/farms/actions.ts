"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { sumExpenseBreakdown } from "@/lib/farms/expenses";

function expenseFields(formData: FormData) {
  return {
    seeds: optionalNumber(formData.get("seedsCost")),
    fertilizer: optionalNumber(formData.get("fertilizerCost")),
    pesticide: optionalNumber(formData.get("pesticideCost")),
    labour: optionalNumber(formData.get("labourCost")),
    machinery: optionalNumber(formData.get("machineryCost")),
    irrigation: optionalNumber(formData.get("irrigationCost")),
    transport: optionalNumber(formData.get("transportCost")),
    other: optionalNumber(formData.get("otherCost")),
  };
}

async function saveCostBreakdown(
  supabase: Awaited<ReturnType<typeof createClient>>,
  cropId: string,
  formData: FormData,
) {
  const costs = expenseFields(formData);
  if (sumExpenseBreakdown(costs) === null) {
    return;
  }

  const { error } = await supabase.rpc("save_own_crop_cost_breakdown", {
    p_crop_id: cropId,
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
    throw new Error("The crop was saved, but the production-cost breakdown could not be stored.");
  }
}

function optionalNumber(value: FormDataEntryValue | null) {
  const text = String(value ?? "").trim();
  if (!text) {
    return null;
  }

  const parsed = Number(text);
  return Number.isFinite(parsed) ? parsed : null;
}

export async function registerOwnFarm(formData: FormData) {
  const supabase = await createClient();
  const { error } = await supabase.rpc("register_own_farm", {
    p_name: String(formData.get("name") ?? ""),
    p_region: String(formData.get("region") ?? ""),
    p_district: String(formData.get("district") ?? ""),
    p_village: String(formData.get("village") ?? ""),
    p_size_hectares: optionalNumber(formData.get("sizeHectares")),
    p_latitude: optionalNumber(formData.get("latitude")),
    p_longitude: optionalNumber(formData.get("longitude")),
  });

  if (error) {
    throw new Error("Unable to register this farm.");
  }

  const ward = String(formData.get("ward") ?? "").trim();
  if (ward) {
    const { data: farms } = await supabase
      .from("farmer_farms")
      .select("id")
      .order("created_at", { ascending: false })
      .limit(1);
    const farmId = farms?.[0]?.id;
    if (farmId) {
      const { error: wardError } = await supabase.rpc("save_own_farm_ward", {
        p_farm_id: farmId,
        p_ward: ward,
      });
      if (wardError) {
        throw new Error("The farm was saved, but the ward could not be recorded.");
      }
    }
  }

  revalidatePath("/farmer/farms");
}

export async function saveOwnCropCycle(formData: FormData) {
  const supabase = await createClient();
  const { error } = await supabase.rpc("save_own_crop_cycle", {
    p_crop_id: String(formData.get("cropId") ?? ""),
    p_planting_month: optionalNumber(formData.get("plantingMonth")),
    p_expected_harvest_month: optionalNumber(formData.get("harvestMonth")),
    p_expected_harvest_date: String(formData.get("harvestDate") ?? "") || null,
    p_expected_sale_date: String(formData.get("saleDate") ?? "") || null,
    p_other_income: optionalNumber(formData.get("otherIncome")),
    p_existing_obligations: optionalNumber(formData.get("obligations")),
    p_date_basis: "ESTIMATED",
  });

  if (error) {
    throw new Error("Unable to save these seasonal dates.");
  }

  revalidatePath("/farmer/farms");
  revalidatePath("/farmer/loans");
}

export async function updateOwnFarm(formData: FormData) {
  const supabase = await createClient();
  const { error } = await supabase.rpc("update_own_farm", {
    p_farm_id: String(formData.get("farmId") ?? ""),
    p_name: String(formData.get("name") ?? ""),
    p_region: String(formData.get("region") ?? ""),
    p_district: String(formData.get("district") ?? ""),
    p_village: String(formData.get("village") ?? ""),
    p_size_hectares: optionalNumber(formData.get("sizeHectares")),
    p_latitude: optionalNumber(formData.get("latitude")),
    p_longitude: optionalNumber(formData.get("longitude")),
    p_ward: String(formData.get("ward") ?? ""),
  });

  if (error) {
    throw new Error("Unable to update this farm.");
  }

  revalidatePath("/farmer/farms");
}

export async function updateOwnFarmCrop(formData: FormData) {
  const supabase = await createClient();
  const { error } = await supabase.rpc("update_own_farm_crop", {
    p_crop_id: String(formData.get("cropId") ?? ""),
    p_crop: String(formData.get("crop") ?? ""),
    p_season: String(formData.get("season") ?? ""),
    p_planted_on: String(formData.get("plantedOn") ?? "") || null,
    p_harvested_on: String(formData.get("harvestedOn") ?? "") || null,
    p_yield_kg: optionalNumber(formData.get("yieldKg")),
    p_gross_revenue: optionalNumber(formData.get("grossRevenue")),
    p_production_expenses: optionalNumber(formData.get("productionExpenses")),
  });

  if (error) {
    throw new Error("Unable to update this crop record.");
  }

  await saveCostBreakdown(supabase, String(formData.get("cropId") ?? ""), formData);

  revalidatePath("/farmer/farms");
}

export async function addOwnFarmCrop(formData: FormData) {
  const supabase = await createClient();
  const { data: cropId, error } = await supabase.rpc("add_own_farm_crop", {
    p_farm_id: String(formData.get("farmId") ?? ""),
    p_crop: String(formData.get("crop") ?? ""),
    p_season: String(formData.get("season") ?? ""),
    p_planted_on: String(formData.get("plantedOn") ?? "") || null,
    p_harvested_on: String(formData.get("harvestedOn") ?? "") || null,
    p_yield_kg: optionalNumber(formData.get("yieldKg")),
    p_gross_revenue: optionalNumber(formData.get("grossRevenue")),
    p_production_expenses: optionalNumber(formData.get("productionExpenses")),
  });

  if (error || !cropId) {
    throw new Error("Unable to save this crop record.");
  }

  await saveCostBreakdown(supabase, String(cropId), formData);

  revalidatePath("/farmer/farms");
}

"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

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

  revalidatePath("/farmer/farms");
}

export async function addOwnFarmCrop(formData: FormData) {
  const supabase = await createClient();
  const { error } = await supabase.rpc("add_own_farm_crop", {
    p_farm_id: String(formData.get("farmId") ?? ""),
    p_crop: String(formData.get("crop") ?? ""),
    p_season: String(formData.get("season") ?? ""),
    p_planted_on: String(formData.get("plantedOn") ?? "") || null,
    p_harvested_on: String(formData.get("harvestedOn") ?? "") || null,
    p_yield_kg: optionalNumber(formData.get("yieldKg")),
    p_gross_revenue: optionalNumber(formData.get("grossRevenue")),
    p_production_expenses: optionalNumber(formData.get("productionExpenses")),
  });

  if (error) {
    throw new Error("Unable to save this crop record.");
  }

  revalidatePath("/farmer/farms");
}

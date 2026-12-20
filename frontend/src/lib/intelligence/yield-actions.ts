"use server";

import { revalidatePath } from "next/cache";
import { verifySession } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import {
  getYieldModelStatus,
  predictHighYieldProbability,
} from "@/lib/intelligence/yield-model";

function readNumber(formData: FormData, key: string) {
  const value = Number(formData.get(key));
  return Number.isFinite(value) ? value : null;
}

export async function recordYieldAssessment(formData: FormData) {
  const session = await verifySession();

  if (session.role !== "ORG_ADMIN" && session.role !== "CREDIT_OFFICER") {
    throw new Error("Only a credit officer or organisation administrator can record a yield assessment.");
  }

  const status = getYieldModelStatus();
  if (!status.available) {
    throw new Error("The maize yield model is unavailable.");
  }

  const applicationId = readNumber(formData, "applicationId");
  const input = {
    AgYearStart: readNumber(formData, "agYearStart"),
    ReportedArea_ha_: readNumber(formData, "reportedArea"),
    GPS_lat: readNumber(formData, "gpsLat"),
    GPS_lon: readNumber(formData, "gpsLon"),
    L1_GID: String(formData.get("l1Gid") ?? "").trim() || null,
    L2_GID: String(formData.get("l2Gid") ?? "").trim() || null,
    L3_GID: String(formData.get("l3Gid") ?? "").trim() || null,
  };

  if (
    applicationId === null ||
    input.AgYearStart === null ||
    input.ReportedArea_ha_ === null ||
    input.GPS_lat === null ||
    input.GPS_lon === null ||
    !input.L1_GID ||
    !input.L2_GID ||
    !input.L3_GID
  ) {
    throw new Error("Enter the season, area, GPS coordinates, and administrative codes.");
  }

  const probability = predictHighYieldProbability(input);
  if (probability === null) {
    throw new Error("The maize yield model is unavailable.");
  }

  const supabase = await createClient();
  const { data: application, error: applicationError } = await supabase
    .from("loan_applications")
    .select("id, organisation_id")
    .eq("id", applicationId)
    .eq("organisation_id", session.organisationId)
    .maybeSingle();

  if (applicationError || !application) {
    throw new Error("This application is not in the active organisation.");
  }

  const { error } = await supabase.rpc("record_yield_assessment", {
    p_application_id: applicationId,
    p_ag_year_start: input.AgYearStart,
    p_reported_area_ha: input.ReportedArea_ha_,
    p_gps_lat: input.GPS_lat,
    p_gps_lon: input.GPS_lon,
    p_l1_gid: input.L1_GID,
    p_l2_gid: input.L2_GID,
    p_l3_gid: input.L3_GID,
    p_high_yield_probability: probability,
    p_model_version: status.modelVersion,
    p_training_source: status.trainingSource,
  });

  if (error) {
    throw new Error("Unable to record this yield assessment.");
  }

  revalidatePath("/intelligence");
}

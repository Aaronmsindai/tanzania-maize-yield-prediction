import { Suspense } from "react";
import AccountShell from "@/components/auth/account-shell";
import {
  addOwnFarmCrop,
  registerOwnFarm,
  saveOwnCropCycle,
  updateOwnFarm,
  updateOwnFarmCrop,
} from "@/lib/farms/actions";
import { DEFAULT_CROPS } from "@/lib/crops/catalogue";
import { createClient } from "@/lib/supabase/server";
import { getRequestLocale } from "@/lib/i18n/locale";
import { getMessages } from "@/lib/i18n/messages";

export default function FarmerFarmsPage() {
  return (
    <Suspense fallback={<main className="p-8 text-sm">Loading farms...</main>}>
      <FarmerFarmsContent />
    </Suspense>
  );
}

async function FarmerFarmsContent() {
  const locale = await getRequestLocale();
  const copy = getMessages(locale);
  const supabase = await createClient();
  const { data: farms } = await supabase
    .from("farmer_farms")
    .select("id, name, region, district, ward, village, size_hectares, latitude, longitude")
    .order("created_at", { ascending: false });
  const { data: crops } = await supabase
    .from("farmer_farm_crops")
    .select("id, farm_id, crop, season, planted_on, harvested_on, yield_kg, gross_revenue, production_expenses, seeds_cost, fertilizer_cost, pesticide_cost, labour_cost, machinery_cost, irrigation_cost, transport_cost, other_cost")
    .order("created_at", { ascending: false });

  return (
    <AccountShell
      title={copy.farmerFarmsTitle}
      links={[
        { href: "/farmer", label: locale === "sw" ? "Dashibodi" : "Dashboard" },
        { href: "/farmer/profile", label: copy.farmerProfile },
      ]}
    >
      <p className="mb-6 text-sm leading-6 text-[#52645A]">{copy.farmsIntro}</p>

      <form action={registerOwnFarm} className="grid gap-3 md:grid-cols-2">
        <input name="name" required placeholder={copy.farmName} className="rounded-xl border px-3 py-2 text-sm" />
        <input name="sizeHectares" placeholder={copy.farmSize} className="rounded-xl border px-3 py-2 text-sm" />
        <input name="region" placeholder={copy.region} className="rounded-xl border px-3 py-2 text-sm" />
        <input name="district" placeholder={copy.district} className="rounded-xl border px-3 py-2 text-sm" />
        <input name="ward" placeholder={copy.ward} className="rounded-xl border px-3 py-2 text-sm" />
        <input name="village" placeholder={copy.village} className="rounded-xl border px-3 py-2 text-sm" />
        <input name="latitude" placeholder={copy.latitude} className="rounded-xl border px-3 py-2 text-sm" />
        <input name="longitude" placeholder={copy.longitude} className="rounded-xl border px-3 py-2 text-sm" />
        <button className="rounded-xl bg-[#172B25] px-4 py-2 text-sm font-semibold text-white md:col-span-2">
          {copy.registerFarm}
        </button>
      </form>

      <ul className="mt-8 space-y-4">
        {(farms ?? []).map((farm) => {
          const farmCrops = (crops ?? []).filter((crop) => crop.farm_id === farm.id);

          return (
            <li key={farm.id} className="rounded-2xl bg-[#F6F8F7] p-4">
              <p className="font-semibold">{farm.name}</p>
              <p className="mt-1 text-sm text-[#52645A]">
                {[farm.village, farm.ward, farm.district, farm.region].filter(Boolean).join(", ") || copy.locationMissing}
                {farm.size_hectares ? ` · ${farm.size_hectares} ha` : ""}
                {farm.latitude && farm.longitude ? ` · ${farm.latitude}, ${farm.longitude}` : ""}
              </p>
              <form action={updateOwnFarm} className="mt-3 grid gap-2 md:grid-cols-2">
                <input type="hidden" name="farmId" value={farm.id} />
                <input name="name" required defaultValue={farm.name} placeholder={copy.farmName} className="rounded-xl border bg-white px-3 py-2 text-sm" />
                <input name="sizeHectares" defaultValue={farm.size_hectares ?? ""} placeholder={copy.farmSize} className="rounded-xl border bg-white px-3 py-2 text-sm" />
                <input name="region" defaultValue={farm.region ?? ""} placeholder={copy.region} className="rounded-xl border bg-white px-3 py-2 text-sm" />
                <input name="district" defaultValue={farm.district ?? ""} placeholder={copy.district} className="rounded-xl border bg-white px-3 py-2 text-sm" />
                <input name="ward" defaultValue={farm.ward ?? ""} placeholder={copy.ward} className="rounded-xl border bg-white px-3 py-2 text-sm" />
                <input name="village" defaultValue={farm.village ?? ""} placeholder={copy.village} className="rounded-xl border bg-white px-3 py-2 text-sm" />
                <input name="latitude" defaultValue={farm.latitude ?? ""} placeholder={copy.latitude} className="rounded-xl border bg-white px-3 py-2 text-sm" />
                <input name="longitude" defaultValue={farm.longitude ?? ""} placeholder={copy.longitude} className="rounded-xl border bg-white px-3 py-2 text-sm" />
                <button className="rounded-xl border border-[#172B25] px-4 py-2 text-sm font-semibold md:col-span-2">
                  {copy.updateFarm}
                </button>
              </form>
              <ul className="mt-3 space-y-2 text-sm">
                {farmCrops.map((crop) => {
                  const net =
                    crop.gross_revenue !== null && crop.production_expenses !== null
                      ? Number(crop.gross_revenue) - Number(crop.production_expenses)
                      : null;

                  return (
                    <li key={crop.id}>
                      {crop.crop} · {crop.season}
                      {crop.harvested_on ? ` · ${crop.harvested_on}` : ""}
                      {crop.yield_kg !== null ? ` · ${crop.yield_kg} kg` : ""}
                      {net !== null ? ` · TZS ${net.toLocaleString("en-TZ")}` : ` · ${copy.netIncomeMissing}`}
                    </li>
                  );
                })}
              </ul>
              {farmCrops.map((crop) => (
                <form key={`harvest-${crop.id}`} action={updateOwnFarmCrop} className="mt-3 grid gap-2 md:grid-cols-2">
                  <input type="hidden" name="cropId" value={crop.id} />
                  <input type="hidden" name="crop" value={crop.crop} />
                  <input type="hidden" name="season" value={crop.season} />
                  <input name="plantedOn" type="date" defaultValue={crop.planted_on ?? ""} className="rounded-xl border bg-white px-3 py-2 text-sm" />
                  <input name="harvestedOn" type="date" defaultValue={crop.harvested_on ?? ""} className="rounded-xl border bg-white px-3 py-2 text-sm" />
                  <input name="yieldKg" defaultValue={crop.yield_kg ?? ""} placeholder={copy.yieldKg} className="rounded-xl border bg-white px-3 py-2 text-sm" />
                  <input name="grossRevenue" defaultValue={crop.gross_revenue ?? ""} placeholder={copy.grossRevenue} className="rounded-xl border bg-white px-3 py-2 text-sm" />
                  <input name="productionExpenses" defaultValue={crop.production_expenses ?? ""} placeholder={copy.productionExpenses} className="rounded-xl border bg-white px-3 py-2 text-sm" />
                  <input name="seedsCost" defaultValue={crop.seeds_cost ?? ""} placeholder={copy.seedsCost} className="rounded-xl border bg-white px-3 py-2 text-sm" />
                  <input name="fertilizerCost" defaultValue={crop.fertilizer_cost ?? ""} placeholder={copy.fertilizerCost} className="rounded-xl border bg-white px-3 py-2 text-sm" />
                  <input name="pesticideCost" defaultValue={crop.pesticide_cost ?? ""} placeholder={copy.pesticideCost} className="rounded-xl border bg-white px-3 py-2 text-sm" />
                  <input name="labourCost" defaultValue={crop.labour_cost ?? ""} placeholder={copy.labourCost} className="rounded-xl border bg-white px-3 py-2 text-sm" />
                  <input name="machineryCost" defaultValue={crop.machinery_cost ?? ""} placeholder={copy.machineryCost} className="rounded-xl border bg-white px-3 py-2 text-sm" />
                  <input name="irrigationCost" defaultValue={crop.irrigation_cost ?? ""} placeholder={copy.irrigationCost} className="rounded-xl border bg-white px-3 py-2 text-sm" />
                  <input name="transportCost" defaultValue={crop.transport_cost ?? ""} placeholder={copy.transportCost} className="rounded-xl border bg-white px-3 py-2 text-sm" />
                  <input name="otherCost" defaultValue={crop.other_cost ?? ""} placeholder={copy.otherCost} className="rounded-xl border bg-white px-3 py-2 text-sm" />
                  <button className="rounded-xl border px-4 py-2 text-sm font-semibold md:col-span-2">
                    {copy.updateHarvest}
                  </button>
                </form>
              ))}
              {farmCrops.map((crop) => (
                <form key={`cycle-${crop.id}`} action={saveOwnCropCycle} className="mt-3 grid gap-2 md:grid-cols-2">
                  <input type="hidden" name="cropId" value={crop.id} />
                  <input name="plantingMonth" placeholder={copy.plantingMonth} className="rounded-xl border bg-white px-3 py-2 text-sm" />
                  <input name="harvestMonth" placeholder={copy.harvestMonth} className="rounded-xl border bg-white px-3 py-2 text-sm" />
                  <input name="harvestDate" type="date" className="rounded-xl border bg-white px-3 py-2 text-sm" />
                  <input name="saleDate" type="date" className="rounded-xl border bg-white px-3 py-2 text-sm" />
                  <input name="otherIncome" placeholder={copy.otherIncome} className="rounded-xl border bg-white px-3 py-2 text-sm" />
                  <input name="obligations" placeholder={copy.obligations} className="rounded-xl border bg-white px-3 py-2 text-sm" />
                  <button className="rounded-xl border px-4 py-2 text-sm font-semibold md:col-span-2">
                    {copy.saveSeasonalDates}
                  </button>
                </form>
              ))}
              <form action={addOwnFarmCrop} className="mt-4 grid gap-2 md:grid-cols-2">
                <input type="hidden" name="farmId" value={farm.id} />
                <select name="crop" required className="rounded-xl border bg-white px-3 py-2 text-sm">
                  <option value="">{copy.crop}</option>
                  {DEFAULT_CROPS.map((cropName) => (
                    <option key={cropName} value={cropName}>{cropName}</option>
                  ))}
                  <option value="Other">Other</option>
                </select>
                <input name="season" required placeholder={copy.season} className="rounded-xl border bg-white px-3 py-2 text-sm" />
                <input name="plantedOn" type="date" className="rounded-xl border bg-white px-3 py-2 text-sm" />
                <input name="harvestedOn" type="date" className="rounded-xl border bg-white px-3 py-2 text-sm" />
                <input name="yieldKg" placeholder={copy.yieldKg} className="rounded-xl border bg-white px-3 py-2 text-sm" />
                <input name="grossRevenue" placeholder={copy.grossRevenue} className="rounded-xl border bg-white px-3 py-2 text-sm" />
                <input name="productionExpenses" placeholder={copy.productionExpenses} className="rounded-xl border bg-white px-3 py-2 text-sm" />
                <input name="seedsCost" placeholder={copy.seedsCost} className="rounded-xl border bg-white px-3 py-2 text-sm" />
                <input name="fertilizerCost" placeholder={copy.fertilizerCost} className="rounded-xl border bg-white px-3 py-2 text-sm" />
                <input name="pesticideCost" placeholder={copy.pesticideCost} className="rounded-xl border bg-white px-3 py-2 text-sm" />
                <input name="labourCost" placeholder={copy.labourCost} className="rounded-xl border bg-white px-3 py-2 text-sm" />
                <input name="machineryCost" placeholder={copy.machineryCost} className="rounded-xl border bg-white px-3 py-2 text-sm" />
                <input name="irrigationCost" placeholder={copy.irrigationCost} className="rounded-xl border bg-white px-3 py-2 text-sm" />
                <input name="transportCost" placeholder={copy.transportCost} className="rounded-xl border bg-white px-3 py-2 text-sm" />
                <input name="otherCost" placeholder={copy.otherCost} className="rounded-xl border bg-white px-3 py-2 text-sm" />
                <button className="rounded-xl border border-[#172B25] px-4 py-2 text-sm font-semibold">
                  {copy.addCropRecord}
                </button>
              </form>
            </li>
          );
        })}
      </ul>
      {(farms ?? []).length === 0 && (
        <p className="mt-6 text-sm text-[#718078]">{copy.noFarms}</p>
      )}
    </AccountShell>
  );
}

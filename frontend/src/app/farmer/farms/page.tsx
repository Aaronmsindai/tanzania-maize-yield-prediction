import { Suspense } from "react";
import AccountShell from "@/components/auth/account-shell";
import { addOwnFarmCrop, registerOwnFarm, saveOwnCropCycle } from "@/lib/farms/actions";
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
    .select("id, farm_id, crop, season, yield_kg, gross_revenue, production_expenses")
    .order("created_at", { ascending: false });

  return (
    <AccountShell
      title={copy.farmerFarmsTitle}
      links={[
        { href: "/farmer", label: locale === "sw" ? "Dashibodi" : "Dashboard" },
        { href: "/farmer/profile", label: locale === "sw" ? "Wasifu" : "Profile" },
      ]}
    >
      <p className="mb-6 text-sm leading-6 text-[#52645A]">
        {locale === "sw"
          ? "Rekodi mashamba, GPS, mazao, misimu, mavuno, mapato na gharama. Tarehe za msimu hubaki makadirio hadi zithibitishwe. Rekodi hizi zinabaki kwenye akaunti yako hadi utoe idhini ya maelezo ya shamba."
          : "Record farms, GPS coordinates, crops, seasons, yield, revenue, and production expenses. Seasonal dates stay estimated until they are confirmed. These records stay on your farmer account until you grant farm-details consent to a lender."}
      </p>

      <form action={registerOwnFarm} className="grid gap-3 md:grid-cols-2">
        <input name="name" required placeholder="Farm name" className="rounded-xl border px-3 py-2 text-sm" />
        <input name="sizeHectares" placeholder="Size in hectares" className="rounded-xl border px-3 py-2 text-sm" />
        <input name="region" placeholder="Region" className="rounded-xl border px-3 py-2 text-sm" />
        <input name="district" placeholder="District" className="rounded-xl border px-3 py-2 text-sm" />
        <input name="ward" placeholder={locale === "sw" ? "Kata" : "Ward"} className="rounded-xl border px-3 py-2 text-sm" />
        <input name="village" placeholder={locale === "sw" ? "Kijiji" : "Village"} className="rounded-xl border px-3 py-2 text-sm" />
        <input name="latitude" placeholder="Latitude" className="rounded-xl border px-3 py-2 text-sm" />
        <input name="longitude" placeholder="Longitude" className="rounded-xl border px-3 py-2 text-sm" />
        <button className="rounded-xl bg-[#172B25] px-4 py-2 text-sm font-semibold text-white md:col-span-2">
          Register farm
        </button>
      </form>

      <ul className="mt-8 space-y-4">
        {(farms ?? []).map((farm) => {
          const farmCrops = (crops ?? []).filter((crop) => crop.farm_id === farm.id);

          return (
            <li key={farm.id} className="rounded-2xl bg-[#F6F8F7] p-4">
              <p className="font-semibold">{farm.name}</p>
              <p className="mt-1 text-sm text-[#52645A]">
                {[farm.village, farm.ward, farm.district, farm.region].filter(Boolean).join(", ") || "Location not recorded"}
                {farm.size_hectares ? ` · ${farm.size_hectares} ha` : ""}
                {farm.latitude && farm.longitude ? ` · ${farm.latitude}, ${farm.longitude}` : ""}
              </p>
              <ul className="mt-3 space-y-2 text-sm">
                {farmCrops.map((crop) => {
                  const net =
                    crop.gross_revenue !== null && crop.production_expenses !== null
                      ? Number(crop.gross_revenue) - Number(crop.production_expenses)
                      : null;

                  return (
                    <li key={crop.id}>
                      {crop.crop} · {crop.season}
                      {crop.yield_kg !== null ? ` · ${crop.yield_kg} kg` : ""}
                      {net !== null ? ` · net income TZS ${net.toLocaleString("en-TZ")}` : " · net income not calculated"}
                    </li>
                  );
                })}
              </ul>
              {farmCrops.map((crop) => (
                <form key={`cycle-${crop.id}`} action={saveOwnCropCycle} className="mt-3 grid gap-2 md:grid-cols-2">
                  <input type="hidden" name="cropId" value={crop.id} />
                  <input name="plantingMonth" placeholder="Planting month 1-12" className="rounded-xl border bg-white px-3 py-2 text-sm" />
                  <input name="harvestMonth" placeholder="Expected harvest month 1-12" className="rounded-xl border bg-white px-3 py-2 text-sm" />
                  <input name="harvestDate" type="date" className="rounded-xl border bg-white px-3 py-2 text-sm" />
                  <input name="saleDate" type="date" className="rounded-xl border bg-white px-3 py-2 text-sm" />
                  <input name="otherIncome" placeholder="Other expected income" className="rounded-xl border bg-white px-3 py-2 text-sm" />
                  <input name="obligations" placeholder="Existing repayment obligations" className="rounded-xl border bg-white px-3 py-2 text-sm" />
                  <button className="rounded-xl border px-4 py-2 text-sm font-semibold md:col-span-2">
                    {locale === "sw" ? "Hifadhi tarehe za msimu zilizokadiriwa" : "Save estimated seasonal dates"}
                  </button>
                </form>
              ))}
              <form action={addOwnFarmCrop} className="mt-4 grid gap-2 md:grid-cols-2">
                <input type="hidden" name="farmId" value={farm.id} />
                <select name="crop" required className="rounded-xl border bg-white px-3 py-2 text-sm">
                  <option value="">Crop</option>
                  {DEFAULT_CROPS.map((cropName) => (
                    <option key={cropName} value={cropName}>{cropName}</option>
                  ))}
                  <option value="Other">Other</option>
                </select>
                <input name="season" required placeholder="Season" className="rounded-xl border bg-white px-3 py-2 text-sm" />
                <input name="plantedOn" type="date" className="rounded-xl border bg-white px-3 py-2 text-sm" />
                <input name="harvestedOn" type="date" className="rounded-xl border bg-white px-3 py-2 text-sm" />
                <input name="yieldKg" placeholder="Yield kg" className="rounded-xl border bg-white px-3 py-2 text-sm" />
                <input name="grossRevenue" placeholder="Gross revenue" className="rounded-xl border bg-white px-3 py-2 text-sm" />
                <input name="productionExpenses" placeholder="Production expenses" className="rounded-xl border bg-white px-3 py-2 text-sm" />
                <button className="rounded-xl border border-[#172B25] px-4 py-2 text-sm font-semibold">
                  Add crop record
                </button>
              </form>
            </li>
          );
        })}
      </ul>
      {(farms ?? []).length === 0 && (
        <p className="mt-6 text-sm text-[#718078]">No farms registered yet.</p>
      )}
    </AccountShell>
  );
}

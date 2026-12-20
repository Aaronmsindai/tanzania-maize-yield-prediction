import AccountShell from "@/components/auth/account-shell";
import { addOwnFarmCrop, registerOwnFarm } from "@/lib/farms/actions";
import { createClient } from "@/lib/supabase/server";

export default async function FarmerFarmsPage() {
  const supabase = await createClient();
  const { data: farms } = await supabase
    .from("farmer_farms")
    .select("id, name, region, district, village, size_hectares, latitude, longitude")
    .order("created_at", { ascending: false });
  const { data: crops } = await supabase
    .from("farmer_farm_crops")
    .select("id, farm_id, crop, season, yield_kg, gross_revenue, production_expenses")
    .order("created_at", { ascending: false });

  return (
    <AccountShell
      title="Farms and production"
      links={[
        { href: "/farmer", label: "Dashboard" },
        { href: "/farmer/profile", label: "Profile" },
      ]}
    >
      <p className="mb-6 text-sm leading-6 text-[#52645A]">
        Record farms, GPS coordinates, crops, seasons, yield, revenue, and
        production expenses. Net farm income is revenue minus expenses when both
        values have been entered. These records stay on your farmer account
        until you grant farm-details consent to a lender.
      </p>

      <form action={registerOwnFarm} className="grid gap-3 md:grid-cols-2">
        <input name="name" required placeholder="Farm name" className="rounded-xl border px-3 py-2 text-sm" />
        <input name="sizeHectares" placeholder="Size in hectares" className="rounded-xl border px-3 py-2 text-sm" />
        <input name="region" placeholder="Region" className="rounded-xl border px-3 py-2 text-sm" />
        <input name="district" placeholder="District" className="rounded-xl border px-3 py-2 text-sm" />
        <input name="village" placeholder="Village" className="rounded-xl border px-3 py-2 text-sm" />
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
                {[farm.village, farm.district, farm.region].filter(Boolean).join(", ") || "Location not recorded"}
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
              <form action={addOwnFarmCrop} className="mt-4 grid gap-2 md:grid-cols-2">
                <input type="hidden" name="farmId" value={farm.id} />
                <input name="crop" required placeholder="Crop" className="rounded-xl border bg-white px-3 py-2 text-sm" />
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

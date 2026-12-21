import { Suspense } from "react";
import AccountShell from "@/components/auth/account-shell";
import { createClient } from "@/lib/supabase/server";
import { getRequestLocale } from "@/lib/i18n/locale";

export default function FarmerHistoryPage() {
  return (
    <Suspense fallback={<main className="p-8 text-sm">Loading farm history...</main>}>
      <FarmerHistoryContent />
    </Suspense>
  );
}

async function FarmerHistoryContent() {
  const locale = await getRequestLocale();
  const supabase = await createClient();
  const { data: farms } = await supabase
    .from("farmer_farms")
    .select("id, name, region, district, village, size_hectares, updated_at")
    .order("updated_at", { ascending: false });
  const { data: crops } = await supabase
    .from("farmer_farm_crops")
    .select("id, farm_id, crop, season, harvested_on, yield_kg, gross_revenue, production_expenses, updated_at")
    .order("updated_at", { ascending: false });

  return (
    <AccountShell title={locale === "sw" ? "Historia ya shamba" : "Farm history"}>
      <p className="mb-6 text-sm leading-6 text-[#52645A]">
        {locale === "sw"
          ? "Historia hii inaonyesha mashamba na rekodi za mazao za akaunti yako. Maelezo ya tathmini ya mkopeshaji hayajumuishwi."
          : "This history shows your farms and crop records. Lender underwriting notes are not included."}
      </p>
      <h2 className="mb-3 font-semibold">{locale === "sw" ? "Mashamba" : "Farms"}</h2>
      <ul className="mb-8 space-y-2 text-sm">
        {(farms ?? []).map((farm) => (
          <li key={farm.id} className="rounded-xl bg-[#F6F8F7] p-3">
            {farm.name} · {farm.region ?? "—"} · {farm.size_hectares ?? "—"} ha
          </li>
        ))}
        {(farms ?? []).length === 0 ? <li className="text-[#718078]">No farms recorded yet.</li> : null}
      </ul>
      <h2 className="mb-3 font-semibold">{locale === "sw" ? "Mazao na mavuno" : "Crops and harvests"}</h2>
      <ul className="space-y-2 text-sm">
        {(crops ?? []).map((crop) => (
          <li key={crop.id} className="rounded-xl bg-[#F6F8F7] p-3">
            {crop.crop} · {crop.season ?? "—"} · harvest {crop.harvested_on ?? "not recorded"} · yield {crop.yield_kg ?? "not recorded"}
          </li>
        ))}
        {(crops ?? []).length === 0 ? <li className="text-[#718078]">No crop history recorded yet.</li> : null}
      </ul>
    </AccountShell>
  );
}

import Link from "next/link";
import { verifySession } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";

type FarmerRow = {
  id: number;
  full_name: string;
  farmer_code: string;
};

type FarmRow = {
  farm_id: string;
  name: string;
  region: string | null;
  district: string | null;
  village: string | null;
  size_hectares: number | null;
  latitude: number | null;
  longitude: number | null;
};

export default async function AuthorisedFarmsPage() {
  const session = await verifySession();
  const supabase = await createClient();
  const { data: farmers } = await supabase
    .from("farmers")
    .select("id, full_name, farmer_code")
    .eq("organisation_id", session.organisationId)
    .order("full_name");
  const { data: visits } = await supabase
    .from("field_captures")
    .select("id, kind, payload, captured_at")
    .eq("organisation_id", session.organisationId)
    .order("captured_at", { ascending: false })
    .limit(20);

  const rows = await Promise.all(
    ((farmers ?? []) as FarmerRow[]).map(async (farmer) => {
      const { data } = await supabase.rpc("list_authorised_farmer_farms", {
        p_organisation_farmer_id: farmer.id,
      });
      return {
        farmer,
        farms: (Array.isArray(data) ? data : []) as FarmRow[],
      };
    }),
  );

  return (
    <main className="mx-auto max-w-5xl px-5 py-10">
      <div className="mb-6 flex items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-[#172B25]">Authorised farm records</h1>
          <p className="mt-2 text-sm text-[#718078]">
            Farm details appear only after the farmer approves a link and grants farm-details consent.
          </p>
        </div>
        <Link href="/workspace" className="rounded-xl border px-3 py-2 text-sm font-semibold">
          Back to dashboard
        </Link>
      </div>
      <ul className="space-y-4">
        {rows.map(({ farmer, farms }) => (
          <li key={farmer.id} className="rounded-2xl border bg-white p-4">
            <p className="font-semibold">{farmer.full_name}</p>
            <p className="text-sm text-[#718078]">{farmer.farmer_code}</p>
            {farms.length === 0 ? (
              <p className="mt-2 text-sm text-[#718078]">No authorised farm records.</p>
            ) : (
              <ul className="mt-3 space-y-2 text-sm">
                {farms.map((farm) => (
                  <li key={farm.farm_id}>
                    {farm.name}
                    {farm.size_hectares ? ` · ${farm.size_hectares} ha` : ""}
                    {farm.region ? ` · ${farm.region}` : ""}
                    {farm.latitude && farm.longitude ? ` · ${farm.latitude}, ${farm.longitude}` : ""}
                  </li>
                ))}
              </ul>
            )}
          </li>
        ))}
      </ul>
      <section className="mt-8">
        <h2 className="text-lg font-semibold text-[#172B25]">Field visit history</h2>
        <p className="mt-2 text-sm text-[#718078]">
          These notes are organisation field records. They are not farmer-owned farm records.
        </p>
        <ul className="mt-4 space-y-3">
          {(visits ?? []).map((visit) => (
            <li key={visit.id} className="rounded-2xl border bg-white p-4 text-sm">
              {visit.kind} · {new Date(visit.captured_at).toLocaleString("en-TZ")}
              {visit.payload && typeof visit.payload === "object" && "note" in visit.payload
                ? ` · ${String(visit.payload.note)}`
                : ""}
            </li>
          ))}
        </ul>
        {(visits ?? []).length === 0 ? (
          <p className="mt-3 text-sm text-[#718078]">No field visits recorded yet.</p>
        ) : null}
      </section>
    </main>
  );
}

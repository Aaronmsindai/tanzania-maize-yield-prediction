import AccountShell from "@/components/auth/account-shell";
import { submitOwnLoanApplication } from "@/lib/applications/farmer-actions";
import { calculateLoanAssessment } from "@/lib/financial/loan-calculations";
import { createClient } from "@/lib/supabase/server";
import AlignmentBanner from "@/components/seasonal/alignment-banner";
import { getRequestLocale } from "@/lib/i18n/locale";
import { getMessages } from "@/lib/i18n/messages";

type LinkedRecord = {
  organisation_id: string;
  organisation_name: string;
  region: string;
  farm_size_ha: number | null;
  farmer_status: string;
};

export default async function FarmerApplyPage() {
  const locale = await getRequestLocale();
  const copy = getMessages(locale);
  const supabase = await createClient();
  const { data } = await supabase.rpc("list_my_linked_farmer_records");
  const links = (Array.isArray(data) ? data : []) as LinkedRecord[];
  const { data: farms } = await supabase
    .from("farmer_farms")
    .select("id, name, region, size_hectares")
    .order("created_at", { ascending: false });
  const { data: crops } = await supabase
    .from("farmer_farm_crops")
    .select("id, farm_id, crop, season")
    .order("created_at", { ascending: false });
  const example = calculateLoanAssessment({
    amount: 100000,
    termMonths: 6,
    annualInterestRate: 12,
    grossRevenue: 400000,
    operatingExpenses: 100000,
  });

  return (
    <AccountShell
      title={copy.applyTitle}
      links={[
        { href: "/farmer", label: locale === "sw" ? "Dashibodi" : "Dashboard" },
        { href: "/farmer/loans", label: copy.farmerLoansTitle },
      ]}
    >
      <AlignmentBanner context="farmer" />
      <p className="mb-4 text-sm leading-6 text-[#52645A]">{copy.applyIntro}</p>
      <p className="mb-6 text-sm text-[#52645A]">
        {locale === "sw" ? "Mfano tu" : "Example only"}: TZS 100,000 / 6 / 12% → TZS{" "}
        {example.estimatedRepayment.toLocaleString("en-TZ")} · {example.repaymentCoverage.toFixed(2)}.
      </p>
      {links.length === 0 ? (
        <p className="text-sm text-[#718078]">{copy.applyNeedsLink}</p>
      ) : (
        <form action={submitOwnLoanApplication} className="grid gap-3 md:grid-cols-2">
          <label className="text-sm md:col-span-2">
            {copy.lendingOrganisation}
            <select name="organisationId" required className="mt-2 w-full rounded-xl border px-3 py-2">
              {links.map((link) => (
                <option key={link.organisation_id} value={link.organisation_id}>
                  {link.organisation_name} · {link.farmer_status}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm">
            {copy.eligibleFarm}
            <select name="farmId" className="mt-2 w-full rounded-xl border px-3 py-2">
              <option value="">{copy.eligibleFarm}</option>
              {(farms ?? []).map((farm) => (
                <option key={farm.id} value={farm.id}>
                  {farm.name}{farm.region ? ` · ${farm.region}` : ""}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm">
            {copy.eligibleCrop}
            <select name="cropId" className="mt-2 w-full rounded-xl border px-3 py-2">
              <option value="">{copy.eligibleCrop}</option>
              {(crops ?? []).map((crop) => (
                <option key={crop.id} value={crop.id}>
                  {crop.crop} · {crop.season}
                </option>
              ))}
            </select>
          </label>
          <input name="amount" required placeholder={copy.requestedAmount} className="rounded-xl border px-3 py-2 text-sm" />
          <input name="termMonths" required placeholder={copy.termMonths} className="rounded-xl border px-3 py-2 text-sm" />
          <input name="interestRate" required placeholder={copy.interestRate} className="rounded-xl border px-3 py-2 text-sm" />
          <input name="purpose" required placeholder={copy.loanPurpose} className="rounded-xl border px-3 py-2 text-sm" />
          <input name="revenue" required placeholder={copy.expectedRevenue} className="rounded-xl border px-3 py-2 text-sm" />
          <input name="expenses" placeholder={copy.productionExpenses} className="rounded-xl border px-3 py-2 text-sm" />
          <input name="seedsCost" placeholder={copy.seedsCost} className="rounded-xl border px-3 py-2 text-sm" />
          <input name="fertilizerCost" placeholder={copy.fertilizerCost} className="rounded-xl border px-3 py-2 text-sm" />
          <input name="pesticideCost" placeholder={copy.pesticideCost} className="rounded-xl border px-3 py-2 text-sm" />
          <input name="labourCost" placeholder={copy.labourCost} className="rounded-xl border px-3 py-2 text-sm" />
          <input name="machineryCost" placeholder={copy.machineryCost} className="rounded-xl border px-3 py-2 text-sm" />
          <input name="irrigationCost" placeholder={copy.irrigationCost} className="rounded-xl border px-3 py-2 text-sm" />
          <input name="transportCost" placeholder={copy.transportCost} className="rounded-xl border px-3 py-2 text-sm" />
          <input name="otherCost" placeholder={copy.otherCost} className="rounded-xl border px-3 py-2 text-sm" />
          <input name="season" placeholder={copy.season} className="rounded-xl border px-3 py-2 text-sm" />
          <input name="notes" placeholder={copy.notesForLender} className="rounded-xl border px-3 py-2 text-sm" />
          <button className="rounded-xl bg-[#172B25] px-4 py-2 text-sm font-semibold text-white md:col-span-2">
            {copy.submitApplication}
          </button>
        </form>
      )}
    </AccountShell>
  );
}

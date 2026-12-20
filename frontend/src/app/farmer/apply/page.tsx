import AccountShell from "@/components/auth/account-shell";
import { submitOwnLoanApplication } from "@/lib/applications/farmer-actions";
import { calculateLoanAssessment } from "@/lib/financial/loan-calculations";
import { createClient } from "@/lib/supabase/server";
import AlignmentBanner from "@/components/seasonal/alignment-banner";

type LinkedRecord = {
  organisation_id: string;
  organisation_name: string;
  region: string;
  farm_size_ha: number | null;
  farmer_status: string;
};

export default async function FarmerApplyPage() {
  const supabase = await createClient();
  const { data } = await supabase.rpc("list_my_linked_farmer_records");
  const links = (Array.isArray(data) ? data : []) as LinkedRecord[];
  const example = calculateLoanAssessment({
    amount: 100000,
    termMonths: 6,
    annualInterestRate: 12,
    grossRevenue: 400000,
    operatingExpenses: 100000,
  });

  return (
    <AccountShell
      title="Apply for a loan"
      links={[
        { href: "/farmer", label: "Dashboard" },
        { href: "/farmer/loans", label: "Loans" },
      ]}
    >
      <AlignmentBanner context="farmer" />
      <p className="mb-4 text-sm leading-6 text-[#52645A]">
        You can apply only to a lender whose invitation you have approved.
        The figures below use the same simple-interest calculation as the
        lender workspace. A yield estimate is not a repayment probability,
        and submitting an application does not approve a loan.
      </p>
      <p className="mb-6 text-sm text-[#52645A]">
        Example only: TZS 100,000 over 6 months at 12% produces repayment TZS{" "}
        {example.estimatedRepayment.toLocaleString("en-TZ")} and coverage{" "}
        {example.repaymentCoverage.toFixed(2)}. Your submitted figures are
        recalculated on the server.
      </p>
      {links.length === 0 ? (
        <p className="text-sm text-[#718078]">
          Approve a lender invitation before submitting an application.
        </p>
      ) : (
        <form action={submitOwnLoanApplication} className="grid gap-3 md:grid-cols-2">
          <label className="text-sm md:col-span-2">
            Lending organisation
            <select name="organisationId" required className="mt-2 w-full rounded-xl border px-3 py-2">
              {links.map((link) => (
                <option key={link.organisation_id} value={link.organisation_id}>
                  {link.organisation_name} · {link.farmer_status}
                </option>
              ))}
            </select>
          </label>
          <input name="amount" required placeholder="Requested amount" className="rounded-xl border px-3 py-2 text-sm" />
          <input name="termMonths" required placeholder="Term in months" className="rounded-xl border px-3 py-2 text-sm" />
          <input name="interestRate" required placeholder="Annual interest rate" className="rounded-xl border px-3 py-2 text-sm" />
          <input name="purpose" required placeholder="Loan purpose" className="rounded-xl border px-3 py-2 text-sm" />
          <input name="revenue" required placeholder="Expected gross revenue" className="rounded-xl border px-3 py-2 text-sm" />
          <input name="expenses" required placeholder="Production expenses" className="rounded-xl border px-3 py-2 text-sm" />
          <input name="season" placeholder="Season" className="rounded-xl border px-3 py-2 text-sm" />
          <input name="notes" placeholder="Notes for the lender" className="rounded-xl border px-3 py-2 text-sm" />
          <button className="rounded-xl bg-[#172B25] px-4 py-2 text-sm font-semibold text-white md:col-span-2">
            Submit application
          </button>
        </form>
      )}
    </AccountShell>
  );
}

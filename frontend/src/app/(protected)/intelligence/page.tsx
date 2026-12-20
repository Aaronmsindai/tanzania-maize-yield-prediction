import { verifySession } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";

export default async function IntelligencePage() {
  const session = await verifySession();
  const supabase = await createClient();
  const { data: loans } = await supabase
    .from("loans")
    .select("id, farmer_id, principal, status")
    .eq("organisation_id", session.organisationId);

  const overdue = (loans ?? []).filter((loan) => loan.status === "OVERDUE").length;

  return (
    <main className="mx-auto max-w-4xl px-5 py-10">
      <h1 className="text-2xl font-semibold text-[#172B25]">
        Agricultural intelligence
      </h1>
      <p className="mt-2 text-sm leading-6 text-[#718078]">
        Yield prediction, production risk, borrower affordability, and the
        lending decision are separate. This page does not treat a yield estimate
        as a repayment probability, and it does not invent climate observations
        or model accuracy.
      </p>
      <div className="mt-6 rounded-2xl border bg-white p-5">
        <p className="text-sm">Loans in this organisation: {(loans ?? []).length}</p>
        <p className="text-sm">Loans marked overdue: {overdue}</p>
        <p className="mt-4 text-sm leading-6 text-[#52645A]">
          A portfolio assessment is not calculated here because repayment
          coverage, recorded farm income, and seasonal observations are not
          available as verified inputs on this screen. Open an application to
          review the figures submitted for that borrower. A credit officer still
          makes the lending decision.
        </p>
      </div>
    </main>
  );
}

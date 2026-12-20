import { verifySession } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import { buildExplainableRiskAssessment } from "@/lib/intelligence/risk-assessment";

export default async function IntelligencePage() {
  const session = await verifySession();
  const supabase = await createClient();
  const { data: loans } = await supabase
    .from("loans")
    .select("id, farmer_id, principal, status")
    .eq("organisation_id", session.organisationId);

  const assessment = buildExplainableRiskAssessment({
    repaymentCoverage: 1.1,
    overdueInstalments: (loans ?? []).filter((loan) => loan.status === "OVERDUE").length,
    farmSizeHa: 0,
    seasonRisk: "medium",
  });

  return (
    <main className="mx-auto max-w-4xl px-5 py-10">
      <h1 className="text-2xl font-semibold text-[#172B25]">
        Agricultural intelligence
      </h1>
      <p className="mt-2 text-sm text-[#718078]">
        This assessment supports officer decisions. It does not approve or
        reject a loan. Scores use a 0 to 100 scale.
      </p>
      <div className="mt-6 rounded-2xl border bg-white p-5">
        <p className="text-sm">Score: {assessment.score}</p>
        <p className="text-sm">Recommendation: {assessment.recommendation}</p>
        <ul className="mt-4 space-y-2 text-sm">
          {assessment.factors.map((factor) => (
            <li key={factor.key}>
              {factor.label}: {factor.detail}
            </li>
          ))}
        </ul>
      </div>
    </main>
  );
}

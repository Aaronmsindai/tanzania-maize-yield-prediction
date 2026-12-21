import Link from "next/link";
import { verifySession } from "@/lib/auth/dal";
import { recordYieldAssessment } from "@/lib/intelligence/yield-actions";
import { saveDecisionRules } from "@/lib/intelligence/decision-actions";
import { getYieldModelStatus } from "@/lib/intelligence/yield-model";
import { createClient } from "@/lib/supabase/server";

type Assessment = {
  id: string;
  application_id: number;
  high_yield_probability: number;
  model_version: string;
  created_at: string;
};

export default async function IntelligencePage() {
  const session = await verifySession();
  const supabase = await createClient();
  const status = getYieldModelStatus();
  const { data: loans } = await supabase
    .from("loans")
    .select("id, farmer_id, principal, status")
    .eq("organisation_id", session.organisationId);
  const { data: applications } = await supabase
    .from("loan_applications")
    .select("id, loan_purpose, workflow_status, area_ha, region")
    .eq("organisation_id", session.organisationId)
    .order("id", { ascending: false });
  const { data: assessments } = await supabase
    .from("yield_assessments")
    .select("id, application_id, high_yield_probability, model_version, created_at")
    .eq("organisation_id", session.organisationId)
    .order("created_at", { ascending: false })
    .limit(20);
  const { data: contextSources } = await supabase
    .from("agricultural_context_sources")
    .select("id, name, status, provider, limitations")
    .order("name");
  const { data: ruleRows } = await supabase.rpc("get_organisation_decision_rules", {
    p_organisation_id: session.organisationId,
  });
  const rules = Array.isArray(ruleRows) ? ruleRows[0] : null;

  const overdue = (loans ?? []).filter((loan) => loan.status === "OVERDUE").length;
  const canRecord = session.role === "ORG_ADMIN" || session.role === "CREDIT_OFFICER";

  return (
    <main className="mx-auto max-w-4xl px-5 py-10">
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold text-[#14352b]">Agricultural intelligence</h1>
        <Link href="/workspace" className="rounded-xl border px-3 py-2 text-sm font-semibold">
          Back to dashboard
        </Link>
      </div>
      <p className="mt-2 text-sm leading-6 text-[#52645a]">
        Yield prediction, production risk, borrower affordability, and the
        lending decision are separate. A high-yield probability is the chance
        that recorded yield reaches at least 1.0 ton per hectare. It is not a
        repayment probability, and it does not approve a loan.
      </p>

      <div className="mt-6 rounded-2xl border bg-white p-5">
        <p className="text-sm">Loans in this organisation: {(loans ?? []).length}</p>
        <p className="text-sm">Loans marked overdue: {overdue}</p>
        <p className="mt-4 text-sm leading-6 text-[#52645a]">
          {status.available
            ? `The yield model ${status.modelVersion} was trained from ${status.trainingSource} because the original model file is not in this repository. Holdout accuracy on that sample is ${(status.holdout.accuracy * 100).toFixed(1)}%, precision ${(status.holdoutPrecision * 100).toFixed(1)}%, recall ${(status.holdoutRecall * 100).toFixed(1)}%, ROC AUC ${status.holdout.rocAuc.toFixed(3)}, and Brier score ${status.holdoutBrier.toFixed(3)}. Five-fold stratified cross-validation accuracy is ${(status.crossValidation.accuracyMean * 100).toFixed(1)}% (±${(status.crossValidation.accuracyStd * 100).toFixed(1)}), with ROC AUC ${(status.crossValidation.rocAucMean).toFixed(3)}. A majority-class baseline on the holdout split scored ${(status.majorityBaselineAccuracy * 100).toFixed(1)}% accuracy. Alternative models were compared and the exported forest was not replaced. ${status.holdout.note}`
            : "The maize yield model is unavailable, so no yield-class probability is calculated."}
        </p>
        {status.available ? (
          <div className="mt-4 text-sm leading-6 text-[#52645a]">
            <p>{status.featureImportanceNote}</p>
            <ul className="mt-2 space-y-1">
              {status.featureImportance.map((item) => (
                <li key={item.feature}>
                  {item.feature}: {(item.importance * 100).toFixed(1)}%
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>

      <section className="mt-6 rounded-2xl border bg-white p-5">
        <h2 className="text-lg font-semibold">Organisation review rules</h2>
        <p className="mt-2 text-sm leading-6 text-[#52645a]">
          Minimum repayment coverage is {Number(rules?.minimum_coverage ?? 1.25).toFixed(2)}.
          Overdue instalments {rules?.review_overdue === false ? "are not flagged by this rule" : "require review"}.
          A human lending decision is always required. These rules do not approve or reject a loan.
        </p>
        {session.role === "ORG_ADMIN" ? (
          <form action={saveDecisionRules} className="mt-4 grid gap-3 md:grid-cols-2">
            <label className="text-sm">
              Minimum coverage
              <input
                name="minimumCoverage"
                type="number"
                min="0.1"
                max="10"
                step="0.05"
                defaultValue={Number(rules?.minimum_coverage ?? 1.25)}
                className="mt-2 w-full rounded-xl border px-3 py-2"
              />
            </label>
            <label className="flex items-center gap-2 text-sm md:mt-7">
              <input type="checkbox" name="reviewOverdue" defaultChecked={rules?.review_overdue !== false} />
              Flag overdue instalments for review
            </label>
            <button className="rounded-xl bg-[#172B25] px-4 py-2 text-sm font-semibold text-white md:col-span-2">
              Save review rules
            </button>
          </form>
        ) : null}
      </section>

      {canRecord && status.available ? (
        <form action={recordYieldAssessment} className="mt-6 grid gap-3 rounded-2xl border bg-white p-5 md:grid-cols-2">
          <h2 className="text-lg font-semibold md:col-span-2">Record a yield-class assessment</h2>
          <label className="text-sm md:col-span-2">
            Application
            <select name="applicationId" required className="mt-2 w-full rounded-xl border px-3 py-2">
              {(applications ?? []).map((application) => (
                <option key={application.id} value={application.id}>
                  #{application.id} · {application.loan_purpose ?? "No purpose"} · {application.region ?? "Region not recorded"}
                </option>
              ))}
            </select>
          </label>
          <input name="agYearStart" required placeholder="Season start year" className="rounded-xl border px-3 py-2 text-sm" />
          <input name="reportedArea" required placeholder="Reported area (ha)" className="rounded-xl border px-3 py-2 text-sm" />
          <input name="gpsLat" required placeholder="GPS latitude" className="rounded-xl border px-3 py-2 text-sm" />
          <input name="gpsLon" required placeholder="GPS longitude" className="rounded-xl border px-3 py-2 text-sm" />
          <input name="l1Gid" required placeholder="L1 administrative code" className="rounded-xl border px-3 py-2 text-sm" />
          <input name="l2Gid" required placeholder="L2 administrative code" className="rounded-xl border px-3 py-2 text-sm" />
          <input name="l3Gid" required placeholder="L3 administrative code" className="rounded-xl border px-3 py-2 text-sm md:col-span-2" />
          <button className="rounded-xl bg-[#14352b] px-4 py-2 text-sm font-semibold text-white md:col-span-2">
            Calculate and store yield-class probability
          </button>
        </form>
      ) : null}

      <section className="mt-6 rounded-2xl border bg-white p-5">
        <h2 className="text-lg font-semibold">Weather, climate, and external agricultural sources</h2>
        <p className="mt-2 text-sm leading-6 text-[#52645a]">
          Measured weather or climate values appear only after a source is configured.
          Farmer-reported dates and yields stay labelled separately from model predictions.
        </p>
        <ul className="mt-3 space-y-2 text-sm">
          {(contextSources ?? []).map((source) => (
            <li key={source.id}>
              {source.name}: {source.status} · {source.provider}. {source.limitations}
            </li>
          ))}
        </ul>
      </section>

      <section className="mt-6">
        <h2 className="text-lg font-semibold">Recent yield-class assessments</h2>
        <ul className="mt-3 space-y-2 text-sm">
          {((assessments ?? []) as Assessment[]).map((assessment) => (
            <li key={assessment.id} className="rounded-xl border bg-white p-4">
              Application #{assessment.application_id}: high-yield probability{" "}
              {(Number(assessment.high_yield_probability) * 100).toFixed(1)}% · {assessment.model_version}
            </li>
          ))}
          {(assessments ?? []).length === 0 ? (
            <li className="text-[#52645a]">No yield-class assessments recorded.</li>
          ) : null}
        </ul>
      </section>
    </main>
  );
}

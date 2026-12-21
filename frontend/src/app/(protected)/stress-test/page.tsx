import { Suspense } from "react";
import ModuleShell from "@/components/lender/module-shell";
import StressTestWorkspace, { type SavedSimulation } from "@/components/portfolio/stress-test-workspace";
import { getRequestLocale } from "@/lib/i18n/locale";
import { getMessages } from "@/lib/i18n/messages";
import { syntheticApplications } from "@/lib/preview/synthetic-portfolio";
import { hasSupabasePublicConfig } from "@/lib/supabase/config";
import { verifySession } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import type { SimulationApplication } from "@/lib/portfolio/stress-test";

export default function StressTestPage() {
  return (
    <Suspense fallback={<main className="p-8 text-sm">Loading portfolio stress test...</main>}>
      <StressTestContent />
    </Suspense>
  );
}

async function StressTestContent() {
  const locale = await getRequestLocale();
  const copy = getMessages(locale);

  if (!hasSupabasePublicConfig()) {
    return (
      <ModuleShell locale={locale} title={copy.stressTestTitle}>
        <p className="mb-4 text-sm leading-6 text-[#52645a]">{copy.stressTestIntro}</p>
        <StressTestWorkspace locale={locale} organisationId={null} applications={syntheticApplications} disconnected />
      </ModuleShell>
    );
  }

  const session = await verifySession();
  if (!["ORG_ADMIN", "CREDIT_OFFICER", "LOAN_MANAGER", "AUDITOR"].includes(session.role)) {
    return (
      <ModuleShell locale={locale} title={copy.stressTestTitle}>
        <p className="text-sm">Your role cannot open portfolio simulations.</p>
      </ModuleShell>
    );
  }

  const supabase = await createClient();
  const [{ data }, { data: saved }] = await Promise.all([
    supabase
      .from("loan_applications")
      .select("id, farmer_id, region, loan_amount, interest_rate, term_months, expected_revenue, total_expenses")
      .eq("organisation_id", session.organisationId),
    supabase
      .from("portfolio_simulations")
      .select("id, name, dataset_reference, model_version, created_at, assumptions, result")
      .eq("organisation_id", session.organisationId)
      .order("created_at", { ascending: false }),
  ]);

  const applications: SimulationApplication[] = (data ?? []).map((row) => ({
    id: String(row.id),
    farmerRef: row.farmer_id ? String(row.farmer_id) : `APP-${row.id}`,
    region: row.region,
    crop: null,
    loanAmount: Number(row.loan_amount ?? 0),
    interestRate: Number(row.interest_rate ?? 0),
    termMonths: Number(row.term_months ?? 0),
    grossRevenue: row.expected_revenue === null ? null : Number(row.expected_revenue),
    operatingExpenses: row.total_expenses === null ? null : Number(row.total_expenses),
    probabilityOfDefault: null,
  }));

  return (
    <ModuleShell locale={locale} title={copy.stressTestTitle}>
      <p className="mb-4 text-sm leading-6 text-[#52645a]">{copy.stressTestIntro}</p>
      <StressTestWorkspace
        locale={locale}
        organisationId={session.organisationId}
        applications={applications}
        disconnected={false}
        savedSimulations={(saved ?? []) as SavedSimulation[]}
      />
    </ModuleShell>
  );
}

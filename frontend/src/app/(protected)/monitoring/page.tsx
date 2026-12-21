import { Suspense } from "react";
import ModuleShell from "@/components/lender/module-shell";
import MonitoringDashboard from "@/components/portfolio/monitoring-dashboard";
import { getRequestLocale } from "@/lib/i18n/locale";
import { getMessages } from "@/lib/i18n/messages";
import { syntheticInstalments, syntheticLoans, syntheticPayments } from "@/lib/preview/synthetic-portfolio";
import { hasSupabasePublicConfig } from "@/lib/supabase/config";
import { verifySession } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import type { MonitoringInstalment, MonitoringLoan, MonitoringPayment } from "@/lib/portfolio/monitoring";

export default function MonitoringPage() {
  return (
    <Suspense fallback={<main className="p-8 text-sm">Loading portfolio monitoring...</main>}>
      <MonitoringContent />
    </Suspense>
  );
}

async function MonitoringContent() {
  const locale = await getRequestLocale();
  const copy = getMessages(locale);

  if (!hasSupabasePublicConfig()) {
    return (
      <ModuleShell locale={locale} title={copy.monitoringTitle}>
        <p className="mb-4 text-sm leading-6 text-[#52645a]">{copy.monitoringIntro}</p>
        <MonitoringDashboard
          locale={locale}
          organisationId={null}
          loans={syntheticLoans}
          instalments={syntheticInstalments}
          payments={syntheticPayments}
          disconnected
        />
      </ModuleShell>
    );
  }

  const session = await verifySession();
  const supabase = await createClient();
  const [{ data: loans }, { data: farmers }, { data: schedule }, { data: payments }, { data: applications }] = await Promise.all([
    supabase.from("loans").select("id, farmer_id, principal, total_repayment, status, application_id").eq("organisation_id", session.organisationId),
    supabase.from("farmers").select("id, region, district, primary_crop").eq("organisation_id", session.organisationId),
    supabase.from("repayment_schedule").select("loan_id, due_date, amount_due, amount_paid").eq("organisation_id", session.organisationId),
    supabase.from("loan_payments").select("loan_id, amount").eq("organisation_id", session.organisationId),
    supabase.from("loan_applications").select("id, season").eq("organisation_id", session.organisationId),
  ]);

  const farmerById = new Map((farmers ?? []).map((farmer) => [farmer.id, farmer]));
  const seasonByApplication = new Map((applications ?? []).map((application) => [application.id, application.season]));
  const monitoringLoans: MonitoringLoan[] = (loans ?? []).map((loan) => {
    const farmer = farmerById.get(loan.farmer_id);
    return {
      id: loan.id,
      status: loan.status,
      principal: Number(loan.principal ?? 0),
      totalRepayment: Number(loan.total_repayment ?? 0),
      region: farmer?.region ?? null,
      district: farmer?.district ?? null,
      crop: farmer?.primary_crop ?? null,
      season: seasonByApplication.get(loan.application_id) ?? null,
    };
  });

  return (
    <ModuleShell locale={locale} title={copy.monitoringTitle}>
      <p className="mb-4 text-sm leading-6 text-[#52645a]">{copy.monitoringIntro}</p>
      <MonitoringDashboard
        locale={locale}
        organisationId={session.organisationId}
        loans={monitoringLoans}
        instalments={(schedule ?? []).map((item) => ({
          loanId: item.loan_id,
          dueDate: item.due_date,
          amountDue: Number(item.amount_due ?? 0),
          amountPaid: Number(item.amount_paid ?? 0),
        })) as MonitoringInstalment[]}
        payments={(payments ?? []).map((payment) => ({
          loanId: payment.loan_id,
          amount: Number(payment.amount ?? 0),
        })) as MonitoringPayment[]}
        disconnected={false}
      />
    </ModuleShell>
  );
}

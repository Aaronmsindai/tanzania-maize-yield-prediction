import { Suspense } from "react";
import AccountShell from "@/components/auth/account-shell";
import { createClient } from "@/lib/supabase/server";
import { formatDate, formatTzs } from "@/lib/format/money";
import { getRequestLocale } from "@/lib/i18n/locale";
import { getMessages } from "@/lib/i18n/messages";
import { assessSeasonalAlignment } from "@/lib/seasonal/alignment";

export default function FarmerLoansPage() {
  return (
    <Suspense fallback={<main className="p-8 text-sm">Loading loans...</main>}>
      <FarmerLoansContent />
    </Suspense>
  );
}

async function FarmerLoansContent() {
  const locale = await getRequestLocale();
  const copy = getMessages(locale);
  const supabase = await createClient();
  const { data: applications } = await supabase.rpc("get_farmer_portal_applications");
  const { data: loans } = await supabase.rpc("get_farmer_portal_loans");
  const { data: repayments } = await supabase.rpc("get_farmer_portal_repayments");
  const { data: schedule } = await supabase.rpc("get_farmer_repayment_alignment");
  const { data: cycles } = await supabase.rpc("get_own_crop_cycles");
  const scheduleRows = Array.isArray(schedule) ? schedule : [];
  const cycleRows = Array.isArray(cycles) ? cycles : [];
  const alignment = assessSeasonalAlignment({
    asOfDate: new Date().toISOString().slice(0, 10),
    instalments: scheduleRows.map((row: { due_date: string; amount_due: number }) => ({
      dueDate: row.due_date,
      amountDue: Number(row.amount_due),
    })),
    inflows: cycleRows.map((row: {
      crop: string;
      expected_harvest_date: string | null;
      expected_sale_date: string | null;
      gross_revenue: number | null;
      production_expenses: number | null;
      date_basis: string | null;
    }) => ({
      crop: row.crop,
      harvestDate: row.expected_harvest_date,
      saleDate: row.expected_sale_date,
      expectedRevenue: row.gross_revenue === null ? null : Number(row.gross_revenue),
      productionExpenses: row.production_expenses === null ? null : Number(row.production_expenses),
      dateLabel: row.date_basis === "RECORDED" ? "RECORDED" as const : "ESTIMATED" as const,
    })),
    otherIncome: cycleRows.reduce((sum: number, row: { other_income: number | null }) => sum + Number(row.other_income ?? 0), 0),
    existingObligations: cycleRows.reduce((sum: number, row: { existing_obligations: number | null }) => sum + Number(row.existing_obligations ?? 0), 0),
  });

  return (
    <AccountShell title={copy.farmerLoansTitle} links={[{ href: "/farmer", label: locale === "sw" ? "Dashibodi" : "Dashboard" }]}>
      <p className="mb-4 text-sm text-[#52645A]">
        {locale === "sw"
          ? "Hali ya ombi, maelezo ya mkopo na historia ya marejesho huonyeshwa tu ukitoa ruhusa hizo. Maelezo ya tathmini ya mkopeshaji hayapatikani hapa."
          : "Application status, loan details and repayment history are shown only when you have granted those separate permissions. Lender underwriting notes are not available in the farmer portal."}
      </p>
      <h2 className="mb-3 font-semibold">{locale === "sw" ? "Hali ya ombi" : "Application status"}</h2>
      <ul className="mb-8 space-y-2 text-sm">
        {(Array.isArray(applications) ? applications : []).map((application: {
          application_id: number;
          organisation_name: string;
          workflow_status: string;
          loan_amount?: number | null;
          term_months?: number | null;
          interest_rate?: number | null;
          loan_purpose?: string | null;
        }) => (
          <li key={application.application_id} className="rounded-xl bg-[#F6F8F7] p-3">
            <p>{application.organisation_name}: {application.workflow_status}</p>
            <p className="mt-1 text-[#52645A]">
              {application.loan_amount == null ? "Amount not available" : formatTzs(Number(application.loan_amount), locale)}
              {application.term_months == null ? "" : ` · ${application.term_months} months`}
              {application.interest_rate == null ? "" : ` · ${application.interest_rate}%`}
              {application.loan_purpose ? ` · ${application.loan_purpose}` : ""}
            </p>
            <p className="mt-1 text-[#718078]">
              {locale === "sw"
                ? "Haya ni masharti uliyoomba. Idhini ya mkopo bado ni uamuzi wa afisa."
                : "These are the terms you requested. Loan approval remains an officer decision."}
            </p>
          </li>
        ))}
      </ul>
      <h2 className="mb-3 font-semibold">{locale === "sw" ? "Maelezo ya mkopo" : "Loan details"}</h2>
      <ul className="mb-8 space-y-2 text-sm">
        {(Array.isArray(loans) ? loans : []).map((loan: {
          loan_id: number;
          organisation_name: string;
          principal: number;
          status: string;
        }) => (
          <li key={loan.loan_id} className="rounded-xl bg-[#F6F8F7] p-3">
            {loan.organisation_name}: {formatTzs(Number(loan.principal), locale)} · {loan.status}
          </li>
        ))}
      </ul>
      <h2 className="mb-3 font-semibold">{locale === "sw" ? "Historia ya marejesho" : "Repayment history"}</h2>
      <ul className="space-y-2 text-sm">
        {(Array.isArray(repayments) ? repayments : []).map((payment: {
          payment_id: number;
          organisation_name: string;
          amount: number;
          payment_date: string;
        }) => (
          <li key={payment.payment_id} className="rounded-xl bg-[#F6F8F7] p-3">
            {payment.organisation_name}: {formatTzs(Number(payment.amount), locale)} · {formatDate(payment.payment_date, locale)}
          </li>
        ))}
      </ul>
      <h2 className="mb-3 mt-8 font-semibold">{locale === "sw" ? "Ratiba ya marejesho" : "Repayment schedule"}</h2>
      <p className="mb-3 text-sm font-semibold text-[#9a3412]">
        {alignment.status === "HIGH_TIMING_RISK" ? copy.highTimingRisk : alignment.status}
      </p>
      <p className="mb-3 text-sm text-[#52645A]">
        {alignment.status === "MISSING_SEASONAL_INFORMATION"
          ? locale === "sw"
            ? "Ongeza tarehe za mavuno na mauzo kwenye rekodi za mazao ili kuona kama marejesho yanaendana na msimu."
            : "Add harvest and sale dates on your crop records to see whether repayments line up with the season."
          : locale === "sw" && alignment.status === "HIGH_TIMING_RISK"
            ? copy.repaymentBeforeInflow
            : alignment.message}
      </p>
      <ul className="space-y-2 text-sm">
        {scheduleRows.map((row: { loan_id: number; due_date: string; amount_due: number; status: string }) => (
          <li key={`${row.loan_id}-${row.due_date}`} className="rounded-xl bg-[#F6F8F7] p-3">
            {formatDate(row.due_date, locale)} · {formatTzs(Number(row.amount_due), locale)} · {row.status}
          </li>
        ))}
      </ul>
    </AccountShell>
  );
}

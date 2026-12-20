import { Suspense } from "react";
import ModuleShell from "@/components/lender/module-shell";
import SeasonalWorkspace, { type SeasonalCase } from "@/components/seasonal/seasonal-workspace";
import { getRequestLocale } from "@/lib/i18n/locale";
import { getMessages } from "@/lib/i18n/messages";
import { syntheticSeasonalCases } from "@/lib/preview/synthetic-portfolio";
import { hasSupabasePublicConfig } from "@/lib/supabase/config";
import { verifySession } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import type { SeasonalCalendarEntry } from "@/lib/seasonal/calendar";

export default function SeasonalPage() {
  return (
    <Suspense fallback={<main className="p-8 text-sm">Loading seasonal repayment...</main>}>
      <SeasonalContent />
    </Suspense>
  );
}

async function SeasonalContent() {
  const locale = await getRequestLocale();
  const copy = getMessages(locale);
  const disconnected = !hasSupabasePublicConfig();

  if (disconnected) {
    return (
      <ModuleShell locale={locale} title={copy.seasonalTitle}>
        <SeasonalWorkspace
          locale={locale}
          organisationId={null}
          disconnected
          cases={syntheticSeasonalCases}
          calendars={[]}
        />
      </ModuleShell>
    );
  }

  const session = await verifySession();
  const supabase = await createClient();
  const [{ data: applications }, { data: calendars }] = await Promise.all([
    supabase
      .from("loan_applications")
      .select("id, farmer_id, region, estimated_repayment, season")
      .eq("organisation_id", session.organisationId),
    supabase
      .from("seasonal_crop_calendars")
      .select("crop, region, district, planting_month, harvest_month, date_basis, source_note")
      .eq("organisation_id", session.organisationId),
  ]);

  const cases: SeasonalCase[] = await Promise.all(
    (applications ?? []).map(async (application) => {
      const { data: cycles } = application.farmer_id
        ? await supabase.rpc("list_authorised_crop_cycles", {
            p_organisation_farmer_id: application.farmer_id,
          })
        : { data: [] };
      const rows = Array.isArray(cycles) ? cycles : [];
      return {
        id: String(application.id),
        label: `Application ${application.id}`,
        region: application.region ?? rows[0]?.region ?? "",
        district: rows[0]?.district ?? "",
        ward: rows[0]?.ward ?? "",
        repaymentDate: "",
        amountDue: Number(application.estimated_repayment ?? 0),
        inflows: rows.map((row: {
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
      };
    }),
  );

  return (
    <ModuleShell locale={locale} title={copy.seasonalTitle}>
      <SeasonalWorkspace
        locale={locale}
        organisationId={session.organisationId}
        disconnected={false}
        cases={cases}
        calendars={(calendars ?? []).map((row) => ({
          crop: row.crop,
          region: row.region,
          district: row.district,
          plantingMonth: row.planting_month,
          harvestMonth: row.harvest_month,
          dateBasis: row.date_basis === "RECORDED" ? "RECORDED" : "ESTIMATED",
          sourceNote: row.source_note,
        })) as SeasonalCalendarEntry[]}
      />
    </ModuleShell>
  );
}

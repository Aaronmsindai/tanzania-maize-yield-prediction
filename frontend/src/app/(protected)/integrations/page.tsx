import { Suspense } from "react";
import ModuleShell from "@/components/lender/module-shell";
import ImportWorkspace, { type ImportHistoryRow } from "@/components/integrations/import-workspace";
import { getRequestLocale } from "@/lib/i18n/locale";
import { getMessages } from "@/lib/i18n/messages";
import { hasSupabasePublicConfig } from "@/lib/supabase/config";
import { verifySession } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";

export default function IntegrationsPage() {
  return (
    <Suspense fallback={<main className="p-8 text-sm">Loading data integrations...</main>}>
      <IntegrationsContent />
    </Suspense>
  );
}

async function IntegrationsContent() {
  const locale = await getRequestLocale();
  const copy = getMessages(locale);

  if (!hasSupabasePublicConfig()) {
    return (
      <ModuleShell locale={locale} title={copy.integrationsTitle}>
        <p className="mb-4 text-sm leading-6 text-[#52645a]">{copy.integrationsIntro}</p>
        <ImportWorkspace locale={locale} organisationId={null} disconnected />
      </ModuleShell>
    );
  }

  const session = await verifySession();
  if (session.role !== "ORG_ADMIN" && session.role !== "CREDIT_OFFICER") {
    return (
      <ModuleShell locale={locale} title={copy.integrationsTitle}>
        <p className="text-sm">Your role cannot import external farmer data.</p>
      </ModuleShell>
    );
  }

  const supabase = await createClient();
  const [{ data: history }, { data: records }] = await Promise.all([
    supabase
      .from("external_data_imports")
      .select("id, file_name, legal_basis, consent_reference, row_count, created_at")
      .eq("organisation_id", session.organisationId)
      .order("created_at", { ascending: false }),
    supabase
      .from("external_data_records")
      .select("external_record_id")
      .eq("organisation_id", session.organisationId),
  ]);

  return (
    <ModuleShell locale={locale} title={copy.integrationsTitle}>
      <p className="mb-4 text-sm leading-6 text-[#52645a]">{copy.integrationsIntro}</p>
      <ImportWorkspace
        locale={locale}
        organisationId={session.organisationId}
        disconnected={false}
        existingExternalIds={(records ?? []).map((row) => row.external_record_id)}
        history={(history ?? []) as ImportHistoryRow[]}
      />
    </ModuleShell>
  );
}

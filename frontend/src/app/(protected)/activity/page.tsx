import { verifySession } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import ModuleShell from "@/components/lender/module-shell";
import { getRequestLocale } from "@/lib/i18n/locale";

export default async function OrganisationActivityPage() {
  const session = await verifySession();
  const locale = await getRequestLocale();
  const supabase = await createClient();
  const allowed = session.role === "ORG_ADMIN" || session.role === "AUDITOR";
  const { data, error } = allowed
    ? await supabase.rpc("list_organisation_activity", {
        p_organisation_id: session.organisationId,
      })
    : { data: [], error: null };
  const rows = Array.isArray(data) ? data : [];

  return (
    <ModuleShell locale={locale} title="Organisation activity">
      {!allowed ? (
        <p className="text-sm text-[#52645a]">Organisation activity is available to administrators and auditors.</p>
      ) : error ? (
        <p className="text-sm text-red-700">Unable to load organisation activity.</p>
      ) : (
        <ul className="space-y-2 text-sm">
          {rows.map((row: { created_at: string; action: string; summary: string | null }, index: number) => (
            <li key={`${row.created_at}-${index}`} className="rounded-xl border bg-white p-4">
              <p className="font-semibold">{row.action}</p>
              <p className="mt-1 text-[#52645a]">{row.summary ?? "No summary recorded."}</p>
              <p className="mt-1 text-xs text-[#718078]">{new Date(row.created_at).toLocaleString("en-TZ")}</p>
            </li>
          ))}
          {rows.length === 0 ? <li className="text-[#718078]">No organisation activity recorded yet.</li> : null}
        </ul>
      )}
    </ModuleShell>
  );
}

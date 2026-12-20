import { verifySession } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import ModuleShell from "@/components/lender/module-shell";
import { getRequestLocale } from "@/lib/i18n/locale";

export default async function OrganisationNotificationsPage() {
  const session = await verifySession();
  const locale = await getRequestLocale();
  const supabase = await createClient();
  const { data } = await supabase
    .from("organisation_notifications")
    .select("id, title, body, created_at")
    .eq("user_id", session.userId)
    .order("created_at", { ascending: false })
    .limit(50);

  return (
    <ModuleShell locale={locale} title="Notifications">
      <ul className="space-y-2 text-sm">
        {(data ?? []).map((item) => (
          <li key={item.id} className="rounded-xl border bg-white p-4">
            <p className="font-semibold">{item.title}</p>
            <p className="mt-1 text-[#52645a]">{item.body}</p>
          </li>
        ))}
        {(data ?? []).length === 0 ? (
          <li className="text-[#718078]">No organisation notifications yet.</li>
        ) : null}
      </ul>
    </ModuleShell>
  );
}

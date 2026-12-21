import AccountShell from "@/components/auth/account-shell";
import { createClient } from "@/lib/supabase/server";
import { getRequestLocale } from "@/lib/i18n/locale";
import { getMessages } from "@/lib/i18n/messages";

export default async function FarmerActivityPage() {
  const locale = await getRequestLocale();
  const copy = getMessages(locale);
  const supabase = await createClient();
  const { data } = await supabase.rpc("get_own_farmer_activity");
  const rows = Array.isArray(data) ? data : [];

  return (
    <AccountShell
      title={copy.farmerActivity}
      links={[{ href: "/farmer", label: locale === "sw" ? "Dashibodi" : "Dashboard" }]}
    >
      <p className="mb-6 text-sm leading-6 text-[#52645A]">{copy.farmerActivityIntro}</p>
      <ul className="space-y-2 text-sm">
        {rows.map((row: { created_at: string; action: string; summary: string }, index: number) => (
          <li key={`${row.created_at}-${index}`} className="rounded-xl bg-[#F6F8F7] p-3">
            <p className="font-semibold">{row.summary}</p>
            <p className="mt-1 text-[#718078]">{new Date(row.created_at).toLocaleString(locale === "sw" ? "sw-TZ" : "en-TZ")}</p>
          </li>
        ))}
        {rows.length === 0 ? <li className="text-[#718078]">{copy.noFarmerActivity}</li> : null}
      </ul>
    </AccountShell>
  );
}

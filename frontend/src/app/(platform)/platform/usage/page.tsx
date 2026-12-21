import AccountShell from "@/components/auth/account-shell";
import { createClient } from "@/lib/supabase/server";

type OverviewRow = {
  organisation_id: string;
  organisation_name: string;
  organisation_slug: string;
  organisation_status: string;
  plan_id: string | null;
  subscription_status: string | null;
  staff_count: number;
  farmer_record_count: number;
};

export default async function PlatformUsagePage() {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("list_platform_organisation_overview");
  const rows = (Array.isArray(data) ? data : []) as OverviewRow[];
  const staff = rows.reduce((total, row) => total + Number(row.staff_count ?? 0), 0);
  const farmers = rows.reduce((total, row) => total + Number(row.farmer_record_count ?? 0), 0);

  return (
    <AccountShell title="Usage" links={[{ href: "/platform", label: "Platform" }]}>
      <p className="mb-6 text-sm leading-6 text-[#52645A]">
        Organisation counts come from the platform database. These figures do not
        include invented usage and do not start a payment.
      </p>
      {error ? <p className="mb-4 text-sm text-red-700">{error.message}</p> : null}
      <p className="mb-4 text-sm font-semibold">
        {rows.length} organisations · {staff} active staff · {farmers} organisation farmer records
      </p>
      <ul className="space-y-2 text-sm">
        {rows.map((row) => (
          <li key={row.organisation_id} className="rounded-xl bg-[#F6F8F7] p-3">
            {row.organisation_name} · {row.organisation_slug} · {row.organisation_status}
            {" · "}
            {row.plan_id ?? "no plan"} · {row.subscription_status ?? "no subscription"}
            {" · "}
            {row.staff_count} staff · {row.farmer_record_count} farmer records
          </li>
        ))}
        {rows.length === 0 && !error ? <li className="text-[#718078]">No organisations recorded yet.</li> : null}
      </ul>
    </AccountShell>
  );
}

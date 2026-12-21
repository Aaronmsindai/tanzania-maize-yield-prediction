import AccountShell from "@/components/auth/account-shell";
import { createClient } from "@/lib/supabase/server";

type UserRow = {
  user_id: string;
  email: string | null;
  farmer_name: string | null;
  organisation_name: string | null;
  organisation_role: string | null;
  membership_status: string | null;
};

export default async function PlatformUsersPage() {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("list_platform_users");
  const rows = (Array.isArray(data) ? data : []) as UserRow[];

  return (
    <AccountShell title="Users" links={[{ href: "/platform", label: "Platform" }]}>
      <p className="mb-6 text-sm leading-6 text-[#52645A]">
        Platform administrators can review account emails, farmer names, and
        organisation roles. This page cannot change a user&apos;s role or grant
        access.
      </p>
      {error ? <p className="mb-4 text-sm text-red-700">{error.message}</p> : null}
      <ul className="space-y-2 text-sm">
        {rows.map((row, index) => (
          <li key={`${row.user_id}-${row.organisation_role ?? "none"}-${index}`} className="rounded-xl bg-[#F6F8F7] p-3">
            {row.email ?? "email unavailable"}
            {row.farmer_name ? ` · farmer ${row.farmer_name}` : " · no farmer account"}
            {row.organisation_name ? ` · ${row.organisation_name} ${row.organisation_role} ${row.membership_status}` : " · no organisation membership"}
          </li>
        ))}
        {rows.length === 0 && !error ? <li className="text-[#718078]">No users are visible yet.</li> : null}
      </ul>
    </AccountShell>
  );
}

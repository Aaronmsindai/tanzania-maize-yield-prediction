import AccountShell from "@/components/auth/account-shell";
import { loadAccountContext } from "@/lib/auth/account-context";
import { createClient } from "@/lib/supabase/server";
import { getUiMessages } from "@/lib/i18n/get-messages";

const farmerLinks = [
  { href: "/farmer/profile", label: "Profile" },
  { href: "/farmer/farms", label: "Farms" },
  { href: "/farmer/apply", label: "Apply" },
  { href: "/farmer/documents", label: "Documents" },
  { href: "/farmer/links", label: "Linked lenders" },
  { href: "/farmer/loans", label: "Loans" },
  { href: "/farmer/passport", label: "Credit Passport" },
  { href: "/farmer/notifications", label: "Notifications" },
];

export default async function FarmerDashboardPage() {
  const copy = getUiMessages();
  const account = await loadAccountContext();
  const supabase = await createClient();

  const [{ data: profile }, { data: links }, { data: loans }] = await Promise.all([
    supabase.from("farmer_accounts").select("full_name, phone, status").maybeSingle(),
    supabase.from("farmer_organisation_links").select("id, status"),
    supabase.rpc("get_farmer_portal_loans"),
  ]);

  return (
    <AccountShell
      title={copy.farmerPortalTitle}
      links={[
        ...farmerLinks,
        ...(account?.hasActiveOrganisationMembership
          ? [{ href: "/workspace", label: copy.openWorkspace }]
          : []),
      ]}
    >
      <p className="text-sm leading-6 text-[#52645A]">{copy.farmerPortalBody}</p>
      <div className="mt-6 grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl bg-[#F6F8F7] p-4">
          <p className="text-xs text-[#718078]">Farmer</p>
          <p className="mt-1 font-semibold text-[#172B25]">
            {profile?.full_name ?? "Farmer account"}
          </p>
        </div>
        <div className="rounded-xl bg-[#F6F8F7] p-4">
          <p className="text-xs text-[#718078]">Active lender links</p>
          <p className="mt-1 font-semibold text-[#172B25]">
            {(links ?? []).filter((link) => link.status === "ACTIVE").length}
          </p>
        </div>
        <div className="rounded-xl bg-[#F6F8F7] p-4">
          <p className="text-xs text-[#718078]">Visible loans</p>
          <p className="mt-1 font-semibold text-[#172B25]">
            {Array.isArray(loans) ? loans.length : 0}
          </p>
        </div>
      </div>
    </AccountShell>
  );
}

import AccountShell from "@/components/auth/account-shell";
import { loadAccountContext } from "@/lib/auth/account-context";
import { createClient } from "@/lib/supabase/server";
import { getRequestLocale } from "@/lib/i18n/locale";
import { getMessages } from "@/lib/i18n/messages";

export default async function FarmerDashboardPage() {
  const locale = await getRequestLocale();
  const copy = getMessages(locale);
  const farmerLinks = [
    { href: "/farmer/profile", label: copy.farmerProfile },
    { href: "/farmer/farms", label: copy.farmerFarmsTitle },
    { href: "/farmer/apply", label: copy.farmerApply },
    { href: "/farmer/documents", label: copy.farmerDocuments },
    { href: "/farmer/links", label: copy.linkedLenders },
    { href: "/farmer/loans", label: copy.farmerLoansTitle },
    { href: "/farmer/passport", label: copy.creditPassport },
    { href: "/farmer/notifications", label: copy.notifications },
    { href: "/farmer/history", label: copy.farmerHistory },
    { href: "/farmer/activity", label: copy.farmerActivity },
    { href: "/account/security", label: copy.accountSecurity },
  ];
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
          <p className="text-xs text-[#718078]">{locale === "sw" ? "Mkulima" : "Farmer"}</p>
          <p className="mt-1 font-semibold text-[#172B25]">
            {profile?.full_name ?? (locale === "sw" ? "Akaunti ya mkulima" : "Farmer account")}
          </p>
        </div>
        <div className="rounded-xl bg-[#F6F8F7] p-4">
          <p className="text-xs text-[#718078]">{locale === "sw" ? "Viungo hai vya wakopeshaji" : "Active lender links"}</p>
          <p className="mt-1 font-semibold text-[#172B25]">
            {(links ?? []).filter((link) => link.status === "ACTIVE").length}
          </p>
        </div>
        <div className="rounded-xl bg-[#F6F8F7] p-4">
          <p className="text-xs text-[#718078]">{locale === "sw" ? "Mikopo inayoonekana" : "Visible loans"}</p>
          <p className="mt-1 font-semibold text-[#172B25]">
            {Array.isArray(loans) ? loans.length : 0}
          </p>
        </div>
      </div>
    </AccountShell>
  );
}

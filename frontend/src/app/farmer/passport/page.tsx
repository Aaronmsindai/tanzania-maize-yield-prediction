import AccountShell from "@/components/auth/account-shell";
import { createClient } from "@/lib/supabase/server";

export default async function FarmerPassportPage() {
  const supabase = await createClient();
  const { data } = await supabase.rpc("get_farmer_credit_passport");

  return (
    <AccountShell title="Digital Farmer Credit Passport" links={[{ href: "/farmer", label: "Dashboard" }]}>
      <ul className="space-y-2 text-sm">
        {(Array.isArray(data) ? data : []).map((row: {
          organisation_id: string;
          organisation_name: string;
          loan_count: number;
          total_principal: number;
          total_repaid: number;
        }) => (
          <li key={row.organisation_id} className="rounded-xl bg-[#F6F8F7] p-3">
            {row.organisation_name}: {row.loan_count} loan(s), principal TZS {row.total_principal}, repaid TZS {row.total_repaid}
          </li>
        ))}
      </ul>
    </AccountShell>
  );
}

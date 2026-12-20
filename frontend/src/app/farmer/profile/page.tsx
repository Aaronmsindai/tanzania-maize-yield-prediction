import AccountShell from "@/components/auth/account-shell";
import { updateFarmerProfile } from "@/lib/farmers/actions";
import { createClient } from "@/lib/supabase/server";

export default async function FarmerProfilePage() {
  const supabase = await createClient();
  const { data: account } = await supabase
    .from("farmer_accounts")
    .select("full_name, phone, preferred_language")
    .maybeSingle();
  const { data: kyc } = await supabase
    .from("farmer_kyc")
    .select("national_id, date_of_birth, region, district, village")
    .maybeSingle();

  return (
    <AccountShell title="Farmer profile" links={[{ href: "/farmer", label: "Dashboard" }]}>
      <form action={updateFarmerProfile} className="grid gap-4 sm:grid-cols-2">
        <label className="text-sm">
          Full name
          <input name="fullName" defaultValue={account?.full_name ?? ""} className="mt-2 w-full rounded-xl border px-3 py-2" />
        </label>
        <label className="text-sm">
          Phone
          <input name="phone" defaultValue={account?.phone ?? ""} className="mt-2 w-full rounded-xl border px-3 py-2" />
        </label>
        <label className="text-sm">
          Language
          <select name="language" defaultValue={account?.preferred_language ?? "en"} className="mt-2 w-full rounded-xl border px-3 py-2">
            <option value="en">English</option>
            <option value="sw">Swahili</option>
          </select>
        </label>
        <label className="text-sm">
          National ID
          <input name="nationalId" defaultValue={kyc?.national_id ?? ""} className="mt-2 w-full rounded-xl border px-3 py-2" />
        </label>
        <label className="text-sm">
          Date of birth
          <input type="date" name="dateOfBirth" defaultValue={kyc?.date_of_birth ?? ""} className="mt-2 w-full rounded-xl border px-3 py-2" />
        </label>
        <label className="text-sm">
          Region
          <input name="region" defaultValue={kyc?.region ?? ""} className="mt-2 w-full rounded-xl border px-3 py-2" />
        </label>
        <label className="text-sm">
          District
          <input name="district" defaultValue={kyc?.district ?? ""} className="mt-2 w-full rounded-xl border px-3 py-2" />
        </label>
        <label className="text-sm">
          Village
          <input name="village" defaultValue={kyc?.village ?? ""} className="mt-2 w-full rounded-xl border px-3 py-2" />
        </label>
        <button type="submit" className="rounded-xl bg-[#172B25] px-4 py-3 text-sm font-semibold text-white sm:col-span-2">
          Save profile
        </button>
      </form>
    </AccountShell>
  );
}

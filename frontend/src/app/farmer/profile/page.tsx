import AccountShell from "@/components/auth/account-shell";
import { updateFarmerProfile } from "@/lib/farmers/actions";
import { createClient } from "@/lib/supabase/server";
import { getRequestLocale } from "@/lib/i18n/locale";
import { getMessages } from "@/lib/i18n/messages";

export default async function FarmerProfilePage() {
  const locale = await getRequestLocale();
  const copy = getMessages(locale);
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
    <AccountShell title={copy.farmerProfileTitle} links={[{ href: "/farmer", label: locale === "sw" ? "Dashibodi" : "Dashboard" }, { href: "/account/security", label: copy.accountSecurity }]}>
      <form action={updateFarmerProfile} className="grid gap-4 sm:grid-cols-2">
        <label className="text-sm">
          {copy.fullName}
          <input name="fullName" defaultValue={account?.full_name ?? ""} className="mt-2 w-full rounded-xl border px-3 py-2" />
        </label>
        <label className="text-sm">
          {copy.phone}
          <input name="phone" defaultValue={account?.phone ?? ""} className="mt-2 w-full rounded-xl border px-3 py-2" />
        </label>
        <label className="text-sm">
          {copy.preferredLanguage}
          <select name="language" defaultValue={account?.preferred_language ?? "en"} className="mt-2 w-full rounded-xl border px-3 py-2">
            <option value="en">{copy.english}</option>
            <option value="sw">{copy.swahili}</option>
          </select>
        </label>
        <label className="text-sm">
          {copy.nationalId}
          <input name="nationalId" defaultValue={kyc?.national_id ?? ""} className="mt-2 w-full rounded-xl border px-3 py-2" />
        </label>
        <label className="text-sm">
          {copy.dateOfBirth}
          <input type="date" name="dateOfBirth" defaultValue={kyc?.date_of_birth ?? ""} className="mt-2 w-full rounded-xl border px-3 py-2" />
        </label>
        <label className="text-sm">
          {copy.region}
          <input name="region" defaultValue={kyc?.region ?? ""} className="mt-2 w-full rounded-xl border px-3 py-2" />
        </label>
        <label className="text-sm">
          {copy.district}
          <input name="district" defaultValue={kyc?.district ?? ""} className="mt-2 w-full rounded-xl border px-3 py-2" />
        </label>
        <label className="text-sm">
          {copy.village}
          <input name="village" defaultValue={kyc?.village ?? ""} className="mt-2 w-full rounded-xl border px-3 py-2" />
        </label>
        <button type="submit" className="rounded-xl bg-[#172B25] px-4 py-3 text-sm font-semibold text-white sm:col-span-2">
          {copy.saveProfile}
        </button>
      </form>
    </AccountShell>
  );
}

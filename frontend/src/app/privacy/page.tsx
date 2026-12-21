import Link from "next/link";
import AccountShell from "@/components/auth/account-shell";

export default function PrivacyPage() {
  return (
    <AccountShell title="Privacy notice" showLogout={false} links={[{ href: "/", label: "Home" }, { href: "/terms", label: "Terms" }]}>
      <div className="space-y-4 text-sm leading-7 text-[#52645A]">
        <p>
          Farmer profile, farm, crop, application, loan, and repayment records
          stay with the farmer account. A linked organisation can read only the
          information scopes the farmer approved.
        </p>
        <p>
          Lender review comments, yield assessments, and underwriting notes are
          not shown in the farmer portal. Revoking a lender link stops further
          authorised reads.
        </p>
        <p>
          Application documents are stored in private storage. Web and mobile
          clients use the project URL and a publishable or anon key. They do not
          receive a service-role key.
        </p>
        <p>
          Email, SMS, and push delivery remain unconfigured. In-app notices are
          the active notification channel. Weather, climate, and agricultural
          observation feeds remain unconfigured, and this application does not
          invent those observations.
        </p>
        <p>
          <Link href="/terms" className="font-semibold text-[#1f7a52]">Read the terms of use</Link>
        </p>
      </div>
    </AccountShell>
  );
}

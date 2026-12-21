import Link from "next/link";
import AccountShell from "@/components/auth/account-shell";

export default function TermsPage() {
  return (
    <AccountShell title="Terms of use" showLogout={false} links={[{ href: "/", label: "Home" }, { href: "/privacy", label: "Privacy" }]}>
      <div className="space-y-4 text-sm leading-7 text-[#52645A]">
        <p>
          AgriCredit Pro is agricultural lending software for farmers and lending
          organisations in Tanzania. These terms describe the product as implemented.
          They are not a substitute for a separately reviewed legal agreement.
        </p>
        <p>
          A farmer account is independent. A lender cannot link that account until
          the farmer signs in and approves the invitation. The farmer can review
          the requested permissions and revoke the link.
        </p>
        <p>
          Loan approval remains a human decision. An experimental maize yield
          estimate is not a repayment probability and does not approve or reject a loan.
        </p>
        <p>
          Organisation subscription invoices are separate from farmer loan
          disbursements and repayments. A payment is not marked successful until a
          verified payment is recorded. The payment provider is currently unconfigured.
        </p>
        <p>
          <Link href="/privacy" className="font-semibold text-[#1f7a52]">Read the privacy notice</Link>
        </p>
      </div>
    </AccountShell>
  );
}

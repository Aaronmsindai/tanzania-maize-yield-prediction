import AccountShell from "@/components/auth/account-shell";
import { createClient } from "@/lib/supabase/server";

export default async function FarmerLoansPage() {
  const supabase = await createClient();
  const { data: applications } = await supabase.rpc("get_farmer_portal_applications");
  const { data: loans } = await supabase.rpc("get_farmer_portal_loans");
  const { data: repayments } = await supabase.rpc("get_farmer_portal_repayments");

  return (
    <AccountShell title="Loans and repayments" links={[{ href: "/farmer", label: "Dashboard" }]}>
      <p className="mb-4 text-sm text-[#52645A]">
        Application status, loan details and repayment history are shown only
        when you have granted those separate permissions. Lender underwriting
        notes are not available in the farmer portal.
      </p>
      <h2 className="mb-3 font-semibold">Application status</h2>
      <ul className="mb-8 space-y-2 text-sm">
        {(Array.isArray(applications) ? applications : []).map((application: {
          application_id: number;
          organisation_name: string;
          workflow_status: string;
        }) => (
          <li key={application.application_id} className="rounded-xl bg-[#F6F8F7] p-3">
            {application.organisation_name}: {application.workflow_status}
          </li>
        ))}
      </ul>
      <h2 className="mb-3 font-semibold">Loan details</h2>
      <ul className="mb-8 space-y-2 text-sm">
        {(Array.isArray(loans) ? loans : []).map((loan: {
          loan_id: number;
          organisation_name: string;
          principal: number;
          status: string;
        }) => (
          <li key={loan.loan_id} className="rounded-xl bg-[#F6F8F7] p-3">
            {loan.organisation_name}: TZS {loan.principal} · {loan.status}
          </li>
        ))}
      </ul>
      <h2 className="mb-3 font-semibold">Repayment history</h2>
      <ul className="space-y-2 text-sm">
        {(Array.isArray(repayments) ? repayments : []).map((payment: {
          payment_id: number;
          organisation_name: string;
          amount: number;
          payment_date: string;
        }) => (
          <li key={payment.payment_id} className="rounded-xl bg-[#F6F8F7] p-3">
            {payment.organisation_name}: TZS {payment.amount} on {payment.payment_date}
          </li>
        ))}
      </ul>
    </AccountShell>
  );
}

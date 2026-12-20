import AccountShell from "@/components/auth/account-shell";
import {
  changeOrganisationPlan,
  createSubscriptionInvoice,
  recordSubscriptionPayment,
} from "@/lib/billing/actions";
import { createClient } from "@/lib/supabase/server";

export default async function PlatformBillingPage() {
  const supabase = await createClient();
  const { data: subscriptions } = await supabase
    .from("organisation_subscriptions")
    .select("organisation_id, plan_id, status, current_period_end");
  const { data: invoices } = await supabase
    .from("billing_invoices")
    .select("id, organisation_id, amount_tzs, status, due_date")
    .order("created_at", { ascending: false });

  return (
    <AccountShell
      title="Subscription billing"
      links={[{ href: "/platform", label: "Applications" }]}
    >
      <p className="mb-6 text-sm text-[#52645A]">
        Record manual bank or mobile-money subscription payments. The amount
        must exactly match the open invoice. Zero-value Starter invoices are
        settled without a payment. Loan repayments are not managed here.
      </p>
      <ul className="mb-8 space-y-2 text-sm">
        {(subscriptions ?? []).map((item) => (
          <li key={item.organisation_id} className="rounded-xl bg-[#F6F8F7] p-3">
            {item.organisation_id} · {item.plan_id} · {item.status}
            <form action={createSubscriptionInvoice.bind(null, item.organisation_id)} className="mt-2">
              <button className="rounded border px-3 py-1">Create invoice</button>
            </form>
            <form action={changeOrganisationPlan} className="mt-2 flex gap-2">
              <input type="hidden" name="organisationId" value={item.organisation_id} />
              <select name="planId" defaultValue={item.plan_id} className="rounded border px-2 py-1">
                <option value="STARTER">Starter</option>
                <option value="PROFESSIONAL">Professional</option>
                <option value="ENTERPRISE">Enterprise</option>
              </select>
              <button className="rounded bg-[#172B25] px-3 py-1 text-white">Update plan</button>
            </form>
          </li>
        ))}
      </ul>
      <form action={recordSubscriptionPayment} className="grid gap-3 sm:grid-cols-2">
        <input name="invoiceId" placeholder="Invoice ID" className="rounded-xl border px-3 py-2" />
        <input name="amount" placeholder="Amount TZS" className="rounded-xl border px-3 py-2" />
        <select name="method" className="rounded-xl border px-3 py-2">
          <option value="MANUAL_BANK">Manual bank</option>
          <option value="MOBILE_MONEY">Mobile money</option>
        </select>
        <input name="reference" placeholder="Payment reference" className="rounded-xl border px-3 py-2" />
        <button className="rounded-xl bg-[#172B25] px-4 py-2 text-sm font-semibold text-white sm:col-span-2">
          Record subscription payment
        </button>
      </form>
      <ul className="mt-6 space-y-2 text-sm">
        {(invoices ?? []).map((invoice) => (
          <li key={invoice.id}>
            {invoice.id} · TZS {invoice.amount_tzs} · {invoice.status}
          </li>
        ))}
      </ul>
    </AccountShell>
  );
}

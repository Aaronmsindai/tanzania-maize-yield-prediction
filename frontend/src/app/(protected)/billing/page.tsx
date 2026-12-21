import { verifySession } from "@/lib/auth/dal";
import {
  cancelOrganisationSubscription,
  refreshOrganisationSubscription,
  requestOrganisationInvoice,
  selectOrganisationPlan,
} from "@/lib/billing/organisation-actions";
import { createClient } from "@/lib/supabase/server";

type Entitlement = {
  plan_id: string;
  status: string;
  feature_key: string;
  limit_value: number | null;
  enabled: boolean;
};

export default async function OrganisationBillingPage() {
  const session = await verifySession();
  const supabase = await createClient();
  const canViewInvoices = session.role === "ORG_ADMIN";

  const { data: entitlements } = await supabase.rpc("get_my_organisation_entitlements", {
    p_organisation_id: session.organisationId,
  });
  const rows = (Array.isArray(entitlements) ? entitlements : []) as Entitlement[];
  const summary = rows[0];

  const { data: subscription } = canViewInvoices
    ? await supabase
        .from("organisation_subscriptions")
        .select("plan_id, status, current_period_end")
        .eq("organisation_id", session.organisationId)
        .maybeSingle()
    : { data: null };

  const { data: invoices } = canViewInvoices
    ? await supabase
        .from("billing_invoices")
        .select("id, amount_tzs, status, due_date")
        .eq("organisation_id", session.organisationId)
        .order("created_at", { ascending: false })
    : { data: [] };

  const { data: payments } = canViewInvoices
    ? await supabase
        .from("billing_payments")
        .select("id, amount_tzs, method, recorded_at")
        .eq("organisation_id", session.organisationId)
        .order("recorded_at", { ascending: false })
    : { data: [] };

  const { data: catalogue } = canViewInvoices
    ? await supabase.rpc("list_public_plan_catalogue")
    : { data: [] };
  const plans = (Array.isArray(catalogue) ? catalogue : []) as Array<{
    plan_id: string;
    name: string;
    currency: string;
    monthly_amount: number | null;
    billing_interval: string;
  }>;

  return (
    <main className="mx-auto max-w-4xl px-5 py-10">
      <h1 className="text-2xl font-semibold text-[#172B25]">Subscription billing</h1>
      <p className="mt-2 text-sm leading-6 text-[#718078]">
        These invoices are for AgriCredit Pro access. They are separate from
        agricultural loan repayments. Farmer accounts are not charged.
      </p>
      <div className="mt-6 rounded-2xl border bg-white p-5">
        <p className="text-sm">Plan: {subscription?.plan_id ?? summary?.plan_id ?? "Not assigned"}</p>
        <p className="text-sm">Status: {subscription?.status ?? summary?.status ?? "Unknown"}</p>
        {canViewInvoices ? (
          <p className="text-sm">Period end: {subscription?.current_period_end ?? "—"}</p>
        ) : null}
        <ul className="mt-4 space-y-1 text-sm text-[#52645A]">
          {rows.map((row) => (
            <li key={row.feature_key}>
              {row.feature_key}: {row.enabled ? "enabled" : "disabled"}
              {row.limit_value === null ? " · no configured limit" : ` · limit ${row.limit_value}`}
            </li>
          ))}
        </ul>
      </div>
      {canViewInvoices ? (
        <>
          <form action={selectOrganisationPlan} className="mt-6 flex flex-wrap gap-2">
            <select name="planId" defaultValue={subscription?.plan_id ?? "STARTER"} className="rounded-xl border px-3 py-2 text-sm">
              <option value="STARTER">Starter</option>
              <option value="PROFESSIONAL">Professional</option>
              <option value="ENTERPRISE">Enterprise</option>
            </select>
            <button className="rounded-xl bg-[#172B25] px-4 py-2 text-sm font-semibold text-white">
              Select plan
            </button>
          </form>
          <form action={requestOrganisationInvoice} className="mt-3">
            <button className="rounded-xl border px-4 py-2 text-sm font-semibold">
              Request subscription invoice
            </button>
          </form>
          <form action={refreshOrganisationSubscription} className="mt-3">
            <button className="rounded-xl border px-4 py-2 text-sm font-semibold">
              Refresh subscription status
            </button>
          </form>
          <form action={cancelOrganisationSubscription} className="mt-3">
            <button className="rounded-xl border border-red-200 px-4 py-2 text-sm font-semibold text-red-700">
              Cancel subscription
            </button>
          </form>
          <p className="mt-3 text-sm text-[#718078]">
            Requesting an invoice does not record a payment. A platform administrator
            records a verified manual payment, or a configured provider confirms it.
            The payment provider remains unconfigured, so webhook deliveries cannot
            mark an invoice paid.
          </p>
          <ul className="mt-4 space-y-1 text-sm text-[#52645A]">
            {plans.map((plan) => (
              <li key={plan.plan_id}>
                {plan.name}:{" "}
                {plan.monthly_amount === null
                  ? "amount configured by the platform administrator"
                  : `${plan.currency} ${Number(plan.monthly_amount).toLocaleString("en-TZ")} / ${plan.billing_interval.toLowerCase()}`}
              </li>
            ))}
          </ul>
          <h2 className="mt-8 font-semibold">Invoices</h2>
          <ul className="mt-3 space-y-2 text-sm">
            {(invoices ?? []).map((invoice) => (
              <li key={invoice.id} className="rounded-xl border bg-white p-4">
                TZS {invoice.amount_tzs} · {invoice.status} · due {invoice.due_date}
              </li>
            ))}
            {(invoices ?? []).length === 0 && <li className="text-[#718078]">No subscription invoices.</li>}
          </ul>
          <h2 className="mt-8 font-semibold">Payment history</h2>
          <ul className="mt-3 space-y-2 text-sm">
            {(payments ?? []).map((payment) => (
              <li key={payment.id} className="rounded-xl border bg-white p-4">
                TZS {payment.amount_tzs} · {payment.method} · {payment.recorded_at}
              </li>
            ))}
            {(payments ?? []).length === 0 && <li className="text-[#718078]">No subscription payments recorded.</li>}
          </ul>
        </>
      ) : (
        <p className="mt-6 text-sm text-[#718078]">
          Invoice and payment records are available to organisation administrators.
        </p>
      )}
    </main>
  );
}

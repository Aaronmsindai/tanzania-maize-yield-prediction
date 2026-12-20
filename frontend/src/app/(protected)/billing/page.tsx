import { verifySession } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";

export default async function OrganisationBillingPage() {
  const session = await verifySession();
  const supabase = await createClient();
  const canViewInvoices = session.role === "ORG_ADMIN";

  const { data: subscription } = await supabase
    .from("organisation_subscriptions")
    .select("plan_id, status, current_period_end")
    .eq("organisation_id", session.organisationId)
    .maybeSingle();

  const { data: invoices } = canViewInvoices
    ? await supabase
        .from("billing_invoices")
        .select("id, amount_tzs, status, due_date")
        .eq("organisation_id", session.organisationId)
        .order("created_at", { ascending: false })
    : { data: [] };

  return (
    <main className="mx-auto max-w-4xl px-5 py-10">
      <h1 className="text-2xl font-semibold text-[#172B25]">Subscription billing</h1>
      <p className="mt-2 text-sm text-[#718078]">
        These invoices are for AgriCredit Pro access. They are separate from
        agricultural loan repayments.
      </p>
      <div className="mt-6 rounded-2xl border bg-white p-5">
        <p className="text-sm">Plan: {subscription?.plan_id ?? "Not assigned"}</p>
        <p className="text-sm">Status: {subscription?.status ?? "Unknown"}</p>
        <p className="text-sm">Period end: {subscription?.current_period_end ?? "—"}</p>
        <p className="mt-3 text-sm text-[#718078]">
          Starter includes 3 staff seats and 200 farmer records. Professional
          includes 15 staff seats. Enterprise staff seats are unlimited.
          Independent farmer accounts do not use staff seats.
        </p>
      </div>
      {canViewInvoices ? (
        <ul className="mt-6 space-y-2 text-sm">
          {(invoices ?? []).map((invoice) => (
            <li key={invoice.id} className="rounded-xl border bg-white p-4">
              TZS {invoice.amount_tzs} · {invoice.status} · due {invoice.due_date}
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-6 text-sm text-[#718078]">
          Invoice details are available to organisation administrators.
        </p>
      )}
    </main>
  );
}

import AccountShell from "@/components/auth/account-shell";
import { createClient } from "@/lib/supabase/server";

export default async function PlatformSecurityPage() {
  const supabase = await createClient();
  const { data: events, error } = await supabase
    .from("audit_events")
    .select("id, action, entity_type, entity_id, summary, created_at")
    .order("created_at", { ascending: false })
    .limit(50);
  const { data: webhooks } = await supabase
    .from("payment_webhook_events")
    .select("id, provider_key, verified, processed_at, created_at")
    .order("created_at", { ascending: false })
    .limit(20);

  return (
    <AccountShell title="Security" links={[{ href: "/platform", label: "Platform" }]}>
      <p className="mb-6 text-sm leading-6 text-[#52645A]">
        Recent audit events and subscription webhook receipts. A webhook receipt
        does not mark a payment successful. Farmer consent and organisation
        isolation remain enforced by the database.
      </p>
      {error ? <p className="mb-4 text-sm text-red-700">{error.message}</p> : null}
      <h2 className="mb-3 font-semibold">Audit events</h2>
      <ul className="mb-8 space-y-2 text-sm">
        {(events ?? []).map((event) => (
          <li key={event.id} className="rounded-xl bg-[#F6F8F7] p-3">
            {event.created_at} · {event.action} · {event.entity_type}
            {event.summary ? ` · ${event.summary}` : ""}
          </li>
        ))}
        {(events ?? []).length === 0 ? <li className="text-[#718078]">No audit events recorded yet.</li> : null}
      </ul>
      <h2 className="mb-3 font-semibold">Webhook receipts</h2>
      <ul className="space-y-2 text-sm">
        {(webhooks ?? []).map((event) => (
          <li key={event.id} className="rounded-xl bg-[#F6F8F7] p-3">
            {event.created_at} · {event.provider_key} · verified {event.verified ? "yes" : "no"}
            {event.processed_at ? ` · processed ${event.processed_at}` : " · not processed"}
          </li>
        ))}
        {(webhooks ?? []).length === 0 ? <li className="text-[#718078]">No webhook receipts recorded.</li> : null}
      </ul>
    </AccountShell>
  );
}

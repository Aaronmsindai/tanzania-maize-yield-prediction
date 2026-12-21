import AccountShell from "@/components/auth/account-shell";
import { createClient } from "@/lib/supabase/server";

export default async function PlatformSettingsPage() {
  const supabase = await createClient();
  const { data: providers } = await supabase
    .from("payment_provider_configs")
    .select("provider_key, display_name, enabled, mode")
    .order("provider_key");
  const { data: channels } = await supabase
    .from("notification_delivery_channels")
    .select("id, channel, status, limitations")
    .order("channel");
  const { data: sources } = await supabase
    .from("agricultural_context_sources")
    .select("id, name, kind, status, limitations")
    .order("id");
  const { data: plans } = await supabase
    .from("subscription_plans")
    .select("id, name, monthly_amount_tzs, is_active")
    .order("id");

  return (
    <AccountShell title="System settings" links={[{ href: "/platform", label: "Platform" }]}>
      <p className="mb-6 text-sm leading-6 text-[#52645A]">
        These settings show the configured catalogue. This page does not invent
        prices, enable a payment provider, or publish weather or market observations.
      </p>
      <h2 className="mb-3 font-semibold">Payment providers</h2>
      <ul className="mb-8 space-y-2 text-sm">
        {(providers ?? []).map((provider) => (
          <li key={provider.provider_key} className="rounded-xl bg-[#F6F8F7] p-3">
            {provider.display_name} · {provider.mode} · {provider.enabled ? "enabled" : "disabled"}
          </li>
        ))}
      </ul>
      <h2 className="mb-3 font-semibold">Notification delivery</h2>
      <ul className="mb-8 space-y-2 text-sm">
        {(channels ?? []).map((channel) => (
          <li key={channel.id} className="rounded-xl bg-[#F6F8F7] p-3">
            {channel.channel} · {channel.status}. {channel.limitations}
          </li>
        ))}
      </ul>
      <h2 className="mb-3 font-semibold">Agricultural data sources</h2>
      <ul className="mb-8 space-y-2 text-sm">
        {(sources ?? []).map((source) => (
          <li key={source.id} className="rounded-xl bg-[#F6F8F7] p-3">
            {source.name} · {source.kind} · {source.status}. {source.limitations}
          </li>
        ))}
      </ul>
      <h2 className="mb-3 font-semibold">Subscription plans</h2>
      <ul className="space-y-2 text-sm">
        {(plans ?? []).map((plan) => (
          <li key={plan.id} className="rounded-xl bg-[#F6F8F7] p-3">
            {plan.name} · monthly amount {plan.monthly_amount_tzs} TZS · {plan.is_active ? "active" : "inactive"}
          </li>
        ))}
      </ul>
    </AccountShell>
  );
}

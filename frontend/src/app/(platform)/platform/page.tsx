import { Suspense } from "react";
import { io } from "next/cache";
import AccountShell from "@/components/auth/account-shell";
import ApplicationReviewList from "@/components/platform/application-review-list";
import { listOrganisationApplicationsForReview } from "@/lib/platform/applications";
import { loadAccountContext } from "@/lib/auth/account-context";
import { getUiMessages } from "@/lib/i18n/get-messages";
import { createClient } from "@/lib/supabase/server";
import { hasSupabasePublicConfig } from "@/lib/supabase/config";

export default function PlatformAdminPage() {
  const copy = getUiMessages();

  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center bg-[#F6F8F7]">
          <p className="text-sm text-[#718078]">{copy.loadingAccount}</p>
        </main>
      }
    >
      <PlatformAdminContent />
    </Suspense>
  );
}

async function PlatformAdminContent() {
  await io();

  const copy = getUiMessages();
  const account = await loadAccountContext();
  const applications = await listOrganisationApplicationsForReview();
  const supabase = hasSupabasePublicConfig() ? await createClient() : null;
  const { data: channels } = supabase
    ? await supabase
        .from("notification_delivery_channels")
        .select("id, channel, status, limitations")
        .order("channel")
    : { data: [] };
  const links = [
    { href: "/platform/billing", label: "Subscription billing" },
    { href: "/platform/usage", label: "Usage" },
    { href: "/platform/security", label: "Security" },
    { href: "/platform/settings", label: "System settings" },
    { href: "/platform/users", label: "Users" },
    ...(account?.hasActiveOrganisationMembership
      ? [{ href: "/workspace", label: copy.openWorkspace }]
      : []),
    ...(account?.hasFarmerAccount
      ? [{ href: "/farmer", label: copy.farmerPortalTitle }]
      : []),
  ];

  return (
    <AccountShell title={copy.platformTitle} links={links}>
      <p className="mb-6 text-sm leading-6 text-[#52645A]">{copy.platformBody}</p>
      <h2 className="mb-4 text-base font-semibold text-[#172B25]">
        {copy.pendingApplications}
      </h2>
      <ApplicationReviewList applications={applications} />
      <h2 className="mb-3 mt-8 text-base font-semibold text-[#172B25]">
        Notification delivery
      </h2>
      <ul className="space-y-2 text-sm">
        {(channels ?? []).map((channel) => (
          <li key={channel.id} className="rounded-xl bg-[#F6F8F7] p-3">
            <p className="font-semibold">
              {channel.channel} · {channel.status}
            </p>
            <p className="mt-1 text-[#52645A]">{channel.limitations}</p>
          </li>
        ))}
        {(channels ?? []).length === 0 ? (
          <li className="text-[#718078]">
            Delivery channels appear after the testing database includes migration 037.
          </li>
        ) : null}
      </ul>
    </AccountShell>
  );
}

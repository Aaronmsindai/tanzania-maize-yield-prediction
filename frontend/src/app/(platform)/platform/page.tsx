import { Suspense } from "react";
import { io } from "next/cache";
import AccountShell from "@/components/auth/account-shell";
import ApplicationReviewList from "@/components/platform/application-review-list";
import { listOrganisationApplicationsForReview } from "@/lib/platform/applications";
import { loadAccountContext } from "@/lib/auth/account-context";
import { getUiMessages } from "@/lib/i18n/get-messages";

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
  const links = [
    { href: "/platform/billing", label: "Subscription billing" },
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
    </AccountShell>
  );
}

import { Suspense } from "react";
import { io } from "next/cache";
import Link from "next/link";
import { redirect } from "next/navigation";
import AccountShell from "@/components/auth/account-shell";
import { loadAccountContext } from "@/lib/auth/account-context";
import { getUiMessages } from "@/lib/i18n/get-messages";

export default function OrganisationApplicationStatusPage() {
  const copy = getUiMessages();

  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center bg-[#F6F8F7]">
          <p className="text-sm text-[#718078]">{copy.loadingAccount}</p>
        </main>
      }
    >
      <ApplicationStatusContent />
    </Suspense>
  );
}

async function ApplicationStatusContent() {
  await io();

  const copy = getUiMessages();
  const account = await loadAccountContext();

  if (!account) {
    redirect("/login");
  }

  if (account.isPlatformAdmin) {
    redirect("/platform");
  }

  const application = account.organisationApplication;

  if (!application) {
    redirect(account.destination === "/account/application" ? "/onboarding" : account.destination);
  }

  const statusMessage =
    application.status === "PENDING"
      ? copy.applicationPending
      : application.status === "APPROVED"
        ? copy.applicationApproved
        : copy.applicationRejected;

  return (
    <AccountShell title={copy.applicationTitle}>
      <p className="text-sm leading-6 text-[#52645A]">{statusMessage}</p>

      <dl className="mt-6 space-y-3 text-sm">
        <div>
          <dt className="text-[#718078]">{copy.proposedName}</dt>
          <dd className="font-medium text-[#172B25]">{application.proposed_name}</dd>
        </div>
        <div>
          <dt className="text-[#718078]">{copy.proposedSlug}</dt>
          <dd className="font-medium text-[#172B25]">{application.proposed_slug}</dd>
        </div>
        <div>
          <dt className="text-[#718078]">{copy.proposedCountry}</dt>
          <dd className="font-medium text-[#172B25]">{application.proposed_country}</dd>
        </div>
        <div>
          <dt className="text-[#718078]">Status</dt>
          <dd className="font-medium text-[#172B25]">{application.status}</dd>
        </div>
      </dl>

      <div className="mt-7 flex flex-wrap gap-3">
        {application.status === "APPROVED" &&
          account.hasActiveOrganisationMembership && (
            <Link
              href="/workspace"
              className="rounded-xl bg-[#172B25] px-4 py-3 text-sm font-semibold text-white"
            >
              {copy.openWorkspace}
            </Link>
          )}

        {application.status === "REJECTED" && (
          <Link
            href="/register"
            className="rounded-xl bg-[#172B25] px-4 py-3 text-sm font-semibold text-white"
          >
            {copy.submitNewApplication}
          </Link>
        )}
      </div>
    </AccountShell>
  );
}

import { Suspense } from "react";
import { io } from "next/cache";
import Link from "next/link";
import { redirect } from "next/navigation";
import AccountShell from "@/components/auth/account-shell";
import { loadAccountContext } from "@/lib/auth/account-context";
import { getUiMessages } from "@/lib/i18n/get-messages";

export default function AccessRequestStatusPage() {
  const copy = getUiMessages();

  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center bg-[#F6F8F7]">
          <p className="text-sm text-[#718078]">{copy.loadingAccount}</p>
        </main>
      }
    >
      <AccessRequestContent />
    </Suspense>
  );
}

async function AccessRequestContent() {
  await io();

  const copy = getUiMessages();
  const account = await loadAccountContext();

  if (!account) {
    redirect("/login");
  }

  if (!account.hasPendingJoinRequest) {
    redirect(account.destination);
  }

  return (
    <AccountShell title={copy.accessRequestTitle}>
      <p className="text-sm leading-6 text-[#52645A]">
        {copy.accessRequestPending}
      </p>
      <Link
        href="/access-denied"
        className="mt-6 inline-flex rounded-xl border border-[#DCE5DF] px-4 py-3 text-sm font-semibold text-[#34483F]"
      >
        {copy.joinOrganisation}
      </Link>
    </AccountShell>
  );
}

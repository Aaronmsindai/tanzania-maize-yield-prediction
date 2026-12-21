import { Suspense } from "react";
import { io } from "next/cache";
import Link from "next/link";
import { redirect } from "next/navigation";
import AccountShell from "@/components/auth/account-shell";
import { loadAccountContext } from "@/lib/auth/account-context";
import { getUiMessages } from "@/lib/i18n/get-messages";

export default function OnboardingPage() {
  const copy = getUiMessages();

  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center bg-[#F6F8F7]">
          <p className="text-sm text-[#718078]">{copy.loadingAccount}</p>
        </main>
      }
    >
      <OnboardingContent />
    </Suspense>
  );
}

async function OnboardingContent() {
  await io();

  const copy = getUiMessages();
  const account = await loadAccountContext();

  if (!account) {
    redirect("/login");
  }

  if (account.destination !== "/onboarding") {
    redirect(account.destination);
  }

  return (
    <AccountShell title={copy.onboardingTitle}>
      <p className="text-sm leading-6 text-[#52645A]">{copy.onboardingBody}</p>
      <div className="mt-6 flex flex-col gap-3">
        <Link
          href="/register"
          className="rounded-xl bg-[#172B25] px-4 py-3 text-center text-sm font-semibold text-white"
        >
          {copy.createOrganisation}
        </Link>
        <Link
          href="/access-denied"
          className="rounded-xl border border-[#DCE5DF] px-4 py-3 text-center text-sm font-semibold text-[#34483F]"
        >
          {copy.joinOrganisation}
        </Link>
        <Link
          href="/register/farmer"
          className="rounded-xl border border-[#DCE5DF] px-4 py-3 text-center text-sm font-semibold text-[#34483F]"
        >
          Register as a farmer
        </Link>
        <Link
          href="/account/staff-invitation"
          className="rounded-xl border border-[#DCE5DF] px-4 py-3 text-center text-sm font-semibold text-[#34483F]"
        >
          Review a staff invitation
        </Link>
      </div>
    </AccountShell>
  );
}

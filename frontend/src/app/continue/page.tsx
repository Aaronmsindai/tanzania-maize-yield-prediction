import { Suspense } from "react";
import { io } from "next/cache";
import { redirect } from "next/navigation";
import { loadAccountContext } from "@/lib/auth/account-context";
import { getUiMessages } from "@/lib/i18n/get-messages";

export default function ContinuePage() {
  const copy = getUiMessages();

  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center bg-[#F6F8F7]">
          <p className="text-sm text-[#718078]">{copy.loadingAccount}</p>
        </main>
      }
    >
      <ContinueRedirect />
    </Suspense>
  );
}

async function ContinueRedirect() {
  await io();

  const account = await loadAccountContext();

  if (!account) {
    redirect("/login");
  }

  redirect(account.destination);
  return null;
}

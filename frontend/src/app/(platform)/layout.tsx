import { Suspense, type ReactNode } from "react";
import { io } from "next/cache";
import { redirect } from "next/navigation";
import { loadAccountContext } from "@/lib/auth/account-context";
import { canAccessPlatformConsole } from "@/lib/auth/routing";
import { getUiMessages } from "@/lib/i18n/get-messages";

export default function PlatformLayout({
  children,
}: {
  children: ReactNode;
}) {
  const copy = getUiMessages();

  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center bg-[#F6F8F7]">
          <p className="text-sm text-[#718078]">{copy.loadingAccount}</p>
        </main>
      }
    >
      <PlatformAuthenticatedContent>{children}</PlatformAuthenticatedContent>
    </Suspense>
  );
}

async function PlatformAuthenticatedContent({
  children,
}: {
  children: ReactNode;
}) {
  await io();

  const account = await loadAccountContext();

  if (!account) {
    redirect("/login");
  }

  if (
    !canAccessPlatformConsole({
      isAuthenticated: true,
      isPlatformAdmin: account.isPlatformAdmin,
    })
  ) {
    redirect(account.destination);
  }

  return children;
}

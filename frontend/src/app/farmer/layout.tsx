import { Suspense, type ReactNode } from "react";
import { io } from "next/cache";
import { redirect } from "next/navigation";
import { loadAccountContext } from "@/lib/auth/account-context";

export default function FarmerLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center bg-[#F6F8F7]">
          <p className="text-sm text-[#718078]">Checking farmer account...</p>
        </main>
      }
    >
      <FarmerAuthenticated>{children}</FarmerAuthenticated>
    </Suspense>
  );
}

async function FarmerAuthenticated({ children }: { children: ReactNode }) {
  await io();
  const account = await loadAccountContext();

  if (!account) {
    redirect("/login");
  }

  if (!account.hasFarmerAccount) {
    redirect(
      account.destination === "/farmer"
        ? "/register/farmer"
        : account.destination,
    );
  }

  return children;
}

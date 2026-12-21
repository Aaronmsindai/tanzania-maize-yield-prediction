"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";

export default function SubscriptionGate({
  status,
  children,
}: {
  status: string | null;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const restricted = status === "SUSPENDED" || status === "CANCELLED";

  useEffect(() => {
    if (restricted && pathname !== "/billing") {
      router.replace("/billing");
    }
  }, [pathname, restricted, router]);

  if (restricted && pathname !== "/billing") {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#F6F8F7] px-5">
        <p className="text-sm text-[#52645A]">
          This organisation subscription is {status?.toLowerCase()}. Billing and renewal remain available.
        </p>
      </main>
    );
  }

  return children;
}

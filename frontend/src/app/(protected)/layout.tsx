import { Suspense, type ReactNode } from "react";
import { io } from "next/cache";
import { verifySession } from "@/lib/auth/dal";
import OrganisationProvider from "@/components/organisations/organisation-provider";
import SubscriptionGate from "@/components/billing/subscription-gate";
import { createClient } from "@/lib/supabase/server";
import { hasSupabasePublicConfig } from "@/lib/supabase/config";

export default function ProtectedLayout({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center bg-[#F6F8F7]">
          <p className="text-sm text-[#718078]">
            Verifying your AgriCredit Pro session...
          </p>
        </main>
      }
    >
      <AuthenticatedContent>{children}</AuthenticatedContent>
    </Suspense>
  );
}

async function AuthenticatedContent({
  children,
}: {
  children: ReactNode;
}) {
  await io();

  if (!hasSupabasePublicConfig()) {
    return children;
  }

  const session = await verifySession();
  const supabase = await createClient();
  const { data: entitlements } = await supabase.rpc("get_my_organisation_entitlements", {
    p_organisation_id: session.organisationId,
  });
  const status = Array.isArray(entitlements) ? entitlements[0]?.status ?? null : null;

  return (
    <OrganisationProvider
      memberships={session.memberships}
      organisationId={session.organisationId}
      organisationName={session.organisationName}
      role={session.role}
    >
      <SubscriptionGate status={status}>{children}</SubscriptionGate>
    </OrganisationProvider>
  );
}

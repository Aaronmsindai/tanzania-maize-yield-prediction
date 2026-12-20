import { Suspense, type ReactNode } from "react";
import { io } from "next/cache";
import { verifySession } from "@/lib/auth/dal";
import OrganisationProvider from "@/components/organisations/organisation-provider";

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

  const session = await verifySession();

  return (
    <OrganisationProvider
      memberships={session.memberships}
      organisationId={session.organisationId}
      organisationName={session.organisationName}
      role={session.role}
    >
      {children}
    </OrganisationProvider>
  );
}

import AccountShell from "@/components/auth/account-shell";
import StaffInvitationList from "@/components/auth/staff-invitation-list";
import { hasSupabasePublicConfig } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";

export default async function StaffInvitationPage() {
  if (!hasSupabasePublicConfig()) {
    return (
      <AccountShell title="Staff invitations" links={[{ href: "/login", label: "Sign in" }]}>
        <p className="text-sm text-[#52645A]">
          Staff invitations stay unavailable until the Supabase public configuration is provided.
        </p>
      </AccountShell>
    );
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("list_my_staff_invitations");
  const invitations = Array.isArray(data) ? data : [];

  return (
    <AccountShell title="Staff invitations" links={[{ href: "/continue", label: "Continue" }]}>
      <p className="mb-6 text-sm leading-6 text-[#52645A]">
        An organisation membership starts only after you sign in with the invited email and accept the invitation.
      </p>
      {error ? (
        <p className="mb-4 text-sm text-red-700">
          Sign in with the invited email address to review staff invitations.
        </p>
      ) : (
        <StaffInvitationList invitations={invitations} />
      )}
    </AccountShell>
  );
}

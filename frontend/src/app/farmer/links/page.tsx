import AccountShell from "@/components/auth/account-shell";
import { respondToFarmerInvitation, revokeFarmerLink } from "@/lib/farmers/actions";
import { FARMER_CONSENT_LABELS, FARMER_CONSENT_SCOPES } from "@/lib/farmers/consent";
import { createClient } from "@/lib/supabase/server";

export default async function FarmerLinksPage() {
  const supabase = await createClient();
  const { data: invitations } = await supabase
    .from("farmer_link_invitations")
    .select("id, organisation_id, status, expires_at")
    .eq("status", "PENDING");
  const { data: links } = await supabase
    .from("farmer_organisation_links")
    .select("id, organisation_id, status");

  return (
    <AccountShell title="Linked lenders" links={[{ href: "/farmer", label: "Dashboard" }]}>
      <p className="mb-4 text-sm text-[#52645A]">
        A lender relationship starts only after you sign in and approve an
        invitation. Matching personal details never create a link.
      </p>
      <form action={respondToFarmerInvitation} className="mb-8 space-y-3">
        <label className="block text-sm">
          Invitation token
          <input name="token" required className="mt-2 w-full rounded-xl border px-3 py-2" />
        </label>
        <fieldset className="space-y-2">
          <legend className="text-sm font-medium">Consent scopes</legend>
          {FARMER_CONSENT_SCOPES.map((scope) => (
            <label key={scope} className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="scopes" value={scope} defaultChecked />
              {FARMER_CONSENT_LABELS.en[scope]}
            </label>
          ))}
        </fieldset>
        <div className="flex gap-3">
          <button name="decision" value="APPROVED" className="rounded-xl bg-[#172B25] px-4 py-2 text-sm font-semibold text-white">
            Approve invitation
          </button>
          <button name="decision" value="REJECTED" className="rounded-xl border px-4 py-2 text-sm font-semibold">
            Reject invitation
          </button>
        </div>
      </form>
      <h2 className="mb-3 font-semibold">Pending invitations</h2>
      <ul className="mb-8 space-y-2 text-sm">
        {(invitations ?? []).map((invitation) => (
          <li key={invitation.id} className="rounded-xl bg-[#F6F8F7] p-3">
            Organisation {invitation.organisation_id} · expires {invitation.expires_at}
          </li>
        ))}
      </ul>
      <h2 className="mb-3 font-semibold">Current links</h2>
      <ul className="space-y-2 text-sm">
        {(links ?? []).map((link) => (
          <li key={link.id} className="flex items-center justify-between rounded-xl bg-[#F6F8F7] p-3">
            <span>{link.organisation_id} · {link.status}</span>
            {link.status === "ACTIVE" && (
              <form action={revokeFarmerLink.bind(null, link.id)}>
                <button className="text-sm font-semibold text-red-700">Revoke</button>
              </form>
            )}
          </li>
        ))}
      </ul>
    </AccountShell>
  );
}

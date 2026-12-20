import AccountShell from "@/components/auth/account-shell";
import {
  respondToBoundFarmerInvitation,
  respondToFarmerInvitation,
  revokeFarmerLink,
} from "@/lib/farmers/actions";
import { FARMER_CONSENT_LABELS, FARMER_CONSENT_SCOPES } from "@/lib/farmers/consent";
import { createClient } from "@/lib/supabase/server";

type Invitation = {
  invitation_id: string;
  organisation_name: string;
  status: string;
  expires_at: string;
};

export default async function FarmerLinksPage() {
  const supabase = await createClient();
  const { data: invitations } = await supabase.rpc("list_my_farmer_invitations");
  const { data: links } = await supabase
    .from("farmer_organisation_links")
    .select("id, organisation_id, status");
  const pending = (Array.isArray(invitations) ? invitations : []) as Invitation[];

  return (
    <AccountShell title="Linked lenders" links={[{ href: "/farmer", label: "Dashboard" }]}>
      <p className="mb-4 text-sm leading-6 text-[#52645A]">
        A lender relationship starts only after you sign in, review the
        organisation, and approve the information it may see. Matching personal
        details never create a link. An invitation that was not issued to your
        account cannot be approved.
      </p>

      <h2 className="mb-3 font-semibold">Invitations for your account</h2>
      <ul className="mb-8 space-y-4">
        {pending.map((invitation) => (
          <li key={invitation.invitation_id} className="rounded-2xl bg-[#F6F8F7] p-4">
            <p className="font-semibold">{invitation.organisation_name}</p>
            <p className="mt-1 text-sm text-[#52645A]">
              Expires {new Date(invitation.expires_at).toLocaleString("en-TZ")}
            </p>
            <form action={respondToBoundFarmerInvitation} className="mt-4 space-y-3">
              <input type="hidden" name="invitationId" value={invitation.invitation_id} />
              <fieldset className="space-y-2">
                <legend className="text-sm font-medium">Information to share</legend>
                {FARMER_CONSENT_SCOPES.map((scope) => (
                  <label key={scope} className="flex items-center gap-2 text-sm">
                    <input type="checkbox" name="scopes" value={scope} defaultChecked />
                    {FARMER_CONSENT_LABELS.en[scope]}
                  </label>
                ))}
              </fieldset>
              <div className="flex gap-3">
                <button name="decision" value="APPROVED" className="rounded-xl bg-[#172B25] px-4 py-2 text-sm font-semibold text-white">
                  Approve
                </button>
                <button name="decision" value="REJECTED" className="rounded-xl border px-4 py-2 text-sm font-semibold">
                  Reject
                </button>
              </div>
            </form>
          </li>
        ))}
        {pending.length === 0 && (
          <li className="text-sm text-[#718078]">No invitations are waiting for your decision.</li>
        )}
      </ul>

      <details className="mb-8 rounded-2xl border border-[#E5EBE7] p-4">
        <summary className="cursor-pointer text-sm font-semibold">Use an invitation token</summary>
        <form action={respondToFarmerInvitation} className="mt-4 space-y-3">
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
      </details>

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

import AccountShell from "@/components/auth/account-shell";
import {
  respondToBoundFarmerInvitation,
  respondToFarmerInvitation,
  revokeFarmerLink,
  updateFarmerConsentScopes,
} from "@/lib/farmers/actions";
import { FARMER_CONSENT_LABELS, FARMER_CONSENT_SCOPES } from "@/lib/farmers/consent";
import { createClient } from "@/lib/supabase/server";
import { getRequestLocale } from "@/lib/i18n/locale";
import { getMessages } from "@/lib/i18n/messages";

type Invitation = {
  invitation_id: string;
  organisation_name: string;
  status: string;
  expires_at: string;
};

type FarmerLink = {
  link_id: string;
  organisation_name: string;
  status: string;
  scopes: string[] | null;
};

export default async function FarmerLinksPage() {
  const locale = await getRequestLocale();
  const copy = getMessages(locale);
  const labels = FARMER_CONSENT_LABELS[locale];
  const supabase = await createClient();
  const { data: invitations } = await supabase.rpc("list_my_farmer_invitations");
  const { data: linkRows } = await supabase.rpc("list_my_farmer_links");
  const pending = (Array.isArray(invitations) ? invitations : []) as Invitation[];
  const links = (Array.isArray(linkRows) ? linkRows : []) as FarmerLink[];

  return (
    <AccountShell title={copy.linkedLenders} links={[{ href: "/farmer", label: locale === "sw" ? "Dashibodi" : "Dashboard" }]}>
      <p className="mb-4 text-sm leading-6 text-[#52645A]">{copy.consentIntro}</p>

      <h2 className="mb-3 font-semibold">{copy.invitationsForYou}</h2>
      <ul className="mb-8 space-y-4">
        {pending.map((invitation) => (
          <li key={invitation.invitation_id} className="rounded-2xl bg-[#F6F8F7] p-4">
            <p className="font-semibold">{invitation.organisation_name}</p>
            <p className="mt-1 text-sm text-[#52645A]">
              {copy.expires} {new Date(invitation.expires_at).toLocaleString(locale === "sw" ? "sw-TZ" : "en-TZ")}
            </p>
            <form action={respondToBoundFarmerInvitation} className="mt-4 space-y-3">
              <input type="hidden" name="invitationId" value={invitation.invitation_id} />
              <fieldset className="space-y-2">
                <legend className="text-sm font-medium">{copy.informationToShare}</legend>
                {FARMER_CONSENT_SCOPES.map((scope) => (
                  <label key={scope} className="flex items-center gap-2 text-sm">
                    <input type="checkbox" name="scopes" value={scope} defaultChecked />
                    {labels[scope]}
                  </label>
                ))}
              </fieldset>
              <div className="flex gap-3">
                <button name="decision" value="APPROVED" className="rounded-xl bg-[#172B25] px-4 py-2 text-sm font-semibold text-white">
                  {copy.approve}
                </button>
                <button name="decision" value="REJECTED" className="rounded-xl border px-4 py-2 text-sm font-semibold">
                  {copy.reject}
                </button>
              </div>
            </form>
          </li>
        ))}
        {pending.length === 0 && (
          <li className="text-sm text-[#718078]">{copy.noInvitations}</li>
        )}
      </ul>

      <details className="mb-8 rounded-2xl border border-[#E5EBE7] p-4">
        <summary className="cursor-pointer text-sm font-semibold">{copy.useInvitationToken}</summary>
        <form action={respondToFarmerInvitation} className="mt-4 space-y-3">
          <label className="block text-sm">
            {copy.invitationToken}
            <input name="token" required className="mt-2 w-full rounded-xl border px-3 py-2" />
          </label>
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">{copy.informationToShare}</legend>
            {FARMER_CONSENT_SCOPES.map((scope) => (
              <label key={scope} className="flex items-center gap-2 text-sm">
                <input type="checkbox" name="scopes" value={scope} defaultChecked />
                {labels[scope]}
              </label>
            ))}
          </fieldset>
          <div className="flex gap-3">
            <button name="decision" value="APPROVED" className="rounded-xl bg-[#172B25] px-4 py-2 text-sm font-semibold text-white">
              {copy.approveInvitation}
            </button>
            <button name="decision" value="REJECTED" className="rounded-xl border px-4 py-2 text-sm font-semibold">
              {copy.rejectInvitation}
            </button>
          </div>
        </form>
      </details>

      <h2 className="mb-3 font-semibold">{copy.currentLinks}</h2>
      <ul className="space-y-4 text-sm">
        {links.map((link) => (
          <li key={link.link_id} className="rounded-xl bg-[#F6F8F7] p-3">
            <div className="flex items-center justify-between gap-3">
              <span>{link.organisation_name} · {link.status}</span>
              {link.status === "ACTIVE" && (
                <form action={revokeFarmerLink.bind(null, link.link_id)}>
                  <button className="text-sm font-semibold text-red-700">{copy.revoke}</button>
                </form>
              )}
            </div>
            {link.status === "ACTIVE" ? (
              <form action={updateFarmerConsentScopes} className="mt-3 space-y-2">
                <input type="hidden" name="linkId" value={link.link_id} />
                <fieldset className="space-y-2">
                  <legend className="text-sm font-medium">{copy.informationToShare}</legend>
                  {FARMER_CONSENT_SCOPES.map((scope) => (
                    <label key={scope} className="flex items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        name="scopes"
                        value={scope}
                        defaultChecked={(link.scopes ?? []).includes(scope)}
                      />
                      {labels[scope]}
                    </label>
                  ))}
                </fieldset>
                <button className="rounded-xl border px-3 py-2 text-sm font-semibold">{copy.updateConsent}</button>
              </form>
            ) : null}
          </li>
        ))}
        {links.length === 0 ? <li className="text-[#718078]">{copy.noLinks}</li> : null}
      </ul>
    </AccountShell>
  );
}

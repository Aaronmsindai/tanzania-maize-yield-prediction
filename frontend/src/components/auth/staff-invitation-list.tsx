"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";

type StaffInvitation = {
  invitation_id: string;
  organisation_name: string;
  role: string;
  expires_at: string;
};

export default function StaffInvitationList({
  invitations,
}: {
  invitations: StaffInvitation[];
}) {
  const [rows, setRows] = useState(invitations);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function respond(invitationId: string, decision: "ACCEPTED" | "REJECTED") {
    setError("");
    setNotice("");
    const supabase = createClient();
    const { error: respondError } = await supabase.rpc("respond_to_staff_invitation", {
      p_invitation_id: invitationId,
      p_decision: decision,
      p_invitation_token: null,
    });

    if (respondError) {
      setError(respondError.message || "Unable to respond to this staff invitation.");
      return;
    }

    setRows((current) => current.filter((invitation) => invitation.invitation_id !== invitationId));
    setNotice(
      decision === "ACCEPTED"
        ? "Invitation accepted. Open the organisation workspace after refreshing your account."
        : "Invitation rejected. No organisation membership was created.",
    );
  }

  return (
    <>
      {error ? <p className="mb-4 text-sm text-red-700">{error}</p> : null}
      {notice ? <p className="mb-4 text-sm text-[#29463A]">{notice}</p> : null}
      <ul className="space-y-4">
        {rows.map((invitation) => (
          <li key={invitation.invitation_id} className="rounded-2xl bg-[#F6F8F7] p-4">
            <p className="font-semibold">{invitation.organisation_name}</p>
            <p className="mt-1 text-sm text-[#52645A]">
              Role {invitation.role} · expires {new Date(invitation.expires_at).toLocaleString("en-TZ")}
            </p>
            <div className="mt-3 flex gap-2">
              <button
                type="button"
                onClick={() => void respond(invitation.invitation_id, "ACCEPTED")}
                className="rounded-xl bg-[#172B25] px-4 py-2 text-sm font-semibold text-white"
              >
                Accept invitation
              </button>
              <button
                type="button"
                onClick={() => void respond(invitation.invitation_id, "REJECTED")}
                className="rounded-xl border px-4 py-2 text-sm font-semibold"
              >
                Reject invitation
              </button>
            </div>
          </li>
        ))}
      </ul>
      {rows.length === 0 ? (
        <p className="text-sm text-[#718078]">No staff invitations are waiting for your decision.</p>
      ) : null}
    </>
  );
}

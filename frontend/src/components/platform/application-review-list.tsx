"use client";

import { useState } from "react";
import { reviewOrganisationApplication } from "@/lib/platform/applications";
import type { PlatformApplicationReview } from "@/lib/platform/applications";
import { getUiMessages } from "@/lib/i18n/get-messages";

export default function ApplicationReviewList({
  applications,
}: {
  applications: PlatformApplicationReview[];
}) {
  const copy = getUiMessages();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function review(
    applicationId: string,
    decision: "APPROVED" | "REJECTED",
  ) {
    setBusyId(applicationId);
    setError("");
    setNotice("");

    try {
      await reviewOrganisationApplication(applicationId, decision);
      setNotice(copy.reviewSucceeded);
      window.location.reload();
    } catch {
      setError(copy.reviewFailed);
    } finally {
      setBusyId(null);
    }
  }

  const pending = applications.filter(
    (application) => application.status === "PENDING",
  );

  if (pending.length === 0) {
    return (
      <p className="text-sm text-[#718078]">{copy.noPendingApplications}</p>
    );
  }

  return (
    <div className="space-y-4">
      {error && (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-3 text-sm text-red-700">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="rounded-lg bg-[#F0F6F1] px-3 py-3 text-sm text-[#29463A]">
          {notice}
        </p>
      )}

      {pending.map((application) => (
        <article
          key={application.id}
          className="rounded-xl border border-[#E5EBE7] p-5"
        >
          <h2 className="text-lg font-semibold text-[#172B25]">
            {application.proposed_name}
          </h2>
          <p className="mt-1 text-sm text-[#52645A]">
            {copy.proposedSlug}: {application.proposed_slug}
          </p>
          <p className="mt-1 text-sm text-[#52645A]">
            {copy.proposedCountry}: {application.proposed_country}
          </p>
          <p className="mt-1 text-sm text-[#52645A]">
            {copy.applicant}:{" "}
            {application.applicant_name ||
              application.applicant_email ||
              application.applicant_user_id}
          </p>
          <div className="mt-4 flex gap-3">
            <button
              type="button"
              disabled={busyId === application.id}
              onClick={() => void review(application.id, "APPROVED")}
              className="rounded-lg bg-[#172B25] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
            >
              {copy.approve}
            </button>
            <button
              type="button"
              disabled={busyId === application.id}
              onClick={() => void review(application.id, "REJECTED")}
              className="rounded-lg border border-red-200 px-4 py-2 text-sm font-semibold text-red-700 disabled:opacity-50"
            >
              {copy.reject}
            </button>
          </div>
        </article>
      ))}
    </div>
  );
}

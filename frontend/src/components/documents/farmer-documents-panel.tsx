"use client";

import { useState } from "react";
import DocumentUploadForm from "@/components/documents/document-upload-form";
import { createClient } from "@/lib/supabase/client";
import { DOCUMENT_BUCKET } from "@/lib/documents/validation";

type UploadableApplication = {
  application_id: number;
  organisation_id: string;
  organisation_name: string;
  workflow_status: string;
};

type DocumentRow = {
  document_id: string;
  file_name: string;
  document_type: string;
  storage_path: string;
};

export default function FarmerDocumentsPanel({
  applications,
}: {
  applications: UploadableApplication[];
}) {
  const [selected, setSelected] = useState<UploadableApplication | null>(
    applications[0] ?? null,
  );
  const [documents, setDocuments] = useState<DocumentRow[]>([]);
  const [error, setError] = useState("");

  async function loadDocuments(applicationId: number) {
    const supabase = createClient();
    const { data, error: listError } = await supabase.rpc("list_application_documents", {
      p_application_id: applicationId,
    });
    if (listError) {
      setError("Unable to load your documents.");
      return;
    }
    setError("");
    setDocuments((Array.isArray(data) ? data : []) as DocumentRow[]);
  }

  async function openDocument(path: string) {
    const supabase = createClient();
    const { data, error: signedError } = await supabase.storage
      .from(DOCUMENT_BUCKET)
      .createSignedUrl(path, 60);
    if (signedError || !data?.signedUrl) {
      setError("A private download link could not be created.");
      return;
    }
    window.open(data.signedUrl, "_blank", "noopener,noreferrer");
  }

  if (applications.length === 0) {
    return (
      <p className="text-sm text-[#52645a]">
        Submit an application to an approved lender before uploading documents.
      </p>
    );
  }

  return (
    <div>
      <label className="block text-sm">
        Application
        <select
          className="mt-2 w-full rounded-xl border px-3 py-2"
          value={selected?.application_id ?? ""}
          onChange={(event) => {
            const next = applications.find(
              (application) => application.application_id === Number(event.target.value),
            );
            setSelected(next ?? null);
            if (next) {
              void loadDocuments(next.application_id);
            }
          }}
        >
          {applications.map((application) => (
            <option key={application.application_id} value={application.application_id}>
              {application.organisation_name} · #{application.application_id} · {application.workflow_status}
            </option>
          ))}
        </select>
      </label>
      {selected ? (
        <DocumentUploadForm
          organisationId={selected.organisation_id}
          applicationId={selected.application_id}
          onUploaded={() => void loadDocuments(selected.application_id)}
        />
      ) : null}
      {error ? <p className="mt-3 text-sm text-red-700">{error}</p> : null}
      <ul className="mt-4 space-y-2 text-sm">
        {documents.map((document) => (
          <li key={document.document_id} className="flex items-center justify-between rounded-xl border bg-white p-3">
            <span>
              {document.file_name} · {document.document_type}
            </span>
            <button type="button" className="font-semibold" onClick={() => void openDocument(document.storage_path)}>
              Open
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

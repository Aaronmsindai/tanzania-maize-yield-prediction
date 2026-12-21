"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import DocumentUploadForm from "@/components/documents/document-upload-form";
import { createClient } from "@/lib/supabase/client";
import { useOrganisation } from "@/components/organisations/organisation-provider";
import { DOCUMENT_BUCKET } from "@/lib/documents/validation";

type ApplicationRow = {
  id: number;
  farmer_id: number | null;
  workflow_status: string | null;
  loan_purpose: string | null;
};

type DocumentRow = {
  document_id: string;
  document_type: string;
  file_name: string;
  byte_size: number;
  storage_path: string;
  created_at: string;
};

export default function ApplicationDocumentsPage() {
  const organisation = useOrganisation();
  const [applications, setApplications] = useState<ApplicationRow[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [documents, setDocuments] = useState<DocumentRow[]>([]);
  const [error, setError] = useState("");

  const loadDocuments = useCallback(async (applicationId: number) => {
    const supabase = createClient();
    const { data, error: listError } = await supabase.rpc("list_application_documents", {
      p_application_id: applicationId,
    });
    if (listError) {
      setError("Unable to load documents for this application.");
      return;
    }
    setDocuments((Array.isArray(data) ? data : []) as DocumentRow[]);
  }, []);

  useEffect(() => {
    const supabase = createClient();
    void supabase
      .from("loan_applications")
      .select("id, farmer_id, workflow_status, loan_purpose")
      .eq("organisation_id", organisation.organisationId)
      .order("id", { ascending: false })
      .then(({ data, error: loadError }) => {
        if (loadError) {
          setError("Unable to load applications.");
          return;
        }
        const rows = (data ?? []) as ApplicationRow[];
        setApplications(rows);
        if (rows[0]) {
          setSelectedId(rows[0].id);
          void loadDocuments(rows[0].id);
        }
      });
  }, [loadDocuments, organisation.organisationId]);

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

  return (
    <main className="mx-auto max-w-5xl px-5 py-10">
      <div className="mb-6 flex items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-[#14352b]">Application documents</h1>
          <p className="mt-2 text-sm leading-6 text-[#52645a]">
            Files stay in private storage. Farmers can attach documents only to
            their own linked applications. Yield assessments are not stored here.
          </p>
        </div>
        <Link href="/workspace" className="rounded-xl border px-3 py-2 text-sm font-semibold">
          Back to dashboard
        </Link>
      </div>
      {error ? <p className="mb-4 text-sm text-red-700">{error}</p> : null}
      <label className="block text-sm">
        Application
        <select
          className="mt-2 w-full rounded-xl border px-3 py-2"
          value={selectedId ?? ""}
          onChange={(event) => {
            const nextId = Number(event.target.value);
            setSelectedId(nextId);
            void loadDocuments(nextId);
          }}
        >
          {applications.map((application) => (
            <option key={application.id} value={application.id}>
              #{application.id} · {application.loan_purpose ?? "No purpose"} · {application.workflow_status}
            </option>
          ))}
        </select>
      </label>
      {selectedId ? (
        <DocumentUploadForm
          organisationId={organisation.organisationId}
          applicationId={selectedId}
          onUploaded={() => void loadDocuments(selectedId)}
        />
      ) : (
        <p className="mt-4 text-sm text-[#52645a]">No applications are available for document upload.</p>
      )}
      <ul className="mt-6 space-y-3">
        {documents.map((document) => (
          <li key={document.document_id} className="flex items-center justify-between gap-3 rounded-2xl border bg-white p-4">
            <div>
              <p className="font-semibold">{document.file_name}</p>
              <p className="text-sm text-[#52645a]">
                {document.document_type} · {(document.byte_size / 1024).toFixed(0)} KB
              </p>
            </div>
            <button
              type="button"
              className="rounded-xl border px-3 py-2 text-sm font-semibold"
              onClick={() => void openDocument(document.storage_path)}
            >
              Open
            </button>
          </li>
        ))}
      </ul>
    </main>
  );
}

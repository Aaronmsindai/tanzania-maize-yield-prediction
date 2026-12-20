"use client";

import { useState, type FormEvent } from "react";
import { createClient } from "@/lib/supabase/client";
import {
  DOCUMENT_BUCKET,
  DOCUMENT_KINDS,
  buildDocumentPath,
  validateDocumentUpload,
} from "@/lib/documents/validation";

export default function DocumentUploadForm({
  organisationId,
  applicationId,
  onUploaded,
}: {
  organisationId: string;
  applicationId: number;
  onUploaded: () => void;
}) {
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    const form = event.currentTarget;
    const data = new FormData(form);
    const file = data.get("file");
    const documentType = String(data.get("documentType") ?? "");

    if (!(file instanceof File)) {
      setError("Choose a document to upload.");
      return;
    }

    const validationError = validateDocumentUpload({
      mimeType: file.type,
      byteSize: file.size,
      documentType,
    });
    if (validationError) {
      setError(validationError);
      return;
    }

    setSaving(true);
    try {
      const supabase = createClient();
      const storagePath = buildDocumentPath(
        organisationId,
        applicationId,
        file.name,
        crypto.randomUUID(),
      );
      const upload = await supabase.storage
        .from(DOCUMENT_BUCKET)
        .upload(storagePath, file, { contentType: file.type, upsert: false });

      if (upload.error) {
        setError("The file could not be stored. Document storage may be unavailable until the backend storage bucket is configured.");
        return;
      }

      const registered = await supabase.rpc("register_application_document", {
        p_application_id: applicationId,
        p_document_type: documentType,
        p_file_name: file.name,
        p_mime_type: file.type,
        p_byte_size: file.size,
        p_storage_path: storagePath,
      });

      if (registered.error) {
        await supabase.storage.from(DOCUMENT_BUCKET).remove([storagePath]);
        setError("The document record could not be saved.");
        return;
      }

      form.reset();
      onUploaded();
    } catch {
      setError("Document upload needs a signed-in session and configured storage.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="mt-4 grid gap-3 md:grid-cols-[1fr_1fr_auto]">
      <select name="documentType" required className="rounded-xl border px-3 py-2 text-sm">
        {DOCUMENT_KINDS.map((kind) => (
          <option key={kind} value={kind}>
            {kind.replaceAll("_", " ")}
          </option>
        ))}
      </select>
      <input
        name="file"
        type="file"
        required
        accept=".pdf,image/jpeg,image/png,image/webp"
        className="rounded-xl border px-3 py-2 text-sm"
      />
      <button
        disabled={saving}
        className="rounded-xl bg-[#14352b] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
      >
        {saving ? "Uploading..." : "Upload document"}
      </button>
      {error ? <p className="text-sm text-red-700 md:col-span-3">{error}</p> : null}
    </form>
  );
}

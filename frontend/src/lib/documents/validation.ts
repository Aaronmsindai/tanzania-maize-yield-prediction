export const DOCUMENT_BUCKET = "application-documents";
export const MAX_DOCUMENT_BYTES = 5 * 1024 * 1024;
export const ALLOWED_DOCUMENT_TYPES = [
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/webp",
] as const;
export const DOCUMENT_KINDS = [
  "NATIONAL_ID",
  "FARM_RECORD",
  "HARVEST_RECORD",
  "OTHER",
] as const;

export function sanitiseDocumentName(fileName: string) {
  const base = fileName.split(/[/\\]/).pop() ?? "document";
  const cleaned = base.replace(/[^A-Za-z0-9._-]+/g, "-").replace(/^-+|-+$/g, "");
  return cleaned.slice(0, 120) || "document";
}

export function buildDocumentPath(
  organisationId: string,
  applicationId: number,
  fileName: string,
  uniqueId: string,
) {
  return `${organisationId}/${applicationId}/${uniqueId}-${sanitiseDocumentName(fileName)}`;
}

export function validateDocumentUpload(input: {
  mimeType: string;
  byteSize: number;
  documentType: string;
}) {
  if (!ALLOWED_DOCUMENT_TYPES.includes(input.mimeType as (typeof ALLOWED_DOCUMENT_TYPES)[number])) {
    return "Upload a PDF, JPEG, PNG, or WebP file.";
  }

  if (input.byteSize <= 0 || input.byteSize > MAX_DOCUMENT_BYTES) {
    return "Each document must be larger than 0 bytes and no more than 5 MB.";
  }

  if (!DOCUMENT_KINDS.includes(input.documentType as (typeof DOCUMENT_KINDS)[number])) {
    return "Choose a supported document type.";
  }

  return null;
}

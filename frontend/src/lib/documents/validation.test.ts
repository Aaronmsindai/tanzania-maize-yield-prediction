import { describe, expect, it } from "vitest";
import {
  buildDocumentPath,
  sanitiseDocumentName,
  validateDocumentUpload,
} from "./validation";

describe("application document validation", () => {
  it("rejects unsupported files and oversized uploads", () => {
    expect(
      validateDocumentUpload({
        mimeType: "application/zip",
        byteSize: 100,
        documentType: "OTHER",
      }),
    ).toContain("PDF");
    expect(
      validateDocumentUpload({
        mimeType: "application/pdf",
        byteSize: 6 * 1024 * 1024,
        documentType: "FARM_RECORD",
      }),
    ).toContain("5 MB");
  });

  it("keeps storage paths inside the organisation and application folder", () => {
    expect(sanitiseDocumentName("../secret id.pdf")).toBe("secret-id.pdf");
    expect(
      buildDocumentPath(
        "11111111-1111-1111-1111-111111111111",
        42,
        "farm record.pdf",
        "doc-1",
      ),
    ).toBe("11111111-1111-1111-1111-111111111111/42/doc-1-farm-record.pdf");
  });
});

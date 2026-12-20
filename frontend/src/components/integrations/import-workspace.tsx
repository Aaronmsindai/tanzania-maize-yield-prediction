"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { applyMapping, EXTERNAL_FIELDS, parseCsv } from "@/lib/imports/tabular";
import {
  convertConfiguredUnit,
  validateExternalRows,
  validateMapping,
} from "@/lib/imports/validation";
import { getMessages } from "@/lib/i18n/messages";
import type { Locale } from "@/lib/i18n/config";
import { uiText } from "@/lib/i18n/text";

export type ImportHistoryRow = {
  id: string;
  file_name: string;
  legal_basis: string;
  consent_reference: string;
  row_count: number;
  created_at: string;
};

function fieldLabel(locale: Locale, field: string) {
  const labels: Record<string, [string, string]> = {
    externalRecordId: ["External record ID", "Kitambulisho cha rekodi ya nje"],
    farmerName: ["Farmer name", "Jina la mkulima"],
    region: ["Region", "Mkoa"],
    district: ["District", "Wilaya"],
    ward: ["Ward", "Kata"],
    farmArea: ["Farm area", "Eneo la shamba"],
    crop: ["Crop", "Zao"],
    productionQuantity: ["Production quantity", "Kiasi cha uzalishaji"],
    expectedRevenue: ["Expected revenue", "Mapato yanayotarajiwa"],
    yieldKg: ["Yield kg", "Mavuno kwa kilo"],
  };
  const pair = labels[field];
  return pair ? uiText(locale, pair[0], pair[1]) : field;
}

export default function ImportWorkspace({
  locale = "en",
  organisationId,
  disconnected,
  existingExternalIds = [],
  history = [],
}: {
  locale?: Locale;
  organisationId: string | null;
  disconnected: boolean;
  existingExternalIds?: string[];
  history?: ImportHistoryRow[];
}) {
  const copy = getMessages(locale);
  const [headers, setHeaders] = useState<string[]>([]);
  const [rows, setRows] = useState<string[][]>([]);
  const [mapping, setMapping] = useState<Record<string, string>>({});
  const [legalBasis, setLegalBasis] = useState("");
  const [consentReference, setConsentReference] = useState("");
  const [sourceOrganisation, setSourceOrganisation] = useState("");
  const [sourceSystem, setSourceSystem] = useState("CSV or Excel");
  const [fileName, setFileName] = useState("");
  const [areaUnit, setAreaUnit] = useState("hectare");
  const [mappingName, setMappingName] = useState("Default farm import");
  const [message, setMessage] = useState("");

  const preview = headers.length ? applyMapping({ headers, rows }, mapping) : [];
  const convertedPreview = preview.map((row) => {
    if (!row.farmArea || areaUnit === "hectare") {
      return row;
    }
    try {
      return {
        ...row,
        farmArea: String(convertConfiguredUnit(Number(row.farmArea), areaUnit, "hectare")),
        farmAreaUnit: "hectare",
      };
    } catch {
      return row;
    }
  });
  const mappingErrors = headers.length ? validateMapping(mapping) : [];
  const issues = [...validateExternalRows(convertedPreview, existingExternalIds)];

  async function loadFile(file: File) {
    setFileName(file.name);
    if (file.name.toLowerCase().endsWith(".csv")) {
      const sheet = parseCsv(await file.text());
      setHeaders(sheet.headers);
      setRows(sheet.rows);
      return;
    }
    const body = new FormData();
    body.set("file", file);
    const response = await fetch("/api/imports/parse", { method: "POST", body });
    const payload = await response.json();
    if (!response.ok) {
      setMessage(payload.error ?? "Unable to read this file.");
      return;
    }
    setHeaders(payload.headers);
    setRows(payload.rows);
  }

  async function saveMapping() {
    if (!organisationId || disconnected) {
      setMessage("The mapping can be previewed here. Saving needs a signed-in organisation.");
      return;
    }
    const supabase = createClient();
    const { error } = await supabase.rpc("save_external_data_mapping", {
      p_organisation_id: organisationId,
      p_name: mappingName,
      p_mapping: mapping,
    });
    setMessage(error ? "Unable to save this mapping." : "Mapping saved for this organisation.");
  }

  async function saveImport() {
    if (mappingErrors.length > 0 || issues.some((issue) => issue.severity === "error")) {
      setMessage(mappingErrors[0] ?? "Fix validation errors before saving.");
      return;
    }
    if (!legalBasis.trim() || !consentReference.trim() || !sourceOrganisation.trim()) {
      setMessage("Enter the source organisation, legal basis, and consent or authority reference.");
      return;
    }
    if (!organisationId || disconnected) {
      setMessage("Preview is available. Saving imported records needs a signed-in organisation.");
      return;
    }
    const supabase = createClient();
    const { error } = await supabase.rpc("save_external_data_import", {
      p_organisation_id: organisationId,
      p_source_organisation: sourceOrganisation,
      p_source_system: sourceSystem,
      p_file_name: fileName || "uploaded-file",
      p_legal_basis: legalBasis,
      p_consent_reference: consentReference,
      p_records: convertedPreview,
    });
    setMessage(error ? "Unable to save this import. Existing farmer records were not changed." : "Import saved. Farmer master records were not overwritten.");
  }

  return (
    <div className="space-y-5">
      <p className="rounded-2xl border bg-white p-4 text-sm">
        {copy.connectorStatus}
      </p>
      <input type="file" accept=".csv,.xlsx" onChange={(event) => {
        const file = event.target.files?.[0];
        if (file) void loadFile(file);
      }} />
      {headers.length > 0 ? (
        <div className="grid gap-2 md:grid-cols-2">
          {EXTERNAL_FIELDS.map((field) => (
            <label key={field} className="text-sm">
              {fieldLabel(locale, field)}
              <select aria-label={field} className="mt-1 w-full rounded-xl border px-3 py-2" value={mapping[field] ?? ""} onChange={(event) => setMapping({ ...mapping, [field]: event.target.value })}>
                <option value="">Not mapped</option>
                {headers.map((header) => <option key={header} value={header}>{header}</option>)}
              </select>
            </label>
          ))}
        </div>
      ) : null}
      <label className="block text-sm">{uiText(locale, "Farm area unit in the file", "Kipimo cha eneo la shamba kwenye faili")}
        <select value={areaUnit} onChange={(event) => setAreaUnit(event.target.value)} className="mt-1 w-full rounded-xl border px-3 py-2">
          <option value="hectare">Hectare</option>
          <option value="acre">Acre, converted to hectare</option>
        </select>
      </label>
      <label className="block text-sm">{uiText(locale, "Source organisation", "Shirika chanzo")}
        <input value={sourceOrganisation} onChange={(event) => setSourceOrganisation(event.target.value)} className="mt-1 w-full rounded-xl border px-3 py-2" />
      </label>
      <label className="block text-sm">{uiText(locale, "Source system", "Mfumo chanzo")}
        <input value={sourceSystem} onChange={(event) => setSourceSystem(event.target.value)} className="mt-1 w-full rounded-xl border px-3 py-2" />
      </label>
      <label className="block text-sm">{uiText(locale, "Legal basis", "Msingi wa kisheria")}
        <input value={legalBasis} onChange={(event) => setLegalBasis(event.target.value)} className="mt-1 w-full rounded-xl border px-3 py-2" />
      </label>
      <label className="block text-sm">{uiText(locale, "Consent or authority reference", "Rejea ya idhini au mamlaka")}
        <input value={consentReference} onChange={(event) => setConsentReference(event.target.value)} className="mt-1 w-full rounded-xl border px-3 py-2" />
      </label>
      <label className="block text-sm">{uiText(locale, "Mapping name", "Jina la uoanishaji")}
        <input value={mappingName} onChange={(event) => setMappingName(event.target.value)} className="mt-1 w-full rounded-xl border px-3 py-2" />
      </label>
      <div className="overflow-x-auto rounded-2xl border bg-white p-4 text-sm">
        <p>{convertedPreview.length} preview row(s). {mappingErrors.length + issues.length} validation notice(s).</p>
        <ul className="mt-2 space-y-1">
          {mappingErrors.map((error) => <li key={error}>{error}</li>)}
          {issues.slice(0, 8).map((issue) => (
            <li key={`${issue.rowNumber}-${issue.field}-${issue.message}`}>Row {issue.rowNumber}: {issue.message}</li>
          ))}
        </ul>
        {convertedPreview.length > 0 ? (
          <table className="mt-3 min-w-full text-left">
            <thead>
              <tr>
                <th className="p-2">External ID</th>
                <th className="p-2">Farmer</th>
                <th className="p-2">Crop</th>
                <th className="p-2">Farm area</th>
              </tr>
            </thead>
            <tbody>
              {convertedPreview.slice(0, 8).map((row) => (
                <tr key={row.rowNumber}>
                  <td className="p-2">{row.externalRecordId || "Missing"}</td>
                  <td className="p-2">{row.farmerName || "Missing"}</td>
                  <td className="p-2">{row.crop || "Not recorded"}</td>
                  <td className="p-2">{row.farmArea || "Not recorded"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : null}
      </div>
      <div className="flex flex-wrap gap-3">
        <button type="button" onClick={() => void saveMapping()} className="rounded-full border px-4 py-2 text-sm font-semibold">
          {copy.saveMapping}
        </button>
        <button type="button" onClick={() => void saveImport()} className="rounded-full bg-[#14352b] px-4 py-2 text-sm font-semibold text-white">
          {copy.saveImport}
        </button>
      </div>
      {history.length > 0 ? (
        <section className="rounded-2xl border bg-white p-4 text-sm">
          <h2 className="font-semibold">Import history</h2>
          <ul className="mt-2 space-y-1">
            {history.map((item) => (
              <li key={item.id}>{item.file_name} · {item.row_count} row(s) · {item.created_at}</li>
            ))}
          </ul>
        </section>
      ) : null}
      {message ? <p className="text-sm">{message}</p> : null}
    </div>
  );
}

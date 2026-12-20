export type ImportIssue = {
  rowNumber: number;
  field: string;
  message: string;
  severity: "error" | "warning";
};

export const REQUIRED_EXTERNAL_FIELDS = ["externalRecordId"] as const;

export function validateMapping(
  mapping: Record<string, string>,
  requiredFields: readonly string[] = REQUIRED_EXTERNAL_FIELDS,
) {
  return requiredFields
    .filter((field) => !mapping[field]?.trim())
    .map((field) => `Map a column to ${field} before importing.`);
}

export function validateExternalRows(
  rows: Array<Record<string, string>>,
  existingExternalIds: string[] = [],
) {
  const issues: ImportIssue[] = [];
  const seen = new Set<string>();
  const knownIds = new Set(existingExternalIds);

  rows.forEach((row, index) => {
    const rowNumber = Number(row.rowNumber ?? index + 2);
    if (!row.externalRecordId?.trim()) {
      issues.push({
        rowNumber,
        field: "externalRecordId",
        message: "External record ID is required.",
        severity: "error",
      });
    } else if (seen.has(row.externalRecordId) || knownIds.has(row.externalRecordId)) {
      issues.push({
        rowNumber,
        field: "externalRecordId",
        message: "This external record ID is duplicated or already imported.",
        severity: "error",
      });
    } else {
      seen.add(row.externalRecordId);
    }

    if (!row.farmerName?.trim()) {
      issues.push({
        rowNumber,
        field: "farmerName",
        message: "Farmer name is missing.",
        severity: "warning",
      });
    }

    if (row.farmArea && (!Number.isFinite(Number(row.farmArea)) || Number(row.farmArea) <= 0)) {
      issues.push({
        rowNumber,
        field: "farmArea",
        message: "Farm area must be a positive number when provided.",
        severity: "error",
      });
    }

    if (row.region && row.region.trim().length < 2) {
      issues.push({
        rowNumber,
        field: "region",
        message: "Region is too short to use as a location.",
        severity: "warning",
      });
    }
  });

  return issues;
}

export function validateKnownLocations(
  rows: Array<Record<string, string>>,
  knownRegions: string[],
) {
  if (knownRegions.length === 0) {
    return [] as ImportIssue[];
  }

  const known = new Set(knownRegions.map((region) => region.trim().toLowerCase()));
  const issues: ImportIssue[] = [];
  rows.forEach((row, index) => {
    if (row.region && !known.has(row.region.trim().toLowerCase())) {
      issues.push({
        rowNumber: Number(row.rowNumber ?? index + 2),
        field: "region",
        message: "This region is not in the configured geographic catalogue.",
        severity: "warning",
      });
    }
  });

  return issues;
}

export function convertConfiguredUnit(
  value: number,
  fromUnit: string,
  toUnit: string,
) {
  if (fromUnit === toUnit) {
    return value;
  }
  if (fromUnit === "acre" && toUnit === "hectare") {
    return value * 0.40468564224;
  }
  if (fromUnit === "hectare" && toUnit === "acre") {
    return value / 0.40468564224;
  }
  if (fromUnit === "kg" && toUnit === "tonne") {
    return value / 1000;
  }
  if (fromUnit === "tonne" && toUnit === "kg") {
    return value * 1000;
  }
  throw new Error("That unit conversion is not configured.");
}

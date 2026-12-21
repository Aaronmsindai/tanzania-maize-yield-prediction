import { inflateRawSync } from "node:zlib";

export type TabularSheet = {
  headers: string[];
  rows: string[][];
};

const MAX_BYTES = 2_000_000;

function parseCsvLine(line: string) {
  const cells: string[] = [];
  let current = "";
  let quoted = false;

  for (let index = 0; index < line.length; index += 1) {
    const char = line[index];
    if (char === '"') {
      if (quoted && line[index + 1] === '"') {
        current += '"';
        index += 1;
      } else {
        quoted = !quoted;
      }
    } else if (char === "," && !quoted) {
      cells.push(current.trim());
      current = "";
    } else {
      current += char;
    }
  }

  cells.push(current.trim());
  return cells;
}

export function parseCsv(text: string): TabularSheet {
  const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/).filter((line) => line.trim());
  if (lines.length === 0) {
    throw new Error("The CSV file is empty.");
  }

  const headers = parseCsvLine(lines[0]);
  const rows = lines.slice(1).map(parseCsvLine);
  return { headers, rows };
}

function readUInt32(buffer: Buffer, offset: number) {
  return buffer.readUInt32LE(offset);
}

function readUInt16(buffer: Buffer, offset: number) {
  return buffer.readUInt16LE(offset);
}

function unzipEntries(buffer: Buffer) {
  const entries = new Map<string, Buffer>();
  let offset = 0;

  while (offset + 30 <= buffer.length) {
    const signature = readUInt32(buffer, offset);
    if (signature !== 0x04034b50) {
      break;
    }

    const method = readUInt16(buffer, offset + 8);
    const compressedSize = readUInt32(buffer, offset + 18);
    const fileNameLength = readUInt16(buffer, offset + 26);
    const extraLength = readUInt16(buffer, offset + 28);
    const nameStart = offset + 30;
    const name = buffer.subarray(nameStart, nameStart + fileNameLength).toString("utf8");
    const dataStart = nameStart + fileNameLength + extraLength;
    const data = buffer.subarray(dataStart, dataStart + compressedSize);

    if (name.includes("..") || name.startsWith("/")) {
      throw new Error("The workbook contains an unsafe file path.");
    }

    if (method === 0) {
      entries.set(name, Buffer.from(data));
    } else if (method === 8) {
      entries.set(name, inflateRawSync(data));
    } else {
      throw new Error("The workbook uses an unsupported compression method.");
    }

    offset = dataStart + compressedSize;
  }

  return entries;
}

function decodeXml(value: string) {
  return value
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

function sharedStrings(xml: string) {
  return [...xml.matchAll(/<si\b[^>]*>([\s\S]*?)<\/si>/g)].map((match) =>
    decodeXml(match[1].replace(/<[^>]+>/g, "")),
  );
}

function columnIndex(cellRef: string) {
  const letters = cellRef.replace(/[0-9]/g, "");
  let index = 0;
  for (const letter of letters) {
    index = index * 26 + (letter.charCodeAt(0) - 64);
  }
  return index - 1;
}

export function parseXlsx(buffer: Buffer): TabularSheet {
  const entries = unzipEntries(buffer);
  const sheet = entries.get("xl/worksheets/sheet1.xml");
  if (!sheet) {
    throw new Error("The workbook does not contain a first worksheet.");
  }

  const strings = entries.has("xl/sharedStrings.xml")
    ? sharedStrings(entries.get("xl/sharedStrings.xml")!.toString("utf8"))
    : [];
  const xml = sheet.toString("utf8");
  const rows = [...xml.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)].map((rowMatch) => {
    const cells: string[] = [];
    for (const cellMatch of rowMatch[1].matchAll(/<c\b([^>]*)>([\s\S]*?)<\/c>/g)) {
      const attrs = cellMatch[1];
      const ref = /r="([A-Z]+[0-9]+)"/.exec(attrs)?.[1];
      const type = /t="([^"]+)"/.exec(attrs)?.[1];
      const raw = /<v>([\s\S]*?)<\/v>/.exec(cellMatch[2])?.[1] ?? "";
      const inline = /<t[^>]*>([\s\S]*?)<\/t>/.exec(cellMatch[2])?.[1] ?? "";
      const value =
        type === "s"
          ? strings[Number(raw)] ?? ""
          : type === "inlineStr"
            ? decodeXml(inline)
            : decodeXml(raw);
      const index = ref ? columnIndex(ref) : cells.length;
      cells[index] = value;
    }
    return cells.map((cell) => cell ?? "");
  });

  if (rows.length === 0) {
    throw new Error("The worksheet is empty.");
  }

  return {
    headers: rows[0].map((header) => header.trim()),
    rows: rows.slice(1),
  };
}

export function parseImportFile(fileName: string, bytes: Buffer): TabularSheet {
  if (bytes.byteLength === 0 || bytes.byteLength > MAX_BYTES) {
    throw new Error("Upload a CSV or Excel file no larger than 2 MB.");
  }

  const lower = fileName.toLowerCase();
  if (lower.endsWith(".csv")) {
    return parseCsv(bytes.toString("utf8"));
  }
  if (lower.endsWith(".xlsx")) {
    return parseXlsx(bytes);
  }

  throw new Error("Upload a .csv or .xlsx file.");
}

export const SIMULATION_FIELDS = [
  "farmerRef",
  "region",
  "crop",
  "loanAmount",
  "interestRate",
  "termMonths",
  "grossRevenue",
  "operatingExpenses",
  "probabilityOfDefault",
] as const;

export const EXTERNAL_FIELDS = [
  "externalRecordId",
  "farmerName",
  "region",
  "district",
  "ward",
  "farmArea",
  "crop",
  "productionQuantity",
  "expectedRevenue",
  "yieldKg",
] as const;

export function applyMapping(
  sheet: TabularSheet,
  mapping: Record<string, string>,
) {
  return sheet.rows.map((row, index) => {
    const record: Record<string, string> = { rowNumber: String(index + 2) };
    for (const [field, header] of Object.entries(mapping)) {
      const column = sheet.headers.indexOf(header);
      record[field] = column >= 0 ? row[column] ?? "" : "";
    }
    return record;
  });
}

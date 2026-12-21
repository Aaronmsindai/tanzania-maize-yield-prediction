import { describe, expect, it } from "vitest";
import { applyMapping, parseCsv, parseImportFile } from "./tabular";
import { convertConfiguredUnit, validateExternalRows, validateMapping } from "./validation";
import { deflateRawSync } from "node:zlib";

function crc32(buffer: Buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function zipStore(files: Record<string, string>) {
  const chunks: Buffer[] = [];
  const centrals: Buffer[] = [];
  let offset = 0;

  for (const [name, content] of Object.entries(files)) {
    const data = Buffer.from(content);
    const compressed = deflateRawSync(data);
    const nameBuffer = Buffer.from(name);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(8, 8);
    local.writeUInt32LE(crc32(data), 14);
    local.writeUInt32LE(compressed.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(nameBuffer.length, 26);
    chunks.push(local, nameBuffer, compressed);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(8, 10);
    central.writeUInt32LE(crc32(data), 16);
    central.writeUInt32LE(compressed.length, 20);
    central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(nameBuffer.length, 28);
    central.writeUInt32LE(offset, 42);
    centrals.push(central, nameBuffer);
    offset += local.length + nameBuffer.length + compressed.length;
  }

  const centralSize = centrals.reduce((sum, chunk) => sum + chunk.length, 0);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(Object.keys(files).length, 8);
  end.writeUInt16LE(Object.keys(files).length, 10);
  end.writeUInt32LE(centralSize, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...chunks, ...centrals, end]);
}

describe("external data imports", () => {
  it("parses CSV and maps columns", () => {
    const sheet = parseCsv("External ID,Farm size\nEXT-1,2.5\n");
    const mapped = applyMapping(sheet, {
      externalRecordId: "External ID",
      farmArea: "Farm size",
    });
    expect(mapped[0].externalRecordId).toBe("EXT-1");
    expect(mapped[0].farmArea).toBe("2.5");
  });

  it("reads a simple xlsx worksheet", () => {
    const workbook = zipStore({
      "xl/worksheets/sheet1.xml":
        '<worksheet><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>External ID</t></is></c></row><row r="2"><c r="A2"><v>EXT-9</v></c></row></sheetData></worksheet>',
    });
    const sheet = parseImportFile("farmers.xlsx", workbook);
    expect(sheet.headers[0]).toBe("External ID");
    expect(sheet.rows[0][0]).toBe("EXT-9");
  });

  it("flags duplicates and invalid farm areas", () => {
    const issues = validateExternalRows(
      [
        { rowNumber: "2", externalRecordId: "EXT-1", farmerName: "Asha", farmArea: "2" },
        { rowNumber: "3", externalRecordId: "EXT-1", farmerName: "Juma", farmArea: "-1" },
      ],
      ["EXT-9"],
    );
    expect(issues.some((issue) => issue.message.includes("duplicated"))).toBe(true);
    expect(issues.some((issue) => issue.field === "farmArea")).toBe(true);
  });

  it("reports a mapping error when the external record ID is not mapped", () => {
    expect(validateMapping({ farmerName: "Name" })).toContain(
      "Map a column to externalRecordId before importing.",
    );
  });

  it("converts acres only when that conversion is requested", () => {
    expect(convertConfiguredUnit(1, "acre", "hectare")).toBeCloseTo(0.4047, 3);
    expect(() => convertConfiguredUnit(1, "bag", "kg")).toThrow("not configured");
  });

  it("imports a large CSV within the processing path", () => {
    const lines = ["farmer,amount", ...Array.from({ length: 1000 }, (_, index) => `F${index},1000`)];
    const sheet = parseCsv(lines.join("\n"));
    expect(sheet.rows).toHaveLength(1000);
  });
});

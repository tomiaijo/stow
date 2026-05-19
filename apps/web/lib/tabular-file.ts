import { read, utils } from "xlsx";

import { buildSuggestedMapping, type UploadKind } from "@/lib/upload-definitions";

export type TabularFileKind =
  | "csv"
  | "tsv"
  | "txt"
  | "psv"
  | "xlsx"
  | "xls"
  | "xlsm"
  | "xlsb"
  | "ods"
  | "fods"
  | "dif"
  | "slk"
  | "prn"
  | "html"
  | "unknown";

export type ParsedTabularSheet = {
  name: string;
  rows: string[][];
};

export type ParsedTabularFile = {
  fileName: string;
  kind: TabularFileKind;
  sheets: ParsedTabularSheet[];
};

export type TabularSelection = {
  headerRowIndex: number;
  sheetName: string;
};

export type TabularPreviewSheet = {
  name: string;
  rowCount: number;
  sampleRows: string[][];
};

export type TabularPreview = {
  fileName: string;
  kind: TabularFileKind;
  sheets: TabularPreviewSheet[];
};

const workbookLikeKinds = new Set<TabularFileKind>([
  "xlsx",
  "xls",
  "xlsm",
  "xlsb",
  "ods",
  "fods",
  "dif",
  "slk",
  "prn",
  "html",
]);

const textLikeKinds = new Set<TabularFileKind>(["csv", "tsv", "txt", "psv"]);

const maxPreviewRowCount = 24;
const maxLocalHeaderSearchRows = 24;

export const tabularUploadAccept =
  ".csv,.tsv,.txt,.psv,.xlsx,.xls,.xlsm,.xlsb,.ods,.fods,.dif,.slk,.prn,.html,.htm,text/csv,text/tab-separated-values,text/plain,text/html,application/vnd.ms-excel,application/vnd.ms-excel.sheet.binary.macroEnabled.12,application/vnd.ms-excel.sheet.macroEnabled.12,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.oasis.opendocument.spreadsheet,application/x-dif,application/vnd.lotus-1-2-3";

export async function parseTabularFile(file: File): Promise<ParsedTabularFile> {
  const kind = detectTabularFileKind(file);
  const arrayBuffer = await file.arrayBuffer();

  if (workbookLikeKinds.has(kind) || shouldTryWorkbookParse(file, kind)) {
    try {
      const workbook = read(arrayBuffer, { cellDates: false, type: "array" });
      const sheets = workbook.SheetNames.map((sheetName) => ({
        name: sheetName,
        rows: normalizeRows(
          utils.sheet_to_json<(number | string | boolean | null)[]>(workbook.Sheets[sheetName], {
            blankrows: false,
            defval: "",
            header: 1,
            raw: false,
          }),
        ),
      })).filter((sheet) => sheet.rows.length > 0);

      if (sheets.length > 0) {
        return {
          fileName: file.name,
          kind,
          sheets,
        };
      }
    } catch {
      if (!textLikeKinds.has(kind)) {
        // Fall through to text parsing so delimited exports with odd extensions still work.
      }
    }
  }

  return {
    fileName: file.name,
    kind,
    sheets: [
      {
        name: "Sheet1",
        rows: parseDelimitedTextRows(decodeTextContent(arrayBuffer)),
      },
    ],
  };
}

export function buildTabularPreview(parsed: ParsedTabularFile): TabularPreview {
  return {
    fileName: parsed.fileName,
    kind: parsed.kind,
    sheets: parsed.sheets.map((sheet) => ({
      name: sheet.name,
      rowCount: sheet.rows.length,
      sampleRows: sheet.rows.slice(0, maxPreviewRowCount),
    })),
  };
}

export function materializeCsvFromSelection(
  parsed: ParsedTabularFile,
  selection: TabularSelection,
): string {
  const sheet = parsed.sheets.find((candidate) => candidate.name === selection.sheetName);
  if (!sheet) {
    throw new Error(`Unable to find sheet ${selection.sheetName}.`);
  }

  const rows = sheet.rows.slice(selection.headerRowIndex).filter(hasAnyCellValue);
  return rows.map((row) => row.map(toCsvCell).join(",")).join("\n");
}

export function selectBestLocalTabularCandidate(
  kind: UploadKind,
  parsed: ParsedTabularFile,
): TabularSelection {
  let bestMatch: {
    headerRowIndex: number;
    headerWidth: number;
    matchedFields: number;
    rowCount: number;
    sheetName: string;
  } | null = null;

  for (const sheet of parsed.sheets) {
    const maxHeaderRowIndex = Math.min(sheet.rows.length, maxLocalHeaderSearchRows);
    for (let headerRowIndex = 0; headerRowIndex < maxHeaderRowIndex; headerRowIndex += 1) {
      const headers = normalizeHeaderRow(sheet.rows[headerRowIndex] ?? []);
      if (headers.length === 0) {
        continue;
      }

      const headerWidth = headers.length;
      const matchedFields = Object.keys(buildSuggestedMapping(kind, headers)).length;
      const rowCount = sheet.rows.slice(headerRowIndex + 1).filter(hasAnyCellValue).length;

      if (!bestMatch) {
        bestMatch = {
          headerWidth,
          headerRowIndex,
          matchedFields,
          rowCount,
          sheetName: sheet.name,
        };
        continue;
      }

      if (matchedFields > bestMatch.matchedFields) {
        bestMatch = {
          headerWidth,
          headerRowIndex,
          matchedFields,
          rowCount,
          sheetName: sheet.name,
        };
        continue;
      }

      if (matchedFields === bestMatch.matchedFields && headerWidth > bestMatch.headerWidth) {
        bestMatch = {
          headerWidth,
          headerRowIndex,
          matchedFields,
          rowCount,
          sheetName: sheet.name,
        };
        continue;
      }

      if (
        matchedFields === bestMatch.matchedFields &&
        headerWidth === bestMatch.headerWidth &&
        rowCount > bestMatch.rowCount
      ) {
        bestMatch = {
          headerWidth,
          headerRowIndex,
          matchedFields,
          rowCount,
          sheetName: sheet.name,
        };
      }
    }
  }

  if (bestMatch) {
    return {
      headerRowIndex: bestMatch.headerRowIndex,
      sheetName: bestMatch.sheetName,
    };
  }

  return {
    headerRowIndex: 0,
    sheetName: parsed.sheets[0]?.name ?? "Sheet1",
  };
}

function detectTabularFileKind(file: File): TabularFileKind {
  const fileName = file.name.toLowerCase();
  const mimeType = file.type.toLowerCase();

  if (fileName.endsWith(".xlsb")) {
    return "xlsb";
  }
  if (fileName.endsWith(".xlsm")) {
    return "xlsm";
  }

  if (fileName.endsWith(".xlsx")) {
    return "xlsx";
  }
  if (fileName.endsWith(".xls")) {
    return "xls";
  }
  if (fileName.endsWith(".ods")) {
    return "ods";
  }
  if (fileName.endsWith(".fods")) {
    return "fods";
  }
  if (fileName.endsWith(".tsv")) {
    return "tsv";
  }
  if (fileName.endsWith(".psv")) {
    return "psv";
  }
  if (fileName.endsWith(".dif")) {
    return "dif";
  }
  if (fileName.endsWith(".slk")) {
    return "slk";
  }
  if (fileName.endsWith(".prn")) {
    return "prn";
  }
  if (fileName.endsWith(".html") || fileName.endsWith(".htm")) {
    return "html";
  }
  if (fileName.endsWith(".txt")) {
    return "txt";
  }
  if (fileName.endsWith(".csv")) {
    return "csv";
  }
  if (mimeType === "application/vnd.ms-excel.sheet.binary.macroenabled.12") {
    return "xlsb";
  }
  if (mimeType === "application/vnd.ms-excel.sheet.macroenabled.12") {
    return "xlsm";
  }
  if (mimeType === "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet") {
    return "xlsx";
  }
  if (mimeType === "application/vnd.ms-excel") {
    return "xls";
  }
  if (mimeType === "application/vnd.oasis.opendocument.spreadsheet") {
    return "ods";
  }
  if (mimeType === "text/csv") {
    return "csv";
  }
  if (mimeType === "text/tab-separated-values") {
    return "tsv";
  }
  if (mimeType === "text/html") {
    return "html";
  }
  if (mimeType === "application/x-dif") {
    return "dif";
  }

  return "unknown";
}

function shouldTryWorkbookParse(file: File, kind: TabularFileKind): boolean {
  if (kind !== "unknown") {
    return false;
  }

  const mimeType = file.type.toLowerCase();
  return mimeType.includes("excel") || mimeType.includes("spreadsheet") || mimeType.includes("sheet");
}

function decodeTextContent(content: ArrayBuffer): string {
  return new TextDecoder().decode(content);
}

function parseDelimitedTextRows(content: string): string[][] {
  const lines = content
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  if (lines.length === 0) {
    return [];
  }

  const delimiter = detectDelimiter(lines);
  return lines.map((line) => splitRow(line, delimiter));
}

function detectDelimiter(lines: string[]): string {
  const delimiters = [",", ";", "\t", "|"];

  const ranked = delimiters
    .map((delimiter) => ({
      count: Math.max(...lines.slice(0, 5).map((line) => line.split(delimiter).length)),
      delimiter,
    }))
    .sort((left, right) => right.count - left.count);

  return ranked[0]?.count > 1 ? ranked[0].delimiter : ",";
}

function splitRow(row: string, delimiter: string): string[] {
  return row.split(delimiter).map((cell) => `${cell}`.trim().replace(/^"|"$/g, ""));
}

function normalizeRows(rows: Array<Array<number | string | boolean | null>>): string[][] {
  return rows
    .map((row) =>
      trimTrailingEmptyCells(
        row.map((cell) => (cell === null || cell === undefined ? "" : `${cell}`.trim())),
      ),
    )
    .filter(hasAnyCellValue);
}

function normalizeHeaderRow(row: string[]): string[] {
  return trimTrailingEmptyCells(row.map((cell) => cell.trim()));
}

function trimTrailingEmptyCells(row: string[]): string[] {
  const nextRow = [...row];
  while (nextRow.length > 0 && nextRow[nextRow.length - 1]?.trim() === "") {
    nextRow.pop();
  }
  return nextRow;
}

function hasAnyCellValue(row: string[]): boolean {
  return row.some((cell) => cell.trim().length > 0);
}

function toCsvCell(value: string): string {
  if (/[",\n]/.test(value)) {
    return `"${value.replaceAll("\"", "\"\"")}"`;
  }
  return value;
}

import {
  buildSuggestedMapping,
  getUploadConfig,
  uploadKinds,
  type UploadKind,
} from "@/lib/upload-definitions";
import {
  buildTabularPreview,
  materializeCsvFromSelection,
  parseTabularFile,
  selectBestLocalTabularCandidate,
  type ParsedTabularFile,
  type TabularPreview,
} from "@/lib/tabular-file";

export { uploadKinds, type UploadConfig, type UploadKind } from "@/lib/upload-definitions";

export type UploadAnalysis = {
  columnMapping: Record<string, string>;
  delimiter: string;
  headers: string[];
  isReady: boolean;
  mappingNotes: string | null;
  mappingSource: "heuristic" | "llm" | "manual";
  missingRequiredColumns: string[];
  rowCount: number;
};

export type UploadMappingSuggestion = {
  columnMapping: Record<string, string>;
  headerRowIndex?: number;
  mappingNotes?: string | null;
  mappingSource?: "heuristic" | "llm";
  sheetName?: string;
};

export type UploadDraft = {
  analysis: UploadAnalysis | null;
  content: string | null;
  fileName: string | null;
};

export type UploadDrafts = Record<UploadKind, UploadDraft>;

export type UploadAnalysisRequest = {
  kind: UploadKind;
  preview: TabularPreview;
};

export type UploadWorkbookAnalysisRequest = {
  mode: "workbook";
  preview: TabularPreview;
};

export type UploadAnalysisResponse = {
  suggestion: UploadMappingSuggestion | null;
};

export type UploadWorkbookSuggestions = Partial<Record<UploadKind, UploadMappingSuggestion | null>>;

export type UploadWorkbookAnalysisResponse = {
  suggestions: UploadWorkbookSuggestions;
};

export type CsvPreview = {
  delimiter: string;
  headers: string[];
  rowCount: number;
  sampleRows: Array<Record<string, string>>;
};

export type PreparedUpload = {
  analysis: UploadAnalysis;
  normalizedContent: string;
};

export type PreparedWorkbookUpload = {
  preparedUploads: Partial<Record<UploadKind, PreparedUpload>>;
};

const llmInferenceRequiredMessage =
  "LLM upload inference is required but did not return a usable mapping.";

export function defaultUploadDrafts(): UploadDrafts {
  return {
    inbound: {
      analysis: analyzeCsvUpload("inbound", ""),
      content: "",
      fileName: "No inbound file",
    },
    inventory: { fileName: null, content: null, analysis: null },
    item_master: { fileName: null, content: null, analysis: null },
    sales: { fileName: null, content: null, analysis: null },
  };
}

export function analyzeCsvUpload(kind: UploadKind, content: string): UploadAnalysis {
  return analyzeCsvUploadWithSuggestion(kind, content);
}

export function analyzeCsvUploadWithSuggestion(
  kind: UploadKind,
  content: string,
  suggestion?: UploadMappingSuggestion | null,
): UploadAnalysis {
  const preview = buildCsvPreview(content);
  const config = getUploadConfig(kind);

  if (kind === "inbound" && content.trim().length === 0) {
    return {
      columnMapping: Object.fromEntries(
        config.requiredColumns.map((column) => [column, column]),
      ),
      delimiter: ",",
      headers: config.requiredColumns,
      isReady: true,
      mappingNotes: suggestion?.mappingNotes ?? null,
      mappingSource: suggestion?.mappingSource ?? "heuristic",
      missingRequiredColumns: [],
      rowCount: 0,
    };
  }

  if (preview.headers.length === 0) {
    return {
      columnMapping: {},
      delimiter: preview.delimiter,
      headers: preview.headers,
      isReady: false,
      mappingNotes: suggestion?.mappingNotes ?? null,
      mappingSource: suggestion?.mappingSource ?? "heuristic",
      missingRequiredColumns: config.requiredColumns,
      rowCount: preview.rowCount,
    };
  }

  const suggestedMapping = normalizeColumnMapping(suggestion?.columnMapping ?? {});
  const columnMapping =
    suggestion?.mappingSource === "llm"
      ? suggestedMapping
      : mergeColumnMappings(buildSuggestedMapping(kind, preview.headers), suggestedMapping);
  const missingRequiredColumns = config.requiredColumns.filter(
    (requiredColumn) => !columnMapping[requiredColumn],
  );

  return {
    columnMapping,
    delimiter: preview.delimiter,
    headers: preview.headers,
    isReady: missingRequiredColumns.length === 0,
    mappingNotes: suggestion?.mappingNotes ?? null,
    mappingSource: suggestion?.mappingSource ?? "heuristic",
    missingRequiredColumns,
    rowCount: preview.rowCount,
  };
}

export function updateUploadMapping(
  kind: UploadKind,
  analysis: UploadAnalysis,
  requiredColumn: string,
  header: string,
): UploadAnalysis {
  const columnMapping = {
    ...analysis.columnMapping,
    [requiredColumn]: header,
  };
  const missingRequiredColumns = getUploadConfig(kind).requiredColumns.filter(
    (column) => !columnMapping[column],
  );

  return {
    ...analysis,
    columnMapping,
    isReady: missingRequiredColumns.length === 0,
    mappingNotes: null,
    mappingSource: "manual",
    missingRequiredColumns,
  };
}

export async function prepareUpload(
  kind: UploadKind,
  file: File,
  options?: {
    fetchImpl?: typeof fetch;
    preferRemote?: boolean;
  },
): Promise<PreparedUpload> {
  const parsedFile = await parseTabularFile(file);
  const preferRemote = options?.preferRemote ?? true;

  if (!preferRemote) {
    const localTextCsvContent = await materializeLocalTextCsv(file);
    const localSelection = selectBestLocalTabularCandidate(kind, parsedFile);
    const localNormalizedContent =
      localTextCsvContent ?? materializeCsvFromSelection(parsedFile, localSelection);

    return buildPreparedUpload(kind, localNormalizedContent);
  }

  const fetchImpl = options?.fetchImpl ?? globalThis.fetch;
  if (typeof fetchImpl !== "function") {
    throw new Error("LLM upload inference requires fetch support.");
  }

  const response = await fetchImpl("/api/uploads/analyze", {
    body: JSON.stringify({
      kind,
      preview: buildTabularPreview(parsedFile),
    } satisfies UploadAnalysisRequest),
    headers: {
      "Content-Type": "application/json",
    },
    method: "POST",
  });

  if (!response.ok) {
    throw await readUploadAnalysisError(response);
  }

  const payload = (await response.json()) as Partial<UploadAnalysisResponse>;
  const suggestion = resolveUploadSuggestion(parsedFile, payload.suggestion);
  if (!suggestion) {
    throw new Error(llmInferenceRequiredMessage);
  }

  const normalizedContent = materializeCsvFromSelection(parsedFile, {
    headerRowIndex: suggestion.headerRowIndex ?? 0,
    sheetName: suggestion.sheetName ?? parsedFile.sheets[0]?.name ?? "Sheet1",
  });

  return buildPreparedUpload(kind, normalizedContent, suggestion);
}

export async function prepareWorkbookUpload(
  file: File,
  options?: {
    fetchImpl?: typeof fetch;
    preferRemote?: boolean;
  },
): Promise<PreparedWorkbookUpload> {
  const parsedFile = await parseTabularFile(file);
  const preferRemote = options?.preferRemote ?? true;

  if (!preferRemote) {
    return { preparedUploads: buildLocalPreparedWorkbookUploads(parsedFile) };
  }

  const fetchImpl = options?.fetchImpl ?? globalThis.fetch;
  if (typeof fetchImpl !== "function") {
    throw new Error("LLM upload inference requires fetch support.");
  }

  const response = await fetchImpl("/api/uploads/analyze", {
    body: JSON.stringify({
      mode: "workbook",
      preview: buildTabularPreview(parsedFile),
    } satisfies UploadWorkbookAnalysisRequest),
    headers: {
      "Content-Type": "application/json",
    },
    method: "POST",
  });

  if (!response.ok) {
    throw await readUploadAnalysisError(response);
  }

  const payload = (await response.json()) as Partial<UploadWorkbookAnalysisResponse>;
  const suggestions = resolveWorkbookSuggestions(parsedFile, payload.suggestions);
  const preparedUploads = Object.fromEntries(
    Object.entries(suggestions).map(([kind, suggestion]) => {
      const normalizedContent = materializeCsvFromSelection(parsedFile, {
        headerRowIndex: suggestion.headerRowIndex ?? 0,
        sheetName: suggestion.sheetName ?? parsedFile.sheets[0]?.name ?? "Sheet1",
      });

      return [kind, buildPreparedUpload(kind as UploadKind, normalizedContent, suggestion)];
    }),
  ) as Partial<Record<UploadKind, PreparedUpload>>;

  return { preparedUploads };
}

export function isWizardReadyToQueue(drafts: UploadDrafts): boolean {
  return uploadKinds.every(
    (upload) => upload.kind === "inbound" || drafts[upload.kind].analysis?.isReady,
  );
}

export function countValidatedUploads(drafts: UploadDrafts): number {
  return uploadKinds.filter((upload) => drafts[upload.kind].analysis?.isReady).length;
}

export function buildCsvPreview(content: string): CsvPreview {
  const delimiter = detectDelimiter(content);
  const records = parseDelimitedRecords(content, delimiter);

  if (records.length === 0) {
    return {
      delimiter: ",",
      headers: [],
      rowCount: 0,
      sampleRows: [],
    };
  }

  const headers = records[0] ?? [];
  const sampleRows = records.slice(1, 6).map((values) =>
    headers.reduce<Record<string, string>>((row, header, index) => {
      row[header] = values[index] ?? "";
      return row;
    }, {}),
  );

  return {
    delimiter,
    headers,
    rowCount: Math.max(records.length - 1, 0),
    sampleRows,
  };
}

function detectDelimiter(content: string): string {
  const delimiters = [",", ";", "\t", "|"];
  const firstRecord = parseDelimitedRecords(content, ",")[0]?.join(",") ?? content.split(/\r?\n/, 1)[0] ?? "";
  const ranked = delimiters
    .map((delimiter) => ({
      delimiter,
      count: parseDelimitedRecords(firstRecord, delimiter)[0]?.length ?? 1,
    }))
    .sort((left, right) => right.count - left.count);

  return ranked[0]?.count > 1 ? ranked[0].delimiter : ",";
}

async function materializeLocalTextCsv(file: File): Promise<string | null> {
  const fileName = file.name.toLowerCase();
  const mimeType = file.type.toLowerCase();
  const isTextCsv = fileName.endsWith(".csv") || mimeType === "text/csv";

  if (!isTextCsv || typeof file.text !== "function") {
    return null;
  }

  const content = await file.text();
  const delimiter = detectDelimiter(content);
  const records = parseDelimitedRecords(content, delimiter);

  if (records.length === 0) {
    return null;
  }

  return records.map((row) => row.map(toCsvCell).join(",")).join("\n");
}

function parseDelimitedRecords(content: string, delimiter: string): string[][] {
  const records: string[][] = [];
  let record: string[] = [];
  let cell = "";
  let inQuotes = false;

  for (let index = 0; index < content.length; index += 1) {
    const character = content[index];
    const nextCharacter = content[index + 1];

    if (character === "\"") {
      if (inQuotes && nextCharacter === "\"") {
        cell += "\"";
        index += 1;
      } else {
        inQuotes = !inQuotes;
      }
      continue;
    }

    if (!inQuotes && character === delimiter) {
      record.push(cell.trim());
      cell = "";
      continue;
    }

    if (!inQuotes && (character === "\n" || character === "\r")) {
      record.push(cell.trim());
      records.push(record);
      record = [];
      cell = "";
      if (character === "\r" && nextCharacter === "\n") {
        index += 1;
      }
      continue;
    }

    cell += character;
  }

  if (cell.length > 0 || record.length > 0 || content.length > 0) {
    record.push(cell.trim());
    records.push(record);
  }

  return records.filter((row) => row.some((cellValue) => cellValue.length > 0));
}

function toCsvCell(value: string): string {
  if (/[",\r\n]/.test(value)) {
    return `"${value.replace(/"/g, "\"\"")}"`;
  }

  return value;
}

function mergeColumnMappings(
  heuristicMapping: Record<string, string>,
  suggestedMapping: Record<string, string>,
): Record<string, string> {
  return Object.entries({
    ...heuristicMapping,
    ...suggestedMapping,
  }).reduce<Record<string, string>>((mapping, [requiredColumn, header]) => {
    if (typeof header === "string" && header.trim().length > 0) {
      mapping[requiredColumn] = header;
    }
    return mapping;
  }, {});
}

function normalizeColumnMapping(mapping: Record<string, string>): Record<string, string> {
  return Object.entries(mapping).reduce<Record<string, string>>(
    (normalizedMapping, [requiredColumn, header]) => {
      if (typeof header === "string" && header.trim().length > 0) {
        normalizedMapping[requiredColumn] = header;
      }
      return normalizedMapping;
    },
    {},
  );
}

function buildPreparedUpload(
  kind: UploadKind,
  normalizedContent: string,
  suggestion?: UploadMappingSuggestion | null,
): PreparedUpload {
  const preparedContent =
    kind === "inbound" && normalizedContent.trim().length === 0
      ? "sku,qty,eta_date\n"
      : normalizedContent;

  return {
    analysis: analyzeCsvUploadWithSuggestion(kind, preparedContent, suggestion),
    normalizedContent: preparedContent,
  };
}

function buildLocalPreparedWorkbookUploads(
  parsedFile: ParsedTabularFile,
): Partial<Record<UploadKind, PreparedUpload>> {
  return uploadKinds.reduce<Partial<Record<UploadKind, PreparedUpload>>>(
    (preparedUploads, upload) => {
      const selection = selectBestLocalTabularCandidate(upload.kind, parsedFile);
      const normalizedContent = materializeCsvFromSelection(parsedFile, selection);
      const preparedUpload = buildPreparedUpload(upload.kind, normalizedContent);

      if (preparedUpload.analysis.isReady) {
        preparedUploads[upload.kind] = preparedUpload;
      }

      return preparedUploads;
    },
    {},
  );
}

function resolveUploadSuggestion(
  parsedFile: ParsedTabularFile,
  suggestion: Partial<UploadMappingSuggestion> | null | undefined,
): UploadMappingSuggestion | null {
  if (!suggestion || typeof suggestion !== "object") {
    return null;
  }

  if (
    typeof suggestion.sheetName !== "string" ||
    typeof suggestion.headerRowIndex !== "number" ||
    !Number.isInteger(suggestion.headerRowIndex)
  ) {
    return null;
  }

  const sheet = parsedFile.sheets.find((candidate) => candidate.name === suggestion.sheetName);
  if (!sheet) {
    return null;
  }

  const resolvedHeaderRowIndex = resolveHeaderRowIndex(sheet.rows, suggestion);
  if (resolvedHeaderRowIndex === null) {
    return null;
  }

  const headers = sheet.rows[resolvedHeaderRowIndex] ?? [];
  const validHeaders = new Set(headers);
  const columnMapping = Object.entries(suggestion.columnMapping ?? {}).reduce<Record<string, string>>(
    (mapping, [requiredColumn, header]) => {
      if (typeof header === "string" && validHeaders.has(header)) {
        mapping[requiredColumn] = header;
      }
      return mapping;
    },
    {},
  );

  return {
    columnMapping,
    headerRowIndex: resolvedHeaderRowIndex,
    mappingNotes: suggestion.mappingNotes ?? null,
    mappingSource: suggestion.mappingSource === "heuristic" ? "heuristic" : "llm",
    sheetName: suggestion.sheetName,
  };
}

function resolveHeaderRowIndex(
  rows: string[][],
  suggestion: Partial<UploadMappingSuggestion>,
): number | null {
  const suggestedIndex = suggestion.headerRowIndex;
  if (typeof suggestedIndex !== "number" || !Number.isInteger(suggestedIndex)) {
    return null;
  }

  const requestedHeaders = Object.values(suggestion.columnMapping ?? {}).filter(
    (value): value is string => typeof value === "string" && value.trim().length > 0,
  );
  const candidateIndexes = [suggestedIndex, suggestedIndex - 1];

  for (const candidateIndex of candidateIndexes) {
    if (candidateIndex < 0) {
      continue;
    }

    const headers = rows[candidateIndex];
    if (!headers) {
      continue;
    }

    if (requestedHeaders.every((header) => headers.includes(header))) {
      return candidateIndex;
    }
  }

  return null;
}

function resolveWorkbookSuggestions(
  parsedFile: ParsedTabularFile,
  suggestions: UploadWorkbookSuggestions | null | undefined,
): Partial<Record<UploadKind, UploadMappingSuggestion>> {
  if (!suggestions || typeof suggestions !== "object") {
    return {};
  }

  return uploadKinds.reduce<Partial<Record<UploadKind, UploadMappingSuggestion>>>(
    (resolvedSuggestions, upload) => {
      const suggestion = resolveUploadSuggestion(parsedFile, suggestions[upload.kind]);
      if (suggestion) {
        resolvedSuggestions[upload.kind] = suggestion;
      }
      return resolvedSuggestions;
    },
    {},
  );
}

async function readUploadAnalysisError(response: Response): Promise<Error> {
  let message = `LLM upload inference failed with status ${response.status}.`;

  try {
    const payload = (await response.json()) as { error?: unknown };
    if (typeof payload.error === "string" && payload.error.trim().length > 0) {
      message = payload.error;
    }
  } catch {
    // Keep the status-based message when the response body is not JSON.
  }

  return new Error(message);
}

import { runSettingsSchema, type RiskMode, type RunStatus } from "@stow/shared";

import { getUploadConfig } from "@/lib/upload-definitions";
import {
  analyzeCsvUpload,
  uploadKinds,
  type UploadDraft,
  type UploadDrafts,
  type UploadKind,
} from "@/lib/upload-flow";

export const defaultOrganizationId = "00000000-0000-0000-0000-000000000001";
export const defaultUserId = "11111111-1111-1111-1111-111111111111";
export const defaultUserEmail = "ops@northridge.example";

export type StorageLike = Pick<Storage, "getItem" | "setItem">;

export type PersistedUploadRecord = {
  columnMapping: Record<string, string>;
  kind: UploadKind;
  originalFilename: string;
  rawContent: string;
  rowCount: number;
  storagePath: string;
  validationSummary: {
    delimiter: string;
    headers: string[];
    isReady: boolean;
    missingRequiredColumns: string[];
  };
};

export type PersistedRunRecord = {
  cashBudget: number;
  createdAt: string;
  createdByEmail: string;
  createdByUserId: string;
  defaultLeadTimeDays: number;
  id: string;
  orgId: string;
  reviewPeriodDays: number;
  riskMode: RiskMode;
  status: RunStatus;
  supplierName: string;
  targetServiceLevel: number;
  uploads: PersistedUploadRecord[];
};

export type QueuedRunPacket = PersistedRunRecord;

export type QueueRunPacketInput = {
  cashBudgetInput: string;
  createdByEmail?: string;
  createdByUserId?: string;
  defaultLeadTimeDaysInput: string;
  drafts: UploadDrafts;
  organizationId?: string;
  reviewPeriodDaysInput: string;
  riskMode: RiskMode;
  supplierName: string;
  targetServiceLevelInput: string;
};

export type RunsDeskRow = {
  cashBudget: string;
  createdAt: string;
  createdBy: string;
  id: string;
  isPersistedLocally: boolean;
  latestConstraint: string;
  orgId: string;
  status: RunStatus;
  supplierName: string | null;
};

export const localRunPacketsStorageKey = "stow.run-packets.v1";

export function queueRunPacketLocally(
  input: QueueRunPacketInput,
  options?: {
    idFactory?: () => string;
    now?: () => Date;
    storage?: StorageLike | null;
  },
): PersistedRunRecord {
  const storage = options?.storage ?? getBrowserStorage();

  if (!storage) {
    throw new Error("Local run persistence is unavailable in this environment.");
  }

  const run = buildQueuedRunPacket(input, {
    idFactory: options?.idFactory ?? (() => crypto.randomUUID()),
    now: options?.now ?? (() => new Date()),
  });
  persistQueuedRunPacketLocally(run, storage);
  return run;
}

export function persistQueuedRunPacketLocally(
  run: QueuedRunPacket,
  storage: StorageLike | null = getBrowserStorage(),
): QueuedRunPacket {
  if (!storage) {
    throw new Error("Local run persistence is unavailable in this environment.");
  }

  const existingRuns = readPersistedRuns(storage).filter((existingRun) => existingRun.id !== run.id);

  storage.setItem(
    localRunPacketsStorageKey,
    JSON.stringify(sortRunsByCreatedAt([run, ...existingRuns])),
  );

  return run;
}

export function readPersistedRuns(storage: StorageLike | null = getBrowserStorage()): PersistedRunRecord[] {
  if (!storage) {
    return [];
  }

  const rawValue = storage.getItem(localRunPacketsStorageKey);
  if (!rawValue) {
    return [];
  }

  try {
    const parsed = JSON.parse(rawValue);
    return Array.isArray(parsed) ? sortRunsByCreatedAt(parsed as PersistedRunRecord[]) : [];
  } catch {
    return [];
  }
}

export function getPersistedRunById(
  runId: string,
  storage: StorageLike | null = getBrowserStorage(),
): PersistedRunRecord | null {
  return readPersistedRuns(storage).find((run) => run.id === runId) ?? null;
}

export function toRunsDeskRows(runs: PersistedRunRecord[]): RunsDeskRow[] {
  return runs.map((run) => ({
    cashBudget: formatEuroValue(run.cashBudget),
    createdAt: run.createdAt,
    createdBy: run.createdByEmail,
    id: run.id,
    isPersistedLocally: true,
    latestConstraint:
      run.status === "queued" ? "Waiting to calculate" : "Saved in this browser",
    orgId: run.orgId,
    status: run.status,
    supplierName: run.supplierName,
  }));
}

export function formatEuroValue(value: number): string {
  const amount = Number.isInteger(value) ? value.toFixed(0) : value.toFixed(2);
  return `EUR ${amount}`;
}

export function buildQueuedRunPacket(
  input: QueueRunPacketInput,
  dependencies: {
    idFactory: () => string;
    now: () => Date;
  },
): QueuedRunPacket {
  const targetServiceLevel = normalizeServiceLevelInput(input.targetServiceLevelInput);
  const parsedSettings = runSettingsSchema.parse({
    cashBudget: Number(input.cashBudgetInput),
    defaultLeadTimeDays: Number(input.defaultLeadTimeDaysInput),
    reviewPeriodDays: Number(input.reviewPeriodDaysInput),
    riskMode: input.riskMode,
    supplierName: input.supplierName,
    targetServiceLevel,
  });
  const runId = dependencies.idFactory();
  const organizationId = input.organizationId ?? defaultOrganizationId;
  const createdByUserId = input.createdByUserId ?? defaultUserId;
  const createdByEmail = input.createdByEmail ?? defaultUserEmail;

  const uploads = uploadKinds.map((upload) => {
    const draft = getQueueableUploadDraft(upload.kind, input.drafts[upload.kind]);

    if (!draft.analysis || !draft.fileName || draft.content === null) {
      throw new Error(`Cannot queue run without the ${upload.kind} upload.`);
    }
    assertUploadAnalysisReady(upload.kind, draft.analysis);

    return {
      columnMapping: draft.analysis.columnMapping,
      kind: upload.kind,
      originalFilename: draft.fileName,
      rawContent: canonicalizeQueuedCsvContent(upload.kind, draft.content, draft.analysis),
      rowCount: draft.analysis.rowCount,
      storagePath: `${organizationId}/${runId}/${upload.canonicalFilename}`,
      validationSummary: {
        delimiter: draft.analysis.delimiter,
        headers: draft.analysis.headers,
        isReady: draft.analysis.isReady,
        missingRequiredColumns: draft.analysis.missingRequiredColumns,
      },
    };
  });

  return {
    cashBudget: parsedSettings.cashBudget,
    createdAt: dependencies.now().toISOString(),
    createdByEmail,
    createdByUserId,
    defaultLeadTimeDays: parsedSettings.defaultLeadTimeDays,
    id: runId,
    orgId: organizationId,
    reviewPeriodDays: parsedSettings.reviewPeriodDays,
    riskMode: parsedSettings.riskMode,
    status: "queued",
    supplierName: parsedSettings.supplierName,
    targetServiceLevel: parsedSettings.targetServiceLevel,
    uploads,
  };
}

function getQueueableUploadDraft(kind: UploadKind, draft: UploadDraft): UploadDraft {
  if (kind !== "inbound" || (draft.analysis && draft.fileName && draft.content !== null)) {
    return draft;
  }

  return {
    analysis: analyzeCsvUpload("inbound", ""),
    content: "",
    fileName: "No inbound file",
  };
}

function assertUploadAnalysisReady(
  kind: UploadKind,
  analysis: NonNullable<UploadDrafts[UploadKind]["analysis"]>,
): void {
  const config = getUploadConfig(kind);
  const missingRequiredColumns = config.requiredColumns.filter(
    (column) => !analysis.columnMapping[column],
  );
  const reportedMissingColumns =
    analysis.missingRequiredColumns.length > 0
      ? analysis.missingRequiredColumns
      : missingRequiredColumns;

  if (!analysis.isReady || reportedMissingColumns.length > 0) {
    const missingDetail =
      reportedMissingColumns.length > 0
        ? ` Missing required columns: ${reportedMissingColumns.join(", ")}.`
        : "";
    throw new Error(`Cannot queue run with unready ${kind} upload.${missingDetail}`);
  }
}

function canonicalizeQueuedCsvContent(
  kind: UploadKind,
  content: string,
  analysis: NonNullable<UploadDrafts[UploadKind]["analysis"]>,
): string {
  if (kind === "inbound" && content.trim().length === 0) {
    return "sku,qty,eta_date\n";
  }

  const config = getUploadConfig(kind);
  const canonicalColumns = [
    ...config.requiredColumns,
    ...(config.optionalColumns ?? []),
  ].filter((column) => Boolean(analysis.columnMapping[column]));
  const records = parseDelimitedRecords(content, analysis.delimiter);
  const sourceHeaders = records[0] ?? [];
  const dataRows = records.slice(1);
  const sourceIndexByHeader = buildSourceIndexByHeader(kind, sourceHeaders, canonicalColumns, analysis);
  const outputRows = [
    canonicalColumns,
    ...dataRows.map((row) =>
      canonicalColumns.map((column) => {
        const sourceHeader = analysis.columnMapping[column]?.trim();
        const sourceIndex = sourceIndexByHeader.get(sourceHeader);
        return sourceIndex === undefined ? "" : row[sourceIndex] ?? "";
      }),
    ),
  ];

  return outputRows.map((row) => row.map(escapeCsvCell).join(",")).join("\n");
}

function buildSourceIndexByHeader(
  kind: UploadKind,
  sourceHeaders: string[],
  canonicalColumns: string[],
  analysis: NonNullable<UploadDrafts[UploadKind]["analysis"]>,
): Map<string, number> {
  const canonicalColumnsByMappedHeader = canonicalColumns.reduce<Map<string, string[]>>(
    (columnsByHeader, column) => {
      const header = analysis.columnMapping[column]?.trim();
      if (!header) {
        return columnsByHeader;
      }
      const existingColumns = columnsByHeader.get(header) ?? [];
      existingColumns.push(column);
      columnsByHeader.set(header, existingColumns);
      return columnsByHeader;
    },
    new Map(),
  );
  const mappedHeaders = Array.from(canonicalColumnsByMappedHeader.keys());
  const indexesByHeader = sourceHeaders.reduce<Map<string, number[]>>((indexes, header, index) => {
    const trimmedHeader = header.trim();
    const existingIndexes = indexes.get(trimmedHeader) ?? [];
    existingIndexes.push(index);
    indexes.set(trimmedHeader, existingIndexes);
    return indexes;
  }, new Map());

  for (const [header, columns] of canonicalColumnsByMappedHeader.entries()) {
    if (columns.length > 1) {
      throw new Error(
        `Cannot queue ${kind} upload because source header "${header}" is mapped to multiple canonical fields: ${columns.join(", ")}.`,
      );
    }
  }

  for (const header of mappedHeaders) {
    const indexes = indexesByHeader.get(header) ?? [];
    if (indexes.length === 0) {
      throw new Error(
        `Cannot queue ${kind} upload because mapped source header "${header}" is missing from the source CSV.`,
      );
    }
    if (indexes.length > 1) {
      throw new Error(
        `Cannot queue ${kind} upload because mapped source header "${header}" appears more than once.`,
      );
    }
  }

  return new Map(
    Array.from(indexesByHeader.entries()).map(([header, indexes]) => [header, indexes[0] ?? -1]),
  );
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
      record.push(cell);
      cell = "";
      continue;
    }

    if (!inQuotes && (character === "\n" || character === "\r")) {
      record.push(cell);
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
    record.push(cell);
    records.push(record);
  }

  return records.filter((row) => row.some((cellValue) => cellValue.length > 0));
}

function escapeCsvCell(value: string): string {
  if (/[",\r\n]/.test(value)) {
    return `"${value.replace(/"/g, "\"\"")}"`;
  }

  return value;
}

function normalizeServiceLevelInput(value: string): number {
  const trimmed = value.trim();
  const numericValue = Number(trimmed.endsWith("%") ? trimmed.slice(0, -1) : trimmed);

  if (!Number.isFinite(numericValue)) {
    return Number.NaN;
  }

  return numericValue > 1 ? numericValue / 100 : numericValue;
}

function sortRunsByCreatedAt(runs: PersistedRunRecord[]): PersistedRunRecord[] {
  return [...runs].sort((left, right) => right.createdAt.localeCompare(left.createdAt));
}

function getBrowserStorage(): StorageLike | null {
  if (typeof window === "undefined") {
    return null;
  }

  return window.localStorage;
}

import "server-only";

import { getUploadConfig, uploadKinds, type UploadKind } from "@/lib/upload-definitions";
import type { TabularPreview } from "@/lib/tabular-file";

export type UploadMappingInferenceInput = {
  kind: UploadKind;
  preview: TabularPreview;
};

export type UploadMappingInferenceResult = {
  columnMapping: Record<string, string>;
  headerRowIndex: number;
  mappingNotes: string;
  sheetName: string;
};

export type WorkbookMappingInferenceResult = Partial<Record<UploadKind, UploadMappingInferenceResult>>;

type OpenAIChatCompletionResponse = {
  choices?: Array<{
    message?: {
      content?: string | null;
    };
  }>;
};

export async function inferUploadMappingWithOpenAI(
  input: UploadMappingInferenceInput,
  options?: {
    fetchImpl?: typeof fetch;
  },
): Promise<UploadMappingInferenceResult | null> {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    throw new Error("LLM upload inference is not configured. Set OPENAI_API_KEY to analyze uploads.");
  }

  const config = getUploadConfig(input.kind);
  if (input.preview.sheets.length === 0) {
    return null;
  }

  const response = await (options?.fetchImpl ?? fetch)("https://api.openai.com/v1/chat/completions", {
    body: JSON.stringify({
      messages: [
        {
          content:
            "You normalize arbitrary spreadsheet and tabular exports for a purchase order optimizer. Choose the single best sheet and header row for the requested upload kind, ignore cover sheets, title rows, report metadata, blank spacer rows, totals, and notes, and use both header semantics and sample row values to infer the required fields. Prefer the table with repeated row structure and enough columns to satisfy the schema. Return `headerRowIndex` as a zero-based row index into the provided sample rows. Map required fields only to exact headers from the chosen row. Return null for any field you cannot confidently match. Do not invent columns.",
          role: "system",
        },
        {
          content: JSON.stringify({
            fileName: input.preview.fileName,
            sourceFileKind: input.preview.kind,
            requiredColumns: config.requiredColumns,
            sheets: input.preview.sheets,
            uploadKind: input.kind,
            uploadNote: config.note,
          }),
          role: "user",
        },
      ],
      model: process.env.OPENAI_UPLOAD_MODEL ?? process.env.OPENAI_MODEL ?? "gpt-5-mini",
      response_format: {
        json_schema: {
          name: "tabular_upload_mapping",
          schema: buildColumnMappingSchema(config.requiredColumns, input.preview.sheets),
          strict: true,
        },
        type: "json_schema",
      },
    }),
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    method: "POST",
  });

  if (!response.ok) {
    throw new Error(`OpenAI upload mapper failed with status ${response.status}.`);
  }

  const payload = (await response.json()) as OpenAIChatCompletionResponse;
  const content = payload.choices?.[0]?.message?.content;
  if (!content) {
    return null;
  }

  const parsed = JSON.parse(content) as {
    columnMapping: Record<string, string | null>;
    headerRowIndex: number;
    mappingNotes: string;
    sheetName: string;
  };

  return {
    columnMapping: Object.entries(parsed.columnMapping).reduce<Record<string, string>>(
      (mapping, [requiredColumn, header]) => {
        if (typeof header === "string" && header.trim().length > 0) {
          mapping[requiredColumn] = header;
        }
        return mapping;
      },
      {},
    ),
    headerRowIndex: parsed.headerRowIndex,
    mappingNotes: parsed.mappingNotes,
    sheetName: parsed.sheetName,
  };
}

export async function inferWorkbookMappingsWithOpenAI(
  preview: TabularPreview,
  options?: {
    fetchImpl?: typeof fetch;
  },
): Promise<WorkbookMappingInferenceResult | null> {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    throw new Error("LLM upload inference is not configured. Set OPENAI_API_KEY to analyze uploads.");
  }

  if (preview.sheets.length === 0) {
    return null;
  }

  const response = await (options?.fetchImpl ?? fetch)("https://api.openai.com/v1/chat/completions", {
    body: JSON.stringify({
      messages: [
        {
          content:
            "You classify spreadsheet tabs and tabular file exports for a purchase order optimizer. For each requested planner input, choose the single best sheet and header row if that dataset is present. Ignore cover sheets, title rows, report metadata, blank spacer rows, totals, and notes. Use both header semantics and sample row values. Return `headerRowIndex` as a zero-based row index into the provided sample rows. Return null for planner inputs that are not present or are ambiguous. Map required fields only to exact headers from the chosen row. Do not invent columns.",
          role: "system",
        },
        {
          content: JSON.stringify({
            fileName: preview.fileName,
            sourceFileKind: preview.kind,
            sheets: preview.sheets,
            uploadTargets: uploadKinds.map((upload) => ({
              kind: upload.kind,
              note: upload.note,
              requiredColumns: upload.requiredColumns,
            })),
          }),
          role: "user",
        },
      ],
      model: process.env.OPENAI_UPLOAD_MODEL ?? process.env.OPENAI_MODEL ?? "gpt-5-mini",
      response_format: {
        json_schema: {
          name: "workbook_upload_mapping",
          schema: buildWorkbookMappingSchema(preview.sheets),
          strict: true,
        },
        type: "json_schema",
      },
    }),
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    method: "POST",
  });

  if (!response.ok) {
    throw new Error(`OpenAI workbook mapper failed with status ${response.status}.`);
  }

  const payload = (await response.json()) as OpenAIChatCompletionResponse;
  const content = payload.choices?.[0]?.message?.content;
  if (!content) {
    return null;
  }

  const parsed = JSON.parse(content) as Record<
    UploadKind,
    | {
        columnMapping: Record<string, string | null>;
        headerRowIndex: number;
        mappingNotes: string;
        sheetName: string;
      }
    | null
  >;

  return uploadKinds.reduce<WorkbookMappingInferenceResult>((mappings, upload) => {
    const result = parsed[upload.kind];
    if (!result) {
      return mappings;
    }

    mappings[upload.kind] = {
      columnMapping: Object.entries(result.columnMapping).reduce<Record<string, string>>(
        (mapping, [requiredColumn, header]) => {
          if (typeof header === "string" && header.trim().length > 0) {
            mapping[requiredColumn] = header;
          }
          return mapping;
        },
        {},
      ),
      headerRowIndex: result.headerRowIndex,
      mappingNotes: result.mappingNotes,
      sheetName: result.sheetName,
    };
    return mappings;
  }, {});
}

function buildColumnMappingSchema(
  requiredColumns: string[],
  sheets: Array<{ name: string; sampleRows: string[][] }>,
) {
  return {
    additionalProperties: false,
    properties: {
      columnMapping: {
        additionalProperties: false,
        properties: Object.fromEntries(
          requiredColumns.map((requiredColumn) => [
            requiredColumn,
            {
              anyOf: [{ type: "string" }, { type: "null" }],
            },
          ]),
        ),
        required: requiredColumns,
        type: "object",
      },
      headerRowIndex: {
        minimum: 0,
        type: "integer",
      },
      mappingNotes: {
        type: "string",
      },
      sheetName: {
        enum: sheets.map((sheet) => sheet.name),
        type: "string",
      },
    },
    required: ["columnMapping", "headerRowIndex", "mappingNotes", "sheetName"],
    type: "object",
  };
}

function buildWorkbookMappingSchema(sheets: Array<{ name: string; sampleRows: string[][] }>) {
  return {
    additionalProperties: false,
    properties: Object.fromEntries(
      uploadKinds.map((upload) => [
        upload.kind,
        {
          anyOf: [
            {
              additionalProperties: false,
              properties: {
                columnMapping: {
                  additionalProperties: false,
                  properties: Object.fromEntries(
                    upload.requiredColumns.map((requiredColumn) => [
                      requiredColumn,
                      {
                        anyOf: [{ type: "string" }, { type: "null" }],
                      },
                    ]),
                  ),
                  required: upload.requiredColumns,
                  type: "object",
                },
                headerRowIndex: {
                  minimum: 0,
                  type: "integer",
                },
                mappingNotes: {
                  type: "string",
                },
                sheetName: {
                  enum: sheets.map((sheet) => sheet.name),
                  type: "string",
                },
              },
              required: ["columnMapping", "headerRowIndex", "mappingNotes", "sheetName"],
              type: "object",
            },
            { type: "null" },
          ],
        },
      ]),
    ),
    required: uploadKinds.map((upload) => upload.kind),
    type: "object",
  };
}

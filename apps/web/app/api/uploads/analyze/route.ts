import { NextResponse } from "next/server";

import { getVerifiedAuthSession } from "@/lib/auth-session";
import {
  inferUploadMappingWithOpenAI,
  inferWorkbookMappingsWithOpenAI,
} from "@/lib/openai-upload-mapper";
import {
  type UploadAnalysisRequest,
  type UploadWorkbookAnalysisRequest,
  type UploadKind,
} from "@/lib/upload-flow";
import type { TabularPreview } from "@/lib/tabular-file";

const llmInferenceRequiredMessage =
  "LLM upload inference is required but did not return a usable mapping.";

export async function POST(request: Request) {
  const authSession = await getVerifiedAuthSession();
  if (!authSession) {
    return NextResponse.json({ error: "Sign in to analyze uploads." }, { status: 401 });
  }

  try {
    const body = (await request.json()) as
      | Partial<UploadAnalysisRequest>
      | Partial<UploadWorkbookAnalysisRequest>;
    const preview = parsePreview(body.preview);

    if (isWorkbookAnalysisRequest(body)) {
      const suggestions = await inferWorkbookMappingsWithOpenAI(preview);
      if (!suggestions) {
        return NextResponse.json({ error: llmInferenceRequiredMessage }, { status: 503 });
      }

      return NextResponse.json({
        suggestions: Object.fromEntries(
          Object.entries(suggestions).map(([kind, suggestion]) => [
            kind,
            suggestion
              ? {
                  columnMapping: suggestion.columnMapping,
                  headerRowIndex: suggestion.headerRowIndex,
                  mappingNotes: suggestion.mappingNotes,
                  mappingSource: "llm" as const,
                  sheetName: suggestion.sheetName,
                }
              : null,
          ]),
        ),
      });
    }

    const kind = parseUploadKind("kind" in body ? body.kind : undefined);
    const suggestion = await inferUploadMappingWithOpenAI({
      kind,
      preview,
    });
    if (!suggestion) {
      return NextResponse.json({ error: llmInferenceRequiredMessage }, { status: 503 });
    }

    return NextResponse.json({
      suggestion: {
        columnMapping: suggestion.columnMapping,
        headerRowIndex: suggestion.headerRowIndex,
        mappingNotes: suggestion.mappingNotes,
        mappingSource: "llm" as const,
        sheetName: suggestion.sheetName,
      },
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Unable to analyze the uploaded CSV.";
    return NextResponse.json({ error: message }, { status: getUploadAnalysisErrorStatus(message) });
  }
}

function isWorkbookAnalysisRequest(
  value: Partial<UploadAnalysisRequest> | Partial<UploadWorkbookAnalysisRequest>,
): value is Partial<UploadWorkbookAnalysisRequest> {
  return "mode" in value && value.mode === "workbook";
}

function parseUploadKind(value: unknown): UploadKind {
  if (value === "sales" || value === "inventory" || value === "inbound" || value === "item_master") {
    return value;
  }

  throw new Error("Upload kind is invalid.");
}

function parsePreview(value: unknown): TabularPreview {
  if (!value || typeof value !== "object") {
    throw new Error("Upload preview is required.");
  }

  const candidate = value as Partial<TabularPreview>;
  if (
    typeof candidate.fileName !== "string" ||
    typeof candidate.kind !== "string" ||
    !Array.isArray(candidate.sheets)
  ) {
    throw new Error("Upload preview is invalid.");
  }

  return {
    fileName: candidate.fileName,
    kind: candidate.kind as TabularPreview["kind"],
    sheets: candidate.sheets.map((sheet) => {
      if (
        !sheet ||
        typeof sheet !== "object" ||
        typeof sheet.name !== "string" ||
        typeof sheet.rowCount !== "number" ||
        !Array.isArray(sheet.sampleRows)
      ) {
        throw new Error("Upload preview sheets are invalid.");
      }

      return {
        name: sheet.name,
        rowCount: sheet.rowCount,
        sampleRows: sheet.sampleRows.map((row) =>
          Array.isArray(row) ? row.map((cell) => `${cell}`) : [],
        ),
      };
    }),
  };
}

function getUploadAnalysisErrorStatus(message: string): number {
  if (message.startsWith("LLM upload inference") || message.startsWith("OpenAI ")) {
    return 503;
  }

  return 400;
}

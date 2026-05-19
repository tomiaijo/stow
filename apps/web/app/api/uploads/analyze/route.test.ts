import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getVerifiedAuthSession: vi.fn(),
  inferUploadMappingWithOpenAI: vi.fn(),
  inferWorkbookMappingsWithOpenAI: vi.fn(),
}));

vi.mock("@/lib/auth-session", () => ({
  getVerifiedAuthSession: mocks.getVerifiedAuthSession,
}));

vi.mock("@/lib/openai-upload-mapper", () => ({
  inferUploadMappingWithOpenAI: mocks.inferUploadMappingWithOpenAI,
  inferWorkbookMappingsWithOpenAI: mocks.inferWorkbookMappingsWithOpenAI,
}));

import { POST } from "./route";

describe("POST /api/uploads/analyze", () => {
  afterEach(() => {
    vi.clearAllMocks();
  });

  it("returns 401 when no authenticated session is present", async () => {
    mocks.getVerifiedAuthSession.mockResolvedValue(null);

    const response = await POST(
      new Request("http://localhost/api/uploads/analyze", {
        body: JSON.stringify({
          content: "Item Number,Day Sold,Daily Movement\nROPE-01,2026-04-01,4",
          kind: "sales",
        }),
        headers: {
          "Content-Type": "application/json",
        },
        method: "POST",
      }),
    );

    expect(response.status).toBe(401);
    await expect(response.json()).resolves.toEqual({
      error: "Sign in to analyze uploads.",
    });
  });

  it("returns an LLM-backed mapping for unfamiliar headers", async () => {
    mocks.getVerifiedAuthSession.mockResolvedValue({
      accessToken: "token-123",
      user: { id: "88888888-8888-8888-8888-888888888888" },
    });
    mocks.inferUploadMappingWithOpenAI.mockResolvedValue({
      columnMapping: {
        date: "Day Sold",
        sku: "Item Number",
        units_sold: "Daily Movement",
      },
      headerRowIndex: 2,
      mappingNotes: "Matched based on header semantics and the sample rows.",
      sheetName: "Demand export",
    });

    const response = await POST(
      new Request("http://localhost/api/uploads/analyze", {
        body: JSON.stringify({
          kind: "sales",
          preview: {
            fileName: "sales.xlsx",
            kind: "xlsx",
            sheets: [
              {
                name: "Demand export",
                rowCount: 4,
                sampleRows: [
                  ["North Ridge sales export"],
                  ["Generated", "2026-04-10"],
                  ["Item Number", "Day Sold", "Daily Movement"],
                  ["ROPE-01", "2026-04-01", "4"],
                ],
              },
            ],
          },
        }),
        headers: {
          "Content-Type": "application/json",
        },
        method: "POST",
      }),
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      suggestion: {
        columnMapping: {
          date: "Day Sold",
          sku: "Item Number",
          units_sold: "Daily Movement",
        },
        headerRowIndex: 2,
        mappingNotes: "Matched based on header semantics and the sample rows.",
        mappingSource: "llm",
        sheetName: "Demand export",
      },
    });
  });

  it("returns workbook-wide suggestions when the request asks to classify a multi-sheet workbook", async () => {
    mocks.getVerifiedAuthSession.mockResolvedValue({
      accessToken: "token-123",
      user: { id: "88888888-8888-8888-8888-888888888888" },
    });
    mocks.inferWorkbookMappingsWithOpenAI.mockResolvedValue({
      inventory: {
        columnMapping: {
          on_hand: "Available",
          sku: "SKU Code",
        },
        headerRowIndex: 2,
        mappingNotes: "Inventory sheet selected.",
        sheetName: "Current stock",
      },
      sales: {
        columnMapping: {
          date: "Day Sold",
          sku: "Item Number",
          units_sold: "Daily Movement",
        },
        headerRowIndex: 2,
        mappingNotes: "Sales sheet selected.",
        sheetName: "Demand export",
      },
    });

    const response = await POST(
      new Request("http://localhost/api/uploads/analyze", {
        body: JSON.stringify({
          mode: "workbook",
          preview: {
            fileName: "ops-workbook.xlsx",
            kind: "xlsx",
            sheets: [
              {
                name: "Demand export",
                rowCount: 4,
                sampleRows: [
                  ["North Ridge sales export"],
                  ["Generated", "2026-04-10"],
                  ["Item Number", "Day Sold", "Daily Movement"],
                  ["ROPE-01", "2026-04-01", "4"],
                ],
              },
              {
                name: "Current stock",
                rowCount: 4,
                sampleRows: [
                  ["Inventory snapshot"],
                  ["Generated", "2026-04-10"],
                  ["SKU Code", "Available"],
                  ["ROPE-01", "12"],
                ],
              },
            ],
          },
        }),
        headers: {
          "Content-Type": "application/json",
        },
        method: "POST",
      }),
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      suggestions: {
        inventory: {
          columnMapping: {
            on_hand: "Available",
            sku: "SKU Code",
          },
          headerRowIndex: 2,
          mappingNotes: "Inventory sheet selected.",
          mappingSource: "llm",
          sheetName: "Current stock",
        },
        sales: {
          columnMapping: {
            date: "Day Sold",
            sku: "Item Number",
            units_sold: "Daily Movement",
          },
          headerRowIndex: 2,
          mappingNotes: "Sales sheet selected.",
          mappingSource: "llm",
          sheetName: "Demand export",
        },
      },
    });
  });

  it("returns 503 when workbook LLM inference is unavailable", async () => {
    mocks.getVerifiedAuthSession.mockResolvedValue({
      accessToken: "token-123",
      user: { id: "88888888-8888-8888-8888-888888888888" },
    });
    mocks.inferWorkbookMappingsWithOpenAI.mockResolvedValue(null);

    const response = await POST(
      new Request("http://localhost/api/uploads/analyze", {
        body: JSON.stringify({
          mode: "workbook",
          preview: {
            fileName: "inventory.csv",
            kind: "csv",
            sheets: [
              {
                name: "inventory.csv",
                rowCount: 3,
                sampleRows: [
                  ["SKU Code", "Available"],
                  ["ROPE-01", "12"],
                  ["ROPE-02", "4"],
                ],
              },
            ],
          },
        }),
        headers: {
          "Content-Type": "application/json",
        },
        method: "POST",
      }),
    );

    expect(response.status).toBe(503);
    await expect(response.json()).resolves.toEqual({
      error: "LLM upload inference is required but did not return a usable mapping.",
    });
  });

  it("returns 503 when single-upload LLM inference is unavailable", async () => {
    mocks.getVerifiedAuthSession.mockResolvedValue({
      accessToken: "token-123",
      user: { id: "88888888-8888-8888-8888-888888888888" },
    });
    mocks.inferUploadMappingWithOpenAI.mockResolvedValue(null);

    const response = await POST(
      new Request("http://localhost/api/uploads/analyze", {
        body: JSON.stringify({
          kind: "sales",
          preview: {
            fileName: "sales.csv",
            kind: "csv",
            sheets: [
              {
                name: "sales.csv",
                rowCount: 3,
                sampleRows: [
                  ["SKU Code", "Sold On", "Units"],
                  ["ROPE-01", "2026-04-01", "4"],
                  ["ROPE-02", "2026-04-02", "2"],
                ],
              },
            ],
          },
        }),
        headers: {
          "Content-Type": "application/json",
        },
        method: "POST",
      }),
    );

    expect(response.status).toBe(503);
    await expect(response.json()).resolves.toEqual({
      error: "LLM upload inference is required but did not return a usable mapping.",
    });
  });
});

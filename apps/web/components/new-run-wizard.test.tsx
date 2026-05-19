import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { utils, write } from "xlsx";

import { persistOrganizationContext } from "@/lib/organization-context";
import { readPersistedRuns } from "@/lib/run-persistence";

const push = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push,
  }),
}));

import { NewRunWizard } from "./new-run-wizard";

describe("NewRunWizard", () => {
  beforeEach(() => {
    push.mockReset();
    window.localStorage.clear();
    vi.spyOn(global, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ error: "upload analysis unavailable" }), {
        headers: {
          "Content-Type": "application/json",
        },
        status: 503,
      }),
    );
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("renders an intake layout instead of a wizard stepper", () => {
    render(<NewRunWizard />);

    expect(screen.getByRole("heading", { name: "Queue a supplier run" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Source data" })).toBeInTheDocument();
    expect(
      screen.getByText(/Upload a workbook or raw exports\./),
    ).toBeInTheDocument();
    expect(screen.queryByText("Upload files")).not.toBeInTheDocument();
    expect(screen.queryByText("Map columns")).not.toBeInTheDocument();
    expect(screen.queryByText("Upload sales file")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add files" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Clear" })).toBeInTheDocument();
    expect(screen.getByLabelText("Cash budget")).toBeInTheDocument();
    expect(screen.getByLabelText("Target service level")).toBeInTheDocument();
    expect(screen.getByLabelText("Default lead time")).toBeInTheDocument();
  });

  it("renders a flat intake surface with a separate settings rail", () => {
    render(<NewRunWizard />);

    expect(screen.getByTestId("source-files-shell")).toHaveClass("divide-y");
    expect(screen.getByTestId("detected-inputs-shell")).toHaveClass("divide-y");
    expect(screen.getByTestId("run-settings-rail")).toHaveClass("rounded-[10px]");
    expect(screen.getByTestId("run-settings-rail")).toHaveClass("bg-[color:var(--panel-strong)]");
    expect(screen.getByTestId("run-data-shell")).toHaveClass("rounded-[10px]");
    expect(screen.getByTestId("run-data-shell")).toHaveClass("bg-[color:var(--panel-strong)]");
    expect(screen.getByLabelText("Supplier")).toHaveClass("text-base");
    expect(screen.getByLabelText("Supplier")).toHaveClass("sm:text-sm");
    expect(screen.getByLabelText("Cash budget")).toHaveClass("text-base");
    expect(screen.getByLabelText("Cash budget")).toHaveClass("sm:text-sm");
  });

  it("uses the server-resolved organization context instead of browser storage", async () => {
    persistOrganizationContext(
      {
        orgId: "99999999-9999-9999-9999-999999999999",
        orgName: "Browser Workspace",
        userEmail: "browser@example.com",
        userId: "77777777-7777-7777-7777-777777777777",
      },
      window.localStorage,
    );

    render(
      <NewRunWizard
        initialOrganizationContext={{
          orgId: "44444444-4444-4444-4444-444444444444",
          orgName: "Server Workspace",
          userEmail: "planner@server.example",
          userId: "88888888-8888-8888-8888-888888888888",
        }}
      />,
    );

    expect(
      await screen.findByText("Server Workspace · planner@server.example"),
    ).toBeInTheDocument();
    expect(screen.queryByText("Browser Workspace · browser@example.com")).not.toBeInTheDocument();
  });

  it("validates a batch of separate files and enables queueing once all planner inputs are ready", async () => {
    mockCsvUploadAnalysis();

    render(<NewRunWizard />);

    fireEvent.change(getPlanningFilesInput(), {
      target: {
        files: [
          new File(["sku,date,units_sold\nROPE-01,2026-04-01,4"], "sales.csv", {
            type: "text/csv",
          }),
          new File(["sku,on_hand\nROPE-01,12"], "inventory.csv", {
            type: "text/csv",
          }),
          new File(["sku,qty,eta_date\nROPE-01,6,2026-04-10"], "inbound.csv", {
            type: "text/csv",
          }),
          new File(
            [
              "sku,supplier,unit_cost,case_pack,moq,lead_time_days\nROPE-01,North Dock Supply,5,6,12,10",
            ],
            "item_master.csv",
            {
              type: "text/csv",
            },
          ),
        ],
      },
    });

    expect(await screen.findByText("3 of 3 required inputs matched")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Queue run" })).toBeEnabled();
    expect(screen.getByText(/4 files loaded/)).toBeInTheDocument();
  });

  it("queues with no inbound file and persists the default lead time setting", async () => {
    mockCsvUploadAnalysis();

    render(<NewRunWizard />);

    fireEvent.change(screen.getByLabelText("Default lead time"), {
      target: { value: "21" },
    });
    fireEvent.change(getPlanningFilesInput(), {
      target: {
        files: [
          new File(["sku,date,units_sold\nROPE-01,2026-04-01,4"], "sales.csv", {
            type: "text/csv",
          }),
          new File(["sku,on_hand\nROPE-01,12"], "inventory.csv", {
            type: "text/csv",
          }),
          new File(["sku,supplier,unit_cost\nROPE-01,North Dock Supply,5"], "item_master.csv", {
            type: "text/csv",
          }),
        ],
      },
    });

    fireEvent.click(await screen.findByRole("button", { name: "Queue run" }));

    await waitFor(() => {
      const queuedRun = readPersistedRuns(window.localStorage)[0];
      expect(queuedRun?.defaultLeadTimeDays).toBe(21);
      expect(queuedRun?.uploads.find((upload) => upload.kind === "inbound")?.rawContent).toBe(
        "sku,qty,eta_date\n",
      );
    });
  });

  it("shows AI mapping notes when the remote analyzer infers strange headers", async () => {
    vi.mocked(global.fetch).mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          suggestions: {
            sales: {
              columnMapping: {
                date: "Day Sold",
                sku: "Item Number",
                units_sold: "Daily Movement",
              },
              headerRowIndex: 2,
              mappingNotes: "Mapped from header semantics and the sample sales rows.",
              mappingSource: "llm",
              sheetName: "Demand export",
            },
          },
        }),
        {
          headers: {
            "Content-Type": "application/json",
          },
          status: 200,
        },
      ),
    );

    render(<NewRunWizard />);

    const workbook = utils.book_new();
    utils.book_append_sheet(
      workbook,
      utils.aoa_to_sheet([
        ["Demand export"],
        ["Generated", "2026-04-10"],
        ["Item Number", "Day Sold", "Daily Movement"],
        ["ROPE-01", "2026-04-01", 4],
      ]),
      "Demand export",
    );

    fireEvent.change(getPlanningFilesInput(), {
      target: {
        files: [
          new File(
            [write(workbook, { bookType: "xlsx", type: "array" })],
            "sales.xlsx",
            {
              type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            },
          ),
        ],
      },
    });

    expect(await screen.findAllByText("AI mapped")).toHaveLength(1);
    expect(
      screen.getByText("Mapped from header semantics and the sample sales rows."),
    ).toBeInTheDocument();
    expect(global.fetch).toHaveBeenCalledWith(
      "/api/uploads/analyze",
      expect.objectContaining({
        method: "POST",
      }),
    );
  });

  it("fills all upload slots from a single workbook when workbook analysis succeeds", async () => {
    vi.mocked(global.fetch).mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          suggestions: {
            inbound: {
              columnMapping: {
                eta_date: "Expected Arrival",
                qty: "Open Qty",
                sku: "SKU",
              },
              headerRowIndex: 2,
              mappingNotes: "Inbound sheet selected.",
              mappingSource: "llm",
              sheetName: "Inbound orders",
            },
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
            item_master: {
              columnMapping: {
                case_pack: "Case Size",
                lead_time_days: "Lead Time",
                moq: "Minimum Order Quantity",
                sku: "Item",
                supplier: "Vendor Name",
                unit_cost: "Cost/Unit",
              },
              headerRowIndex: 2,
              mappingNotes: "Master sheet selected.",
              mappingSource: "llm",
              sheetName: "Master data",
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
        }),
        {
          headers: {
            "Content-Type": "application/json",
          },
          status: 200,
        },
      ),
    );

    render(<NewRunWizard />);

    const workbook = utils.book_new();
    utils.book_append_sheet(
      workbook,
      utils.aoa_to_sheet([
        ["Demand export"],
        ["Generated", "2026-04-10"],
        ["Item Number", "Day Sold", "Daily Movement"],
        ["ROPE-01", "2026-04-01", 4],
      ]),
      "Demand export",
    );
    utils.book_append_sheet(
      workbook,
      utils.aoa_to_sheet([
        ["Inventory snapshot"],
        ["Generated", "2026-04-10"],
        ["SKU Code", "Available"],
        ["ROPE-01", 12],
      ]),
      "Current stock",
    );
    utils.book_append_sheet(
      workbook,
      utils.aoa_to_sheet([
        ["Inbound purchase orders"],
        ["Generated", "2026-04-10"],
        ["SKU", "Open Qty", "Expected Arrival"],
        ["ROPE-01", 6, "2026-04-10"],
      ]),
      "Inbound orders",
    );
    utils.book_append_sheet(
      workbook,
      utils.aoa_to_sheet([
        ["Supplier master"],
        ["Generated", "2026-04-10"],
        ["Item", "Vendor Name", "Cost/Unit", "Case Size", "Minimum Order Quantity", "Lead Time"],
        ["ROPE-01", "North Dock Supply", 5, 6, 12, 10],
      ]),
      "Master data",
    );

    fireEvent.change(getPlanningFilesInput(), {
      target: {
        files: [
          new File(
            [write(workbook, { bookType: "xlsx", type: "array" })],
            "ops-workbook.xlsx",
            {
              type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            },
          ),
        ],
      },
    });

    expect(await screen.findByText("3 of 3 required inputs matched")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Queue run" })).toBeEnabled();
    expect(screen.getAllByText(/ops-workbook\.xlsx/).length).toBeGreaterThan(1);
    expect(screen.getByText(/1 file loaded/)).toBeInTheDocument();
  });

  it("queues a locally persisted run packet and navigates back to the runs desk", async () => {
    mockCsvUploadAnalysis();

    render(<NewRunWizard />);

    fireEvent.change(getPlanningFilesInput(), {
      target: {
        files: [
          new File(["sku,date,units_sold\nROPE-01,2026-04-01,4"], "sales.csv", {
            type: "text/csv",
          }),
          new File(["sku,on_hand\nROPE-01,12"], "inventory.csv", {
            type: "text/csv",
          }),
          new File(["sku,qty,eta_date\nROPE-01,6,2026-04-10"], "inbound.csv", {
            type: "text/csv",
          }),
          new File(
            [
              "sku,supplier,unit_cost,case_pack,moq,lead_time_days\nROPE-01,North Dock Supply,5,6,12,10",
            ],
            "item_master.csv",
            {
              type: "text/csv",
            },
          ),
        ],
      },
    });

    fireEvent.click(await screen.findByRole("button", { name: "Queue run" }));

    expect(
      await screen.findByText(/run queued in this browser/i),
    ).toBeInTheDocument();
    expect(push).toHaveBeenCalledTimes(1);
    expect(push.mock.calls[0]?.[0]).toMatch(/^\/runs\?createdRunId=/);
  });

  it("uses the active organization context when queueing a run", async () => {
    mockCsvUploadAnalysis();

    persistOrganizationContext(
      {
        orgId: "99999999-9999-9999-9999-999999999999",
        orgName: "Harbor Supply Co",
        userEmail: "planner@harbor.example",
        userId: "88888888-8888-8888-8888-888888888888",
      },
      window.localStorage,
    );

    render(<NewRunWizard />);
    expect(
      await screen.findByText("Harbor Supply Co · planner@harbor.example"),
    ).toBeInTheDocument();

    fireEvent.change(getPlanningFilesInput(), {
      target: {
        files: [
          new File(["sku,date,units_sold\nROPE-01,2026-04-01,4"], "sales.csv", {
            type: "text/csv",
          }),
          new File(["sku,on_hand\nROPE-01,12"], "inventory.csv", {
            type: "text/csv",
          }),
          new File(["sku,qty,eta_date\nROPE-01,6,2026-04-10"], "inbound.csv", {
            type: "text/csv",
          }),
          new File(
            [
              "sku,supplier,unit_cost,case_pack,moq,lead_time_days\nROPE-01,North Dock Supply,5,6,12,10",
            ],
            "item_master.csv",
            {
              type: "text/csv",
            },
          ),
        ],
      },
    });

    fireEvent.click(await screen.findByRole("button", { name: "Queue run" }));

    await waitFor(() => {
      const queuedRun = readPersistedRuns(window.localStorage)[0];
      expect(queuedRun?.orgId).toBe("99999999-9999-9999-9999-999999999999");
      expect(queuedRun?.createdByEmail).toBe("planner@harbor.example");
      expect(queuedRun?.createdByUserId).toBe("88888888-8888-8888-8888-888888888888");
    });
  });

  it("surfaces upload analysis failures instead of mapping files locally", async () => {
    render(<NewRunWizard />);

    fireEvent.change(getPlanningFilesInput(), {
      target: {
        files: [
          new File(["sku,date,units_sold\nROPE-01,2026-04-01,4"], "sales.csv", {
            type: "text/csv",
          }),
        ],
      },
    });

    expect(await screen.findByText("upload analysis unavailable")).toBeInTheDocument();
    expect(screen.getByText("No match")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Queue run" })).toBeDisabled();
  });
});

function getPlanningFilesInput(): HTMLInputElement {
  const input = document.querySelector<HTMLInputElement>("#planning-files");

  if (!input) {
    throw new Error("Expected the planning files input to be rendered.");
  }

  return input;
}

function mockCsvUploadAnalysis() {
  vi.mocked(global.fetch).mockImplementation(async (_input, init) => {
    const body = JSON.parse(String(init?.body ?? "{}")) as {
      preview?: {
        fileName?: string;
      };
    };
    const suggestion = getCsvSuggestion(body.preview?.fileName ?? "");

    return new Response(
      JSON.stringify({
        suggestions: suggestion ? { [suggestion.kind]: suggestion.mapping } : {},
      }),
      {
        headers: {
          "Content-Type": "application/json",
        },
        status: 200,
      },
    );
  });
}

function getCsvSuggestion(fileName: string):
  | {
      kind: string;
      mapping: {
        columnMapping: Record<string, string>;
        headerRowIndex: number;
        mappingNotes: string;
        mappingSource: "llm";
        sheetName: string;
      };
    }
  | null {
  if (fileName === "sales.csv") {
    return {
      kind: "sales",
      mapping: {
        columnMapping: {
          date: "date",
          sku: "sku",
          units_sold: "units_sold",
        },
        headerRowIndex: 0,
        mappingNotes: "Sales export selected.",
        mappingSource: "llm",
        sheetName: "Sheet1",
      },
    };
  }

  if (fileName === "inventory.csv") {
    return {
      kind: "inventory",
      mapping: {
        columnMapping: {
          on_hand: "on_hand",
          sku: "sku",
        },
        headerRowIndex: 0,
        mappingNotes: "Inventory export selected.",
        mappingSource: "llm",
        sheetName: "Sheet1",
      },
    };
  }

  if (fileName === "inbound.csv") {
    return {
      kind: "inbound",
      mapping: {
        columnMapping: {
          eta_date: "eta_date",
          qty: "qty",
          sku: "sku",
        },
        headerRowIndex: 0,
        mappingNotes: "Inbound export selected.",
        mappingSource: "llm",
        sheetName: "Sheet1",
      },
    };
  }

  if (fileName === "item_master.csv") {
    return {
      kind: "item_master",
      mapping: {
        columnMapping: {
          sku: "sku",
          supplier: "supplier",
          unit_cost: "unit_cost",
        },
        headerRowIndex: 0,
        mappingNotes: "Item master export selected.",
        mappingSource: "llm",
        sheetName: "Sheet1",
      },
    };
  }

  return null;
}

import { utils, write } from "xlsx";

import {
  analyzeCsvUpload,
  analyzeCsvUploadWithSuggestion,
  defaultUploadDrafts,
  isWizardReadyToQueue,
  prepareUpload,
  prepareWorkbookUpload,
} from "./upload-flow";

describe("analyzeCsvUpload", () => {
  it("suggests required mappings for non-standard sales headers", () => {
    const analysis = analyzeCsvUpload(
      "sales",
      "SKU Code;Sold On;Units\nROPE-01;2026-04-01;4\nROPE-02;2026-04-01;3",
    );

    expect(analysis.delimiter).toBe(";");
    expect(analysis.columnMapping.sku).toBe("SKU Code");
    expect(analysis.columnMapping.date).toBe("Sold On");
    expect(analysis.columnMapping.units_sold).toBe("Units");
    expect(analysis.missingRequiredColumns).toEqual([]);
    expect(analysis.rowCount).toBe(2);
  });

  it("reports missing required columns when a file cannot satisfy the schema", () => {
    const analysis = analyzeCsvUpload(
      "inventory",
      "warehouse_code,buffer_units\nROPE-01,12",
    );

    expect(analysis.missingRequiredColumns).toEqual(["sku", "on_hand"]);
    expect(analysis.isReady).toBe(false);
  });

  it("suggests optional item master mappings when non-standard headers are present", () => {
    const analysis = analyzeCsvUpload(
      "item_master",
      [
        "Item Code,Vendor,Cost,Case Pack,MOQ,Lead Time,Gross Margin,Retail Price,Max Stock Days,Shelf Life Days",
        "ROPE-01,North Dock Supply,5,6,12,10,2.5,9.99,45,180",
      ].join("\n"),
    );

    expect(analysis.columnMapping).toMatchObject({
      case_pack: "Case Pack",
      gross_margin_per_unit: "Gross Margin",
      lead_time_days: "Lead Time",
      max_stock_days: "Max Stock Days",
      moq: "MOQ",
      selling_price: "Retail Price",
      shelf_life_days: "Shelf Life Days",
      sku: "Item Code",
      supplier: "Vendor",
      unit_cost: "Cost",
    });
    expect(analysis.missingRequiredColumns).toEqual([]);
    expect(analysis.isReady).toBe(true);
  });

  it("treats a blank inbound file as an empty inbound plan", () => {
    const analysis = analyzeCsvUpload("inbound", "");

    expect(analysis.columnMapping).toEqual({
      eta_date: "eta_date",
      qty: "qty",
      sku: "sku",
    });
    expect(analysis.headers).toEqual(["sku", "qty", "eta_date"]);
    expect(analysis.missingRequiredColumns).toEqual([]);
    expect(analysis.isReady).toBe(true);
    expect(analysis.rowCount).toBe(0);
  });

  it("does not fill LLM mappings with deterministic column guesses", () => {
    const analysis = analyzeCsvUploadWithSuggestion(
      "inventory",
      "sku,on_hand\nROPE-01,12",
      {
        columnMapping: {
          sku: "sku",
        },
        mappingSource: "llm",
      },
    );

    expect(analysis.mappingSource).toBe("llm");
    expect(analysis.columnMapping).toEqual({
      sku: "sku",
    });
    expect(analysis.missingRequiredColumns).toEqual(["on_hand"]);
    expect(analysis.isReady).toBe(false);
  });
});

describe("isWizardReadyToQueue", () => {
  it("requires the core planner inputs and allows missing inbound before queueing", () => {
    const drafts = defaultUploadDrafts();
    drafts.inbound = { analysis: null, content: null, fileName: null };

    drafts.sales.analysis = analyzeCsvUpload(
      "sales",
      "sku,date,units_sold\nROPE-01,2026-04-01,4",
    );
    drafts.inventory.analysis = analyzeCsvUpload(
      "inventory",
      "sku,on_hand\nROPE-01,12",
    );
    drafts.item_master.analysis = analyzeCsvUpload(
      "item_master",
      "sku,supplier,unit_cost,case_pack,moq,lead_time_days\nROPE-01,North Dock Supply,5,6,12,10",
    );

    expect(isWizardReadyToQueue(drafts)).toBe(true);

    drafts.item_master.analysis = null;

    expect(isWizardReadyToQueue(drafts)).toBe(false);
  });
});

describe("prepareUpload", () => {
  it("materializes a blank inbound CSV as an empty canonical inbound file", async () => {
    const result = await prepareUpload(
      "inbound",
      new File([""], "inbound.csv", {
        type: "text/csv",
      }),
      {
        preferRemote: false,
      },
    );

    expect(result.analysis.isReady).toBe(true);
    expect(result.analysis.rowCount).toBe(0);
    expect(result.normalizedContent).toBe("sku,qty,eta_date\n");
  });

  it("preserves quoted comma and newline cells when preparing a CSV upload", async () => {
    const result = await prepareUpload(
      "item_master",
      new File(
        [
          [
            "Item Code,Vendor,Cost",
            'ROPE-01,"North, Dock\nSupply",5',
          ].join("\n"),
        ],
        "item-master.csv",
        {
          type: "text/csv",
        },
      ),
      {
        preferRemote: false,
      },
    );

    expect(result.analysis.columnMapping).toMatchObject({
      sku: "Item Code",
      supplier: "Vendor",
      unit_cost: "Cost",
    });
    expect(result.analysis.isReady).toBe(true);
    expect(result.normalizedContent).toBe(
      'Item Code,Vendor,Cost\nROPE-01,"North, Dock\nSupply",5',
    );
  });

  it("uses the server-side LLM table selection and mapping when analysis succeeds for xlsx", async () => {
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

    const result = await prepareUpload(
      "sales",
      new File([write(workbook, { bookType: "xlsx", type: "array" })], "sales.xlsx", {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      }),
      {
        fetchImpl: vi.fn().mockResolvedValue(
          new Response(
            JSON.stringify({
              suggestion: {
                columnMapping: {
                  date: "Day Sold",
                  sku: "Item Number",
                  units_sold: "Daily Movement",
                },
                headerRowIndex: 2,
                mappingNotes: "Mapped from header semantics and sample rows.",
                mappingSource: "llm",
                sheetName: "Demand export",
              },
            }),
            {
              headers: { "Content-Type": "application/json" },
              status: 200,
            },
          ),
        ),
        preferRemote: true,
      },
    );

    expect(result.analysis.mappingSource).toBe("llm");
    expect(result.analysis.columnMapping).toEqual({
      date: "Day Sold",
      sku: "Item Number",
      units_sold: "Daily Movement",
    });
    expect(result.analysis.missingRequiredColumns).toEqual([]);
    expect(result.normalizedContent).toBe(
      "Item Number,Day Sold,Daily Movement\nROPE-01,2026-04-01,4",
    );
  });

  it("requires server-side LLM table selection when preparing an upload", async () => {
    const workbook = utils.book_new();
    utils.book_append_sheet(workbook, utils.aoa_to_sheet([["Summary"], ["Rows", 2]]), "Summary");
    utils.book_append_sheet(
      workbook,
      utils.aoa_to_sheet([
        ["North Ridge sales export"],
        ["Generated", "2026-04-10"],
        ["SKU Code", "Sold On", "Units"],
        ["ROPE-01", "2026-04-01", 4],
      ]),
      "Demand export",
    );

    await expect(
      prepareUpload(
        "sales",
        new File([write(workbook, { bookType: "xlsx", type: "array" })], "sales.xlsx", {
          type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        }),
        {
          fetchImpl: vi.fn().mockRejectedValue(new Error("network down")),
          preferRemote: true,
        },
      ),
    ).rejects.toThrow("network down");
  });
});

describe("prepareWorkbookUpload", () => {
  it("classifies a single-sheet export into a planner input when the server returns batch suggestions", async () => {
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

    const result = await prepareWorkbookUpload(
      new File([write(workbook, { bookType: "xlsx", type: "array" })], "sales.xlsx", {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      }),
      {
        fetchImpl: vi.fn().mockResolvedValue(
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
                  mappingNotes: "Sales sheet chosen.",
                  mappingSource: "llm",
                  sheetName: "Demand export",
                },
              },
            }),
            {
              headers: { "Content-Type": "application/json" },
              status: 200,
            },
          ),
        ),
        preferRemote: true,
      },
    );

    expect(result.preparedUploads.sales?.analysis.mappingSource).toBe("llm");
    expect(result.preparedUploads.sales?.analysis.columnMapping).toEqual({
      date: "Day Sold",
      sku: "Item Number",
      units_sold: "Daily Movement",
    });
    expect(result.preparedUploads.sales?.normalizedContent).toBe(
      "Item Number,Day Sold,Daily Movement\nROPE-01,2026-04-01,4",
    );
  });

  it("classifies a single workbook into multiple upload kinds when the server returns workbook suggestions", async () => {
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

    const result = await prepareWorkbookUpload(
      new File([write(workbook, { bookType: "xlsx", type: "array" })], "ops-workbook.xlsx", {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      }),
      {
        fetchImpl: vi.fn().mockResolvedValue(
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
                  mappingNotes: "Inbound orders sheet chosen.",
                  mappingSource: "llm",
                  sheetName: "Inbound orders",
                },
                inventory: {
                  columnMapping: {
                    on_hand: "Available",
                    sku: "SKU Code",
                  },
                  headerRowIndex: 2,
                  mappingNotes: "Inventory sheet chosen.",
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
                  mappingNotes: "Master sheet chosen.",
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
                  mappingNotes: "Sales sheet chosen.",
                  mappingSource: "llm",
                  sheetName: "Demand export",
                },
              },
            }),
            {
              headers: { "Content-Type": "application/json" },
              status: 200,
            },
          ),
        ),
        preferRemote: true,
      },
    );

    expect(Object.keys(result.preparedUploads).sort()).toEqual([
      "inbound",
      "inventory",
      "item_master",
      "sales",
    ]);
    expect(result.preparedUploads.sales?.analysis.mappingSource).toBe("llm");
    expect(result.preparedUploads.inventory?.analysis.columnMapping).toEqual({
      on_hand: "Available",
      sku: "SKU Code",
    });
    expect(result.preparedUploads.item_master?.normalizedContent).toContain(
      "Item,Vendor Name,Cost/Unit,Case Size,Minimum Order Quantity,Lead Time",
    );
  });

  it("accepts 1-based header row numbers from the model and normalizes them to the real header row", async () => {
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
        ["Summary"],
        ["Rows", 1],
      ]),
      "Summary",
    );

    const result = await prepareWorkbookUpload(
      new File([write(workbook, { bookType: "xlsx", type: "array" })], "ops-workbook.xlsx", {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      }),
      {
        fetchImpl: vi.fn().mockResolvedValue(
          new Response(
            JSON.stringify({
              suggestions: {
                sales: {
                  columnMapping: {
                    date: "Day Sold",
                    sku: "Item Number",
                    units_sold: "Daily Movement",
                  },
                  headerRowIndex: 3,
                  mappingNotes: "Header row is row 3 after two metadata rows.",
                  mappingSource: "llm",
                  sheetName: "Demand export",
                },
              },
            }),
            {
              headers: { "Content-Type": "application/json" },
              status: 200,
            },
          ),
        ),
        preferRemote: true,
      },
    );

    expect(result.preparedUploads.sales?.analysis.columnMapping).toEqual({
      date: "Day Sold",
      sku: "Item Number",
      units_sold: "Daily Movement",
    });
    expect(result.preparedUploads.sales?.normalizedContent).toBe(
      "Item Number,Day Sold,Daily Movement\nROPE-01,2026-04-01,4",
    );
  });

  it("requires workbook LLM analysis when preparing a batch upload", async () => {
    const csvFile = new File(
      ["sku,on_hand\nROPE-01,12\nROPE-02,4"],
      "inventory.csv",
      {
        type: "text/csv",
      },
    );

    await expect(
      prepareWorkbookUpload(csvFile, {
        fetchImpl: vi.fn().mockRejectedValue(new Error("network down")),
        preferRemote: true,
      }),
    ).rejects.toThrow("network down");
  });

  it("returns no prepared uploads when LLM analysis finds no matching planner input", async () => {
    const csvFile = new File(
      ["SKU Code,Available\nROPE-01,12\nROPE-02,4"],
      "inventory.csv",
      {
        type: "text/csv",
      },
    );

    const result = await prepareWorkbookUpload(csvFile, {
      fetchImpl: vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ suggestions: {} }), {
          headers: { "Content-Type": "application/json" },
          status: 200,
        }),
      ),
      preferRemote: true,
    });

    expect(result.preparedUploads).toEqual({});
  });
});

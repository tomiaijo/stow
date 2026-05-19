import { utils, write } from "xlsx";

import {
  materializeCsvFromSelection,
  parseTabularFile,
  selectBestLocalTabularCandidate,
} from "./tabular-file";

describe("parseTabularFile", () => {
  it("parses workbook uploads and materializes csv from a selected sheet/header row", async () => {
    const workbook = utils.book_new();
    utils.book_append_sheet(
      workbook,
      utils.aoa_to_sheet([
        ["North Ridge Sales Export"],
        ["Generated", "2026-04-10"],
        ["Item Number", "Day Sold", "Daily Movement"],
        ["ROPE-01", "2026-04-01", 4],
        ["ROPE-02", "2026-04-01", 3],
      ]),
      "Demand export",
    );

    const workbookBytes = write(workbook, { bookType: "xlsx", type: "array" });
    const parsed = await parseTabularFile(
      new File([workbookBytes], "sales.xlsx", {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      }),
    );

    expect(parsed.kind).toBe("xlsx");
    expect(parsed.sheets).toHaveLength(1);
    expect(parsed.sheets[0]?.name).toBe("Demand export");
    expect(
      materializeCsvFromSelection(parsed, {
        headerRowIndex: 2,
        sheetName: "Demand export",
      }),
    ).toBe(
      "Item Number,Day Sold,Daily Movement\nROPE-01,2026-04-01,4\nROPE-02,2026-04-01,3",
    );
  });

  it("parses binary excel workbook uploads like xlsb", async () => {
    const workbook = utils.book_new();
    utils.book_append_sheet(
      workbook,
      utils.aoa_to_sheet([
        ["Sales extract"],
        ["Item Number", "Day Sold", "Daily Movement"],
        ["ROPE-01", "2026-04-01", 4],
      ]),
      "Demand export",
    );

    const workbookBytes = write(workbook, { bookType: "xlsb", type: "array" });
    const parsed = await parseTabularFile(
      new File([workbookBytes], "sales.xlsb", {
        type: "application/vnd.ms-excel.sheet.binary.macroEnabled.12",
      }),
    );

    expect(parsed.kind).toBe("xlsb");
    expect(parsed.sheets[0]?.name).toBe("Demand export");
    expect(parsed.sheets[0]?.rows[1]).toEqual(["Item Number", "Day Sold", "Daily Movement"]);
  });
});

describe("selectBestLocalTabularCandidate", () => {
  it("prefers the sheet and header row with the strongest required-field match", async () => {
    const workbook = utils.book_new();
    utils.book_append_sheet(
      workbook,
      utils.aoa_to_sheet([
        ["Summary"],
        ["Metric", "Value"],
        ["Rows", 42],
      ]),
      "Summary",
    );
    utils.book_append_sheet(
      workbook,
      utils.aoa_to_sheet([
        ["Inventory export for North Ridge"],
        ["Generated", "2026-04-10"],
        ["SKU Code", "Available"],
        ["ROPE-01", 12],
      ]),
      "Current stock",
    );

    const workbookBytes = write(workbook, { bookType: "xlsx", type: "array" });
    const parsed = await parseTabularFile(
      new File([workbookBytes], "inventory.xlsx", {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      }),
    );

    expect(selectBestLocalTabularCandidate("inventory", parsed)).toEqual({
      headerRowIndex: 2,
      sheetName: "Current stock",
    });
  });

  it("scans past long report preambles to find the actual header row", async () => {
    const workbook = utils.book_new();
    utils.book_append_sheet(
      workbook,
      utils.aoa_to_sheet([
        ["North Ridge Sales Export"],
        ["Generated", "2026-04-10"],
        ["Prepared for", "Planner"],
        ["Region", "EU"],
        ["Warehouse", "North Dock"],
        ["Currency", "EUR"],
        ["Notes", "Daily demand history"],
        ["", ""],
        ["Filters", "All SKUs"],
        ["", ""],
        ["", ""],
        ["Item Number", "Day Sold", "Daily Movement"],
        ["ROPE-01", "2026-04-01", 4],
      ]),
      "Demand export",
    );

    const parsed = await parseTabularFile(
      new File([write(workbook, { bookType: "xlsx", type: "array" })], "sales.xlsx", {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      }),
    );

    expect(selectBestLocalTabularCandidate("sales", parsed)).toEqual({
      headerRowIndex: 8,
      sheetName: "Demand export",
    });
  });
});

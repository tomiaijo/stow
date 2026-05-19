import { buildQueuedRunPacket } from "./run-persistence";
import { analyzeCsvUpload, defaultUploadDrafts } from "./upload-flow";

describe("buildQueuedRunPacket", () => {
  it("rejects a draft analysis that is not ready and reports missing required columns", () => {
    const drafts = buildReadyDrafts();
    drafts.inventory = {
      analysis: analyzeCsvUpload("inventory", "sku\nROPE-01"),
      content: "sku\nROPE-01",
      fileName: "inventory.csv",
    };

    expect(() => buildQueuedRunPacket(buildPacketInput(drafts), dependencies)).toThrow(
      "Cannot queue run with unready inventory upload. Missing required columns: on_hand.",
    );
  });

  it("rejects duplicate source headers when a duplicate header is mapped", () => {
    const drafts = buildReadyDrafts();
    drafts.sales = {
      analysis: analyzeCsvUpload(
        "sales",
        "Item Number,Day Sold,Day Sold,Daily Movement\nROPE-01,2026-04-01,2026-04-02,4",
      ),
      content: "Item Number,Day Sold,Day Sold,Daily Movement\nROPE-01,2026-04-01,2026-04-02,4",
      fileName: "sales.csv",
    };

    expect(() => buildQueuedRunPacket(buildPacketInput(drafts), dependencies)).toThrow(
      'Cannot queue sales upload because mapped source header "Day Sold" appears more than once.',
    );
  });

  it("rejects stale mappings when the mapped source header is absent from the source CSV", () => {
    const drafts = buildReadyDrafts();
    const analysis = analyzeCsvUpload(
      "sales",
      "Item Number,Day Sold,Daily Movement\nROPE-01,2026-04-01,4",
    );
    drafts.sales = {
      analysis,
      content: "Item Number,Date Sold,Daily Movement\nROPE-01,2026-04-01,4",
      fileName: "sales.csv",
    };

    expect(() => buildQueuedRunPacket(buildPacketInput(drafts), dependencies)).toThrow(
      'Cannot queue sales upload because mapped source header "Day Sold" is missing from the source CSV.',
    );
  });

  it("rejects ambiguous mappings when two canonical fields use the same source header", () => {
    const drafts = buildReadyDrafts();
    const analysis = analyzeCsvUpload(
      "sales",
      "Item,Units Sold\nROPE-01,4",
    );
    drafts.sales = {
      analysis: {
        ...analysis,
        columnMapping: {
          date: "Item",
          sku: "Item",
          units_sold: "Units Sold",
        },
        isReady: true,
        missingRequiredColumns: [],
      },
      content: "Item,Units Sold\nROPE-01,4",
      fileName: "sales.csv",
    };

    expect(() => buildQueuedRunPacket(buildPacketInput(drafts), dependencies)).toThrow(
      'Cannot queue sales upload because source header "Item" is mapped to multiple canonical fields: sku, date.',
    );
  });

  it("canonicalizes mapped sales headers before queueing raw CSV content", () => {
    const drafts = buildReadyDrafts();
    drafts.sales = {
      analysis: analyzeCsvUpload(
        "sales",
        "Item Number,Day Sold,Daily Movement,Ignored\nROPE-01,2026-04-01,4,extra",
      ),
      content: "Item Number,Day Sold,Daily Movement,Ignored\nROPE-01,2026-04-01,4,extra",
      fileName: "sales.csv",
    };

    const packet = buildQueuedRunPacket(buildPacketInput(drafts), dependencies);

    expect(packet.uploads.find((upload) => upload.kind === "sales")?.rawContent).toBe(
      "sku,date,units_sold\nROPE-01,2026-04-01,4",
    );
  });

  it("persists a configurable default lead time in the queued run packet", () => {
    const packet = buildQueuedRunPacket(
      {
        ...buildPacketInput(buildReadyDrafts()),
        defaultLeadTimeDaysInput: "21",
      },
      dependencies,
    );

    expect(packet.defaultLeadTimeDays).toBe(21);
  });

  it("canonicalizes mapped sales headers with surrounding whitespace before queueing raw CSV content", () => {
    const drafts = buildReadyDrafts();
    drafts.sales = {
      analysis: analyzeCsvUpload(
        "sales",
        " SKU , Date , Units Sold \nROPE-01,2026-04-01,4",
      ),
      content: " SKU , Date , Units Sold \nROPE-01,2026-04-01,4",
      fileName: "sales.csv",
    };

    const packet = buildQueuedRunPacket(buildPacketInput(drafts), dependencies);

    expect(packet.uploads.find((upload) => upload.kind === "sales")?.rawContent).toBe(
      "sku,date,units_sold\nROPE-01,2026-04-01,4",
    );
  });

  it("queues item master with only non-defaultable required fields", () => {
    const drafts = buildReadyDrafts();
    drafts.item_master = {
      analysis: analyzeCsvUpload(
        "item_master",
        "Item Code,Vendor,Cost\nROPE-01,North Dock Supply,5",
      ),
      content: "Item Code,Vendor,Cost\nROPE-01,North Dock Supply,5",
      fileName: "item_master.csv",
    };

    const packet = buildQueuedRunPacket(buildPacketInput(drafts), dependencies);

    expect(packet.uploads.find((upload) => upload.kind === "item_master")?.rawContent).toBe(
      "sku,supplier,unit_cost\nROPE-01,North Dock Supply,5",
    );
  });

  it("queues defaultable item master fields before other optional fields when present", () => {
    const drafts = buildReadyDrafts();
    drafts.item_master = {
      analysis: analyzeCsvUpload(
        "item_master",
        [
          "Item Code,Vendor,Cost,Retail Price,MOQ,Lead Time,Case Pack,Gross Margin,Max Stock Days,Shelf Life Days",
          "ROPE-01,North Dock Supply,5,9.99,12,10,6,2.5,45,180",
        ].join("\n"),
      ),
      content: [
        "Item Code,Vendor,Cost,Retail Price,MOQ,Lead Time,Case Pack,Gross Margin,Max Stock Days,Shelf Life Days",
        "ROPE-01,North Dock Supply,5,9.99,12,10,6,2.5,45,180",
      ].join("\n"),
      fileName: "item_master.csv",
    };

    const packet = buildQueuedRunPacket(buildPacketInput(drafts), dependencies);

    expect(packet.uploads.find((upload) => upload.kind === "item_master")?.rawContent).toBe(
      [
        "sku,supplier,unit_cost,case_pack,moq,lead_time_days,selling_price,gross_margin_per_unit,max_stock_days,shelf_life_days",
        "ROPE-01,North Dock Supply,5,6,12,10,9.99,2.5,45,180",
      ].join("\n"),
    );
  });

  it("queues blank inbound content as an empty canonical inbound CSV", () => {
    const drafts = buildReadyDrafts();
    drafts.inbound = {
      analysis: analyzeCsvUpload("inbound", ""),
      content: "",
      fileName: "inbound.csv",
    };

    const packet = buildQueuedRunPacket(buildPacketInput(drafts), dependencies);

    expect(packet.uploads.find((upload) => upload.kind === "inbound")?.rawContent).toBe(
      "sku,qty,eta_date\n",
    );
  });

  it("synthesizes an empty inbound CSV when inbound is not present", () => {
    const drafts = buildReadyDrafts();
    drafts.inbound = { analysis: null, content: null, fileName: null };

    const packet = buildQueuedRunPacket(buildPacketInput(drafts), dependencies);
    const inboundUpload = packet.uploads.find((upload) => upload.kind === "inbound");

    expect(inboundUpload?.originalFilename).toBe("No inbound file");
    expect(inboundUpload?.rawContent).toBe("sku,qty,eta_date\n");
  });

  it("canonicalizes mapped item master optional fields after required fields", () => {
    const drafts = buildReadyDrafts();
    drafts.item_master = {
      analysis: analyzeCsvUpload(
        "item_master",
        [
          "Item Code,Vendor,Cost,Case Pack,MOQ,Lead Time,Retail Price,Gross Margin,Max Stock Days,Shelf Life Days,Ignored",
          'ROPE-01,North Dock Supply,5,6,12,10,9.99,"2,50",45,"180\nnotes",extra',
        ].join("\n"),
      ),
      content: [
        "Item Code,Vendor,Cost,Case Pack,MOQ,Lead Time,Retail Price,Gross Margin,Max Stock Days,Shelf Life Days,Ignored",
        'ROPE-01,North Dock Supply,5,6,12,10,9.99,"2,50",45,"180\nnotes",extra',
      ].join("\n"),
      fileName: "item_master.csv",
    };

    const packet = buildQueuedRunPacket(buildPacketInput(drafts), dependencies);

    expect(packet.uploads.find((upload) => upload.kind === "item_master")?.rawContent).toBe(
      [
        "sku,supplier,unit_cost,case_pack,moq,lead_time_days,selling_price,gross_margin_per_unit,max_stock_days,shelf_life_days",
        'ROPE-01,North Dock Supply,5,6,12,10,9.99,"2,50",45,"180\nnotes"',
      ].join("\n"),
    );
  });
});

function buildReadyDrafts() {
  const drafts = defaultUploadDrafts();

  drafts.sales = {
    analysis: analyzeCsvUpload("sales", "sku,date,units_sold\nROPE-01,2026-04-01,4"),
    content: "sku,date,units_sold\nROPE-01,2026-04-01,4",
    fileName: "sales.csv",
  };
  drafts.inventory = {
    analysis: analyzeCsvUpload("inventory", "sku,on_hand\nROPE-01,12"),
    content: "sku,on_hand\nROPE-01,12",
    fileName: "inventory.csv",
  };
  drafts.inbound = {
    analysis: analyzeCsvUpload("inbound", "sku,qty,eta_date\nROPE-01,6,2026-04-10"),
    content: "sku,qty,eta_date\nROPE-01,6,2026-04-10",
    fileName: "inbound.csv",
  };
  drafts.item_master = {
    analysis: analyzeCsvUpload(
      "item_master",
      "sku,supplier,unit_cost,case_pack,moq,lead_time_days\nROPE-01,North Dock Supply,5,6,12,10",
    ),
    content:
      "sku,supplier,unit_cost,case_pack,moq,lead_time_days\nROPE-01,North Dock Supply,5,6,12,10",
    fileName: "item_master.csv",
  };

  return drafts;
}

function buildPacketInput(drafts: ReturnType<typeof buildReadyDrafts>) {
  return {
    cashBudgetInput: "180",
    defaultLeadTimeDaysInput: "14",
    drafts,
    reviewPeriodDaysInput: "14",
    riskMode: "aggressive" as const,
    supplierName: "North Dock Supply",
    targetServiceLevelInput: "95%",
  };
}

const dependencies = {
  idFactory: () => "44444444-4444-4444-4444-444444444444",
  now: () => new Date("2026-04-10T08:00:00.000Z"),
};

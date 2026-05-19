import { describe, expect, it } from "vitest";

import { runSettingsSchema } from "./run";

describe("runSettingsSchema", () => {
  it("accepts a configurable default lead time", () => {
    expect(
      runSettingsSchema.parse({
        cashBudget: 180,
        defaultLeadTimeDays: 21,
        reviewPeriodDays: 14,
        supplierName: "North Dock Supply",
        targetServiceLevel: 0.95,
        riskMode: "aggressive",
      }),
    ).toMatchObject({
      defaultLeadTimeDays: 21,
    });
  });
});

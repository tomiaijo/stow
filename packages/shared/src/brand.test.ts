import { describe, expect, it } from "vitest";

import { appBranding, buildPageTitle } from "./brand";

describe("brand config", () => {
  it("keeps the product name centralized", () => {
    expect(appBranding.productName).toBe("Stow");
    expect(buildPageTitle("Runs")).toBe("Runs | Stow");
  });
});

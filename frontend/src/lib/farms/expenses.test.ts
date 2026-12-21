import { describe, expect, it } from "vitest";
import { sumExpenseBreakdown } from "./expenses";

describe("agricultural expense breakdown", () => {
  it("returns null when no cost was entered", () => {
    expect(
      sumExpenseBreakdown({
        seeds: null,
        fertilizer: null,
        pesticide: null,
        labour: null,
        machinery: null,
        irrigation: null,
        transport: null,
        other: null,
      }),
    ).toBeNull();
  });

  it("adds entered production costs", () => {
    expect(
      sumExpenseBreakdown({
        seeds: 20000,
        fertilizer: 30000,
        pesticide: null,
        labour: 15000,
        machinery: null,
        irrigation: 5000,
        transport: 4000,
        other: 1000,
      }),
    ).toBe(75000);
  });
});

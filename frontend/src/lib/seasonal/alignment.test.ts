import { describe, expect, it } from "vitest";
import { assessSeasonalAlignment, proposeRepaymentSchedule } from "./alignment";

describe("seasonal repayment alignment", () => {
  it("flags a repayment due before harvest cash inflow", () => {
    const result = assessSeasonalAlignment({
      asOfDate: "2027-01-15",
      instalments: [{ dueDate: "2027-03-01", amountDue: 50000 }],
      inflows: [
        {
          crop: "Maize",
          harvestDate: "2027-06-15",
          saleDate: "2027-07-10",
          expectedRevenue: 400000,
          productionExpenses: 120000,
          dateLabel: "ESTIMATED",
        },
      ],
    });

    expect(result.status).toBe("HIGH_TIMING_RISK");
    expect(result.message).toContain("before the expected agricultural cash inflow");
    expect(result.instalments[0].cashAvailable).toBe(0);
  });

  it("treats a repayment after the sale date as aligned", () => {
    const result = assessSeasonalAlignment({
      asOfDate: "2027-01-15",
      instalments: [{ dueDate: "2027-08-01", amountDue: 50000 }],
      inflows: [
        {
          crop: "Maize",
          harvestDate: "2027-06-15",
          saleDate: "2027-07-10",
          expectedRevenue: 400000,
          productionExpenses: 120000,
          dateLabel: "ESTIMATED",
        },
      ],
    });

    expect(result.status).toBe("ALIGNED");
    expect(result.instalments[0].coverage).toBeCloseTo(280000 / 50000, 6);
  });

  it("uses more than one crop and harvest date", () => {
    const result = assessSeasonalAlignment({
      asOfDate: "2027-01-01",
      instalments: [
        { dueDate: "2027-04-01", amountDue: 20000 },
        { dueDate: "2027-08-01", amountDue: 20000 },
      ],
      inflows: [
        {
          crop: "Beans",
          harvestDate: "2027-03-20",
          saleDate: "2027-03-28",
          expectedRevenue: 80000,
          productionExpenses: 20000,
          dateLabel: "RECORDED",
        },
        {
          crop: "Maize",
          harvestDate: "2027-06-15",
          saleDate: "2027-07-01",
          expectedRevenue: 150000,
          productionExpenses: 40000,
          dateLabel: "ESTIMATED",
        },
      ],
    });

    expect(result.instalments[0].status).toBe("ALIGNED");
    expect(result.instalments[1].cashAvailable).toBe(170000);
  });

  it("proposes a grace period until harvest without changing a contract", () => {
    const schedule = proposeRepaymentSchedule({
      structure: "GRACE_UNTIL_HARVEST",
      startDate: "2027-01-01",
      termMonths: 8,
      totalRepayment: 120000,
      harvestDates: ["2027-06-15"],
      saleDates: ["2027-07-10"],
    });

    expect(schedule).toHaveLength(1);
    expect(schedule[0].dueDate).toBe("2027-06-15");
    expect(schedule[0].proposed).toBe(true);
  });

  it("asks for seasonal dates when they are missing", () => {
    const result = assessSeasonalAlignment({
      asOfDate: "2027-01-01",
      instalments: [{ dueDate: "2027-03-01", amountDue: 10000 }],
      inflows: [],
    });
    expect(result.status).toBe("MISSING_SEASONAL_INFORMATION");
  });
});

import { describe, expect, it } from "vitest";
import {
  calculatePortfolioMonitoring,
  filterMonitoringLoans,
  type MonitoringInstalment,
  type MonitoringLoan,
} from "./monitoring";

const loans: MonitoringLoan[] = [
  {
    id: 1,
    status: "OVERDUE",
    principal: 100000,
    totalRepayment: 112000,
    region: "Mbeya",
    district: "Mbeya Urban",
    crop: "Maize",
    season: "2026",
  },
  {
    id: 2,
    status: "ACTIVE",
    principal: 80000,
    totalRepayment: 88000,
    region: "Iringa",
    district: "Iringa Urban",
    crop: "Rice",
    season: "2026",
  },
];

const instalments: MonitoringInstalment[] = [
  { loanId: 1, dueDate: "2026-10-01", amountDue: 56000, amountPaid: 0 },
  { loanId: 1, dueDate: "2026-11-01", amountDue: 56000, amountPaid: 0 },
  { loanId: 2, dueDate: "2026-12-20", amountDue: 44000, amountPaid: 10000 },
  { loanId: 2, dueDate: "2027-01-20", amountDue: 44000, amountPaid: 0 },
];

describe("portfolio monitoring", () => {
  it("calculates outstanding balances and PAR buckets", () => {
    const result = calculatePortfolioMonitoring({
      asOfDate: "2026-12-20",
      loans,
      instalments,
      payments: [{ loanId: 2, amount: 10000 }],
    });

    expect(result.outstandingBalance).toBe(112000 + 78000);
    expect(result.par30).toBeCloseTo(112000 / 190000, 6);
    expect(result.par60).toBeCloseTo(112000 / 190000, 6);
    expect(result.par90).toBe(0);
    expect(result.overdueLoans).toBe(1);
    expect(result.defaultRate).toBe(0);
    expect(result.repaymentPerformance).toBeCloseTo(10000 / 156000, 6);
    expect(result.regionalExposure[0].label).toBe("Mbeya");
    expect(result.cropExposure.some((item) => item.label === "Rice")).toBe(true);
  });

  it("filters by region and crop", () => {
    expect(filterMonitoringLoans(loans, { region: "Mbeya", crop: "Maize" })).toHaveLength(1);
  });
});

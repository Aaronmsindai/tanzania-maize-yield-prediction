import { describe, expect, it } from "vitest";
import {
  compareThresholds,
  distributionBy,
  reviewImportedApplications,
  observedDefaultSummary,
  runStressScenario,
  simulationFingerprint,
  STRESS_SCENARIOS,
  validateApplication,
  validateAssumptions,
  type SimulationApplication,
  type SimulationAssumptions,
} from "./stress-test";

const assumptions: SimulationAssumptions = {
  approvalCoverageThreshold: 0.7,
  probabilityOfDefault: 0.08,
  lossGivenDefault: 0.4,
  recoveryRate: 0.6,
  fundingCostRate: 0.12,
  operatingCostPerLoan: 10000,
  operatingCostRate: 0,
  basis: "ASSUMPTION",
  basisNote: "Manager assumption because historical defaults are unavailable.",
};

function application(overrides: Partial<SimulationApplication> = {}): SimulationApplication {
  return {
    id: "1",
    farmerRef: "F-1",
    region: "Mbeya",
    crop: "Maize",
    loanAmount: 100000,
    interestRate: 12,
    termMonths: 12,
    grossRevenue: 400000,
    operatingExpenses: 100000,
    probabilityOfDefault: null,
    ...overrides,
  };
}

describe("portfolio stress test", () => {
  it("approves more farmers at a lower coverage threshold", () => {
    const rows = [
      application({ id: "strong", grossRevenue: 400000, operatingExpenses: 100000 }),
      application({
        id: "thin",
        loanAmount: 200000,
        grossRevenue: 280000,
        operatingExpenses: 100000,
      }),
    ];
    const normal = STRESS_SCENARIOS[0];
    const comparison = compareThresholds(rows, assumptions, normal, [0.5, 0.8]);
    expect(comparison[0].approvedFarmers).toBeGreaterThanOrEqual(comparison[1].approvedFarmers);
    expect(comparison[0].illustrative).toBe(true);
  });

  it("calculates profit from interest, losses, funding, and operating cost", () => {
    const result = runStressScenario([application()], assumptions, STRESS_SCENARIOS[0]);
    const approved = result.applications[0];
    expect(approved.decision).toBe("APPROVED");
    expect(result.expectedInterestIncome).toBeCloseTo(12000 * 0.92, 6);
    expect(result.expectedCreditLosses).toBeCloseTo(100000 * 0.08 * 0.4, 6);
    expect(result.expectedRecoveryAmount).toBeCloseTo(100000 * 0.08 * 0.6, 6);
    expect(result.fundingCosts).toBeCloseTo(12000, 6);
    expect(result.operatingCosts).toBe(10000);
    expect(result.expectedNetPortfolioProfit).toBeCloseTo(
      result.expectedInterestIncome -
        result.expectedCreditLosses -
        result.fundingCosts -
        result.operatingCosts,
      6,
    );
  });

  it("reduces expected profit in a drought scenario", () => {
    const normal = runStressScenario([application()], assumptions, STRESS_SCENARIOS[0]);
    const drought = runStressScenario(
      [application()],
      assumptions,
      STRESS_SCENARIOS.find((scenario) => scenario.key === "drought")!,
    );
    expect(drought.expectedNetPortfolioProfit).toBeLessThan(normal.expectedNetPortfolioProfit);
  });

  it("refuses to invent a default probability", () => {
    expect(
      validateAssumptions({ ...assumptions, probabilityOfDefault: null }),
    ).toContain(
      "Enter an assumed probability of default between 0 and 1. The platform does not invent this rate.",
    );
  });

  it("rejects invalid loan amounts", () => {
    expect(validateApplication(application({ loanAmount: 0 }))[0]).toContain("Loan amount");
  });

  it("returns the same result for the same inputs", () => {
    const rows = Array.from({ length: 120 }, (_, index) =>
      application({ id: String(index), farmerRef: `F-${index}` }),
    );
    const first = runStressScenario(rows, assumptions, STRESS_SCENARIOS[0]);
    const second = runStressScenario(rows, assumptions, STRESS_SCENARIOS[0]);
    expect(first.expectedNetPortfolioProfit).toBe(second.expectedNetPortfolioProfit);
    expect(simulationFingerprint(rows, assumptions, "normal")).toBe(
      simulationFingerprint(rows, assumptions, "normal"),
    );
    expect(first.totalApplications).toBe(120);
  });

  it("keeps a custom threshold in the comparison and reports regional exposure", () => {
    const rows = [application(), application({ id: "2", region: "Iringa", crop: "Rice", grossRevenue: 200000 })];
    const comparison = compareThresholds(rows, assumptions, STRESS_SCENARIOS[0], [0.55, 0.7]);
    expect(comparison.map((item) => item.threshold)).toEqual([0.55, 0.7]);
    const result = runStressScenario(rows, assumptions, STRESS_SCENARIOS[0]);
    expect(distributionBy(result, "region").some((item) => item.label === "Mbeya")).toBe(true);
    expect(reviewImportedApplications([application({ loanAmount: -1 })])[0].message).toContain("Loan amount");
  });

  it("does not treat a small overdue sample as a usable default history", () => {
    const summary = observedDefaultSummary([{ status: "OVERDUE" }, { status: "ACTIVE" }]);
    expect(summary.sufficientHistory).toBe(false);
    expect(summary.note).toContain("not enough historical repayment data");
  });
});

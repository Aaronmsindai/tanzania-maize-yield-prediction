import { describe, expect, it } from "vitest";
import { calculateLoanAssessment } from "./loan-calculations";

describe("calculateLoanAssessment", () => {
  it("calculates net income, simple interest and repayment correctly", () => {
    const result = calculateLoanAssessment({
      amount: 1_000_000,
      termMonths: 12,
      annualInterestRate: 15,
      grossRevenue: 2_500_000,
      operatingExpenses: 1_000_000,
    });

    expect(result.netFarmIncome).toBe(1_500_000);
    expect(result.interestAmount).toBe(150_000);
    expect(result.estimatedRepayment).toBe(1_150_000);
    expect(result.monthlyRepayment).toBeCloseTo(95_833.3333, 2);
    expect(result.repaymentCoverage).toBeCloseTo(1.3043478, 6);
    expect(result.affordability).toBe("Indicative affordability");
  });

  it("marks coverage below 1.0 as low affordability", () => {
    const result = calculateLoanAssessment({
      amount: 1_000_000,
      termMonths: 12,
      annualInterestRate: 0,
      grossRevenue: 900_000,
      operatingExpenses: 0,
    });

    expect(result.repaymentCoverage).toBe(0.9);
    expect(result.affordability).toBe("Low affordability");
  });

  it("requires further review when coverage is at least 1.0 but below 1.25", () => {
    const result = calculateLoanAssessment({
      amount: 1_000_000,
      termMonths: 12,
      annualInterestRate: 0,
      grossRevenue: 1_100_000,
      operatingExpenses: 0,
    });

    expect(result.repaymentCoverage).toBe(1.1);
    expect(result.affordability).toBe("Further review suggested");
  });

  it("uses indicative affordability at exactly 1.25 coverage", () => {
    const result = calculateLoanAssessment({
      amount: 1_000_000,
      termMonths: 12,
      annualInterestRate: 0,
      grossRevenue: 1_250_000,
      operatingExpenses: 0,
    });

    expect(result.repaymentCoverage).toBe(1.25);
    expect(result.affordability).toBe("Indicative affordability");
  });

  it("marks zero or negative net farm income as low affordability", () => {
    const result = calculateLoanAssessment({
      amount: 1_000_000,
      termMonths: 12,
      annualInterestRate: 0,
      grossRevenue: 1_000_000,
      operatingExpenses: 1_000_000,
    });

    expect(result.netFarmIncome).toBe(0);
    expect(result.affordability).toBe("Low affordability");
  });

  it("returns zero monthly repayment when the term is zero", () => {
    const result = calculateLoanAssessment({
      amount: 1_000_000,
      termMonths: 0,
      annualInterestRate: 15,
      grossRevenue: 2_000_000,
      operatingExpenses: 500_000,
    });

    expect(result.monthlyRepayment).toBe(0);
    expect(result.estimatedRepayment).toBe(1_000_000);
  });
});

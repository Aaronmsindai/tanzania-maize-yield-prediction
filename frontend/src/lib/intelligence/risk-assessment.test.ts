import { describe, expect, it } from "vitest";
import { buildExplainableRiskAssessment } from "./risk-assessment";

describe("explainable agricultural risk assessment", () => {
  it("always requires a human lending decision", () => {
    const result = buildExplainableRiskAssessment({
      repaymentCoverage: 1.4,
      overdueInstalments: 0,
      farmSizeHa: 2.5,
      seasonRisk: "low",
    });

    expect(result.humanDecisionRequired).toBe(true);
    expect(result.factors.length).toBeGreaterThan(0);
    expect(result.recommendation).toContain("officer review");
  });

  it("lowers the score when arrears and weak coverage are present", () => {
    const result = buildExplainableRiskAssessment({
      repaymentCoverage: 0.8,
      overdueInstalments: 2,
      farmSizeHa: 1,
      seasonRisk: "high",
    });

    expect(result.score).toBeLessThan(50);
    expect(result.recommendation).toBe("Further human review required");
  });
});

export type RiskFactor = {
  key: string;
  label: string;
  impact: "positive" | "negative" | "neutral";
  detail: string;
};

export type ExplainableRiskAssessment = {
  score: number;
  recommendation: string;
  factors: RiskFactor[];
  humanDecisionRequired: true;
};

export function buildExplainableRiskAssessment(input: {
  repaymentCoverage: number;
  overdueInstalments: number;
  farmSizeHa: number;
  seasonRisk: "low" | "medium" | "high";
  minimumCoverage?: number;
}): ExplainableRiskAssessment {
  const factors: RiskFactor[] = [];
  let score = 70;
  const minimumCoverage = input.minimumCoverage && input.minimumCoverage > 0 ? input.minimumCoverage : 1.25;

  if (input.repaymentCoverage >= minimumCoverage) {
    score += 10;
    factors.push({
      key: "coverage",
      label: "Repayment coverage",
      impact: "positive",
      detail: "Indicative farm income covers the proposed repayment.",
    });
  } else {
    score -= 15;
    factors.push({
      key: "coverage",
      label: "Repayment coverage",
      impact: "negative",
      detail: `Coverage is below the preferred ${minimumCoverage.toFixed(2)} threshold.`,
    });
  }

  if (input.overdueInstalments > 0) {
    score -= 20;
    factors.push({
      key: "arrears",
      label: "Overdue instalments",
      impact: "negative",
      detail: `${input.overdueInstalments} overdue instalment(s) require officer review.`,
    });
  }

  if (input.seasonRisk === "high") {
    score -= 10;
    factors.push({
      key: "season",
      label: "Seasonal risk",
      impact: "negative",
      detail: "Seasonal conditions increase production uncertainty.",
    });
  } else {
    factors.push({
      key: "season",
      label: "Seasonal risk",
      impact: "neutral",
      detail: "Seasonal indicators do not currently dominate the assessment.",
    });
  }

  if (input.farmSizeHa > 0) {
    factors.push({
      key: "farm_size",
      label: "Recorded farm size",
      impact: "neutral",
      detail: `${input.farmSizeHa.toFixed(1)} hectares are recorded for this farmer.`,
    });
  }

  const bounded = Math.max(0, Math.min(100, score));

  return {
    score: bounded,
    recommendation:
      bounded >= 70
        ? "Suitable for officer review"
        : "Further human review required",
    factors,
    humanDecisionRequired: true,
  };
}

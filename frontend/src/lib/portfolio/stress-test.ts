export const STRESS_MODEL_VERSION = "stress-test-v1";
export const MAX_IMPORT_ROWS = 5000;
export const MIN_HISTORY_SAMPLE = 30;

export type SimulationDecision = "APPROVED" | "REJECTED" | "REVIEW";

export type SimulationApplication = {
  id: string;
  farmerRef: string;
  region: string | null;
  crop: string | null;
  loanAmount: number;
  interestRate: number;
  termMonths: number;
  grossRevenue: number | null;
  operatingExpenses: number | null;
  probabilityOfDefault: number | null;
};

export type SimulationAssumptions = {
  approvalCoverageThreshold: number;
  probabilityOfDefault: number | null;
  lossGivenDefault: number | null;
  recoveryRate: number | null;
  fundingCostRate: number | null;
  operatingCostPerLoan: number | null;
  operatingCostRate: number | null;
  basis: "ASSUMPTION" | "OBSERVED_HISTORY";
  basisNote: string;
};

export type StressScenario = {
  key: string;
  label: string;
  revenueFactor: number;
  expenseFactor: number;
  defaultFactor: number;
  fundingFactor: number;
  harvestDelayDays: number;
};

export type ApplicationResult = {
  id: string;
  farmerRef: string;
  region: string | null;
  crop: string | null;
  decision: SimulationDecision;
  reason: string;
  coverage: number | null;
  loanAmount: number;
  expectedInterest: number;
  expectedLoss: number;
  expectedRecovery: number;
  fundingCost: number;
  operatingCost: number;
  expectedProfit: number;
};

export type ScenarioResult = {
  scenario: StressScenario;
  threshold: number;
  totalApplications: number;
  approvedFarmers: number;
  rejectedOrReviewedFarmers: number;
  approvalRate: number;
  totalProposedExposure: number;
  expectedInterestIncome: number;
  expectedDefaults: number;
  expectedCreditLosses: number;
  expectedRecoveryAmount: number;
  operatingCosts: number;
  fundingCosts: number;
  expectedNetPortfolioProfit: number;
  portfolioReturn: number;
  illustrative: true;
  applications: ApplicationResult[];
};

export const STANDARD_THRESHOLDS = [0.5, 0.6, 0.65, 0.7, 0.75, 0.8];

export const STRESS_SCENARIOS: StressScenario[] = [
  {
    key: "normal",
    label: "Normal agricultural season",
    revenueFactor: 1,
    expenseFactor: 1,
    defaultFactor: 1,
    fundingFactor: 1,
    harvestDelayDays: 0,
  },
  {
    key: "optimistic",
    label: "Optimistic season",
    revenueFactor: 1.1,
    expenseFactor: 0.95,
    defaultFactor: 0.8,
    fundingFactor: 1,
    harvestDelayDays: 0,
  },
  {
    key: "drought",
    label: "Drought or reduced harvest",
    revenueFactor: 0.7,
    expenseFactor: 1,
    defaultFactor: 1.4,
    fundingFactor: 1,
    harvestDelayDays: 30,
  },
  {
    key: "prices",
    label: "Lower maize and crop prices",
    revenueFactor: 0.8,
    expenseFactor: 1,
    defaultFactor: 1.15,
    fundingFactor: 1,
    harvestDelayDays: 0,
  },
  {
    key: "costs",
    label: "Increased production costs",
    revenueFactor: 1,
    expenseFactor: 1.25,
    defaultFactor: 1.1,
    fundingFactor: 1,
    harvestDelayDays: 0,
  },
  {
    key: "defaults",
    label: "Higher default rates",
    revenueFactor: 1,
    expenseFactor: 1,
    defaultFactor: 1.5,
    fundingFactor: 1,
    harvestDelayDays: 0,
  },
  {
    key: "delay",
    label: "Delayed harvest",
    revenueFactor: 1,
    expenseFactor: 1,
    defaultFactor: 1.1,
    fundingFactor: 1,
    harvestDelayDays: 45,
  },
  {
    key: "funding",
    label: "Increased funding costs",
    revenueFactor: 1,
    expenseFactor: 1,
    defaultFactor: 1,
    fundingFactor: 1.3,
    harvestDelayDays: 0,
  },
  {
    key: "adverse",
    label: "Adverse season",
    revenueFactor: 0.75,
    expenseFactor: 1.2,
    defaultFactor: 1.5,
    fundingFactor: 1.25,
    harvestDelayDays: 30,
  },
];

export function validateAssumptions(assumptions: SimulationAssumptions) {
  const errors: string[] = [];

  if (
    !Number.isFinite(assumptions.approvalCoverageThreshold) ||
    assumptions.approvalCoverageThreshold <= 0
  ) {
    errors.push("Enter an approval coverage threshold greater than zero.");
  }

  if (
    assumptions.probabilityOfDefault === null ||
    assumptions.probabilityOfDefault < 0 ||
    assumptions.probabilityOfDefault > 1
  ) {
    errors.push(
      "Enter an assumed probability of default between 0 and 1. The platform does not invent this rate.",
    );
  }

  if (
    assumptions.lossGivenDefault === null ||
    assumptions.lossGivenDefault < 0 ||
    assumptions.lossGivenDefault > 1
  ) {
    errors.push("Enter a loss-given-default assumption between 0 and 1.");
  }

  if (
    assumptions.recoveryRate === null ||
    assumptions.recoveryRate < 0 ||
    assumptions.recoveryRate > 1
  ) {
    errors.push("Enter a recovery-rate assumption between 0 and 1.");
  }

  if (
    assumptions.lossGivenDefault !== null &&
    assumptions.recoveryRate !== null &&
    Math.abs(assumptions.lossGivenDefault + assumptions.recoveryRate - 1) > 0.001
  ) {
    errors.push("Recovery rate and loss given default must add up to 1.");
  }

  if (assumptions.fundingCostRate === null || assumptions.fundingCostRate < 0) {
    errors.push("Enter a funding-cost rate. Use 0 only if funding cost is intentionally excluded.");
  }

  if (
    assumptions.operatingCostPerLoan === null &&
    assumptions.operatingCostRate === null
  ) {
    errors.push("Enter an operating cost per loan, an operating-cost rate, or both.");
  }

  if (!assumptions.basisNote.trim()) {
    errors.push("Record whether the default assumption comes from history or from a manager assumption.");
  }

  return errors;
}

export function validateApplication(application: SimulationApplication) {
  const errors: string[] = [];

  if (!Number.isFinite(application.loanAmount) || application.loanAmount <= 0) {
    errors.push("Loan amount must be greater than zero.");
  }
  if (!Number.isFinite(application.interestRate) || application.interestRate < 0 || application.interestRate > 100) {
    errors.push("Interest rate must be between 0 and 100.");
  }
  if (!Number.isInteger(application.termMonths) || application.termMonths <= 0) {
    errors.push("Loan duration must be a positive number of months.");
  }
  if (
    application.probabilityOfDefault !== null &&
    (application.probabilityOfDefault < 0 || application.probabilityOfDefault > 1)
  ) {
    errors.push("Row probability of default must be between 0 and 1.");
  }

  return errors;
}

function estimatedRepayment(application: SimulationApplication) {
  const interest =
    application.loanAmount *
    (application.interestRate / 100) *
    (application.termMonths / 12);
  return {
    interest,
    repayment: application.loanAmount + interest,
  };
}

export function runStressScenario(
  applications: SimulationApplication[],
  assumptions: SimulationAssumptions,
  scenario: StressScenario,
): ScenarioResult {
  const assumptionErrors = validateAssumptions(assumptions);
  if (assumptionErrors.length > 0) {
    throw new Error(assumptionErrors[0]);
  }

  if (applications.length === 0) {
    throw new Error("Add at least one application before running a simulation.");
  }

  if (applications.length > MAX_IMPORT_ROWS) {
    throw new Error(`A simulation can include at most ${MAX_IMPORT_ROWS} applications.`);
  }

  const results = applications.map((application) => {
    const rowErrors = validateApplication(application);
    const { interest, repayment } = estimatedRepayment(application);
    const revenue =
      application.grossRevenue === null
        ? null
        : application.grossRevenue * scenario.revenueFactor;
    const expenses =
      application.operatingExpenses === null
        ? null
        : application.operatingExpenses * scenario.expenseFactor;
    const coverage =
      revenue === null || expenses === null || repayment <= 0
        ? null
        : (revenue - expenses) / repayment;

    let decision: SimulationDecision = "REVIEW";
    let reason = "Farm income or expenses are missing, so the application stays in review.";

    if (rowErrors.length > 0) {
      decision = "REVIEW";
      reason = rowErrors[0];
    } else if (coverage !== null && coverage >= assumptions.approvalCoverageThreshold) {
      decision = "APPROVED";
      reason = `Repayment coverage ${coverage.toFixed(2)} meets the ${Math.round(assumptions.approvalCoverageThreshold * 100)}% threshold.`;
    } else if (coverage !== null) {
      decision = "REJECTED";
      reason = `Repayment coverage ${coverage.toFixed(2)} is below the ${Math.round(assumptions.approvalCoverageThreshold * 100)}% threshold.`;
    }

    const approved = decision === "APPROVED";
    const basePd = application.probabilityOfDefault ?? assumptions.probabilityOfDefault ?? 0;
    const probability = Math.min(1, basePd * scenario.defaultFactor);
    const lossGivenDefault = assumptions.lossGivenDefault ?? 0;
    const recoveryRate = assumptions.recoveryRate ?? 0;
    const fundingRate = (assumptions.fundingCostRate ?? 0) * scenario.fundingFactor;
    const termYears = application.termMonths / 12;
    const expectedLoss = approved ? application.loanAmount * probability * lossGivenDefault : 0;
    const expectedRecovery = approved ? application.loanAmount * probability * recoveryRate : 0;
    const expectedInterest = approved ? interest * (1 - probability) : 0;
    const fundingCost = approved ? application.loanAmount * fundingRate * termYears : 0;
    const operatingCost = approved
      ? (assumptions.operatingCostPerLoan ?? 0) +
        application.loanAmount * (assumptions.operatingCostRate ?? 0)
      : 0;

    return {
      id: application.id,
      farmerRef: application.farmerRef,
      region: application.region,
      crop: application.crop,
      decision,
      reason,
      coverage,
      loanAmount: application.loanAmount,
      expectedInterest,
      expectedLoss,
      expectedRecovery,
      fundingCost,
      operatingCost,
      expectedProfit: expectedInterest - expectedLoss - fundingCost - operatingCost,
    };
  });

  const approved = results.filter((row) => row.decision === "APPROVED");
  const exposure = approved.reduce((sum, row) => sum + row.loanAmount, 0);
  const expectedInterestIncome = approved.reduce((sum, row) => sum + row.expectedInterest, 0);
  const expectedCreditLosses = approved.reduce((sum, row) => sum + row.expectedLoss, 0);
  const expectedRecoveryAmount = approved.reduce((sum, row) => sum + row.expectedRecovery, 0);
  const operatingCosts = approved.reduce((sum, row) => sum + row.operatingCost, 0);
  const fundingCosts = approved.reduce((sum, row) => sum + row.fundingCost, 0);
  const expectedNetPortfolioProfit =
    expectedInterestIncome - expectedCreditLosses - operatingCosts - fundingCosts;
  const expectedDefaults = approved.reduce((sum, row) => {
    const application = applications.find((item) => item.id === row.id);
    const basePd = application?.probabilityOfDefault ?? assumptions.probabilityOfDefault ?? 0;
    return sum + Math.min(1, basePd * scenario.defaultFactor);
  }, 0);

  return {
    scenario,
    threshold: assumptions.approvalCoverageThreshold,
    totalApplications: applications.length,
    approvedFarmers: approved.length,
    rejectedOrReviewedFarmers: results.length - approved.length,
    approvalRate: applications.length === 0 ? 0 : approved.length / applications.length,
    totalProposedExposure: exposure,
    expectedInterestIncome,
    expectedDefaults,
    expectedCreditLosses,
    expectedRecoveryAmount,
    operatingCosts,
    fundingCosts,
    expectedNetPortfolioProfit,
    portfolioReturn: exposure > 0 ? expectedNetPortfolioProfit / exposure : 0,
    illustrative: true,
    applications: results,
  };
}

export function distributionBy(
  result: ScenarioResult,
  key: "region" | "crop",
) {
  const totals = new Map<string, { exposure: number; expectedLoss: number; applications: number }>();
  for (const row of result.applications) {
    const label = row[key] || "Not recorded";
    const current = totals.get(label) ?? { exposure: 0, expectedLoss: 0, applications: 0 };
    current.applications += 1;
    if (row.decision === "APPROVED") {
      current.exposure += row.loanAmount;
      current.expectedLoss += row.expectedLoss;
    }
    totals.set(label, current);
  }

  return [...totals.entries()]
    .map(([label, value]) => ({ label, ...value }))
    .sort((left, right) => right.exposure - left.exposure);
}

export function reviewImportedApplications(applications: SimulationApplication[]) {
  return applications.flatMap((application) =>
    validateApplication(application).map((message) => ({
      id: application.id,
      farmerRef: application.farmerRef,
      message,
    })),
  );
}

export function compareThresholds(
  applications: SimulationApplication[],
  assumptions: SimulationAssumptions,
  scenario: StressScenario,
  thresholds = STANDARD_THRESHOLDS,
) {
  return thresholds.map((threshold) =>
    runStressScenario(
      applications,
      { ...assumptions, approvalCoverageThreshold: threshold },
      scenario,
    ),
  );
}

export function observedDefaultSummary(
  loans: Array<{ status: string | null }>,
) {
  const closedOrOpen = loans.filter((loan) =>
    ["ACTIVE", "OVERDUE", "COMPLETED", "CLOSED"].includes((loan.status ?? "").toUpperCase()),
  );
  const overdue = closedOrOpen.filter(
    (loan) => (loan.status ?? "").toUpperCase() === "OVERDUE",
  ).length;

  return {
    sampleSize: closedOrOpen.length,
    overdueLoans: overdue,
    observedOverdueRate: closedOrOpen.length === 0 ? null : overdue / closedOrOpen.length,
    sufficientHistory: closedOrOpen.length >= MIN_HISTORY_SAMPLE,
    note:
      closedOrOpen.length >= MIN_HISTORY_SAMPLE
        ? "Observed overdue share is historical repayment status. It is not a predicted probability of default."
        : "There is not enough historical repayment data to estimate a default rate. Any simulation must use a manager assumption and be labelled illustrative.",
  };
}

export function simulationFingerprint(
  applications: SimulationApplication[],
  assumptions: SimulationAssumptions,
  scenarioKey: string,
) {
  return JSON.stringify({
    model: STRESS_MODEL_VERSION,
    scenarioKey,
    assumptions,
    applications: applications.map((application) => ({
      id: application.id,
      loanAmount: application.loanAmount,
      interestRate: application.interestRate,
      termMonths: application.termMonths,
      grossRevenue: application.grossRevenue,
      operatingExpenses: application.operatingExpenses,
      probabilityOfDefault: application.probabilityOfDefault,
    })),
  });
}

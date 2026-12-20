export type Affordability =
  | "Low affordability"
  | "Further review suggested"
  | "Indicative affordability";

export type LoanAssessmentInput = {
  amount: number;
  termMonths: number;
  annualInterestRate: number;
  grossRevenue: number;
  operatingExpenses: number;
};

export type LoanAssessment = {
  netFarmIncome: number;
  interestAmount: number;
  estimatedRepayment: number;
  monthlyRepayment: number;
  repaymentCoverage: number;
  affordability: Affordability;
};

export function calculateLoanAssessment(
  input: LoanAssessmentInput
): LoanAssessment {
  const {
    amount,
    termMonths,
    annualInterestRate,
    grossRevenue,
    operatingExpenses,
  } = input;

  const netFarmIncome = grossRevenue - operatingExpenses;

  // Preserve the existing simple-interest calculation.
  const interestAmount =
    amount * (annualInterestRate / 100) * (termMonths / 12);

  const estimatedRepayment = amount + interestAmount;

  const monthlyRepayment =
    termMonths > 0 ? estimatedRepayment / termMonths : 0;

  const repaymentCoverage =
    estimatedRepayment > 0
      ? netFarmIncome / estimatedRepayment
      : 0;

  const affordability: Affordability =
    netFarmIncome <= 0 || repaymentCoverage < 1
      ? "Low affordability"
      : repaymentCoverage < 1.25
        ? "Further review suggested"
        : "Indicative affordability";

  return {
    netFarmIncome,
    interestAmount,
    estimatedRepayment,
    monthlyRepayment,
    repaymentCoverage,
    affordability,
  };
}

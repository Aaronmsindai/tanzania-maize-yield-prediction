export type CashInflow = {
  crop: string;
  harvestDate: string | null;
  saleDate: string | null;
  expectedRevenue: number | null;
  productionExpenses: number | null;
  dateLabel: "ESTIMATED" | "RECORDED";
};

export type RepaymentInstalment = {
  dueDate: string;
  amountDue: number;
};

export type AlignmentStatus = "HIGH_TIMING_RISK" | "ALIGNED" | "MISSING_SEASONAL_INFORMATION";

export type InstalmentAlignment = {
  dueDate: string;
  amountDue: number;
  cashAvailable: number;
  coverage: number | null;
  daysFromCashInflow: number | null;
  status: AlignmentStatus;
  message: string;
};

function parseDate(value: string) {
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function daysBetween(from: string, to: string) {
  const start = parseDate(from);
  const end = parseDate(to);
  if (!start || !end) {
    return null;
  }
  return Math.round((end.getTime() - start.getTime()) / 86_400_000);
}

export function cashInflowDate(inflow: CashInflow) {
  return inflow.saleDate ?? inflow.harvestDate;
}

export function assessSeasonalAlignment(input: {
  asOfDate: string;
  instalments: RepaymentInstalment[];
  inflows: CashInflow[];
  otherIncome?: number;
  existingObligations?: number;
}) {
  const datedInflows = input.inflows
    .map((inflow) => ({ inflow, date: cashInflowDate(inflow) }))
    .filter((item): item is { inflow: CashInflow; date: string } => Boolean(item.date));

  if (input.instalments.length === 0 || datedInflows.length === 0) {
    return {
      status: "MISSING_SEASONAL_INFORMATION" as const,
      message:
        "Expected harvest or produce-sale dates are missing, so repayment timing cannot be assessed.",
      daysUntilHarvest: null,
      daysUntilSale: null,
      instalments: [] as InstalmentAlignment[],
      seasonalAffordability: null,
    };
  }

  const earliestHarvest = datedInflows
    .map((item) => item.inflow.harvestDate)
    .filter((value): value is string => Boolean(value))
    .sort()[0] ?? null;
  const earliestSale = datedInflows
    .map((item) => item.inflow.saleDate)
    .filter((value): value is string => Boolean(value))
    .sort()[0] ?? null;

  const instalments = input.instalments.map((instalment) => {
    const cashIn =
      datedInflows
        .filter((item) => item.date <= instalment.dueDate)
        .reduce((sum, item) => sum + (item.inflow.expectedRevenue ?? 0), 0) +
      (input.otherIncome ?? 0);
    const cashOut =
      datedInflows
        .filter((item) => item.date <= instalment.dueDate)
        .reduce((sum, item) => sum + (item.inflow.productionExpenses ?? 0), 0) +
      (input.existingObligations ?? 0);
    const cashAvailable = cashIn - cashOut;
    const nextInflow = datedInflows
      .map((item) => item.date)
      .filter((date) => date >= instalment.dueDate)
      .sort()[0];
    const previousInflow = datedInflows
      .map((item) => item.date)
      .filter((date) => date <= instalment.dueDate)
      .sort()
      .at(-1);
    const reference = previousInflow ?? nextInflow ?? null;
    const daysFromCashInflow = reference ? daysBetween(reference, instalment.dueDate) : null;
    const beforeInflow = !previousInflow;
    const coverage = instalment.amountDue > 0 ? cashAvailable / instalment.amountDue : null;

    return {
      dueDate: instalment.dueDate,
      amountDue: instalment.amountDue,
      cashAvailable,
      coverage,
      daysFromCashInflow,
      status: beforeInflow ? ("HIGH_TIMING_RISK" as const) : ("ALIGNED" as const),
      message: beforeInflow
        ? "The proposed repayment is due before the expected agricultural cash inflow."
        : "The proposed repayment falls on or after an expected agricultural cash inflow.",
    };
  });

  const highRisk = instalments.some((item) => item.status === "HIGH_TIMING_RISK");
  const totalDue = input.instalments.reduce((sum, item) => sum + item.amountDue, 0);
  const totalCash =
    datedInflows.reduce((sum, item) => sum + (item.inflow.expectedRevenue ?? 0), 0) +
    (input.otherIncome ?? 0) -
    datedInflows.reduce((sum, item) => sum + (item.inflow.productionExpenses ?? 0), 0) -
    (input.existingObligations ?? 0);

  return {
    status: highRisk ? ("HIGH_TIMING_RISK" as const) : ("ALIGNED" as const),
    message: highRisk
      ? "The proposed repayment is due before the expected agricultural cash inflow."
      : "Proposed repayments fall on or after expected agricultural cash inflows.",
    daysUntilHarvest: earliestHarvest ? daysBetween(input.asOfDate, earliestHarvest) : null,
    daysUntilSale: earliestSale ? daysBetween(input.asOfDate, earliestSale) : null,
    instalments,
    seasonalAffordability: totalDue > 0 ? totalCash / totalDue : null,
  };
}

export type RepaymentStructure =
  | "MONTHLY"
  | "SEASONAL_LUMP_SUM"
  | "GRACE_UNTIL_HARVEST"
  | "AFTER_SALE"
  | "MULTI_HARVEST"
  | "CUSTOM";

export function proposeRepaymentSchedule(input: {
  structure: RepaymentStructure;
  startDate: string;
  termMonths: number;
  totalRepayment: number;
  harvestDates: string[];
  saleDates: string[];
  customDates?: string[];
}) {
  if (input.totalRepayment <= 0 || input.termMonths <= 0) {
    throw new Error("A proposed schedule needs a positive repayment and term.");
  }

  const dates: string[] = [];

  if (input.structure === "MONTHLY") {
    for (let month = 1; month <= input.termMonths; month += 1) {
      const date = new Date(`${input.startDate}T00:00:00Z`);
      date.setUTCMonth(date.getUTCMonth() + month);
      dates.push(date.toISOString().slice(0, 10));
    }
  } else if (input.structure === "SEASONAL_LUMP_SUM") {
    const sale = [...input.saleDates].sort()[0];
    if (!sale) {
      throw new Error("A seasonal lump-sum proposal needs an expected produce-sale date.");
    }
    dates.push(sale);
  } else if (input.structure === "GRACE_UNTIL_HARVEST") {
    const harvest = [...input.harvestDates].sort()[0];
    if (!harvest) {
      throw new Error("A harvest grace period needs an expected harvest date.");
    }
    dates.push(harvest);
  } else if (input.structure === "AFTER_SALE") {
    const sales = [...input.saleDates].sort();
    if (sales.length === 0) {
      throw new Error("Instalments after produce sales need expected sale dates.");
    }
    dates.push(...sales);
  } else if (input.structure === "MULTI_HARVEST") {
    const harvests = [...input.harvestDates].sort();
    if (harvests.length < 2) {
      throw new Error("Multiple-harvest repayment needs at least two harvest dates.");
    }
    dates.push(...harvests);
  } else {
    if (!input.customDates?.length) {
      throw new Error("A custom schedule needs lender-approved dates.");
    }
    dates.push(...input.customDates);
  }

  const amount = input.totalRepayment / dates.length;
  return dates.map((dueDate, index) => ({
    installmentNo: index + 1,
    dueDate,
    amountDue: index === dates.length - 1 ? input.totalRepayment - amount * (dates.length - 1) : amount,
    proposed: true,
  }));
}

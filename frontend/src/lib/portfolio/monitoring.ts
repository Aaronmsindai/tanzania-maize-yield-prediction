export type MonitoringLoan = {
  id: number;
  status: string | null;
  principal: number;
  totalRepayment: number;
  region: string | null;
  crop: string | null;
  season: string | null;
  district?: string | null;
  officer?: string | null;
  approvedOn?: string | null;
};

export type MonitoringInstalment = {
  loanId: number;
  dueDate: string;
  amountDue: number;
  amountPaid: number;
};

export type MonitoringPayment = {
  loanId: number;
  amount: number;
};

function daysOverdue(dueDate: string, asOfDate: string) {
  const due = new Date(`${dueDate}T00:00:00Z`).getTime();
  const asOf = new Date(`${asOfDate}T00:00:00Z`).getTime();
  return Math.floor((asOf - due) / 86_400_000);
}

export function outstandingForLoan(
  loan: MonitoringLoan,
  instalments: MonitoringInstalment[],
  payments: MonitoringPayment[],
) {
  const schedule = instalments.filter((item) => item.loanId === loan.id);
  if (schedule.length > 0) {
    return schedule.reduce(
      (sum, item) => sum + Math.max(item.amountDue - item.amountPaid, 0),
      0,
    );
  }

  const paid = payments
    .filter((payment) => payment.loanId === loan.id)
    .reduce((sum, payment) => sum + payment.amount, 0);
  return Math.max(loan.totalRepayment - paid, 0);
}

export function loanDaysPastDue(
  loanId: number,
  instalments: MonitoringInstalment[],
  asOfDate: string,
) {
  const overdueDays = instalments
    .filter(
      (item) =>
        item.loanId === loanId &&
        item.amountPaid < item.amountDue &&
        item.dueDate < asOfDate,
    )
    .map((item) => daysOverdue(item.dueDate, asOfDate));

  return overdueDays.length === 0 ? 0 : Math.max(...overdueDays);
}

export function calculatePortfolioMonitoring(input: {
  asOfDate: string;
  loans: MonitoringLoan[];
  instalments: MonitoringInstalment[];
  payments: MonitoringPayment[];
}) {
  const activeLoans = input.loans.filter((loan) =>
    ["ACTIVE", "OVERDUE"].includes((loan.status ?? "").toUpperCase()),
  );
  const rows = activeLoans.map((loan) => {
    const outstanding = outstandingForLoan(loan, input.instalments, input.payments);
    const daysPastDue = loanDaysPastDue(loan.id, input.instalments, input.asOfDate);
    return { loan, outstanding, daysPastDue };
  });

  const totalOutstanding = rows.reduce((sum, row) => sum + row.outstanding, 0);
  const disbursed = activeLoans.reduce((sum, loan) => sum + loan.principal, 0);
  const repaymentsReceived = input.payments
    .filter((payment) => activeLoans.some((loan) => loan.id === payment.loanId))
    .reduce((sum, payment) => sum + payment.amount, 0);
  const overdueRows = rows.filter((row) => row.daysPastDue > 0 || (row.loan.status ?? "").toUpperCase() === "OVERDUE");
  const overdueAmount = overdueRows.reduce((sum, row) => sum + row.outstanding, 0);

  const par = (days: number) => {
    if (totalOutstanding <= 0) {
      return 0;
    }
    const balance = rows
      .filter((row) => row.daysPastDue >= days)
      .reduce((sum, row) => sum + row.outstanding, 0);
    return balance / totalOutstanding;
  };

  const dueToDate = input.instalments
    .filter(
      (item) =>
        activeLoans.some((loan) => loan.id === item.loanId) && item.dueDate <= input.asOfDate,
    )
    .reduce((sum, item) => sum + item.amountDue, 0);

  const group = (key: "region" | "crop" | "season") => {
    const totals = new Map<string, number>();
    for (const row of rows) {
      const label = row.loan[key] || "Not recorded";
      totals.set(label, (totals.get(label) ?? 0) + row.outstanding);
    }
    return [...totals.entries()]
      .map(([label, amount]) => ({
        label,
        amount,
        share: totalOutstanding > 0 ? amount / totalOutstanding : 0,
      }))
      .sort((left, right) => right.amount - left.amount);
  };

  const upcoming = input.instalments.filter((item) => {
    const days = daysOverdue(input.asOfDate, item.dueDate);
    return (
      activeLoans.some((loan) => loan.id === item.loanId) &&
      item.amountPaid < item.amountDue &&
      days >= 0 &&
      days <= 30
    );
  });

  return {
    asOfDate: input.asOfDate,
    formulas: {
      outstanding: "Unpaid schedule balance, or total repayment minus recorded payments when no schedule exists.",
      par: "Outstanding balance of loans with an unpaid instalment at least N days past due, divided by total outstanding.",
      overdueRate: "Loans with any unpaid past-due instalment, divided by active and overdue loans. This is not an automatic default classification.",
      defaultRate: "Active loans with an unpaid instalment at least 90 days past due, divided by active and overdue loans. Agricultural predictions are not used to classify a farmer as a defaulter.",
      repaymentCoverage: "Repayments received divided by instalments due on or before the reporting date.",
      concentration: "Outstanding balance in a region, crop, or season divided by total outstanding.",
    },
    totalActiveLoans: activeLoans.length,
    totalDisbursedAmount: disbursed,
    outstandingBalance: totalOutstanding,
    repaymentsReceived,
    overdueAmount,
    overdueLoans: overdueRows.length,
    repaymentPerformance: dueToDate > 0 ? repaymentsReceived / dueToDate : null,
    par30: par(30),
    par60: par(60),
    par90: par(90),
    defaultRate: activeLoans.length === 0 ? 0 : rows.filter((row) => row.daysPastDue >= 90).length / activeLoans.length,
    severeDelinquencyRate: activeLoans.length === 0 ? 0 : rows.filter((row) => row.daysPastDue >= 90).length / activeLoans.length,
    recoveryObservation:
      overdueAmount > 0 ? Math.min(1, repaymentsReceived / (repaymentsReceived + overdueAmount)) : null,
    regionalExposure: group("region"),
    cropExposure: group("crop"),
    seasonalExposure: group("season"),
    upcomingRepayments: upcoming.length,
    warnings: [
      upcoming.length > 0 ? `${upcoming.length} repayment(s) fall due within 30 days.` : null,
      overdueRows.length > 0 ? `${overdueRows.length} loan(s) have missed or delayed repayments.` : null,
      par(30) >= 0.1 ? "PAR30 is at least 10% of outstanding balance." : null,
      (group("region")[0]?.share ?? 0) >= 0.5 ? "One region holds at least half of outstanding exposure." : null,
      (group("crop")[0]?.share ?? 0) >= 0.5 ? "One crop holds at least half of outstanding exposure." : null,
    ].filter((item): item is string => Boolean(item)),
  };
}

export function filterMonitoringLoans(
  loans: MonitoringLoan[],
  filters: {
    region?: string;
    district?: string;
    crop?: string;
    season?: string;
    status?: string;
    officer?: string;
    approvedFrom?: string;
    approvedTo?: string;
  },
) {
  return loans.filter((loan) => {
    if (filters.region && loan.region !== filters.region) return false;
    if (filters.district && loan.district !== filters.district) return false;
    if (filters.crop && loan.crop !== filters.crop) return false;
    if (filters.season && loan.season !== filters.season) return false;
    if (filters.status && (loan.status ?? "").toUpperCase() !== filters.status.toUpperCase()) return false;
    if (filters.officer && loan.officer !== filters.officer) return false;
    if (filters.approvedFrom && (loan.approvedOn ?? "") < filters.approvedFrom) return false;
    if (filters.approvedTo && (loan.approvedOn ?? "") > filters.approvedTo) return false;
    return true;
  });
}

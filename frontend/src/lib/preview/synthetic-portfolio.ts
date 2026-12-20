import type { SimulationApplication } from "@/lib/portfolio/stress-test";
import type { MonitoringInstalment, MonitoringLoan, MonitoringPayment } from "@/lib/portfolio/monitoring";
import type { SeasonalCase } from "@/components/seasonal/seasonal-workspace";

export const SYNTHETIC_PORTFOLIO_LABEL =
  "Synthetic test portfolio for interface checks. These rows are not organisation records and are not a live data source.";

export const syntheticApplications: SimulationApplication[] = [
  {
    id: "SYN-1",
    farmerRef: "SYN-FARMER-1",
    region: "Mbeya",
    crop: "Maize",
    loanAmount: 150000,
    interestRate: 12,
    termMonths: 8,
    grossRevenue: 420000,
    operatingExpenses: 140000,
    probabilityOfDefault: null,
  },
  {
    id: "SYN-2",
    farmerRef: "SYN-FARMER-2",
    region: "Iringa",
    crop: "Rice",
    loanAmount: 220000,
    interestRate: 14,
    termMonths: 10,
    grossRevenue: 360000,
    operatingExpenses: 150000,
    probabilityOfDefault: null,
  },
  {
    id: "SYN-3",
    farmerRef: "SYN-FARMER-3",
    region: "Dodoma",
    crop: "Sunflower",
    loanAmount: 90000,
    interestRate: 12,
    termMonths: 6,
    grossRevenue: 180000,
    operatingExpenses: 70000,
    probabilityOfDefault: null,
  },
];

export const syntheticLoans: MonitoringLoan[] = [
  {
    id: 1,
    status: "OVERDUE",
    principal: 150000,
    totalRepayment: 162000,
    region: "Mbeya",
    district: null,
    crop: "Maize",
    season: "2026",
  },
  {
    id: 2,
    status: "ACTIVE",
    principal: 220000,
    totalRepayment: 245666,
    region: "Iringa",
    district: null,
    crop: "Rice",
    season: "2026",
  },
];

export const syntheticInstalments: MonitoringInstalment[] = [
  { loanId: 1, dueDate: "2026-10-01", amountDue: 81000, amountPaid: 0 },
  { loanId: 1, dueDate: "2026-11-01", amountDue: 81000, amountPaid: 20000 },
  { loanId: 2, dueDate: "2026-12-28", amountDue: 24566, amountPaid: 0 },
];

export const syntheticPayments: MonitoringPayment[] = [
  { loanId: 1, amount: 20000 },
];

export const syntheticSeasonalCases: SeasonalCase[] = [
  {
    id: "SYN-APP-1",
    label: "Synthetic maize application, Mbeya",
    region: "Mbeya",
    district: "Mbarali",
    ward: "",
    repaymentDate: "2027-03-01",
    amountDue: 80000,
    inflows: [
      {
        crop: "Maize",
        harvestDate: "2027-06-15",
        saleDate: "2027-07-10",
        expectedRevenue: 400000,
        productionExpenses: 120000,
        dateLabel: "ESTIMATED",
      },
      {
        crop: "Beans",
        harvestDate: "2027-09-20",
        saleDate: "2027-09-20",
        expectedRevenue: 90000,
        productionExpenses: 25000,
        dateLabel: "ESTIMATED",
      },
    ],
  },
];

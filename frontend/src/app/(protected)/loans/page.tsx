"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Search,
  Wallet,
  TrendingUp,
  Clock3,
  AlertTriangle,
  Eye,
  X,
  CalendarDays,
  MapPin,
  Sprout,
  Download,
  ChevronDown,
  CreditCard,
  FileText,
} from "lucide-react";
import LogoutButton from "@/components/auth/logout-button";
import { createClient } from "@/lib/supabase/client";

type LoanStatus =
  | "Active"
  | "Overdue"
  | "Pending disbursement"
  | "Completed"
  | "Other";

type Loan = {
  id: string;
  farmer: string;
  farmerId: string;
  region: string;
  crop: string;
  principal: number;
  outstanding: number;
  paid: number;
  totalRepayment: number;
  interest: number;
  term: number;
  startDate: string;
  dueDate: string;
  status: LoanStatus;
  installmentsPaid: number;
  installmentsCompleted: number;
  installmentsTotal: number;
  repaymentProgress: number;
  schedules: ScheduleRow[];
  payments: PaymentRow[];
};

type LoanRow = {
  id: number;
  application_id: number | null;
  farmer_id: number | null;
  principal: number;
  interest_rate: number | null;
  total_repayment: number;
  repayment_plan: string | null;
  start_date: string | null;
  status: string;
};

type FarmerRow = {
  id: number;
  farmer_code: string;
  full_name: string;
  region: string | null;
  primary_crop: string | null;
};

type PaymentRow = {
  id: number;
  loan_id: number;
  schedule_id: number | null;
  amount: number;
  payment_date: string;
  payment_method: string | null;
  reference: string | null;
  notes: string | null;
  recorded_by: string | null;
};

type ScheduleRow = {
  id: number;
  loan_id: number;
  installment_no: number;
  due_date: string;
  amount_due: number;
  amount_paid: number | null;
  status: string | null;
};

function money(value: number) {
  return new Intl.NumberFormat("en-TZ", {
    style: "currency",
    currency: "TZS",
    maximumFractionDigits: 0,
  }).format(value);
}

function formatDate(value: string | null | undefined) {
  if (!value) return "Not recorded";

  const date = new Date(`${value.slice(0, 10)}T00:00:00`);

  if (Number.isNaN(date.getTime())) return "Not recorded";

  return date.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function localDateString() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

function mapLoanStatus(
  rawStatus: string,
  schedules: ScheduleRow[],
  today: string,
): LoanStatus {
  const status = rawStatus.trim().toUpperCase();

  if (status === "COMPLETED" || status === "CLOSED") {
    return "Completed";
  }

  if (
    status === "PENDING_DISBURSEMENT" ||
    status === "PENDING DISBURSEMENT"
  ) {
    return "Pending disbursement";
  }

  if (status === "OVERDUE") {
    return "Overdue";
  }

  const hasOverdueInstallment = schedules.some((schedule) => {
    const amountDue = Number(schedule.amount_due) || 0;
    const amountPaid = Number(schedule.amount_paid) || 0;

    return (
      schedule.due_date < today &&
      amountDue > amountPaid
    );
  });

  if (hasOverdueInstallment) return "Overdue";
  if (status === "ACTIVE") return "Active";

  return "Other";
}

function statusStyle(status: LoanStatus) {
  switch (status) {
    case "Active":
      return "bg-emerald-50 text-emerald-700";
    case "Overdue":
      return "bg-red-50 text-red-700";
    case "Completed":
      return "bg-blue-50 text-blue-700";
    case "Pending disbursement":
      return "bg-amber-50 text-amber-700";
    default:
      return "bg-gray-100 text-gray-700";
  }
}

export default function LoanPortfolioPage() {
  const [loans, setLoans] = useState<Loan[]>([]);
  const [organisationName, setOrganisationName] = useState(
    "Your organisation",
  );
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("All statuses");
  const [selected, setSelected] = useState<Loan | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;

    async function loadPortfolio() {
      setLoading(true);
      setError("");

      try {
        const supabase = createClient();

        const {
          data: { user },
          error: authError,
        } = await supabase.auth.getUser();

        if (authError) throw authError;
        if (!user) throw new Error("Your session has expired. Please sign in again.");

        const { data: membership, error: membershipError } =
          await supabase
            .from("organisation_members")
            .select("organisation_id")
            .eq("user_id", user.id)
            .eq("status", "ACTIVE")
            .maybeSingle();

        if (membershipError) throw membershipError;

        if (!membership?.organisation_id) {
          throw new Error(
            "No active organisation membership was found for your account.",
          );
        }

        const organisationId = membership.organisation_id;

        const [
          loansResult,
          farmersResult,
          paymentsResult,
          schedulesResult,
          organisationResult,
        ] = await Promise.all([
          supabase
            .from("loans")
            .select(
              "id, application_id, farmer_id, principal, interest_rate, total_repayment, repayment_plan, start_date, status",
            )
            .eq("organisation_id", organisationId)
            .order("id", { ascending: false }),

          supabase
            .from("farmers")
            .select("id, farmer_code, full_name, region, primary_crop")
            .eq("organisation_id", organisationId),

          supabase
            .from("loan_payments")
            .select(
              "id, loan_id, schedule_id, amount, payment_date, payment_method, reference, notes, recorded_by",
            )
            .eq("organisation_id", organisationId)
            .order("payment_date", { ascending: false }),

          supabase
            .from("repayment_schedule")
            .select(
              "id, loan_id, installment_no, due_date, amount_due, amount_paid, status",
            )
            .eq("organisation_id", organisationId)
            .order("installment_no", { ascending: true }),

          supabase
            .from("organisations")
            .select("name")
            .eq("id", organisationId)
            .maybeSingle(),
        ]);

        if (loansResult.error) throw loansResult.error;
        if (farmersResult.error) throw farmersResult.error;
        if (paymentsResult.error) throw paymentsResult.error;
        if (schedulesResult.error) throw schedulesResult.error;

        if (cancelled) return;

        if (organisationResult.data?.name) {
          setOrganisationName(organisationResult.data.name);
        }

        const loanRows = (loansResult.data ?? []) as LoanRow[];
        const farmerRows = (farmersResult.data ?? []) as FarmerRow[];
        const paymentRows = (paymentsResult.data ?? []) as PaymentRow[];
        const scheduleRows = (schedulesResult.data ?? []) as ScheduleRow[];

        const farmersById = new Map<number, FarmerRow>();
        farmerRows.forEach((farmer) => {
          farmersById.set(Number(farmer.id), farmer);
        });

        const paymentsByLoan = new Map<number, number>();
        paymentRows.forEach((payment) => {
          const loanId = Number(payment.loan_id);
          const amount = Number(payment.amount) || 0;

          paymentsByLoan.set(
            loanId,
            (paymentsByLoan.get(loanId) ?? 0) + amount,
          );
        });

        const schedulesByLoan = new Map<number, ScheduleRow[]>();
        scheduleRows.forEach((schedule) => {
          const loanId = Number(schedule.loan_id);
          const existing = schedulesByLoan.get(loanId) ?? [];

          existing.push(schedule);
          schedulesByLoan.set(loanId, existing);
        });

        const today = localDateString();

        const mappedLoans: Loan[] = loanRows.map((row) => {
          const loanId = Number(row.id);
          const farmer = row.farmer_id
            ? farmersById.get(Number(row.farmer_id))
            : undefined;

          const loanSchedules = schedulesByLoan.get(loanId) ?? [];
          const loanPayments = paymentRows
            .filter((payment) => Number(payment.loan_id) === loanId)
            .sort((a, b) => b.payment_date.localeCompare(a.payment_date));
          const paid = paymentsByLoan.get(loanId) ?? 0;
          const totalRepayment = Number(row.total_repayment) || 0;
          const principal = Number(row.principal) || 0;

          const status = mapLoanStatus(
            row.status ?? "",
            loanSchedules,
            today,
          );

          const isPending = status === "Pending disbursement";
          const outstanding = isPending
            ? 0
            : Math.max(totalRepayment - paid, 0);

          const installmentsPaid = loanSchedules.filter(
            (schedule) => (Number(schedule.amount_paid) || 0) > 0,
          ).length;

          const installmentsCompleted = loanSchedules.filter(
            (schedule) => {
              const due = Number(schedule.amount_due) || 0;
              const amountPaid = Number(schedule.amount_paid) || 0;

              return due > 0 && amountPaid >= due;
            },
          ).length;

          const latestDueDate = loanSchedules
            .map((schedule) => schedule.due_date)
            .filter(Boolean)
            .sort()
            .at(-1);

          const repaymentProgress =
            totalRepayment > 0
              ? Math.min((paid / totalRepayment) * 100, 100)
              : 0;

          return {
            id: `LN-${String(loanId).padStart(6, "0")}`,
            farmer: farmer?.full_name ?? "Unlinked farmer",
            farmerId:
              farmer?.farmer_code ??
              (row.farmer_id ? `Farmer #${row.farmer_id}` : "Not linked"),
            region: farmer?.region ?? "Not recorded",
            crop: farmer?.primary_crop ?? "Not recorded",
            principal,
            outstanding,
            paid,
            totalRepayment,
            interest: Number(row.interest_rate) || 0,
            term: loanSchedules.length,
            startDate: row.start_date ?? "",
            dueDate: latestDueDate ?? "",
            status,
            installmentsPaid,
            installmentsCompleted,
            installmentsTotal: loanSchedules.length,
            repaymentProgress,
            schedules: loanSchedules,
            payments: loanPayments,
          };
        });

        setLoans(mappedLoans);
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "Unable to load the loan portfolio.",
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    loadPortfolio();

    return () => {
      cancelled = true;
    };
  }, []);

  const activeLoans = loans.filter((loan) => loan.status === "Active");
  const overdueLoans = loans.filter((loan) => loan.status === "Overdue");
  const pendingLoans = loans.filter(
    (loan) => loan.status === "Pending disbursement",
  );
  const completedLoans = loans.filter(
    (loan) => loan.status === "Completed",
  );
  const otherLoans = loans.filter((loan) => loan.status === "Other");

  const totalOutstanding = loans.reduce(
    (sum, loan) => sum + loan.outstanding,
    0,
  );

  const totalDisbursed = loans
    .filter((loan) => loan.status !== "Pending disbursement")
    .reduce((sum, loan) => sum + loan.principal, 0);

  const totalCollected = loans.reduce((sum, loan) => sum + loan.paid, 0);

  const filteredLoans = useMemo(() => {
    const query = search.toLowerCase();

    return loans.filter((loan) => {
      const matchesSearch =
        loan.id.toLowerCase().includes(query) ||
        loan.farmer.toLowerCase().includes(query) ||
        loan.farmerId.toLowerCase().includes(query);

      const matchesStatus =
        filter === "All statuses" ||
        (filter === "Other"
          ? loan.status === "Other"
          : loan.status === filter);

      return matchesSearch && matchesStatus;
    });
  }, [loans, search, filter]);

  function exportCsv() {
    const headings = [
      "Loan ID",
      "Farmer",
      "Farmer ID",
      "Region",
      "Crop",
      "Principal TZS",
      "Total Repayment TZS",
      "Outstanding TZS",
      "Collected TZS",
      "Interest Rate",
      "Status",
      "Start Date",
      "Maturity Date",
    ];

    const rows = loans.map((loan) => [
      loan.id,
      loan.farmer,
      loan.farmerId,
      loan.region,
      loan.crop,
      loan.principal,
      loan.totalRepayment,
      loan.outstanding,
      loan.paid,
      loan.interest,
      loan.status,
      loan.startDate,
      loan.dueDate,
    ]);

    const csv = [headings, ...rows]
      .map((row) =>
        row
          .map((value) => `"${String(value).replace(/"/g, '""')}"`)
          .join(","),
      )
      .join("\n");

    const url = URL.createObjectURL(
      new Blob([csv], { type: "text/csv;charset=utf-8;" }),
    );

    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "agricredit-loan-portfolio.csv";
    anchor.click();
    URL.revokeObjectURL(url);
  }

  return (
    <main className="min-h-screen bg-[#f6f8f7] text-[#193b2e]">
      <header className="sticky top-0 z-20 flex h-[82px] items-center justify-between border-b border-[#e5ece8] bg-white px-5 md:px-9">
        <div className="flex items-center gap-4">
          <Link
            href="/"
            aria-label="Back to dashboard"
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#e6ece8] text-[#61756a] hover:bg-[#f1f7f3]"
          >
            <ArrowLeft size={19} />
          </Link>
          <div>
            <p className="text-xs text-[#94a49b]">Workspace / Loans</p>
            <h1 className="mt-1 text-lg font-semibold">Loan portfolio</h1>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="hidden items-center gap-3 sm:flex">
            <div className="max-w-[260px] truncate rounded-xl border border-[#e5ece8] px-4 py-2 text-sm text-[#718379]">
              {organisationName}
              <ChevronDown className="ml-2 inline" size={15} />
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#e2eee7] text-sm font-semibold text-[#176b4a]">
              AG
            </div>
          </div>
          <LogoutButton />
        </div>
      </header>

      <div className="mx-auto max-w-[1500px] p-5 md:p-9">
        <div className="mb-8 flex flex-col justify-between gap-5 lg:flex-row lg:items-end">
          <div>
            <div className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.17em] text-[#84998d]">
              <span className="h-2 w-2 rounded-full bg-[#16845b]" />
              Credit operations
            </div>
            <h2 className="text-3xl font-bold tracking-tight md:text-[34px]">
              Loan portfolio
            </h2>
            <p className="mt-2 text-sm text-[#87978e]">
              Monitor disbursed loans, outstanding balances and portfolio health.
            </p>
          </div>

          <button
            onClick={exportCsv}
            disabled={loading || loans.length === 0}
            className="flex items-center justify-center gap-2 rounded-xl border border-[#dfe9e3] bg-white px-5 py-3 text-sm font-semibold text-[#426653] hover:bg-[#f3f8f4] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Download size={17} />
            Export portfolio
          </button>
        </div>

        {error && (
          <div className="mb-5 flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            <AlertTriangle size={18} className="mt-0.5 shrink-0" />
            <div>
              <p className="font-semibold">Unable to load loan portfolio</p>
              <p className="mt-1">{error}</p>
            </div>
          </div>
        )}

        {loading && (
          <div className="mb-5 rounded-xl border border-[#e4ebe7] bg-white px-5 py-4 text-sm text-[#718379]">
            Loading your organisation&apos;s loan records...
          </div>
        )}

        <section className="mb-7 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Metric
            label="Total disbursed"
            value={money(totalDisbursed)}
            detail="Principal in non-pending loans"
            icon={<Wallet size={20} />}
            tint="green"
          />
          <Metric
            label="Outstanding balance"
            value={money(totalOutstanding)}
            detail="Remaining scheduled repayment"
            icon={<TrendingUp size={20} />}
            tint="blue"
          />
          <Metric
            label="Active loans"
            value={activeLoans.length.toString()}
            detail="Currently being repaid"
            icon={<CreditCard size={20} />}
            tint="purple"
          />
          <Metric
            label="Overdue loans"
            value={overdueLoans.length.toString()}
            detail="Have unpaid past-due installments"
            icon={<AlertTriangle size={20} />}
            tint="orange"
          />
        </section>

        <section className="mb-7 grid grid-cols-1 gap-4 lg:grid-cols-3">
          <div className="rounded-2xl border border-[#e4ebe7] bg-white p-5 lg:col-span-2">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-semibold">Portfolio collection summary</h3>
                <p className="mt-1 text-xs text-[#95a39b]">
                  Calculated from your organisation&apos;s live loan and payment records.
                </p>
              </div>
              <span className="rounded-lg bg-[#f0f6f2] px-3 py-2 text-xs text-[#638071]">
                Live database records
              </span>
            </div>

            <div className="mt-7 grid grid-cols-1 gap-5 sm:grid-cols-3">
              <div>
                <p className="text-xs text-[#91a097]">Total collected</p>
                <p className="mt-2 text-xl font-bold text-[#234635]">
                  {money(totalCollected)}
                </p>
              </div>
              <div>
                <p className="text-xs text-[#91a097]">Outstanding</p>
                <p className="mt-2 text-xl font-bold text-[#234635]">
                  {money(totalOutstanding)}
                </p>
              </div>
              <div>
                <p className="text-xs text-[#91a097]">Completed loans</p>
                <p className="mt-2 text-xl font-bold text-[#234635]">
                  {completedLoans.length}
                </p>
              </div>
            </div>

            <div className="mt-6">
              <div className="mb-2 flex justify-between text-xs text-[#899b90]">
                <span>Collected against outstanding repayment</span>
                <span>
                  {totalCollected + totalOutstanding > 0
                    ? `${Math.round(
                        (totalCollected /
                          (totalCollected + totalOutstanding)) *
                          100,
                      )}%`
                    : "0%"}
                </span>
              </div>
              <div className="h-3 overflow-hidden rounded-full bg-[#edf2ee]">
                <div
                  className="h-full rounded-full bg-[#18845a]"
                  style={{
                    width: `${
                      totalCollected + totalOutstanding > 0
                        ? (totalCollected /
                            (totalCollected + totalOutstanding)) *
                          100
                        : 0
                    }%`,
                  }}
                />
              </div>
              <p className="mt-2 text-[11px] text-[#9aa79f]">
                This is a simple collection ratio, not a formal portfolio-at-risk metric.
              </p>
            </div>
          </div>

          <div className="rounded-2xl border border-[#e4ebe7] bg-white p-5">
            <h3 className="font-semibold">Portfolio breakdown</h3>
            <p className="mt-1 text-xs text-[#95a39b]">
              Loans grouped by current status.
            </p>

            <div className="mt-6 space-y-5">
              <Breakdown
                label="Active"
                count={activeLoans.length}
                total={loans.length}
                color="bg-emerald-500"
              />
              <Breakdown
                label="Overdue"
                count={overdueLoans.length}
                total={loans.length}
                color="bg-red-400"
              />
              <Breakdown
                label="Pending disbursement"
                count={pendingLoans.length}
                total={loans.length}
                color="bg-amber-400"
              />
              <Breakdown
                label="Completed"
                count={completedLoans.length}
                total={loans.length}
                color="bg-blue-400"
              />
              {otherLoans.length > 0 && (
                <Breakdown
                  label="Other statuses"
                  count={otherLoans.length}
                  total={loans.length}
                  color="bg-gray-400"
                />
              )}
            </div>
          </div>
        </section>

        <section className="overflow-hidden rounded-2xl border border-[#e4ebe7] bg-white shadow-[0_2px_8px_rgba(20,55,40,0.025)]">
          <div className="flex flex-col justify-between gap-4 border-b border-[#edf1ee] p-5 lg:flex-row lg:items-center">
            <div>
              <h3 className="font-semibold">Loan register</h3>
              <p className="mt-1 text-xs text-[#95a39b]">
                Search and inspect loans in your organisation portfolio.
              </p>
            </div>

            <div className="flex flex-col gap-3 sm:flex-row">
              <div className="relative sm:w-[270px]">
                <Search
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-[#98a69e]"
                  size={17}
                />
                <input
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Search farmer or loan ID..."
                  className="h-11 w-full rounded-xl border border-[#e5ece8] bg-[#fbfcfb] pl-10 pr-3 text-sm outline-none focus:border-[#21815d]"
                />
              </div>

              <select
                value={filter}
                onChange={(event) => setFilter(event.target.value)}
                className="h-11 rounded-xl border border-[#e5ece8] bg-white px-3 text-sm text-[#63766b] outline-none focus:border-[#21815d]"
              >
                <option>All statuses</option>
                <option>Active</option>
                <option>Overdue</option>
                <option>Pending disbursement</option>
                <option>Completed</option>
                <option>Other</option>
              </select>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[1050px] text-left">
              <thead className="bg-[#fafcfb]">
                <tr className="text-[11px] font-semibold uppercase tracking-wider text-[#93a198]">
                  <th className="px-6 py-4">Loan / farmer</th>
                  <th className="px-5 py-4">Location</th>
                  <th className="px-5 py-4">Principal</th>
                  <th className="px-5 py-4">Outstanding</th>
                  <th className="px-5 py-4">Repayment progress</th>
                  <th className="px-5 py-4">Status</th>
                  <th className="px-5 py-4 text-right">Action</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-[#edf1ee]">
                {filteredLoans.map((loan) => (
                  <tr key={loan.id} className="hover:bg-[#fbfdfb]">
                    <td className="px-6 py-4">
                      <p className="text-sm font-semibold text-[#274438]">
                        {loan.id}
                      </p>
                      <p className="mt-1 text-xs text-[#87998e]">
                        {loan.farmer}
                      </p>
                      <p className="mt-1 text-[11px] text-[#a0aca4]">
                        {loan.farmerId}
                      </p>
                    </td>

                    <td className="px-5 py-4">
                      <p className="text-sm text-[#53695d]">{loan.region}</p>
                      <p className="mt-1 text-xs text-[#98a69e]">
                        {loan.crop}
                      </p>
                    </td>

                    <td className="px-5 py-4 text-sm font-medium text-[#40594c]">
                      {money(loan.principal)}
                    </td>

                    <td className="px-5 py-4 text-sm font-semibold text-[#355342]">
                      {money(loan.outstanding)}
                    </td>

                    <td className="px-5 py-4">
                      <div className="w-32">
                        <div className="mb-2 flex justify-between text-[11px] text-[#8b9b91]">
                          <span>
                            {loan.installmentsPaid}/{loan.installmentsTotal} started
                          </span>
                          <span>{Math.round(loan.repaymentProgress)}%</span>
                        </div>
                        <div className="h-1.5 overflow-hidden rounded-full bg-[#edf2ee]">
                          <div
                            className="h-full rounded-full bg-[#18845a]"
                            style={{
                              width: `${loan.repaymentProgress}%`,
                            }}
                          />
                        </div>
                      </div>
                    </td>

                    <td className="px-5 py-4">
                      <span
                        className={`whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-medium ${statusStyle(
                          loan.status,
                        )}`}
                      >
                        {loan.status}
                      </span>
                    </td>

                    <td className="px-5 py-4 text-right">
                      <button
                        onClick={() => setSelected(loan)}
                        className="inline-flex items-center gap-1 rounded-lg px-3 py-2 text-xs font-semibold text-[#16734f] hover:bg-[#edf6f0]"
                      >
                        <Eye size={15} />
                        View
                      </button>
                    </td>
                  </tr>
                ))}

                {!loading && filteredLoans.length === 0 && (
                  <tr>
                    <td colSpan={7} className="px-6 py-16 text-center">
                      <FileText
                        className="mx-auto mb-3 text-[#a5b2aa]"
                        size={28}
                      />
                      <p className="text-sm font-medium text-[#52695d]">
                        {loans.length === 0
                          ? "No loans recorded yet"
                          : "No loans found"}
                      </p>
                      <p className="mt-1 text-xs text-[#98a69e]">
                        {loans.length === 0
                          ? "Loans created for this organisation will appear here."
                          : "Try a different search or status filter."}
                      </p>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <div className="flex flex-col justify-between gap-2 border-t border-[#edf1ee] px-6 py-4 text-xs text-[#91a097] sm:flex-row">
            <span>
              Showing {filteredLoans.length} of {loans.length} loans
            </span>
            <span>Live Supabase records · Read-only portfolio</span>
          </div>
        </section>

        <div className="mt-5 flex items-start gap-3 rounded-xl border border-[#e4ece6] bg-[#f0f6f2] p-4">
          <AlertTriangle
            className="mt-0.5 shrink-0 text-[#438361]"
            size={17}
          />
          <p className="text-xs leading-5 text-[#71877a]">
            This page displays live loan, payment and repayment-schedule
            information. Disbursement, payment recording, reversals,
            rescheduling, write-offs and account closure require their
            dedicated authorised workflows.
          </p>
        </div>
      </div>

      {selected && (
        <div className="fixed inset-0 z-40 flex justify-end bg-[#10291f]/35 backdrop-blur-[2px]">
          <div className="h-full w-full max-w-lg overflow-y-auto bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#edf1ee] p-6">
              <div>
                <p className="text-xs text-[#94a49b]">Loan account</p>
                <h3 className="mt-1 font-semibold">{selected.id}</h3>
              </div>
              <button
                onClick={() => setSelected(null)}
                className="rounded-lg p-2 text-[#718379] hover:bg-[#f2f6f3]"
                aria-label="Close loan details"
              >
                <X size={20} />
              </button>
            </div>

            <div className="space-y-6 p-6">
              <div>
                <span
                  className={`rounded-full px-3 py-1.5 text-xs font-medium ${statusStyle(
                    selected.status,
                  )}`}
                >
                  {selected.status}
                </span>
                <h4 className="mt-4 text-xl font-semibold">
                  {selected.farmer}
                </h4>
                <p className="mt-1 text-xs text-[#91a097]">
                  {selected.farmerId}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <DetailBox
                  label="Original principal"
                  value={money(selected.principal)}
                />
                <DetailBox
                  label="Total repayment"
                  value={money(selected.totalRepayment)}
                />
                <DetailBox
                  label="Outstanding balance"
                  value={money(selected.outstanding)}
                />
                <DetailBox
                  label="Total collected"
                  value={money(selected.paid)}
                />
                <DetailBox
                  label="Interest rate"
                  value={`${selected.interest}%`}
                />
                <DetailBox
                  label="Installments scheduled"
                  value={selected.installmentsTotal.toString()}
                />
                <DetailBox
                  label="Installments with payments"
                  value={`${selected.installmentsPaid} of ${selected.installmentsTotal}`}
                />
                <DetailBox
                  label="Installments fully paid"
                  value={selected.installmentsCompleted.toString()}
                />
              </div>

              <section className="rounded-xl border border-[#e7ede9] p-4">
                <h5 className="mb-4 text-sm font-semibold">
                  Loan information
                </h5>
                <InfoRow
                  icon={<MapPin size={16} />}
                  label="Region"
                  value={selected.region}
                />
                <InfoRow
                  icon={<Sprout size={16} />}
                  label="Main crop"
                  value={selected.crop}
                />
                <InfoRow
                  icon={<CalendarDays size={16} />}
                  label="Disbursement date"
                  value={formatDate(selected.startDate)}
                />
                <InfoRow
                  icon={<Clock3 size={16} />}
                  label="Maturity date"
                  value={formatDate(selected.dueDate)}
                />
              </section>

              <section className="rounded-xl bg-[#f7faf8] p-4">
                <div className="mb-3 flex justify-between text-sm">
                  <span className="font-semibold">Repayment progress</span>
                  <span className="font-semibold text-[#16845b]">
                    {Math.round(selected.repaymentProgress)}%
                  </span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-[#e6eee8]">
                  <div
                    className="h-full rounded-full bg-[#18845a]"
                    style={{
                      width: `${selected.repaymentProgress}%`,
                    }}
                  />
                </div>
                <p className="mt-2 text-xs text-[#91a097]">
                  {money(selected.paid)} collected out of{" "}
                  {money(selected.totalRepayment)} total repayment.
                </p>
              </section>

              <section className="overflow-hidden rounded-xl border border-[#e7ede9]">
                <div className="border-b border-[#edf1ee] p-4">
                  <h5 className="text-sm font-semibold">Repayment schedule</h5>
                  <p className="mt-1 text-xs text-[#91a097]">
                    Instalment-level repayment position for this loan.
                  </p>
                </div>

                {selected.schedules.length === 0 ? (
                  <p className="p-4 text-xs text-[#91a097]">
                    No repayment schedule is available for this loan.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[620px] text-left text-xs">
                      <thead className="bg-[#f7faf8] text-[#718379]">
                        <tr>
                          <th className="px-3 py-3 font-medium">Instalment</th>
                          <th className="px-3 py-3 font-medium">Due date</th>
                          <th className="px-3 py-3 text-right font-medium">Due</th>
                          <th className="px-3 py-3 text-right font-medium">Paid</th>
                          <th className="px-3 py-3 text-right font-medium">Remaining</th>
                          <th className="px-3 py-3 font-medium">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#edf1ee]">
                        {[...selected.schedules]
                          .sort((a, b) => a.installment_no - b.installment_no)
                          .map((schedule) => {
                            const due = Number(schedule.amount_due) || 0;
                            const paid = Number(schedule.amount_paid) || 0;
                            const remaining = Math.max(due - paid, 0);
                            const today = localDateString();

                            let scheduleStatus = "Pending";
                            let statusClass = "bg-[#f1f4f2] text-[#718379]";

                            if (remaining <= 0.01) {
                              scheduleStatus = "Paid";
                              statusClass = "bg-[#e8f5ed] text-[#16845b]";
                            } else if (paid > 0) {
                              scheduleStatus = "Partial";
                              statusClass = "bg-[#fff4df] text-[#9a6815]";
                            } else if (schedule.due_date < today) {
                              scheduleStatus = "Overdue";
                              statusClass = "bg-red-50 text-red-700";
                            }

                            return (
                              <tr key={schedule.id}>
                                <td className="px-3 py-3 font-medium text-[#33483c]">
                                  {schedule.installment_no}
                                </td>
                                <td className="px-3 py-3 text-[#718379]">
                                  {formatDate(schedule.due_date)}
                                </td>
                                <td className="px-3 py-3 text-right text-[#33483c]">
                                  {money(due)}
                                </td>
                                <td className="px-3 py-3 text-right text-[#33483c]">
                                  {money(paid)}
                                </td>
                                <td className="px-3 py-3 text-right font-medium text-[#33483c]">
                                  {money(remaining)}
                                </td>
                                <td className="px-3 py-3">
                                  <span className={`rounded-full px-2 py-1 text-[10px] font-medium ${statusClass}`}>
                                    {scheduleStatus}
                                  </span>
                                </td>
                              </tr>
                            );
                          })}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>

              <section className="overflow-hidden rounded-xl border border-[#e7ede9]">
                <div className="border-b border-[#edf1ee] p-4">
                  <h5 className="text-sm font-semibold">Payment history</h5>
                  <p className="mt-1 text-xs text-[#91a097]">
                    Recorded transactions associated with this loan.
                  </p>
                </div>

                {selected.payments.length === 0 ? (
                  <p className="p-4 text-xs text-[#91a097]">
                    No payments have been recorded for this loan.
                  </p>
                ) : (
                  <div className="divide-y divide-[#edf1ee]">
                    {selected.payments.map((payment) => (
                      <div key={payment.id} className="space-y-2 p-4">
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <p className="text-sm font-semibold text-[#263c30]">
                              {money(Number(payment.amount) || 0)}
                            </p>
                            <p className="mt-1 text-xs text-[#91a097]">
                              {formatDate(payment.payment_date)}
                            </p>
                          </div>
                          <span className="rounded-full bg-[#e8f5ed] px-2 py-1 text-[10px] font-medium text-[#16845b]">
                            Recorded
                          </span>
                        </div>

                        <div className="grid grid-cols-2 gap-2 text-xs">
                          <div>
                            <p className="text-[#91a097]">Payment method</p>
                            <p className="mt-1 text-[#52675a]">
                              {payment.payment_method || "Not specified"}
                            </p>
                          </div>
                          <div>
                            <p className="text-[#91a097]">Reference</p>
                            <p className="mt-1 break-all text-[#52675a]">
                              {payment.reference || "Not provided"}
                            </p>
                          </div>
                          <div>
                            <p className="text-[#91a097]">Transaction ID</p>
                            <p className="mt-1 text-[#52675a]">
                              #{payment.id}
                            </p>
                          </div>
                          <div>
                            <p className="text-[#91a097]">Recorded by</p>
                            <p className="mt-1 break-all text-[#52675a]">
                              {payment.recorded_by || "Not specified"}
                            </p>
                          </div>
                        </div>

                        {payment.notes && (
                          <p className="border-t border-[#edf1ee] pt-2 text-xs leading-5 text-[#718379]">
                            {payment.notes}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {selected.status === "Overdue" && (
                <div className="rounded-xl border border-red-200 bg-red-50 p-4">
                  <p className="flex items-center gap-2 text-sm font-semibold text-red-800">
                    <AlertTriangle size={16} />
                    Collections follow-up required
                  </p>
                  <p className="mt-2 text-xs leading-5 text-red-700">
                    At least one repayment installment is past its due date
                    and has not been fully paid.
                  </p>
                </div>
              )}

              {selected.status === "Pending disbursement" && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
                  <p className="text-sm font-semibold text-amber-800">
                    Awaiting disbursement
                  </p>
                  <p className="mt-2 text-xs leading-5 text-amber-700">
                    Disbursement must be completed through an authorised
                    workflow. This portfolio page does not change loan status.
                  </p>
                </div>
              )}

              <div className="rounded-xl bg-[#f0f6f2] p-4">
                <p className="text-xs font-semibold text-[#426653]">
                  Account controls
                </p>
                <p className="mt-2 text-xs leading-5 text-[#7d9184]">
                  Payment collection, reversals, rescheduling, write-offs
                  and account closure are handled through dedicated secured
                  workflows. This page is read-only.
                </p>
              </div>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}

function Metric({
  label,
  value,
  detail,
  icon,
  tint,
}: {
  label: string;
  value: string;
  detail: string;
  icon: React.ReactNode;
  tint: "green" | "blue" | "orange" | "purple";
}) {
  const colors = {
    green: "bg-[#e8f4ed] text-[#17835a]",
    blue: "bg-[#eaf1fa] text-[#5683c1]",
    orange: "bg-[#fbf0e5] text-[#d18a3e]",
    purple: "bg-[#f1ebf8] text-[#9670b7]",
  };

  return (
    <div className="rounded-2xl border border-[#e4ebe7] bg-white p-5">
      <div className="flex items-start justify-between">
        <p className="text-sm text-[#899b90]">{label}</p>
        <div
          className={`flex h-10 w-10 items-center justify-center rounded-xl ${colors[tint]}`}
        >
          {icon}
        </div>
      </div>
      <p className="mt-5 break-words text-2xl font-bold tracking-tight text-[#204333]">
        {value}
      </p>
      <p className="mt-2 text-xs text-[#9aa79f]">{detail}</p>
    </div>
  );
}

function Breakdown({
  label,
  count,
  total,
  color,
}: {
  label: string;
  count: number;
  total: number;
  color: string;
}) {
  return (
    <div>
      <div className="mb-2 flex justify-between text-xs">
        <span className="flex items-center gap-2 text-[#6f8377]">
          <span className={`h-2.5 w-2.5 rounded-full ${color}`} />
          {label}
        </span>
        <span className="font-semibold text-[#456151]">{count}</span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-[#edf2ee]">
        <div
          className={`h-full rounded-full ${color}`}
          style={{ width: `${total ? (count / total) * 100 : 0}%` }}
        />
      </div>
    </div>
  );
}

function DetailBox({
  label,
  value,
}: {
  label: string;
  value: string;
}) {
  return (
    <div className="rounded-xl bg-[#f7faf8] p-4">
      <p className="text-[11px] text-[#91a097]">{label}</p>
      <p className="mt-2 break-words text-sm font-semibold text-[#405b4c]">
        {value}
      </p>
    </div>
  );
}

function InfoRow({
  icon,
  label,
  value,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
}) {
  return (
    <div className="flex items-center justify-between gap-3 border-b border-[#edf1ee] py-3 last:border-0">
      <span className="flex items-center gap-2 text-xs text-[#87998e]">
        <span className="text-[#18845a]">{icon}</span>
        {label}
      </span>
      <span className="text-right text-xs font-medium text-[#536b5d]">
        {value}
      </span>
    </div>
  );
}

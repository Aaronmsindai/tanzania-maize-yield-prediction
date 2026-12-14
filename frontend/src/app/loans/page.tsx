"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Search,
  Wallet,
  TrendingUp,
  Clock3,
  AlertTriangle,
  CheckCircle2,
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

type LoanStatus =
  | "Active"
  | "Overdue"
  | "Pending disbursement"
  | "Completed";

type Loan = {
  id: string;
  farmer: string;
  farmerId: string;
  region: string;
  crop: string;
  principal: number;
  outstanding: number;
  paid: number;
  interest: number;
  term: number;
  startDate: string;
  dueDate: string;
  status: LoanStatus;
  installmentsPaid: number;
  installmentsTotal: number;
};

const initialLoans: Loan[] = [
  {
    id: "LN-2026-001",
    farmer: "John Michael",
    farmerId: "FMR-0001",
    region: "Mbeya",
    crop: "Maize",
    principal: 2500000,
    outstanding: 1450000,
    paid: 1050000,
    interest: 15,
    term: 12,
    startDate: "15 Jan 2026",
    dueDate: "15 Jan 2027",
    status: "Active",
    installmentsPaid: 5,
    installmentsTotal: 12,
  },
  {
    id: "LN-2026-002",
    farmer: "Grace Joseph",
    farmerId: "FMR-0002",
    region: "Arusha",
    crop: "Beans",
    principal: 1200000,
    outstanding: 600000,
    paid: 600000,
    interest: 15,
    term: 9,
    startDate: "10 Mar 2026",
    dueDate: "10 Dec 2026",
    status: "Overdue",
    installmentsPaid: 4,
    installmentsTotal: 9,
  },
  {
    id: "LN-2026-003",
    farmer: "Mary Andrew",
    farmerId: "FMR-0004",
    region: "Mbeya",
    crop: "Coffee",
    principal: 900000,
    outstanding: 0,
    paid: 1035000,
    interest: 15,
    term: 12,
    startDate: "01 Jan 2025",
    dueDate: "01 Jan 2026",
    status: "Completed",
    installmentsPaid: 12,
    installmentsTotal: 12,
  },
  {
    id: "LN-2026-004",
    farmer: "Peter Emmanuel",
    farmerId: "FMR-0003",
    region: "Geita",
    crop: "Maize",
    principal: 3500000,
    outstanding: 3500000,
    paid: 0,
    interest: 15,
    term: 12,
    startDate: "Pending",
    dueDate: "15 Dec 2027",
    status: "Pending disbursement",
    installmentsPaid: 0,
    installmentsTotal: 12,
  },
  {
    id: "LN-2026-005",
    farmer: "David Charles",
    farmerId: "FMR-0005",
    region: "Mwanza",
    crop: "Rice",
    principal: 1800000,
    outstanding: 900000,
    paid: 900000,
    interest: 15,
    term: 12,
    startDate: "20 Jun 2026",
    dueDate: "20 Jun 2027",
    status: "Active",
    installmentsPaid: 6,
    installmentsTotal: 12,
  },
  {
    id: "LN-2026-006",
    farmer: "Sarah Daniel",
    farmerId: "FMR-0006",
    region: "Geita",
    crop: "Maize",
    principal: 2100000,
    outstanding: 1575000,
    paid: 525000,
    interest: 15,
    term: 12,
    startDate: "05 Aug 2026",
    dueDate: "05 Aug 2027",
    status: "Active",
    installmentsPaid: 3,
    installmentsTotal: 12,
  },
];

function money(value: number) {
  return new Intl.NumberFormat("en-TZ", {
    style: "currency",
    currency: "TZS",
    maximumFractionDigits: 0,
  }).format(value);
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
  }
}

export default function LoanPortfolioPage() {
  const [loans, setLoans] = useState(initialLoans);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("All statuses");
  const [selected, setSelected] = useState<Loan | null>(null);
  const [notice, setNotice] = useState("");

  const activeLoans = loans.filter((loan) => loan.status === "Active");
  const overdueLoans = loans.filter((loan) => loan.status === "Overdue");
  const pendingLoans = loans.filter(
    (loan) => loan.status === "Pending disbursement"
  );
  const completedLoans = loans.filter(
    (loan) => loan.status === "Completed"
  );

  const totalOutstanding = loans
    .filter(
      (loan) => loan.status === "Active" || loan.status === "Overdue"
    )
    .reduce((sum, loan) => sum + loan.outstanding, 0);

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
        filter === "All statuses" || loan.status === filter;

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
      "Outstanding TZS",
      "Collected TZS",
      "Status",
    ];

    const rows = loans.map((loan) => [
      loan.id,
      loan.farmer,
      loan.farmerId,
      loan.region,
      loan.crop,
      loan.principal,
      loan.outstanding,
      loan.paid,
      loan.status,
    ]);

    const csv = [headings, ...rows]
      .map((row) =>
        row
          .map((value) => `"${String(value).replace(/"/g, '""')}"`)
          .join(",")
      )
      .join("\n");

    const url = URL.createObjectURL(
      new Blob([csv], { type: "text/csv;charset=utf-8;" })
    );

    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "agricredit-loan-portfolio.csv";
    anchor.click();
    URL.revokeObjectURL(url);
  }

  function markAsDisbursed(loan: Loan) {
    setLoans((current) =>
      current.map((item) =>
        item.id === loan.id
          ? {
              ...item,
              status: "Active",
              startDate: new Date().toLocaleDateString("en-GB"),
            }
          : item
      )
    );

    setSelected(null);
    setNotice(
      `${loan.id} was marked as disbursed in this demonstration.`
    );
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

        <div className="hidden items-center gap-3 sm:flex">
          <div className="rounded-xl border border-[#e5ece8] px-4 py-2 text-sm text-[#718379]">
            Demo Lending Institution
            <ChevronDown className="ml-2 inline" size={15} />
          </div>
          <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#e2eee7] text-sm font-semibold text-[#176b4a]">
            AO
          </div>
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
            className="flex items-center justify-center gap-2 rounded-xl border border-[#dfe9e3] bg-white px-5 py-3 text-sm font-semibold text-[#426653] hover:bg-[#f3f8f4]"
          >
            <Download size={17} />
            Export portfolio
          </button>
        </div>

        {notice && (
          <div className="mb-5 flex items-center justify-between rounded-xl border border-[#d8eadd] bg-[#edf7ef] px-4 py-3 text-sm text-[#28704c]">
            {notice}
            <button onClick={() => setNotice("")} aria-label="Dismiss">
              <X size={16} />
            </button>
          </div>
        )}

        <section className="mb-7 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Metric
            label="Total disbursed"
            value={money(totalDisbursed)}
            detail="Principal already disbursed"
            icon={<Wallet size={20} />}
            tint="green"
          />
          <Metric
            label="Outstanding balance"
            value={money(totalOutstanding)}
            detail="Remaining across non-completed loans"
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
            detail="Require collections follow-up"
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
                  Demonstration figures from the sample loan records.
                </p>
              </div>
              <span className="rounded-lg bg-[#f0f6f2] px-3 py-2 text-xs text-[#638071]">
                All loan records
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
                <span>Collected principal and payments</span>
                <span>
                  {totalCollected + totalOutstanding > 0
                    ? `${Math.round(
                        (totalCollected /
                          (totalCollected + totalOutstanding)) *
                          100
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
                This is a simple demonstration ratio, not a formal portfolio
                at-risk or collection-performance metric.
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
            </div>
          </div>
        </section>

        <section className="overflow-hidden rounded-2xl border border-[#e4ebe7] bg-white shadow-[0_2px_8px_rgba(20,55,40,0.025)]">
          <div className="flex flex-col justify-between gap-4 border-b border-[#edf1ee] p-5 lg:flex-row lg:items-center">
            <div>
              <h3 className="font-semibold">Loan register</h3>
              <p className="mt-1 text-xs text-[#95a39b]">
                Search and inspect loans in the institution portfolio.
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
                {filteredLoans.map((loan) => {
                  const progress =
                    loan.installmentsTotal > 0
                      ? (loan.installmentsPaid / loan.installmentsTotal) *
                        100
                      : 0;

                  return (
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
                        <p className="text-sm text-[#53695d]">
                          {loan.region}
                        </p>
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
                              {loan.installmentsPaid}/{loan.installmentsTotal}
                            </span>
                            <span>{Math.round(progress)}%</span>
                          </div>
                          <div className="h-1.5 overflow-hidden rounded-full bg-[#edf2ee]">
                            <div
                              className="h-full rounded-full bg-[#18845a]"
                              style={{ width: `${progress}%` }}
                            />
                          </div>
                        </div>
                      </td>
                      <td className="px-5 py-4">
                        <span
                          className={`whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-medium ${statusStyle(
                            loan.status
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
                  );
                })}

                {filteredLoans.length === 0 && (
                  <tr>
                    <td colSpan={7} className="px-6 py-16 text-center">
                      <FileText
                        className="mx-auto mb-3 text-[#a5b2aa]"
                        size={28}
                      />
                      <p className="text-sm font-medium text-[#52695d]">
                        No loans found
                      </p>
                      <p className="mt-1 text-xs text-[#98a69e]">
                        Try a different search or status filter.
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
            <span>Demonstration records · Not connected to the database</span>
          </div>
        </section>

        <div className="mt-5 flex items-start gap-3 rounded-xl border border-[#e4ece6] bg-[#f0f6f2] p-4">
          <AlertTriangle
            className="mt-0.5 shrink-0 text-[#438361]"
            size={17}
          />
          <p className="text-xs leading-5 text-[#71877a]">
            All figures are sample data. Outstanding balances, statuses and
            disbursement information must eventually be calculated and
            verified by the secured backend. Marking a loan as disbursed here
            changes only this browser session.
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
                    selected.status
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
                  label="Outstanding balance"
                  value={money(selected.outstanding)}
                />
                <DetailBox
                  label="Total collected"
                  value={money(selected.paid)}
                />
                <DetailBox
                  label="Annual interest"
                  value={`${selected.interest}%`}
                />
                <DetailBox
                  label="Repayment term"
                  value={`${selected.term} months`}
                />
                <DetailBox
                  label="Installments paid"
                  value={`${selected.installmentsPaid} of ${selected.installmentsTotal}`}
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
                  value={selected.startDate}
                />
                <InfoRow
                  icon={<Clock3 size={16} />}
                  label="Maturity date"
                  value={selected.dueDate}
                />
              </section>

              <section className="rounded-xl bg-[#f7faf8] p-4">
                <div className="mb-3 flex justify-between text-sm">
                  <span className="font-semibold">Repayment progress</span>
                  <span className="font-semibold text-[#16845b]">
                    {Math.round(
                      (selected.installmentsPaid /
                        selected.installmentsTotal) *
                        100
                    )}%
                  </span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-[#e6eee8]">
                  <div
                    className="h-full rounded-full bg-[#18845a]"
                    style={{
                      width: `${
                        (selected.installmentsPaid /
                          selected.installmentsTotal) *
                        100
                      }%`,
                    }}
                  />
                </div>
                <p className="mt-2 text-xs text-[#91a097]">
                  {selected.installmentsPaid} installments recorded out of{" "}
                  {selected.installmentsTotal}.
                </p>
              </section>

              {selected.status === "Pending disbursement" && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
                  <p className="text-sm font-semibold text-amber-800">
                    Awaiting disbursement
                  </p>
                  <p className="mt-2 text-xs leading-5 text-amber-700">
                    This demonstration action changes the loan status to
                    Active. A real disbursement must require authorised
                    officer approval and a confirmed payment transaction.
                  </p>
                  <button
                    onClick={() => markAsDisbursed(selected)}
                    className="mt-4 w-full rounded-xl bg-[#106c4b] px-4 py-3 text-sm font-semibold text-white hover:bg-[#0b593d]"
                  >
                    Mark as disbursed (demo)
                  </button>
                </div>
              )}

              {selected.status === "Overdue" && (
                <div className="rounded-xl border border-red-200 bg-red-50 p-4">
                  <p className="flex items-center gap-2 text-sm font-semibold text-red-800">
                    <AlertTriangle size={16} />
                    Collections follow-up required
                  </p>
                  <p className="mt-2 text-xs leading-5 text-red-700">
                    This account is marked overdue in the sample data. A
                    real system should calculate arrears from the repayment
                    schedule and verified payments.
                  </p>
                </div>
              )}

              <div className="rounded-xl bg-[#f0f6f2] p-4">
                <p className="text-xs font-semibold text-[#426653]">
                  Account controls
                </p>
                <p className="mt-2 text-xs leading-5 text-[#7d9184]">
                  Repayment collection, reversals, rescheduling, write-offs
                  and account closure will be handled in dedicated secured
                  workflows. This page is currently a portfolio demonstration.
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

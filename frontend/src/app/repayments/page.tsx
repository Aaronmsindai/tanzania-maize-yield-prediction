"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Search,
  Wallet,
  CheckCircle2,
  Clock3,
  AlertTriangle,
  X,
  Plus,
  Download,
  Receipt,
  CalendarDays,
  UserRound,
  CreditCard,
} from "lucide-react";

type PaymentStatus = "Paid" | "Partial" | "Pending";

type Payment = {
  id: string;
  loanId: string;
  farmer: string;
  farmerId: string;
  region: string;
  amountDue: number;
  amountPaid: number;
  dueDate: string;
  paidDate: string;
  method: string;
  status: PaymentStatus;
};

const initialPayments: Payment[] = [
  {
    id: "PAY-2026-001",
    loanId: "LN-2026-001",
    farmer: "John Michael",
    farmerId: "FMR-0001",
    region: "Mbeya",
    amountDue: 250000,
    amountPaid: 250000,
    dueDate: "05 Dec 2026",
    paidDate: "04 Dec 2026",
    method: "Mobile money",
    status: "Paid",
  },
  {
    id: "PAY-2026-002",
    loanId: "LN-2026-002",
    farmer: "Grace Joseph",
    farmerId: "FMR-0002",
    region: "Arusha",
    amountDue: 200000,
    amountPaid: 100000,
    dueDate: "01 Dec 2026",
    paidDate: "03 Dec 2026",
    method: "Cash",
    status: "Partial",
  },
  {
    id: "PAY-2026-003",
    loanId: "LN-2026-005",
    farmer: "David Charles",
    farmerId: "FMR-0005",
    region: "Mwanza",
    amountDue: 180000,
    amountPaid: 180000,
    dueDate: "10 Dec 2026",
    paidDate: "10 Dec 2026",
    method: "Bank transfer",
    status: "Paid",
  },
  {
    id: "PAY-2026-004",
    loanId: "LN-2026-006",
    farmer: "Sarah Daniel",
    farmerId: "FMR-0006",
    region: "Geita",
    amountDue: 175000,
    amountPaid: 0,
    dueDate: "12 Dec 2026",
    paidDate: "—",
    method: "—",
    status: "Pending",
  },
  {
    id: "PAY-2026-005",
    loanId: "LN-2026-001",
    farmer: "John Michael",
    farmerId: "FMR-0001",
    region: "Mbeya",
    amountDue: 250000,
    amountPaid: 250000,
    dueDate: "05 Nov 2026",
    paidDate: "05 Nov 2026",
    method: "Mobile money",
    status: "Paid",
  },
];

const money = (amount: number) =>
  new Intl.NumberFormat("en-TZ", {
    style: "currency",
    currency: "TZS",
    maximumFractionDigits: 0,
  }).format(amount);

function statusClass(status: PaymentStatus) {
  if (status === "Paid") return "bg-emerald-50 text-emerald-700";
  if (status === "Partial") return "bg-amber-50 text-amber-700";
  return "bg-red-50 text-red-700";
}

export default function RepaymentsPage() {
  const [payments, setPayments] = useState(initialPayments);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("All statuses");
  const [showForm, setShowForm] = useState(false);
  const [selected, setSelected] = useState<Payment | null>(null);
  const [notice, setNotice] = useState("");

  const [form, setForm] = useState({
    loanId: "LN-2026-001",
    amount: "",
    method: "Mobile money",
    reference: "",
    date: "",
  });

  const totalCollected = payments.reduce(
    (sum, payment) => sum + payment.amountPaid,
    0
  );

  const totalDue = payments.reduce(
    (sum, payment) => sum + payment.amountDue,
    0
  );

  const pendingAmount = payments
    .filter((payment) => payment.status !== "Paid")
    .reduce(
      (sum, payment) => sum + payment.amountDue - payment.amountPaid,
      0
    );

  const paidCount = payments.filter(
    (payment) => payment.status === "Paid"
  ).length;

  const filtered = useMemo(() => {
    const query = search.toLowerCase();

    return payments.filter((payment) => {
      const matchesSearch =
        payment.farmer.toLowerCase().includes(query) ||
        payment.loanId.toLowerCase().includes(query) ||
        payment.id.toLowerCase().includes(query) ||
        payment.farmerId.toLowerCase().includes(query);

      const matchesFilter =
        filter === "All statuses" || payment.status === filter;

      return matchesSearch && matchesFilter;
    });
  }, [payments, search, filter]);

  function recordPayment(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const amount = Number(form.amount);

    if (!Number.isFinite(amount) || amount <= 0) {
      setNotice("Enter a valid payment amount greater than zero.");
      return;
    }

    const loanDetails: Record<
      string,
      { farmer: string; farmerId: string; region: string }
    > = {
      "LN-2026-001": {
        farmer: "John Michael",
        farmerId: "FMR-0001",
        region: "Mbeya",
      },
      "LN-2026-002": {
        farmer: "Grace Joseph",
        farmerId: "FMR-0002",
        region: "Arusha",
      },
      "LN-2026-005": {
        farmer: "David Charles",
        farmerId: "FMR-0005",
        region: "Mwanza",
      },
      "LN-2026-006": {
        farmer: "Sarah Daniel",
        farmerId: "FMR-0006",
        region: "Geita",
      },
    };

    const details = loanDetails[form.loanId];

    if (!details) {
      setNotice("Select a valid demonstration loan.");
      return;
    }

    const payment: Payment = {
      id: `PAY-${Date.now()}`,
      loanId: form.loanId,
      farmer: details.farmer,
      farmerId: details.farmerId,
      region: details.region,
      amountDue: amount,
      amountPaid: amount,
      dueDate: form.date,
      paidDate: form.date,
      method: form.method,
      status: "Paid",
    };

    setPayments((current) => [payment, ...current]);
    setSelected(payment);
    setShowForm(false);
    setNotice(
      "Demonstration payment recorded. No real money was transferred."
    );
    setForm({
      loanId: "LN-2026-001",
      amount: "",
      method: "Mobile money",
      reference: "",
      date: new Date().toISOString().slice(0, 10),
    });
  }

  function exportCsv() {
    const headings = [
      "Payment ID",
      "Loan ID",
      "Farmer",
      "Farmer ID",
      "Amount Due",
      "Amount Paid",
      "Due Date",
      "Payment Date",
      "Method",
      "Status",
    ];

    const rows = payments.map((payment) => [
      payment.id,
      payment.loanId,
      payment.farmer,
      payment.farmerId,
      payment.amountDue,
      payment.amountPaid,
      payment.dueDate,
      payment.paidDate,
      payment.method,
      payment.status,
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
    anchor.download = "agricredit-repayment-history.csv";
    anchor.click();
    URL.revokeObjectURL(url);
  }

  function downloadReceipt(payment: Payment) {
    const receipt = [
      "AGRICREDIT PRO",
      "DEMONSTRATION PAYMENT RECEIPT",
      "",
      `Receipt number: ${payment.id}`,
      `Loan account: ${payment.loanId}`,
      `Farmer: ${payment.farmer}`,
      `Farmer ID: ${payment.farmerId}`,
      `Payment date: ${payment.paidDate}`,
      `Payment method: ${payment.method}`,
      `Amount received: ${money(payment.amountPaid)}`,
      `Status: ${payment.status}`,
      "",
      "DEMONSTRATION ONLY - NOT PROOF OF A REAL TRANSACTION",
    ].join("\n");

    const blob = new Blob([receipt], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `${payment.id}-receipt.txt`;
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
            <p className="text-xs text-[#94a49b]">Workspace / Repayments</p>
            <h1 className="mt-1 text-lg font-semibold">
              Repayment management
            </h1>
          </div>
        </div>

        <div className="hidden items-center gap-3 sm:flex">
          <div className="rounded-xl border border-[#e5ece8] px-4 py-2 text-sm text-[#718379]">
            Demo Lending Institution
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
              Collections and payments
            </div>
            <h2 className="text-3xl font-bold tracking-tight md:text-[34px]">
              Repayment management
            </h2>
            <p className="mt-2 text-sm text-[#87978e]">
              Record farmer payments and monitor repayment activity.
            </p>
          </div>

          <div className="flex flex-wrap gap-3">
            <button
              onClick={exportCsv}
              className="flex items-center justify-center gap-2 rounded-xl border border-[#dfe9e3] bg-white px-4 py-3 text-sm font-semibold text-[#426653] hover:bg-[#f3f8f4]"
            >
              <Download size={17} />
              Export history
            </button>
            <button
              onClick={() => setShowForm(true)}
              className="flex items-center justify-center gap-2 rounded-xl bg-[#106e4d] px-5 py-3 text-sm font-semibold text-white shadow-sm hover:bg-[#0b593d]"
            >
              <Plus size={18} />
              Record payment
            </button>
          </div>
        </div>

        {notice && (
          <div className="mb-5 flex items-center justify-between gap-3 rounded-xl border border-[#d8eadd] bg-[#edf7ef] px-4 py-3 text-sm text-[#28704c]">
            {notice}
            <button onClick={() => setNotice("")} aria-label="Dismiss">
              <X size={16} />
            </button>
          </div>
        )}

        <section className="mb-7 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Metric
            label="Total payments collected"
            value={money(totalCollected)}
            detail="Recorded in this demonstration"
            icon={<Wallet size={20} />}
            tint="green"
          />
          <Metric
            label="Scheduled amount"
            value={money(totalDue)}
            detail="Across displayed instalments"
            icon={<CalendarDays size={20} />}
            tint="blue"
          />
          <Metric
            label="Outstanding instalments"
            value={money(pendingAmount)}
            detail="Unpaid portions of displayed instalments"
            icon={<AlertTriangle size={20} />}
            tint="orange"
          />
          <Metric
            label="Fully paid instalments"
            value={paidCount.toString()}
            detail="Payment records marked paid"
            icon={<CheckCircle2 size={20} />}
            tint="purple"
          />
        </section>

        <section className="mb-7 grid grid-cols-1 gap-4 lg:grid-cols-3">
          <div className="rounded-2xl border border-[#e4ebe7] bg-white p-5 lg:col-span-2">
            <h3 className="font-semibold">Collection overview</h3>
            <p className="mt-1 text-xs text-[#95a39b]">
              Summary of the displayed demonstration instalments.
            </p>

            <div className="mt-7 grid grid-cols-1 gap-5 sm:grid-cols-3">
              <div>
                <p className="text-xs text-[#91a097]">Collected</p>
                <p className="mt-2 text-xl font-bold">
                  {money(totalCollected)}
                </p>
              </div>
              <div>
                <p className="text-xs text-[#91a097]">Scheduled</p>
                <p className="mt-2 text-xl font-bold">
                  {money(totalDue)}
                </p>
              </div>
              <div>
                <p className="text-xs text-[#91a097]">Collection ratio</p>
                <p className="mt-2 text-xl font-bold text-[#16845b]">
                  {totalDue
                    ? `${Math.round((totalCollected / totalDue) * 100)}%`
                    : "0%"}
                </p>
              </div>
            </div>

            <div className="mt-6 h-3 overflow-hidden rounded-full bg-[#edf2ee]">
              <div
                className="h-full rounded-full bg-[#18845a]"
                style={{
                  width: `${Math.min(
                    100,
                    totalDue ? (totalCollected / totalDue) * 100 : 0
                  )}%`,
                }}
              />
            </div>
            <p className="mt-2 text-[11px] text-[#9aa79f]">
              This ratio compares the payment records displayed here only.
              It is not the institution&apos;s overall repayment rate.
            </p>
          </div>

          <div className="rounded-2xl border border-[#e4ebe7] bg-white p-5">
            <h3 className="font-semibold">Payment status</h3>
            <p className="mt-1 text-xs text-[#95a39b]">
              Breakdown of instalment records.
            </p>
            <div className="mt-6 space-y-5">
              <Breakdown
                label="Paid"
                count={payments.filter((p) => p.status === "Paid").length}
                total={payments.length}
                color="bg-emerald-500"
              />
              <Breakdown
                label="Partial"
                count={payments.filter((p) => p.status === "Partial").length}
                total={payments.length}
                color="bg-amber-400"
              />
              <Breakdown
                label="Pending"
                count={payments.filter((p) => p.status === "Pending").length}
                total={payments.length}
                color="bg-red-400"
              />
            </div>
          </div>
        </section>

        <section className="overflow-hidden rounded-2xl border border-[#e4ebe7] bg-white">
          <div className="flex flex-col justify-between gap-4 border-b border-[#edf1ee] p-5 lg:flex-row lg:items-center">
            <div>
              <h3 className="font-semibold">Payment register</h3>
              <p className="mt-1 text-xs text-[#95a39b]">
                Search payments and inspect transaction records.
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
                  placeholder="Search farmer, loan or payment..."
                  className="h-11 w-full rounded-xl border border-[#e5ece8] bg-[#fbfcfb] pl-10 pr-3 text-sm outline-none focus:border-[#21815d]"
                />
              </div>
              <select
                value={filter}
                onChange={(event) => setFilter(event.target.value)}
                className="h-11 rounded-xl border border-[#e5ece8] bg-white px-3 text-sm text-[#63766b] outline-none focus:border-[#21815d]"
              >
                <option>All statuses</option>
                <option>Paid</option>
                <option>Partial</option>
                <option>Pending</option>
              </select>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[1050px] text-left">
              <thead className="bg-[#fafcfb]">
                <tr className="text-[11px] font-semibold uppercase tracking-wider text-[#93a198]">
                  <th className="px-6 py-4">Payment / farmer</th>
                  <th className="px-5 py-4">Loan account</th>
                  <th className="px-5 py-4">Amount due</th>
                  <th className="px-5 py-4">Amount paid</th>
                  <th className="px-5 py-4">Payment date</th>
                  <th className="px-5 py-4">Status</th>
                  <th className="px-5 py-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#edf1ee]">
                {filtered.map((payment) => (
                  <tr key={payment.id} className="hover:bg-[#fbfdfb]">
                    <td className="px-6 py-4">
                      <p className="text-sm font-semibold text-[#274438]">
                        {payment.farmer}
                      </p>
                      <p className="mt-1 text-xs text-[#87998e]">
                        {payment.id}
                      </p>
                    </td>
                    <td className="px-5 py-4 text-sm text-[#53695d]">
                      {payment.loanId}
                    </td>
                    <td className="px-5 py-4 text-sm text-[#53695d]">
                      {money(payment.amountDue)}
                    </td>
                    <td className="px-5 py-4 text-sm font-semibold text-[#355342]">
                      {money(payment.amountPaid)}
                    </td>
                    <td className="px-5 py-4 text-sm text-[#718379]">
                      {payment.paidDate}
                    </td>
                    <td className="px-5 py-4">
                      <span
                        className={`rounded-full px-3 py-1.5 text-xs font-medium ${statusClass(
                          payment.status
                        )}`}
                      >
                        {payment.status}
                      </span>
                    </td>
                    <td className="px-5 py-4 text-right">
                      <button
                        onClick={() => setSelected(payment)}
                        className="inline-flex items-center gap-1 rounded-lg px-3 py-2 text-xs font-semibold text-[#16734f] hover:bg-[#edf6f0]"
                      >
                        <Receipt size={15} />
                        Details
                      </button>
                    </td>
                  </tr>
                ))}

                {filtered.length === 0 && (
                  <tr>
                    <td colSpan={7} className="px-6 py-16 text-center">
                      <Receipt
                        className="mx-auto mb-3 text-[#a5b2aa]"
                        size={28}
                      />
                      <p className="text-sm font-medium text-[#52695d]">
                        No payments found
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
              Showing {filtered.length} of {payments.length} payment records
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
            Demonstration only. Recording a payment here does not transfer
            money, update a real loan balance or confirm receipt of funds.
            Production payments will require verified transactions, unique
            references, authorisation, reconciliation and an audit trail.
          </p>
        </div>
      </div>

      {showForm && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#10291f]/40 p-4 backdrop-blur-[2px]">
          <div className="w-full max-w-lg rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#edf1ee] p-6">
              <div>
                <p className="text-xs text-[#94a49b]">Collections</p>
                <h3 className="mt-1 text-lg font-semibold">
                  Record a payment
                </h3>
              </div>
              <button
                onClick={() => setShowForm(false)}
                className="rounded-lg p-2 text-[#718379] hover:bg-[#f2f6f3]"
                aria-label="Close form"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={recordPayment} className="space-y-5 p-6">
              <div>
                <label className="mb-2 block text-xs font-medium text-[#61766a]">
                  Loan account
                </label>
                <select
                  value={form.loanId}
                  onChange={(event) =>
                    setForm({ ...form, loanId: event.target.value })
                  }
                  className="h-12 w-full rounded-xl border border-[#e1eae4] bg-white px-3 text-sm outline-none focus:border-[#21815d]"
                >
                  <option value="LN-2026-001">LN-2026-001 · John Michael</option>
                  <option value="LN-2026-002">LN-2026-002 · Grace Joseph</option>
                  <option value="LN-2026-005">LN-2026-005 · David Charles</option>
                  <option value="LN-2026-006">LN-2026-006 · Sarah Daniel</option>
                </select>
              </div>

              <div>
                <label className="mb-2 block text-xs font-medium text-[#61766a]">
                  Amount received (TZS)
                </label>
                <input
                  type="number"
                  min="1"
                  step="1"
                  required
                  value={form.amount}
                  onChange={(event) =>
                    setForm({ ...form, amount: event.target.value })
                  }
                  placeholder="e.g. 150000"
                  className="h-12 w-full rounded-xl border border-[#e1eae4] px-3 text-sm outline-none focus:border-[#21815d]"
                />
              </div>

              <div>
                <label className="mb-2 block text-xs font-medium text-[#61766a]">
                  Payment method
                </label>
                <select
                  value={form.method}
                  onChange={(event) =>
                    setForm({ ...form, method: event.target.value })
                  }
                  className="h-12 w-full rounded-xl border border-[#e1eae4] bg-white px-3 text-sm outline-none focus:border-[#21815d]"
                >
                  <option>Mobile money</option>
                  <option>Bank transfer</option>
                  <option>Cash</option>
                  <option>Other</option>
                </select>
              </div>

              <div>
                <label className="mb-2 block text-xs font-medium text-[#61766a]">
                  Transaction reference (optional)
                </label>
                <input
                  value={form.reference}
                  onChange={(event) =>
                    setForm({ ...form, reference: event.target.value })
                  }
                  placeholder="Enter transaction reference"
                  className="h-12 w-full rounded-xl border border-[#e1eae4] px-3 text-sm outline-none focus:border-[#21815d]"
                />
              </div>

              <div>
                <label className="mb-2 block text-xs font-medium text-[#61766a]">
                  Payment date
                </label>
                <input
                  type="date"
                  required
                  value={form.date}
                  onChange={(event) =>
                    setForm({ ...form, date: event.target.value })
                  }
                  className="h-12 w-full rounded-xl border border-[#e1eae4] px-3 text-sm outline-none focus:border-[#21815d]"
                />
              </div>

              <div className="rounded-xl bg-[#f0f6f2] p-3 text-xs leading-5 text-[#71877a]">
                This form creates a local demonstration record only. It does
                not verify funds or change the actual loan balance.
              </div>

              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={() => setShowForm(false)}
                  className="flex-1 rounded-xl border border-[#e1eae4] px-4 py-3 text-sm font-semibold text-[#61766a]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 rounded-xl bg-[#106e4d] px-4 py-3 text-sm font-semibold text-white hover:bg-[#0b593d]"
                >
                  Save demonstration payment
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {selected && (
        <div className="fixed inset-0 z-40 flex justify-end bg-[#10291f]/35 backdrop-blur-[2px]">
          <div className="h-full w-full max-w-md overflow-y-auto bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#edf1ee] p-6">
              <div>
                <p className="text-xs text-[#94a49b]">Payment record</p>
                <h3 className="mt-1 font-semibold">{selected.id}</h3>
              </div>
              <button
                onClick={() => setSelected(null)}
                className="rounded-lg p-2 text-[#718379] hover:bg-[#f2f6f3]"
                aria-label="Close payment details"
              >
                <X size={20} />
              </button>
            </div>

            <div className="space-y-6 p-6">
              <div>
                <span
                  className={`rounded-full px-3 py-1.5 text-xs font-medium ${statusClass(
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

              <div className="rounded-xl bg-[#f0f6f2] p-5">
                <p className="text-xs text-[#83978b]">Amount recorded</p>
                <p className="mt-2 text-2xl font-bold text-[#1b6848]">
                  {money(selected.amountPaid)}
                </p>
              </div>

              <div className="space-y-4">
                <Info
                  icon={<CreditCard size={16} />}
                  label="Loan account"
                  value={selected.loanId}
                />
                <Info
                  icon={<UserRound size={16} />}
                  label="Farmer"
                  value={selected.farmer}
                />
                <Info
                  icon={<CalendarDays size={16} />}
                  label="Due date"
                  value={selected.dueDate}
                />
                <Info
                  icon={<CalendarDays size={16} />}
                  label="Payment date"
                  value={selected.paidDate}
                />
                <Info
                  icon={<Wallet size={16} />}
                  label="Amount due"
                  value={money(selected.amountDue)}
                />
                <Info
                  icon={<CheckCircle2 size={16} />}
                  label="Amount paid"
                  value={money(selected.amountPaid)}
                />
                <Info
                  icon={<CreditCard size={16} />}
                  label="Payment method"
                  value={selected.method}
                />
              </div>

              <button
                onClick={() => downloadReceipt(selected)}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#106e4d] px-4 py-3 text-sm font-semibold text-white hover:bg-[#0b593d]"
              >
                <Download size={17} />
                Download demonstration receipt
              </button>

              <p className="text-center text-[11px] leading-5 text-[#9aa79f]">
                This receipt is a demonstration document, not proof of a
                verified financial transaction.
              </p>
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

function Info({
  icon,
  label,
  value,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
}) {
  return (
    <div className="flex items-center justify-between gap-3 border-b border-[#edf1ee] pb-3">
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

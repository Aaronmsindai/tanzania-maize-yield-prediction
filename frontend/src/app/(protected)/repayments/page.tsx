"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
 ArrowLeft, Search, Wallet, CalendarDays, AlertTriangle,
  CheckCircle2, Receipt, X,
 Download, Plus, RefreshCw,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import LogoutButton from "@/components/auth/logout-button";
import { useOrganisation } from "@/components/organisations/organisation-provider";
import AlignmentBanner from "@/components/seasonal/alignment-banner";

type LoanRow = {
  id: number;
  farmer_id: number;
  status: string;
};

type FarmerRow = {
  id: number;
  farmer_code: string;
  full_name: string;
  region: string | null;
};

type ScheduleRow = {
  id: number;
  loan_id: number;
  installment_no: number;
  due_date: string;
  amount_due: number;
  amount_paid: number | null;
  status: string;
};

type TransactionRow = {
  id: number;
  loan_id: number;
  schedule_id: number | null;
  amount: number;
  payment_date: string;
  reference: string | null;
  notes: string | null;
  recorded_by: string | null;
  payment_method: string | null;
};

type Repayment = {
  id: number;
  scheduleId: number;
  loanId: number;
  farmer: string;
  farmerId: string;
  region: string;
  installment: number;
  amountDue: number;
  amountPaid: number;
  remaining: number;
  dueDate: string;
  paidDate: string;
  method: string;
  status: "Paid" | "Partial" | "Pending" | "Overdue";
  transactions: TransactionRow[];
};

const money = (value: number) =>
  new Intl.NumberFormat("en-TZ", {
    style: "currency",
    currency: "TZS",
    maximumFractionDigits: 0,
  }).format(value || 0);

const dateLabel = (value: string | null | undefined) =>
  value
    ? new Date(`${value.slice(0, 10)}T00:00:00`).toLocaleDateString("en-GB", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      })
    : "—";

function statusClass(status: Repayment["status"]) {
  if (status === "Paid") return "bg-emerald-50 text-emerald-700";
  if (status === "Partial") return "bg-amber-50 text-amber-700";
  if (status === "Overdue") return "bg-red-50 text-red-700";
  return "bg-slate-100 text-slate-600";
}

function Metric({
  label, value, detail, icon, tint,
}: {
  label: string;
  value: string;
  detail: string;
  icon: React.ReactNode;
  tint: string;
}) {
  return (
    <div className="rounded-2xl border border-[#e4ebe7] bg-white p-5">
      <div className="flex items-start justify-between">
        <p className="text-sm text-[#899b90]">{label}</p>
        <div className={`flex h-10 w-10 items-center justify-center rounded-xl ${tint}`}>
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
  label, count, total, color,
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

export default function RepaymentsPage() {
  const supabase = useMemo(() => createClient(), []);
  const { organisationId, organisationName, role } = useOrganisation();

  const [repayments, setRepayments] = useState<Repayment[]>([]);
  const [transactions, setTransactions] = useState<TransactionRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [notice, setNotice] = useState("");
  const [noticeIsError, setNoticeIsError] = useState(false);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("All statuses");
  const [selected, setSelected] = useState<Repayment | null>(null);
  const [showForm, setShowForm] = useState(false);

  const [form, setForm] = useState({
    scheduleId: "",
    amount: "",
    method: "Mobile money",
    reference: "",
    date: new Date().toISOString().slice(0, 10),
    notes: "",
  });

  const canRecord = role === "ORG_ADMIN" || role === "LOAN_MANAGER";

  const loadData = useCallback(async () => {
    await Promise.resolve();
    setLoading(true);
    setLoadError("");
    setSelected(null);
    setRepayments([]);
    setTransactions([]);

    try {
      if (!organisationId) {
        throw new Error("Please select an active organisation.");
      }

      const orgId = organisationId;

      const [
        loansResult,
        farmersResult,
        schedulesResult,
        transactionsResult,
      ] = await Promise.all([
        supabase.from("loans")
          .select("id, farmer_id, status")
          .eq("organisation_id", orgId),

        supabase.from("farmers")
          .select("id, farmer_code, full_name, region")
          .eq("organisation_id", orgId),

        supabase.from("repayment_schedule")
          .select("id, loan_id, installment_no, due_date, amount_due, amount_paid, status")
          .eq("organisation_id", orgId)
          .order("due_date", { ascending: true }),

        supabase.from("loan_payments")
          .select("id, loan_id, schedule_id, amount, payment_date, reference, notes, recorded_by, payment_method")
          .eq("organisation_id", orgId)
          .order("payment_date", { ascending: false }),
      ]);

      if (loansResult.error) throw loansResult.error;
      if (farmersResult.error) throw farmersResult.error;
      if (schedulesResult.error) throw schedulesResult.error;
      if (transactionsResult.error) throw transactionsResult.error;

      const loanRows = (loansResult.data ?? []) as LoanRow[];
      const farmerRows = (farmersResult.data ?? []) as FarmerRow[];
      const scheduleRows = (schedulesResult.data ?? []) as ScheduleRow[];
      const transactionRows = (transactionsResult.data ?? []) as TransactionRow[];

      const loanMap = new Map(loanRows.map((loan) => [loan.id, loan]));
      const farmerMap = new Map(farmerRows.map((farmer) => [farmer.id, farmer]));

      const activeSchedules = scheduleRows.filter((schedule) => {
        const loan = loanMap.get(schedule.loan_id);
        return loan?.status === "ACTIVE";
      });

      const mapped = activeSchedules.map((schedule): Repayment => {
        const loan = loanMap.get(schedule.loan_id);
        const farmer = loan ? farmerMap.get(loan.farmer_id) : undefined;

        const scheduleTransactions = transactionRows.filter(
          (transaction) => transaction.schedule_id === schedule.id
        );

        const paid = Number(schedule.amount_paid ?? 0);
        const due = Number(schedule.amount_due ?? 0);
        const remaining = Math.max(0, due - paid);
        const isPastDue = schedule.due_date < new Date().toISOString().slice(0, 10);

        let status: Repayment["status"] = "Pending";
        if (remaining <= 0.01) status = "Paid";
        else if (paid > 0) status = "Partial";
        else if (isPastDue) status = "Overdue";

        return {
          id: schedule.id,
          scheduleId: schedule.id,
          loanId: schedule.loan_id,
          farmer: farmer?.full_name ?? "Farmer not found",
          farmerId: farmer?.farmer_code ?? `Farmer #${loan?.farmer_id ?? "—"}`,
          region: farmer?.region ?? "—",
          installment: schedule.installment_no,
          amountDue: due,
          amountPaid: paid,
          remaining,
          dueDate: schedule.due_date,
          paidDate: scheduleTransactions[0]?.payment_date ?? "",
          method: scheduleTransactions[0]?.payment_method ?? "—",
          status,
          transactions: scheduleTransactions,
        };
      });

      setTransactions(transactionRows);
      setRepayments(mapped);
    } catch (error) {
      console.error("Repayment records load failed:", error);
      setLoadError(
        "Unable to load repayment records. Please try refreshing the page."
      );
    } finally {
      setLoading(false);
    }
  }, [supabase, organisationId]);

  useEffect(() => {
    queueMicrotask(() => {
      void loadData();
    });
  }, [loadData]);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();

    return repayments.filter((item) => {
      const matchesSearch =
        item.farmer.toLowerCase().includes(term) ||
        item.farmerId.toLowerCase().includes(term) ||
        String(item.loanId).includes(term) ||
        String(item.scheduleId).includes(term);

      const matchesStatus =
        filter === "All statuses" || item.status === filter;

      return matchesSearch && matchesStatus;
    });
  }, [repayments, search, filter]);

  const totalCollected = transactions.reduce(
    (sum, transaction) => sum + Number(transaction.amount || 0), 0
  );
  const totalDue = repayments.reduce((sum, item) => sum + item.amountDue, 0);
  const pendingAmount = repayments.reduce((sum, item) => sum + item.remaining, 0);
  const paidCount = repayments.filter((item) => item.status === "Paid").length;
  const partialCount = repayments.filter((item) => item.status === "Partial").length;
  const pendingCount = repayments.filter(
    (item) => item.status === "Pending" || item.status === "Overdue"
  ).length;

  const availableSchedules = repayments.filter(
    (item) => item.remaining > 0.01
  );

  const selectedSchedule = availableSchedules.find(
    (item) => String(item.scheduleId) === form.scheduleId
  );

  function exportCsv() {
    const headings = [
      "Schedule ID", "Loan ID", "Farmer", "Farmer ID", "Installment",
      "Amount due TZS", "Amount paid TZS", "Remaining TZS",
      "Due date", "Status", "Transaction count",
    ];

    const rows = filtered.map((item) => [
      item.scheduleId, item.loanId, item.farmer, item.farmerId,
      item.installment, item.amountDue, item.amountPaid, item.remaining,
      item.dueDate, item.status, item.transactions.length,
    ]);

    const csv = [headings, ...rows]
      .map((row) =>
        row.map((value) => `"${String(value).replace(/"/g, '""')}"`).join(",")
      )
      .join("\n");

    const url = URL.createObjectURL(
      new Blob([csv], { type: "text/csv;charset=utf-8;" })
    );
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "agricredit-repayment-register.csv";
    anchor.click();
    URL.revokeObjectURL(url);
  }

  function downloadReceipt(item: Repayment) {
    const lines = [
      "AGRICREDIT PRO",
      "INTERNAL REPAYMENT LEDGER STATEMENT",
      "",
      `Schedule: ${item.scheduleId}`,
      `Loan account: ${item.loanId}`,
      `Farmer: ${item.farmer}`,
      `Farmer code: ${item.farmerId}`,
      `Instalment: ${item.installment}`,
      `Due date: ${dateLabel(item.dueDate)}`,
      `Amount due: ${money(item.amountDue)}`,
      `Amount recorded as paid: ${money(item.amountPaid)}`,
      `Outstanding: ${money(item.remaining)}`,
      `Status: ${item.status}`,
      "",
      "PAYMENT ENTRIES",
      ...item.transactions.map((transaction) =>
        [
          `Payment ID: ${transaction.id}`,
          `Date: ${dateLabel(transaction.payment_date)}`,
          `Amount: ${money(Number(transaction.amount))}`,
          `Method: ${transaction.payment_method ?? "Not specified"}`,
          `Reference: ${transaction.reference ?? "Not supplied"}`,
          "",
        ].join("\n")
      ),
      "Internal ledger record only. This document does not independently verify external settlement.",
    ];

    const url = URL.createObjectURL(
      new Blob([lines.join("\n")], { type: "text/plain" })
    );
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `repayment-schedule-${item.scheduleId}.txt`;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  async function recordPayment(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    setNotice("");
    setNoticeIsError(false);

    if (!canRecord) {
      setNotice("Your role is not authorised to record repayments.");
      return;
    }

    const amount = Math.round(Number(form.amount) * 100) / 100;
    if (!form.scheduleId || !Number.isFinite(amount) || amount < 0.01) {
      setNotice("Select an instalment and enter a valid payment amount.");
      return;
    }

    if (!selectedSchedule) {
      setNotice("That instalment is no longer available. Refresh the page.");
      return;
    }

    const remaining = Math.round(selectedSchedule.remaining * 100) / 100;
    if (amount > remaining) {
      setNotice(`The amount cannot exceed the outstanding ${money(remaining)}.`);
      return;
    }

    setSaving(true);

    try {
      const { data, error } = await supabase.rpc("record_loan_payment", {
        p_schedule_id: Number(form.scheduleId),
        p_amount: amount,
        p_payment_date: form.date,
        p_payment_method: form.method,
        p_reference: form.reference.trim() || null,
        p_notes: form.notes.trim() || null,
      });

      if (error) throw error;

      setShowForm(false);
      setForm({
        scheduleId: "",
        amount: "",
        method: "Mobile money",
        reference: "",
        date: new Date().toISOString().slice(0, 10),
        notes: "",
      });
      setNoticeIsError(false);
      setNotice(`Payment record #${data} was saved successfully.`);
      await loadData();
    } catch (error) {
      console.error("Payment recording failed:", error);
      setNoticeIsError(true);
      setNotice(
        "The payment could not be recorded. Please verify the details and try again."
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <main className="min-h-screen bg-[#f6f8f7] text-[#193b2e]">
      <header className="sticky top-0 z-20 flex h-[82px] items-center justify-between border-b border-[#e5ece8] bg-white px-5 md:px-9">
        <div className="flex items-center gap-4">
          <Link
            href="/workspace"
            aria-label="Back to dashboard"
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#e6ece8] text-[#61756a] hover:bg-[#f1f7f3]"
          >
            <ArrowLeft size={19} />
          </Link>
          <div>
            <p className="text-xs text-[#94a49b]">Workspace / Repayments</p>
            <h1 className="mt-1 text-lg font-semibold">Repayment management</h1>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <div className="hidden rounded-xl border border-[#e5ece8] px-4 py-2 text-sm text-[#718379] sm:block">
            {organisationName}
          </div>
          <LogoutButton />
        </div>
      </header>

      <div className="mx-auto max-w-[1500px] p-5 md:p-9">
        <AlignmentBanner context="loan" />
        {canRecord ? (
          <div className="mb-6 flex flex-col gap-2 rounded-2xl border border-[#e5ece8] bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-[#52645a]">
              Create due-soon and overdue repayment reminders for linked farmers and loan staff. This does not record a payment.
            </p>
            <button
              type="button"
              className="rounded-xl bg-[#172B25] px-4 py-2 text-sm font-semibold text-white"
              onClick={() => {
                void (async () => {
                  if (!organisationId) return;
                  const supabase = createClient();
                  const { data, error } = await supabase.rpc("create_repayment_reminders", {
                    p_organisation_id: organisationId,
                  });
                  if (error) {
                    setNoticeIsError(true);
                    setNotice(error.message || "Unable to create repayment reminders.");
                    return;
                  }
                  setNoticeIsError(false);
                  setNotice(`${Number(data ?? 0)} repayment reminder(s) created.`);
                })();
              }}
            >
              Create repayment reminders
            </button>
          </div>
        ) : null}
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
              Live repayment schedules and recorded payment transactions.
            </p>
          </div>

          <div className="flex flex-wrap gap-3">
            <button
              onClick={exportCsv}
              disabled={loading || filtered.length === 0}
              className="flex items-center justify-center gap-2 rounded-xl border border-[#dfe9e3] bg-white px-4 py-3 text-sm font-semibold text-[#426653] hover:bg-[#f3f8f4] disabled:opacity-50"
            >
              <Download size={17} /> Export history
            </button>
            <button
              onClick={() => setShowForm(true)}
              disabled={!canRecord || availableSchedules.length === 0 || loading}
              title={!canRecord ? "Only Organisation Admins and Loan Managers can record payments" : ""}
              className="flex items-center justify-center gap-2 rounded-xl bg-[#106e4d] px-5 py-3 text-sm font-semibold text-white shadow-sm hover:bg-[#0b593d] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Plus size={18} /> Record payment
            </button>
            <button
              onClick={() => void loadData()}
              disabled={loading}
              aria-label={loadError ? "Retry loading repayment data" : "Refresh repayment data"}
              className="flex items-center justify-center gap-2 rounded-xl border border-[#dfe9e3] bg-white px-4 py-3 text-sm font-semibold text-[#426653] hover:bg-[#f3f8f4]"
            >
              <RefreshCw size={16} className={loading ? "animate-spin" : ""} />
            </button>
          </div>
        </div>

        {notice && (
          <div
            className={`mb-5 flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm ${
              noticeIsError
                ? "border-red-200 bg-red-50 text-red-700"
                : "border-[#d8eadd] bg-[#edf7ef] text-[#28704c]"
            }`}
            role={noticeIsError ? "alert" : "status"}
          >
            {notice}
            <button onClick={() => setNotice("")} aria-label="Dismiss">
              <X size={16} />
            </button>
          </div>
        )}

        {loadError && (
          <div className="mb-5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700" role="alert">
            {loadError} Use the refresh button above to try again.
          </div>
        )}

        <section className="mb-7 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Metric
            label="Total payments collected"
            value={money(totalCollected)}
            detail={`${transactions.length} recorded transaction(s)`}
            icon={<Wallet size={20} />}
            tint="bg-[#e8f4ed] text-[#17835a]"
          />
          <Metric
            label="Scheduled amount"
            value={money(totalDue)}
            detail="Across active-loan instalments"
            icon={<CalendarDays size={20} />}
            tint="bg-[#eaf1fa] text-[#5683c1]"
          />
          <Metric
            label="Outstanding instalments"
            value={money(pendingAmount)}
            detail="Unpaid portions of active schedules"
            icon={<AlertTriangle size={20} />}
            tint="bg-[#fbf0e5] text-[#d18a3e]"
          />
          <Metric
            label="Fully paid instalments"
            value={String(paidCount)}
            detail="Schedules fully settled in the ledger"
            icon={<CheckCircle2 size={20} />}
            tint="bg-[#f1ebf8] text-[#9670b7]"
          />
        </section>

        <section className="mb-7 grid grid-cols-1 gap-4 lg:grid-cols-3">
          <div className="rounded-2xl border border-[#e4ebe7] bg-white p-5 lg:col-span-2">
            <h3 className="font-semibold">Collection overview</h3>
            <p className="mt-1 text-xs text-[#95a39b]">
              Summary of active-loan repayment schedules and recorded collections.
            </p>
            <div className="mt-7 grid grid-cols-1 gap-5 sm:grid-cols-3">
              <div>
                <p className="text-xs text-[#91a097]">Collected</p>
                <p className="mt-2 text-xl font-bold">{money(totalCollected)}</p>
              </div>
              <div>
                <p className="text-xs text-[#91a097]">Scheduled</p>
                <p className="mt-2 text-xl font-bold">{money(totalDue)}</p>
              </div>
              <div>
                <p className="text-xs text-[#91a097]">Collection ratio</p>
                <p className="mt-2 text-xl font-bold text-[#16845b]">
                  {totalDue ? `${Math.round((totalCollected / totalDue) * 100)}%` : "0%"}
                </p>
              </div>
            </div>
            <div className="mt-6 h-3 overflow-hidden rounded-full bg-[#edf2ee]">
              <div
                className="h-full rounded-full bg-[#18845a]"
                style={{
                  width: `${Math.min(100, totalDue ? (totalCollected / totalDue) * 100 : 0)}%`,
                }}
              />
            </div>
            <p className="mt-2 text-[11px] text-[#9aa79f]">
              This ratio compares recorded payments with scheduled amounts in the active-loan register.
            </p>
          </div>

          <div className="rounded-2xl border border-[#e4ebe7] bg-white p-5">
            <h3 className="font-semibold">Payment status</h3>
            <p className="mt-1 text-xs text-[#95a39b]">Breakdown of instalment records.</p>
            <div className="mt-6 space-y-5">
              <Breakdown label="Paid" count={paidCount} total={repayments.length} color="bg-emerald-500" />
              <Breakdown label="Partial" count={partialCount} total={repayments.length} color="bg-amber-400" />
              <Breakdown label="Pending / overdue" count={pendingCount} total={repayments.length} color="bg-red-400" />
            </div>
          </div>
        </section>

        <section className="overflow-hidden rounded-2xl border border-[#e4ebe7] bg-white">
          <div className="flex flex-col justify-between gap-4 border-b border-[#edf1ee] p-5 lg:flex-row lg:items-center">
            <div>
              <h3 className="font-semibold">Repayment register</h3>
              <p className="mt-1 text-xs text-[#95a39b]">
                Each row represents an instalment. Open details to inspect its payment transactions.
              </p>
            </div>
            <div className="flex flex-col gap-3 sm:flex-row">
              <div className="relative sm:w-[270px]">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-[#98a69e]" size={17} />
                <input
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Search farmer, loan or schedule..."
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
                <option>Overdue</option>
              </select>
            </div>
          </div>

          {loading ? (
            <div className="p-12 text-center text-sm text-[#718379]">Loading repayment records…</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[1050px] text-left">
                <thead className="bg-[#fafcfb]">
                  <tr className="text-[11px] font-semibold uppercase tracking-wider text-[#93a198]">
                    <th className="px-6 py-4">Instalment / farmer</th>
                    <th className="px-5 py-4">Loan account</th>
                    <th className="px-5 py-4">Amount due</th>
                    <th className="px-5 py-4">Amount paid</th>
                    <th className="px-5 py-4">Due date</th>
                    <th className="px-5 py-4">Status</th>
                    <th className="px-5 py-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#edf1ee]">
                  {filtered.map((item) => (
                    <tr key={item.scheduleId} className="hover:bg-[#fbfdfb]">
                      <td className="px-6 py-4">
                        <p className="text-sm font-semibold text-[#274438]">{item.farmer}</p>
                        <p className="mt-1 text-xs text-[#91a097]">
                          {item.farmerId} · Instalment {item.installment}
                        </p>
                      </td>
                      <td className="px-5 py-4 text-sm text-[#61766a]">LN-{item.loanId}</td>
                      <td className="px-5 py-4 text-sm text-[#61766a]">{money(item.amountDue)}</td>
                      <td className="px-5 py-4 text-sm font-semibold text-[#355342]">{money(item.amountPaid)}</td>
                      <td className="px-5 py-4 text-sm text-[#718379]">{dateLabel(item.dueDate)}</td>
                      <td className="px-5 py-4">
                        <span className={`rounded-full px-3 py-1.5 text-xs font-medium ${statusClass(item.status)}`}>
                          {item.status}
                        </span>
                      </td>
                      <td className="px-5 py-4 text-right">
                        <button
                          onClick={() => setSelected(item)}
                          className="inline-flex items-center gap-1 rounded-lg px-3 py-2 text-xs font-semibold text-[#16734f] hover:bg-[#edf6f0]"
                        >
                          <Receipt size={15} /> Details
                        </button>
                      </td>
                    </tr>
                  ))}
                  {filtered.length === 0 && (
                    <tr>
                      <td colSpan={7} className="px-6 py-16 text-center">
                        <Receipt className="mx-auto mb-3 text-[#a5b2aa]" size={28} />
                        <p className="text-sm font-medium text-[#52695d]">No repayment schedules found</p>
                        <p className="mt-1 text-xs text-[#98a69e]">
                          {repayments.length === 0
                            ? "There are no schedules for active loans in this organisation."
                            : "Try a different search or status filter."}
                        </p>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}

          <div className="flex flex-col justify-between gap-2 border-t border-[#edf1ee] px-6 py-4 text-xs text-[#91a097] sm:flex-row">
            <span>Showing {filtered.length} of {repayments.length} instalments</span>
            <span>Live organisation records · Supabase</span>
          </div>
        </section>

        <div className="mt-5 flex items-start gap-3 rounded-xl border border-[#e4ece6] bg-[#f0f6f2] p-4">
          <AlertTriangle className="mt-0.5 shrink-0 text-[#438361]" size={17} />
          <p className="text-xs leading-5 text-[#71877a]">
            Payments entered here are internal records of amounts reported as received.
            AgriCredit Pro does not transfer money or independently verify mobile-money,
            bank or cash settlement. Reconcile each entry against the relevant provider or
            institution records.
          </p>
        </div>
      </div>

      {showForm && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#10291f]/40 p-4 backdrop-blur-[2px]">
          <div className="w-full max-w-lg rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#edf1ee] p-6">
              <div>
                <p className="text-xs text-[#94a49b]">Collections</p>
                <h3 className="mt-1 text-lg font-semibold">Record a payment</h3>
              </div>
              <button
                onClick={() => setShowForm(false)}
                disabled={saving}
                className="rounded-lg p-2 text-[#718379] hover:bg-[#f2f6f3] disabled:opacity-50"
                aria-label="Close form"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={recordPayment} className="space-y-5 p-6">
              <div>
                <label className="mb-2 block text-xs font-medium text-[#61766a]">
                  Outstanding instalment
                </label>
                <select
                  required
                  value={form.scheduleId}
                  onChange={(event) => setForm({ ...form, scheduleId: event.target.value })}
                  className="h-12 w-full rounded-xl border border-[#e1eae4] bg-white px-3 text-sm outline-none focus:border-[#21815d]"
                >
                  <option value="">Select an instalment</option>
                  {availableSchedules.map((item) => (
                    <option key={item.scheduleId} value={item.scheduleId}>
                      Loan #{item.loanId} · {item.farmer} · Instalment {item.installment} · Outstanding {money(item.remaining)}
                    </option>
                  ))}
                </select>
                {selectedSchedule && (
                  <p className="mt-2 text-xs text-[#71877a]">
                    Remaining instalment balance: <strong>{money(selectedSchedule.remaining)}</strong>
                  </p>
                )}
              </div>

              <div>
                <label className="mb-2 block text-xs font-medium text-[#61766a]">
                  Amount received (TZS)
                </label>
                <input
                  type="number"
                  min="0.01"
                  step="0.01"
                  max={selectedSchedule?.remaining}
                  required
                  value={form.amount}
                  onChange={(event) => setForm({ ...form, amount: event.target.value })}
                  placeholder="Enter amount received"
                  className="h-12 w-full rounded-xl border border-[#e1eae4] px-3 text-sm outline-none focus:border-[#21815d]"
                />
              </div>

              <div>
                <label className="mb-2 block text-xs font-medium text-[#61766a]">Payment method</label>
                <select
                  value={form.method}
                  onChange={(event) => setForm({ ...form, method: event.target.value })}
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
                  onChange={(event) => setForm({ ...form, reference: event.target.value })}
                  placeholder="Enter transaction reference"
                  className="h-12 w-full rounded-xl border border-[#e1eae4] px-3 text-sm outline-none focus:border-[#21815d]"
                />
              </div>

              <div>
                <label className="mb-2 block text-xs font-medium text-[#61766a]">Payment date</label>
                <input
                  type="date"
                  required
                  value={form.date}
                  onChange={(event) => setForm({ ...form, date: event.target.value })}
                  className="h-12 w-full rounded-xl border border-[#e1eae4] px-3 text-sm outline-none focus:border-[#21815d]"
                />
              </div>

              <div>
                <label className="mb-2 block text-xs font-medium text-[#61766a]">Notes (optional)</label>
                <textarea
                  value={form.notes}
                  onChange={(event) => setForm({ ...form, notes: event.target.value })}
                  rows={2}
                  className="w-full rounded-xl border border-[#e1eae4] px-3 py-2 text-sm outline-none focus:border-[#21815d]"
                />
              </div>

              <div className="rounded-xl bg-[#f0f6f2] p-3 text-xs leading-5 text-[#71877a]">
                This records a payment entry and updates the selected instalment balance.
                It does not transfer funds or independently verify settlement.
              </div>

              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={() => setShowForm(false)}
                  disabled={saving}
                  className="flex-1 rounded-xl border border-[#e1eae4] px-4 py-3 text-sm font-semibold text-[#61766a] disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving || !canRecord}
                  className="flex-1 rounded-xl bg-[#106e4d] px-4 py-3 text-sm font-semibold text-white hover:bg-[#0b593d] disabled:opacity-60"
                >
                  {saving ? "Saving…" : "Save payment record"}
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
                <p className="text-xs text-[#94a49b]">Instalment details</p>
                <h3 className="mt-1 font-semibold">Schedule #{selected.scheduleId}</h3>
              </div>
              <button
                onClick={() => setSelected(null)}
                className="rounded-lg p-2 text-[#718379] hover:bg-[#f2f6f3]"
                aria-label="Close details"
              >
                <X size={20} />
              </button>
            </div>

            <div className="space-y-6 p-6">
              <div>
                <span className={`rounded-full px-3 py-1.5 text-xs font-medium ${statusClass(selected.status)}`}>
                  {selected.status}
                </span>
                <h4 className="mt-4 text-xl font-semibold">{selected.farmer}</h4>
                <p className="mt-1 text-xs text-[#91a097]">{selected.farmerId}</p>
              </div>

              <div className="rounded-xl bg-[#f0f6f2] p-5">
                <p className="text-xs text-[#83978b]">Outstanding balance</p>
                <p className="mt-2 text-2xl font-bold text-[#1b6848]">
                  {money(selected.remaining)}
                </p>
              </div>

              <div className="space-y-4">
                {[
                  ["Loan account", `LN-${selected.loanId}`],
                  ["Instalment", String(selected.installment)],
                  ["Due date", dateLabel(selected.dueDate)],
                  ["Amount due", money(selected.amountDue)],
                  ["Amount paid", money(selected.amountPaid)],
                  ["Outstanding", money(selected.remaining)],
                  ["Recorded transactions", String(selected.transactions.length)],
                ].map(([label, value]) => (
                  <div key={label} className="flex items-center justify-between gap-3 border-b border-[#edf1ee] pb-3">
                    <span className="text-xs text-[#87998e]">{label}</span>
                    <span className="text-right text-xs font-medium text-[#536b5d]">{value}</span>
                  </div>
                ))}
              </div>

              <div>
                <h4 className="mb-3 text-sm font-semibold">Recorded payment transactions</h4>
                {selected.transactions.length === 0 ? (
                  <p className="rounded-xl bg-[#f7f9f7] p-4 text-xs text-[#87998e]">
                    No payment transactions have been recorded against this instalment.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {selected.transactions.map((transaction) => (
                      <div key={transaction.id} className="rounded-xl border border-[#e5ece8] p-4">
                        <div className="flex items-center justify-between gap-3">
                          <span className="text-xs font-semibold text-[#355342]">
                            Payment #{transaction.id}
                          </span>
                          <span className="text-sm font-bold text-[#1b6848]">
                            {money(Number(transaction.amount))}
                          </span>
                        </div>
                        <p className="mt-2 text-xs text-[#87998e]">
                          {dateLabel(transaction.payment_date)} · {transaction.payment_method ?? "Method not specified"}
                        </p>
                        {transaction.reference && (
                          <p className="mt-1 text-xs text-[#87998e]">
                            Reference: {transaction.reference}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <button
                onClick={() => downloadReceipt(selected)}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#106e4d] px-4 py-3 text-sm font-semibold text-white hover:bg-[#0b593d]"
              >
                <Download size={17} /> Download ledger statement
              </button>

              <p className="text-center text-[11px] leading-5 text-[#9aa79f]">
                Internal ledger statement only. Not independent proof of external payment settlement.
              </p>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}

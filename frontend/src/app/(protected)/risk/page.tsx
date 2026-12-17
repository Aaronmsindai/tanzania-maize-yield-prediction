"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft, Search, AlertTriangle, ShieldAlert, Activity,
  Clock3, Download, MapPin, Sprout, CalendarDays,
  ClipboardCheck, BellRing, Filter, RefreshCw, X, Eye
} from "lucide-react";
import LogoutButton from "@/components/auth/logout-button";
import { createClient } from "@/lib/supabase/client";

type RiskLevel = "Critical" | "High" | "Medium" | "Low";

type RiskCase = {
  id: string;
  farmer: string;
  farmerId: string;
  loanId: string;
  region: string;
  crop: string;
  principal: number;
  outstanding: number;
  overdueAmount: number;
  partialInstalments: number;
  upcoming7Amount: number;
  upcoming30Amount: number;
  upcoming60Amount: number;
  daysOverdue: number;
  daysToNextDue: number | null;
  missedPayments: number;
  risk: RiskLevel;
  alert: string;
  recommendation: string;
  lastPayment: string;
  nextDue: string;
  status: string;
};

type LoanRow = {
  id: number;
  farmer_id: number;
  principal: number;
  total_repayment: number;
  status: string;
  organisation_id: string;
};

type FarmerRow = {
  id: number;
  farmer_code: string | null;
  full_name: string | null;
  region: string | null;
  primary_crop: string | null;
};

type ScheduleRow = {
  id: number;
  loan_id: number;
  installment_no: number;
  due_date: string;
  amount_due: number;
  amount_paid: number;
  status: string;
};

type PaymentRow = {
  id: number;
  loan_id: number;
  schedule_id: number | null;
  amount: number;
  payment_date: string;
};

const money = (amount: number) =>
  new Intl.NumberFormat("en-TZ", {
    style: "currency",
    currency: "TZS",
    maximumFractionDigits: 0,
  }).format(amount);

function localDateString(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function dateDifference(from: string, to: string) {
  const [fy, fm, fd] = from.split("-").map(Number);
  const [ty, tm, td] = to.split("-").map(Number);
  const first = Date.UTC(fy, fm - 1, fd);
  const second = Date.UTC(ty, tm - 1, td);
  return Math.round((second - first) / 86400000);
}

function formatDate(value: string) {
  if (!value) return "—";
  const [year, month, day] = value.slice(0, 10).split("-").map(Number);
  if (!year || !month || !day) return "—";
  return new Date(year, month - 1, day).toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function riskStyle(risk: RiskLevel) {
  const styles: Record<RiskLevel, string> = {
    Critical: "bg-red-50 text-red-700 border-red-100",
    High: "bg-orange-50 text-orange-700 border-orange-100",
    Medium: "bg-amber-50 text-amber-700 border-amber-100",
    Low: "bg-emerald-50 text-emerald-700 border-emerald-100",
  };
  return styles[risk];
}

function classifyRisk(daysOverdue: number, missedPayments: number, daysToNextDue: number | null): RiskLevel {
  if (daysOverdue >= 30 || missedPayments >= 3) return "Critical";
  if (daysOverdue > 0 || missedPayments >= 2) return "High";
  if (daysToNextDue !== null && daysToNextDue <= 30) return "Medium";
  return "Low";
}

function riskMessage(risk: RiskLevel, daysOverdue: number, daysToNextDue: number | null) {
  if (risk === "Critical") {
    return {
      alert: "Significant repayment arrears",
      recommendation: "Prioritise officer contact, confirm the farmer's circumstances and document a repayment recovery plan.",
    };
  }
  if (risk === "High") {
    return {
      alert: "Overdue repayment detected",
      recommendation: "Contact the farmer promptly, establish the reason for the missed instalment and agree on a follow-up.",
    };
  }
  if (risk === "Medium") {
    return {
      alert: daysToNextDue !== null && daysToNextDue <= 30
        ? "Repayment due within 30 days"
        : "Monitor repayment activity",
      recommendation: "Send a timely repayment reminder and monitor the account before the next due date.",
    };
  }
  return {
    alert: "Routine monitoring",
    recommendation: "Continue normal repayment monitoring and review the account at its next scheduled instalment.",
  };
}

export default function RiskPage() {
  const [cases, setCases] = useState<RiskCase[]>([]);
  const [organisationName, setOrganisationName] = useState("Your organisation");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("All risks");
  const [selected, setSelected] = useState<RiskCase | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const loadRiskData = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);

    setError("");
    const supabase = createClient();

    try {
      const { data: authData, error: authError } = await supabase.auth.getUser();
      if (authError) throw authError;
      if (!authData.user) throw new Error("Your session has expired. Please sign in again.");

      const { data: membership, error: membershipError } = await supabase
        .from("organisation_members")
        .select("organisation_id, role, status")
        .eq("user_id", authData.user.id)
        .eq("status", "ACTIVE")
        .maybeSingle();

      if (membershipError) throw membershipError;
      if (!membership?.organisation_id) {
        throw new Error("No active organisation membership was found for your account.");
      }

      const organisationId = membership.organisation_id;

      const [
        organisationResult,
        loansResult,
        farmersResult,
        schedulesResult,
        paymentsResult,
      ] = await Promise.all([
        supabase
          .from("organisations")
          .select("name")
          .eq("id", organisationId)
          .maybeSingle(),
        supabase
          .from("loans")
          .select("id, farmer_id, principal, total_repayment, status, organisation_id")
          .eq("organisation_id", organisationId)
          .order("id", { ascending: false }),
        supabase
          .from("farmers")
          .select("id, farmer_code, full_name, region, primary_crop")
          .eq("organisation_id", organisationId),
        supabase
          .from("repayment_schedule")
          .select("id, loan_id, installment_no, due_date, amount_due, amount_paid, status")
          .eq("organisation_id", organisationId),
        supabase
          .from("loan_payments")
          .select("id, loan_id, schedule_id, amount, payment_date")
          .eq("organisation_id", organisationId),
      ]);

      if (organisationResult.error) throw organisationResult.error;
      if (loansResult.error) throw loansResult.error;
      if (farmersResult.error) throw farmersResult.error;
      if (schedulesResult.error) throw schedulesResult.error;
      if (paymentsResult.error) throw paymentsResult.error;

      setOrganisationName(organisationResult.data?.name || "Your organisation");

      const loans = (loansResult.data || []) as LoanRow[];
      const farmers = (farmersResult.data || []) as FarmerRow[];
      const schedules = (schedulesResult.data || []) as ScheduleRow[];
      const payments = (paymentsResult.data || []) as PaymentRow[];

      const farmerMap = new Map(farmers.map(farmer => [String(farmer.id), farmer]));
      const today = localDateString();

      const activeLoans = loans.filter(
        loan => String(loan.status).toUpperCase() === "ACTIVE"
      );

      const mappedCases: RiskCase[] = activeLoans.map(loan => {
        const farmer = farmerMap.get(String(loan.farmer_id));
        const loanSchedules = schedules.filter(
          schedule => schedule.loan_id === loan.id
        );
        const loanPayments = payments.filter(
          payment => payment.loan_id === loan.id
        );

        const totalPaid = loanPayments.reduce(
          (sum, payment) => sum + Number(payment.amount || 0),
          0
        );

        const outstanding = Math.max(
          Number(loan.total_repayment || 0) - totalPaid,
          0
        );

        const overdueSchedules = loanSchedules.filter(schedule => {
          const remaining = Math.max(
            Number(schedule.amount_due || 0) - Number(schedule.amount_paid || 0),
            0
          );
          return remaining > 0 && schedule.due_date < today;
        });

        const daysOverdue = overdueSchedules.reduce((maximum, schedule) => {
          return Math.max(maximum, dateDifference(schedule.due_date, today));
        }, 0);

        const missedPayments = overdueSchedules.length;

        const overdueAmount = overdueSchedules.reduce((sum, schedule) => {
          return sum + Math.max(
            Number(schedule.amount_due || 0) - Number(schedule.amount_paid || 0),
            0
          );
        }, 0);

        const partialInstalments = loanSchedules.filter(schedule => {
          const paid = Number(schedule.amount_paid || 0);
          const remaining = Number(schedule.amount_due || 0) - paid;
          return paid > 0 && remaining > 0;
        }).length;

        const upcomingSchedules = loanSchedules
          .filter(schedule => {
            const remaining = Number(schedule.amount_due || 0) - Number(schedule.amount_paid || 0);
            return remaining > 0 && schedule.due_date >= today;
          })
          .sort((a, b) => a.due_date.localeCompare(b.due_date));

        const upcomingAmountWithin = (days: number) =>
          upcomingSchedules.reduce((sum, schedule) => {
            const daysUntilDue = dateDifference(today, schedule.due_date);
            if (daysUntilDue < 0 || daysUntilDue > days) return sum;

            return sum + Math.max(
              Number(schedule.amount_due || 0) - Number(schedule.amount_paid || 0),
              0
            );
          }, 0);

        const upcoming7Amount = upcomingAmountWithin(7);
        const upcoming30Amount = upcomingAmountWithin(30);
        const upcoming60Amount = upcomingAmountWithin(60);

        const nextSchedule = upcomingSchedules[0];
        const daysToNextDue = nextSchedule
          ? dateDifference(today, nextSchedule.due_date)
          : null;

        const risk = classifyRisk(daysOverdue, missedPayments, daysToNextDue);
        const message = riskMessage(risk, daysOverdue, daysToNextDue);

        const lastPayment = [...loanPayments]
          .sort((a, b) => b.payment_date.localeCompare(a.payment_date))[0];

        return {
          id: `RISK-${loan.id}`,
          farmer: farmer?.full_name || `Farmer #${loan.farmer_id}`,
          farmerId: farmer?.farmer_code || String(loan.farmer_id),
          loanId: `LN-${loan.id}`,
          region: farmer?.region || "Not recorded",
          crop: farmer?.primary_crop || "Not recorded",
          principal: Number(loan.principal || 0),
          outstanding,
          overdueAmount,
          partialInstalments,
          upcoming7Amount,
          upcoming30Amount,
          upcoming60Amount,
          daysOverdue,
          daysToNextDue,
          missedPayments,
          risk,
          alert: message.alert,
          recommendation: message.recommendation,
          lastPayment: lastPayment?.payment_date || "",
          nextDue: nextSchedule?.due_date || "",
          status: loan.status,
        };
      });

      setCases(mappedCases);
    } catch (err) {
      console.error("Risk monitoring load error:", err);
      setError(err instanceof Error ? err.message : "Unable to load risk monitoring data.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadRiskData();
  }, [loadRiskData]);

  const criticalCount = cases.filter(c => c.risk === "Critical").length;
  const highCount = cases.filter(c => c.risk === "High").length;
  const mediumCount = cases.filter(c => c.risk === "Medium").length;
  const lowCount = cases.filter(c => c.risk === "Low").length;
  const overdueCount = cases.filter(c => c.daysOverdue > 0).length;
  const totalOutstanding = cases.reduce((sum, c) => sum + c.outstanding, 0);
  const totalOverdueBalance = cases.reduce((sum, c) => sum + c.overdueAmount, 0);
  const upcoming7Total = cases.reduce((sum, c) => sum + c.upcoming7Amount, 0);
  const upcoming30Total = cases.reduce((sum, c) => sum + c.upcoming30Amount, 0);
  const upcoming60Total = cases.reduce((sum, c) => sum + c.upcoming60Amount, 0);
  const overdueExposureRatio = totalOutstanding > 0
    ? (totalOverdueBalance / totalOutstanding) * 100
    : 0;

  const totalAtRisk = cases
    .filter(c => c.risk === "Critical" || c.risk === "High")
    .reduce((sum, c) => sum + c.outstanding, 0);

  const filtered = useMemo(() => {
    const query = search.toLowerCase().trim();

    return cases.filter(c => {
      const matchesSearch =
        c.farmer.toLowerCase().includes(query) ||
        c.loanId.toLowerCase().includes(query) ||
        c.farmerId.toLowerCase().includes(query) ||
        c.region.toLowerCase().includes(query);

      return matchesSearch && (filter === "All risks" || c.risk === filter);
    });
  }, [cases, search, filter]);

  function exportCsv() {
    const headings = [
      "Loan ID", "Farmer", "Farmer ID", "Region", "Crop",
      "Principal TZS", "Outstanding TZS", "Overdue Balance TZS",
      "Days Overdue", "Overdue Instalments", "Partial Instalments",
      "Risk Level", "Alert",
      "Last Payment", "Next Due Date", "Recommendation",
    ];

    const rows = filtered.map(c => [
      c.loanId, c.farmer, c.farmerId, c.region, c.crop,
      c.principal, c.outstanding, c.overdueAmount, c.daysOverdue,
      c.missedPayments, c.partialInstalments, c.risk, c.alert,
      c.lastPayment, c.nextDue, c.recommendation,
    ]);

    const csv = [headings, ...rows]
      .map(row => row.map(value =>
        `"${String(value ?? "").replace(/"/g, '""')}"`
      ).join(","))
      .join("\n");

    const url = URL.createObjectURL(
      new Blob([csv], { type: "text/csv;charset=utf-8;" })
    );
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "agricredit-live-risk-register.csv";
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
            <p className="text-xs text-[#94a49b]">Workspace / Risk monitoring</p>
            <h1 className="mt-1 text-lg font-semibold">Risk monitoring</h1>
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
        <div className="mb-8 flex flex-col justify-between gap-5 lg:flex-row lg:items-end">
          <div>
            <div className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.17em] text-[#84998d]">
              <span className="h-2 w-2 rounded-full bg-red-500" />
              Portfolio protection
            </div>
            <h2 className="text-3xl font-bold tracking-tight md:text-[34px]">
              Risk monitoring
            </h2>
            <p className="mt-2 text-sm text-[#87978e]">
              Live repayment monitoring and early-warning indicators for active loans.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => void loadRiskData(true)}
              disabled={loading || refreshing}
              className="flex items-center justify-center gap-2 rounded-xl border border-[#dfe9e3] bg-white px-4 py-3 text-sm font-semibold text-[#426653] hover:bg-[#f3f8f4] disabled:opacity-50"
            >
              <RefreshCw size={16} className={refreshing ? "animate-spin" : ""} />
              Refresh
            </button>
            <button
              onClick={exportCsv}
              disabled={loading || filtered.length === 0}
              className="flex items-center justify-center gap-2 rounded-xl border border-[#dfe9e3] bg-white px-4 py-3 text-sm font-semibold text-[#426653] hover:bg-[#f3f8f4] disabled:opacity-50"
            >
              <Download size={17} />
              Export risk register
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

        {error && (
          <div className="mb-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            <p className="font-semibold">Unable to load risk data</p>
            <p className="mt-1">{error}</p>
            <button
              onClick={() => void loadRiskData(true)}
              className="mt-3 font-semibold underline"
            >
              Try again
            </button>
          </div>
        )}

        <section className="mb-7 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Metric
            label="Critical risk cases"
            value={loading ? "—" : String(criticalCount)}
            detail="Immediate officer attention"
            icon={<ShieldAlert size={20} />}
            tint="red"
          />
          <Metric
            label="High risk cases"
            value={loading ? "—" : String(highCount)}
            detail="Priority follow-up required"
            icon={<AlertTriangle size={20} />}
            tint="orange"
          />
          <Metric
            label="Overdue accounts"
            value={loading ? "—" : String(overdueCount)}
            detail="Active loans with unpaid overdue instalments"
            icon={<Clock3 size={20} />}
            tint="blue"
          />
          <Metric
            label="High and critical exposure"
            value={loading ? "—" : money(totalAtRisk)}
            detail="Outstanding balance in high-risk loans"
            icon={<Activity size={20} />}
            tint="purple"
          />
        </section>

        <section className="mb-7 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <div className="rounded-2xl border border-[#e4ebe7] bg-white p-5">
            <p className="text-sm text-[#899b90]">Overdue contractual balance</p>
            <p className="mt-4 text-xl font-bold text-[#a33d36]">
              {loading ? "—" : money(totalOverdueBalance)}
            </p>
            <p className="mt-2 text-xs text-[#9aa79f]">
              Unpaid amounts on instalments past their due dates
            </p>
          </div>
          <div className="rounded-2xl border border-[#e4ebe7] bg-white p-5">
            <p className="text-sm text-[#899b90]">Outstanding portfolio</p>
            <p className="mt-4 text-xl font-bold text-[#204333]">
              {loading ? "—" : money(totalOutstanding)}
            </p>
            <p className="mt-2 text-xs text-[#9aa79f]">
              Remaining scheduled loan repayments
            </p>
          </div>
          <div className="rounded-2xl border border-[#e4ebe7] bg-white p-5">
            <p className="text-sm text-[#899b90]">Overdue exposure ratio</p>
            <p className="mt-4 text-xl font-bold text-[#a36a25]">
              {loading ? "—" : `${overdueExposureRatio.toFixed(1)}%`}
            </p>
            <p className="mt-2 text-xs text-[#9aa79f]">
              Overdue contractual balance ÷ outstanding portfolio
            </p>
          </div>
          <div className="rounded-2xl border border-[#e4ebe7] bg-white p-5">
            <p className="text-sm text-[#899b90]">Due in the next 7 days</p>
            <p className="mt-4 text-xl font-bold text-[#204333]">
              {loading ? "—" : money(upcoming7Total)}
            </p>
            <p className="mt-2 text-xs text-[#9aa79f]">
              Unpaid scheduled amounts due within 7 days
            </p>
          </div>
        </section>

        <section className="mb-7 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="rounded-2xl border border-[#e4ebe7] bg-white p-5">
            <p className="text-sm text-[#899b90]">Due in the next 30 days</p>
            <p className="mt-3 text-xl font-bold text-[#204333]">
              {loading ? "—" : money(upcoming30Total)}
            </p>
            <p className="mt-2 text-xs text-[#9aa79f]">
              Includes amounts due within the next 7 days
            </p>
          </div>
          <div className="rounded-2xl border border-[#e4ebe7] bg-white p-5">
            <p className="text-sm text-[#899b90]">Due in the next 60 days</p>
            <p className="mt-3 text-xl font-bold text-[#204333]">
              {loading ? "—" : money(upcoming60Total)}
            </p>
            <p className="mt-2 text-xs text-[#9aa79f]">
              Includes amounts due within the next 30 days
            </p>
          </div>
        </section>

        <section className="mb-7 grid grid-cols-1 gap-4 lg:grid-cols-3">
          <div className="rounded-2xl border border-[#e4ebe7] bg-white p-5 lg:col-span-2">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-semibold">Risk distribution</h3>
                <p className="mt-1 text-xs text-[#95a39b]">
                  Active loans grouped by current repayment indicators.
                </p>
              </div>
              <Activity className="text-[#16845b]" size={21} />
            </div>
            <div className="mt-7 space-y-5">
              <RiskBar label="Critical" count={criticalCount} total={cases.length} color="bg-red-500" />
              <RiskBar label="High" count={highCount} total={cases.length} color="bg-orange-400" />
              <RiskBar label="Medium" count={mediumCount} total={cases.length} color="bg-amber-400" />
              <RiskBar label="Low" count={lowCount} total={cases.length} color="bg-emerald-500" />
            </div>
            <p className="mt-5 text-xs text-[#95a39b]">
              {loading ? "Loading portfolio..." : `${cases.length} active loan accounts assessed.`}
            </p>
          </div>

          <div className="rounded-2xl border border-[#e4ebe7] bg-white p-5">
            <div className="flex items-center gap-2">
              <BellRing className="text-[#d28b3d]" size={20} />
              <h3 className="font-semibold">Priority alerts</h3>
            </div>
            <p className="mt-1 text-xs text-[#95a39b]">
              Accounts with the highest repayment concerns.
            </p>
            <div className="mt-5 space-y-4">
              {loading ? (
                <p className="text-sm text-[#87998e]">Loading alerts...</p>
              ) : cases
                .filter(c => c.risk === "Critical" || c.risk === "High")
                .sort((a, b) => b.daysOverdue - a.daysOverdue)
                .slice(0, 5)
                .map(c => (
                  <button
                    key={c.id}
                    onClick={() => setSelected(c)}
                    className="w-full rounded-xl border border-[#edf1ee] p-3 text-left hover:bg-[#fbfcfb]"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold">{c.farmer}</span>
                      <span className={`rounded-full px-2 py-1 text-[10px] font-semibold ${riskStyle(c.risk)}`}>
                        {c.risk}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-[#87998e]">{c.alert}</p>
                    <p className="mt-2 text-xs font-medium text-[#52715f]">
                      {c.daysOverdue > 0 ? `${c.daysOverdue} days overdue` : money(c.outstanding)}
                    </p>
                  </button>
                ))}
              {!loading && cases.filter(c => c.risk === "Critical" || c.risk === "High").length === 0 && (
                <p className="text-sm text-[#87998e]">No high-priority accounts currently identified.</p>
              )}
            </div>
          </div>
        </section>

        <section className="overflow-hidden rounded-2xl border border-[#e4ebe7] bg-white">
          <div className="flex flex-col justify-between gap-4 border-b border-[#edf1ee] p-5 lg:flex-row lg:items-center">
            <div>
              <h3 className="font-semibold">Risk case register</h3>
              <p className="mt-1 text-xs text-[#95a39b]">
                Live active loans assessed using their repayment schedules and recorded payments.
              </p>
            </div>
            <div className="flex flex-col gap-3 sm:flex-row">
              <div className="relative sm:w-[270px]">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-[#98a69e]" size={17} />
                <input
                  value={search}
                  onChange={event => setSearch(event.target.value)}
                  placeholder="Search farmer, loan or region..."
                  className="h-11 w-full rounded-xl border border-[#e5ece8] bg-[#fbfcfb] pl-10 pr-3 text-sm outline-none focus:border-[#21815d]"
                />
              </div>
              <div className="relative">
                <Filter className="absolute left-3 top-1/2 -translate-y-1/2 text-[#98a69e]" size={15} />
                <select
                  value={filter}
                  onChange={event => setFilter(event.target.value)}
                  className="h-11 rounded-xl border border-[#e5ece8] bg-white pl-9 pr-3 text-sm text-[#63766b] outline-none focus:border-[#21815d]"
                >
                  <option>All risks</option>
                  <option>Critical</option>
                  <option>High</option>
                  <option>Medium</option>
                  <option>Low</option>
                </select>
              </div>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[1100px] text-left">
              <thead className="bg-[#fafcfb]">
                <tr className="text-[11px] font-semibold uppercase tracking-wider text-[#93a198]">
                  <th className="px-6 py-4">Farmer / account</th>
                  <th className="px-5 py-4">Loan</th>
                  <th className="px-5 py-4">Outstanding</th>
                  <th className="px-5 py-4">Overdue balance</th>
                  <th className="px-5 py-4">Overdue days</th>
                  <th className="px-5 py-4">Missed instalments</th>
                  <th className="px-5 py-4">Risk level</th>
                  <th className="px-5 py-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#edf1ee]">
                {loading ? (
                  <tr>
                    <td colSpan={8} className="px-6 py-16 text-center text-sm text-[#87998e]">
                      Loading organisation risk records...
                    </td>
                  </tr>
                ) : filtered.map(c => (
                  <tr key={c.id} className="hover:bg-[#fbfdfb]">
                    <td className="px-6 py-4">
                      <p className="text-sm font-semibold text-[#274438]">{c.farmer}</p>
                      <p className="mt-1 text-xs text-[#87998e]">{c.farmerId} · {c.region}</p>
                    </td>
                    <td className="px-5 py-4 text-sm text-[#53695d]">{c.loanId}</td>
                    <td className="px-5 py-4 text-sm font-semibold text-[#355342]">{money(c.outstanding)}</td>
                    <td className="px-5 py-4 text-sm font-semibold text-[#a34b40]">{money(c.overdueAmount)}</td>
                    <td className="px-5 py-4 text-sm text-[#53695d]">{c.daysOverdue}</td>
                    <td className="px-5 py-4 text-sm text-[#53695d]">{c.missedPayments}</td>
                    <td className="px-5 py-4">
                      <span className={`rounded-full border px-3 py-1.5 text-xs font-medium ${riskStyle(c.risk)}`}>
                        {c.risk}
                      </span>
                    </td>
                    <td className="px-5 py-4 text-right">
                      <button
                        onClick={() => setSelected(c)}
                        className="inline-flex items-center gap-1 rounded-lg px-3 py-2 text-xs font-semibold text-[#16734f] hover:bg-[#edf6f0]"
                      >
                        <Eye size={15} />
                        Review
                      </button>
                    </td>
                  </tr>
                ))}
                {!loading && filtered.length === 0 && (
                  <tr>
                    <td colSpan={8} className="px-6 py-16 text-center text-sm text-[#87998e]">
                      {cases.length === 0
                        ? "No active loans were found for this organisation."
                        : "No risk cases match your search."}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <div className="flex flex-col justify-between gap-2 border-t border-[#edf1ee] px-6 py-4 text-xs text-[#91a097] sm:flex-row">
            <span>Showing {filtered.length} of {cases.length} active loan accounts</span>
            <span>Organisation-scoped live records</span>
          </div>
        </section>

        <div className="mt-5 flex items-start gap-3 rounded-xl border border-[#e4ece6] bg-[#f0f6f2] p-4">
          <AlertTriangle className="mt-0.5 shrink-0 text-[#438361]" size={17} />
          <p className="text-xs leading-5 text-[#71877a]">
            Risk categories are rule-based early-warning indicators derived from unpaid
            instalments and due dates. Overdue exposure represents unpaid contractual
            instalment balances; it is not a principal-based regulatory PAR measure.
            These indicators are not machine-learning predictions or guarantees of
            default. Officers should investigate the underlying records before making
            lending or recovery decisions.
          </p>
        </div>
      </div>

      {selected && (
        <div className="fixed inset-0 z-40 flex justify-end bg-[#10291f]/40 backdrop-blur-[2px]">
          <button
            aria-label="Close risk details"
            className="absolute inset-0 cursor-default"
            onClick={() => setSelected(null)}
          />
          <div className="relative z-10 h-full w-full max-w-md overflow-y-auto bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#edf1ee] p-6">
              <div>
                <p className="text-xs text-[#94a49b]">Risk case review</p>
                <h3 className="mt-1 font-semibold">{selected.loanId}</h3>
              </div>
              <button onClick={() => setSelected(null)} aria-label="Close details" className="rounded-lg p-2 text-[#718379] hover:bg-[#f2f6f3]">
                <X size={20} />
              </button>
            </div>

            <div className="space-y-6 p-6">
              <div>
                <span className={`rounded-full border px-3 py-1.5 text-xs font-medium ${riskStyle(selected.risk)}`}>
                  {selected.risk} risk
                </span>
                <h4 className="mt-4 text-xl font-semibold">{selected.farmer}</h4>
                <p className="mt-1 text-xs text-[#91a097]">{selected.farmerId}</p>
              </div>

              <div className="rounded-xl bg-[#f0f6f2] p-5">
                <p className="text-xs text-[#83978b]">Outstanding balance</p>
                <p className="mt-2 text-2xl font-bold text-[#1b6848]">{money(selected.outstanding)}</p>
              </div>

              <div className="space-y-4">
                <Info icon={<ClipboardCheck size={16} />} label="Loan account" value={selected.loanId} />
                <Info icon={<MapPin size={16} />} label="Region" value={selected.region} />
                <Info icon={<Sprout size={16} />} label="Crop" value={selected.crop} />
                <Info icon={<Activity size={16} />} label="Principal" value={money(selected.principal)} />
                <Info icon={<Clock3 size={16} />} label="Days overdue" value={String(selected.daysOverdue)} />
                <Info icon={<AlertTriangle size={16} />} label="Overdue contractual balance" value={money(selected.overdueAmount)} />
                <Info icon={<AlertTriangle size={16} />} label="Overdue instalments" value={String(selected.missedPayments)} />
                <Info icon={<Activity size={16} />} label="Partially paid instalments" value={String(selected.partialInstalments)} />
                <Info icon={<CalendarDays size={16} />} label="Due within 7 days" value={money(selected.upcoming7Amount)} />
                <Info icon={<CalendarDays size={16} />} label="Due within 30 days" value={money(selected.upcoming30Amount)} />
                <Info icon={<CalendarDays size={16} />} label="Due within 60 days" value={money(selected.upcoming60Amount)} />
                <Info icon={<CalendarDays size={16} />} label="Last recorded payment" value={formatDate(selected.lastPayment)} />
                <Info icon={<CalendarDays size={16} />} label="Next instalment due" value={formatDate(selected.nextDue)} />
              </div>

              <div className="rounded-xl border border-[#e5ece8] p-4">
                <p className="text-xs font-semibold text-[#557161]">Early-warning alert</p>
                <p className="mt-2 text-sm font-medium">{selected.alert}</p>
                <p className="mt-2 text-xs leading-5 text-[#819188]">{selected.recommendation}</p>
              </div>

              <p className="text-center text-[11px] leading-5 text-[#9aa79f]">
                This indicator is calculated from the current repayment records.
                Investigate the account before taking action.
              </p>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}

function Metric({
  label, value, detail, icon, tint,
}: {
  label: string;
  value: string;
  detail: string;
  icon: React.ReactNode;
  tint: "red" | "orange" | "blue" | "purple";
}) {
  const colors = {
    red: "bg-red-50 text-red-600",
    orange: "bg-orange-50 text-orange-600",
    blue: "bg-blue-50 text-blue-600",
    purple: "bg-purple-50 text-purple-600",
  };

  return (
    <div className="rounded-2xl border border-[#e4ebe7] bg-white p-5">
      <div className="flex items-start justify-between">
        <p className="text-sm text-[#899b90]">{label}</p>
        <div className={`flex h-10 w-10 items-center justify-center rounded-xl ${colors[tint]}`}>
          {icon}
        </div>
      </div>
      <p className="mt-5 break-words text-2xl font-bold tracking-tight text-[#204333]">{value}</p>
      <p className="mt-2 text-xs text-[#9aa79f]">{detail}</p>
    </div>
  );
}

function RiskBar({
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
        <span className="text-[#6f8377]">{label}</span>
        <span className="font-semibold text-[#456151]">{count}</span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-[#edf2ee]">
        <div
          className={`h-full rounded-full ${color}`}
          style={{ width: `${total ? (count / total) * 100 : 0}%` }}
        />
      </div>
    </div>
  );
}

function Info({
  icon, label, value,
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
      <span className="text-right text-xs font-medium text-[#536b5d]">{value}</span>
    </div>
  );
}

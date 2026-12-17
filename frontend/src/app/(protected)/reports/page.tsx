"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Download,
  FileBarChart,
  TrendingUp,
  Wallet,
  Users,
  CircleDollarSign,
  RefreshCw,
} from "lucide-react";
import LogoutButton from "@/components/auth/logout-button";
import { createClient } from "@/lib/supabase/client";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  BarChart,
  Bar,
} from "recharts";

type Farmer = {
  id: number;
  farmer_code: string | null;
  full_name: string;
  region: string | null;
};

type Loan = {
  id: number;
  farmer_id: number;
  principal: number | string | null;
  total_repayment: number | string | null;
  status: string | null;
  start_date: string | null;
};

type Payment = {
  id: number;
  loan_id: number;
  amount: number | string | null;
  payment_date: string | null;
};

type Schedule = {
  id: number;
  loan_id: number;
  due_date: string | null;
  amount_due: number | string | null;
  amount_paid: number | string | null;
  status: string | null;
};

type Application = {
  id: number;
  date: string | null;
  region: string | null;
  loan_amount: number | string | null;
  workflow_status: string;
  farmer_id: number | null;
};

type MonthlyPoint = {
  month: string;
  disbursed: number;
  repaid: number;
};

type RegionalPoint = {
  region: string;
  farmers: number;
  portfolio: number;
};

const money = (value: number) =>
  `TSh ${new Intl.NumberFormat("en-TZ", { maximumFractionDigits: 0 }).format(value)}`;
const numeric = (value: number | string | null | undefined) => {
  const parsed = Number(value ?? 0);
  return Number.isFinite(parsed) ? parsed : 0;
};
const monthKey = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
const escapeCsv = (value: string | number) =>
  `"${String(value).replaceAll('"', '""')}"`;

export default function ReportsPage() {
  const supabase = useMemo(() => createClient(), []);
  const [period, setPeriod] = useState("12 months");
  const [region, setRegion] = useState("All regions");
  const [organisationName, setOrganisationName] = useState("Your organisation");
  const [farmers, setFarmers] = useState<Farmer[]>([]);
  const [loans, setLoans] = useState<Loan[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [schedules, setSchedules] = useState<Schedule[]>([]);
  const [applications, setApplications] = useState<Application[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const loadReport = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError("");

    try {
      const { data: authData, error: authError } = await supabase.auth.getUser();
      if (authError || !authData.user) throw new Error("Your session could not be verified. Please sign in again.");

      const { data: membership, error: membershipError } = await supabase
        .from("organisation_members")
        .select("organisation_id, status")
        .eq("user_id", authData.user.id)
        .eq("status", "ACTIVE")
        .maybeSingle();
      if (membershipError) throw membershipError;
      if (!membership?.organisation_id) throw new Error("No active organisation membership was found for this account.");

      const organisationId = membership.organisation_id as string;
      const [organisationResult, farmerResult, loanResult, paymentResult, scheduleResult, applicationResult] = await Promise.all([
        supabase.from("organisations").select("name").eq("id", organisationId).maybeSingle(),
        supabase.from("farmers").select("id, farmer_code, full_name, region").eq("organisation_id", organisationId),
        supabase.from("loans").select("id, farmer_id, principal, total_repayment, status, start_date").eq("organisation_id", organisationId),
        supabase.from("loan_payments").select("id, loan_id, amount, payment_date").eq("organisation_id", organisationId),
        supabase.from("repayment_schedule").select("id, loan_id, due_date, amount_due, amount_paid, status").eq("organisation_id", organisationId),
        supabase.from("loan_applications").select("id, date, region, loan_amount, workflow_status, farmer_id").eq("organisation_id", organisationId),
      ]);

      const failed = [organisationResult, farmerResult, loanResult, paymentResult, scheduleResult, applicationResult].find((result) => result.error);
      if (failed?.error) throw failed.error;

      setOrganisationName(organisationResult.data?.name || "Your organisation");
      setFarmers((farmerResult.data || []) as Farmer[]);
      setLoans((loanResult.data || []) as Loan[]);
      setPayments((paymentResult.data || []) as Payment[]);
      setSchedules((scheduleResult.data || []) as Schedule[]);
      setApplications((applicationResult.data || []) as Application[]);
    } catch (loadError) {
      console.error("Reports loading failed:", loadError);
      setError(loadError instanceof Error ? loadError.message : "Unable to load portfolio reports.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [supabase]);

  useEffect(() => {
    void loadReport();
  }, [loadReport]);

  const farmerById = useMemo(() => new Map(farmers.map((farmer) => [farmer.id, farmer])), [farmers]);
  const paymentsByLoan = useMemo(() => {
    const totals = new Map<number, number>();
    payments.forEach((payment) => totals.set(payment.loan_id, (totals.get(payment.loan_id) || 0) + numeric(payment.amount)));
    return totals;
  }, [payments]);

  const filteredLoans = useMemo(() => loans.filter((loan) => {
    if (region === "All regions") return true;
    return (farmerById.get(loan.farmer_id)?.region || "Unspecified") === region;
  }), [loans, region, farmerById]);

  const filteredLoanIds = useMemo(() => new Set(filteredLoans.map((loan) => loan.id)), [filteredLoans]);
  const activeLoans = useMemo(() => filteredLoans.filter((loan) => (loan.status || "").toUpperCase() === "ACTIVE"), [filteredLoans]);
  const totalDisbursed = useMemo(() => filteredLoans.reduce((sum, loan) => sum + numeric(loan.principal), 0), [filteredLoans]);
  const totalCollected = useMemo(() => payments.filter((payment) => filteredLoanIds.has(payment.loan_id)).reduce((sum, payment) => sum + numeric(payment.amount), 0), [payments, filteredLoanIds]);
  const outstanding = useMemo(() => filteredLoans.reduce((sum, loan) => sum + Math.max(numeric(loan.total_repayment) - (paymentsByLoan.get(loan.id) || 0), 0), 0), [filteredLoans, paymentsByLoan]);
  const financedFarmers = useMemo(() => new Set(activeLoans.map((loan) => loan.farmer_id)).size, [activeLoans]);
  const activeLoanIds = useMemo(() => new Set(activeLoans.map((loan) => loan.id)), [activeLoans]);

  const overdueLoanIds = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return new Set(schedules.filter((schedule) => {
      if (!activeLoanIds.has(schedule.loan_id) || !schedule.due_date) return false;
      const due = new Date(`${schedule.due_date}T00:00:00`);
      const remaining = Math.max(numeric(schedule.amount_due) - numeric(schedule.amount_paid), 0);
      return due < today && remaining > 0 && (schedule.status || "").toUpperCase() !== "PAID";
    }).map((schedule) => schedule.loan_id));
  }, [schedules, activeLoanIds]);

  const regionalData = useMemo<RegionalPoint[]>(() => {
    const groups = new Map<string, { farmerIds: Set<number>; portfolio: number }>();
    activeLoans.forEach((loan) => {
      const regionName = farmerById.get(loan.farmer_id)?.region || "Unspecified";
      const group = groups.get(regionName) || { farmerIds: new Set<number>(), portfolio: 0 };
      group.farmerIds.add(loan.farmer_id);
      group.portfolio += Math.max(numeric(loan.total_repayment) - (paymentsByLoan.get(loan.id) || 0), 0);
      groups.set(regionName, group);
    });
    return Array.from(groups.entries()).map(([regionName, group]) => ({
      region: regionName,
      farmers: group.farmerIds.size,
      portfolio: group.portfolio / 1_000_000,
    })).sort((a, b) => b.portfolio - a.portfolio);
  }, [activeLoans, farmerById, paymentsByLoan]);

  const monthlyData = useMemo<MonthlyPoint[]>(() => {
    const now = new Date();
    const months: MonthlyPoint[] = [];
    for (let offset = 11; offset >= 0; offset -= 1) {
      const date = new Date(now.getFullYear(), now.getMonth() - offset, 1);
      const key = monthKey(date);
      months.push({ month: date.toLocaleDateString("en-US", { month: "short", year: "2-digit" }), disbursed: 0, repaid: 0 });
      const point = months[months.length - 1] as MonthlyPoint & { key?: string };
      point.key = key;
    }
    const byKey = new Map(months.map((point) => [(point as MonthlyPoint & { key?: string }).key, point]));
    filteredLoans.forEach((loan) => {
      if (!loan.start_date) return;
      const point = byKey.get(monthKey(new Date(`${loan.start_date}T00:00:00`)));
      if (point) point.disbursed += numeric(loan.principal) / 1_000_000;
    });
    payments.filter((payment) => filteredLoanIds.has(payment.loan_id)).forEach((payment) => {
      if (!payment.payment_date) return;
      const point = byKey.get(monthKey(new Date(`${payment.payment_date}T00:00:00`)));
      if (point) point.repaid += numeric(payment.amount) / 1_000_000;
    });
    return months;
  }, [filteredLoans, filteredLoanIds, payments]);

  const visibleMonthlyData = useMemo(() => {
    if (period === "3 months") return monthlyData.slice(-3);
    if (period === "6 months") return monthlyData.slice(-6);
    return monthlyData;
  }, [monthlyData, period]);
  const applicationPerformance = useMemo(() => {
    const monthCount = period === "3 months" ? 3 : period === "6 months" ? 6 : 12;
    const now = new Date();
    const periodStart = new Date(now.getFullYear(), now.getMonth() - monthCount + 1, 1);

    const inPeriod = applications.filter((application) => {
      if (!application.date) return false;

      const date = new Date(`${application.date.slice(0, 10)}T00:00:00`);
      if (!Number.isFinite(date.getTime()) || date < periodStart || date > now) return false;

      if (region === "All regions") return true;

      const applicationRegion = application.farmer_id != null
        ? farmerById.get(application.farmer_id)?.region || application.region || "Unspecified"
        : application.region || "Unspecified";

      return applicationRegion === region;
    });

    const status = (application: Application) => application.workflow_status.toUpperCase();

    const pending = inPeriod.filter((application) =>
      ["PENDING_REVIEW", "UNDER_REVIEW", "NEEDS_INFORMATION"].includes(status(application))
    );
    const approved = inPeriod.filter((application) =>
      ["APPROVED", "DISBURSED"].includes(status(application))
    );
    const disbursed = inPeriod.filter((application) => status(application) === "DISBURSED");
    const rejected = inPeriod.filter((application) => status(application) === "REJECTED");
    const decided = approved.length + rejected.length;

    return {
      received: inPeriod.length,
      requested: inPeriod.reduce((sum, application) => sum + numeric(application.loan_amount), 0),
      pending: pending.length,
      approved: approved.length,
      disbursed: disbursed.length,
      rejected: rejected.length,
      approvalRate: decided ? (approved.length / decided) * 100 : null,
    };
  }, [applications, farmerById, period, region]);

  const availableRegions = useMemo(() => Array.from(new Set([
    ...farmers.map((farmer) => farmer.region || "Unspecified"),
    ...applications.map((application) => application.region || "Unspecified"),
  ])).sort(), [farmers, applications]);

  const reportRows = useMemo(() => [
    { name: "Total loan disbursements", value: money(totalDisbursed), detail: "Principal across recorded loans" },
    { name: "Total repayments collected", value: money(totalCollected), detail: "Recorded payment transactions" },
    { name: "Outstanding portfolio", value: money(outstanding), detail: "Remaining scheduled loan repayment" },
    { name: "Active agricultural loans", value: String(activeLoans.length), detail: "Loans with ACTIVE status" },
    { name: "Farmers financed", value: String(financedFarmers), detail: "Distinct farmers with active loans" },
    { name: "Overdue loan accounts", value: String(overdueLoanIds.size), detail: "Active loans with unpaid past-due instalments" },
  ], [totalDisbursed, totalCollected, outstanding, activeLoans.length, financedFarmers, overdueLoanIds.size]);

  const exportReport = () => {
    const rows: (string | number)[][] = [
      ["AgriCredit Pro portfolio report", organisationName],
      ["Generated", new Date().toLocaleString()],
      ["Region filter", region],
      [],
      ["Performance indicator", "Current value", "Definition"],
      ...reportRows.map((row) => [row.name, row.value, row.detail]),
      [],
      ["Application performance", "Value", "Definition"],
      ["Applications received", applicationPerformance.received, "Applications dated within the selected period"],
      ["Amount requested (TSh)", applicationPerformance.requested, "Requested loan amounts within the selected period"],
      ["Pending applications", applicationPerformance.pending, "Pending review, under review, or needs information"],
      ["Approved applications", applicationPerformance.approved, "Approved includes disbursed applications"],
      ["Disbursed applications", applicationPerformance.disbursed, "Applications with DISBURSED workflow status"],
      ["Rejected applications", applicationPerformance.rejected, "Applications with REJECTED workflow status"],
      ["Approval rate (%)", applicationPerformance.approvalRate === null ? "N/A" : applicationPerformance.approvalRate.toFixed(1), "Approved divided by approved plus rejected"],

      [],
      ["Regional portfolio", "Farmers", "Outstanding portfolio (TSh millions)"],
      ...regionalData.map((item) => [item.region, item.farmers, item.portfolio.toFixed(2)]),
      [],
      ["Monthly activity", "Disbursed (TSh millions)", "Repaid (TSh millions)"],
      ...visibleMonthlyData.map((item) => [item.month, item.disbursed.toFixed(2), item.repaid.toFixed(2)]),
    ];
    const csv = rows.map((row) => row.map((value) => escapeCsv(value ?? "")).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "agricredit-portfolio-report.csv";
    link.click();
    URL.revokeObjectURL(url);
  };

  const metrics = [
    { title: "Total disbursed", value: money(totalDisbursed), detail: "Recorded loan principal", icon: Wallet, color: "bg-[#eaf4ee] text-[#218557]" },
    { title: "Repayments collected", value: money(totalCollected), detail: "Recorded payment transactions", icon: CircleDollarSign, color: "bg-[#edf3ff] text-[#4779dc]" },
    { title: "Active farmers", value: String(financedFarmers), detail: "Farmers with active loans", icon: Users, color: "bg-[#fff5e8] text-[#db8a25]" },
    { title: "Outstanding portfolio", value: money(outstanding), detail: "Remaining repayment balance", icon: TrendingUp, color: "bg-[#f4edff] text-[#9660d5]" },
  ];

  return (
    <main className="min-h-screen bg-[#f5f8f6] text-[#193b2f]">
      <header className="flex min-h-[88px] items-center justify-between border-b border-[#e3ebe6] bg-white px-6 md:px-10">
        <div className="flex items-center gap-4">
          <Link href="/" className="flex h-11 w-11 items-center justify-center rounded-xl border border-[#dfe9e3] text-[#587366] transition hover:bg-[#f1f6f2]" aria-label="Back to dashboard">
            <ArrowLeft size={20} />
          </Link>
          <div>
            <p className="text-sm text-[#8a9d92]">Workspace / Reports</p>
            <h1 className="text-xl font-bold">Reports & Analytics</h1>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <span className="hidden rounded-xl border border-[#dfe9e3] bg-white px-4 py-3 text-sm text-[#71877b] sm:inline-flex">{organisationName}</span>
          <LogoutButton />
        </div>
      </header>

      <div className="mx-auto max-w-[1500px] space-y-8 px-5 py-9 md:px-10">
        <section className="flex flex-col justify-between gap-5 md:flex-row md:items-end">
          <div>
            <p className="mb-3 text-xs font-bold uppercase tracking-[0.2em] text-[#82998b]"><span className="mr-2 text-[#16a36a]">●</span>Business intelligence</p>
            <h2 className="text-3xl font-bold tracking-tight md:text-4xl">Reports & Analytics</h2>
            <p className="mt-2 text-[#84978d]">Live portfolio performance and agricultural lending activity for {organisationName}.</p>
          </div>
          <div className="flex flex-wrap gap-3">
            <button onClick={() => void loadReport(true)} disabled={loading || refreshing} className="flex items-center justify-center gap-2 rounded-xl border border-[#dce8e0] bg-white px-5 py-3 font-medium text-[#426b56] shadow-sm transition hover:bg-[#f0f6f1] disabled:opacity-50">
              <RefreshCw size={18} className={refreshing ? "animate-spin" : ""} />Refresh
            </button>
            <button onClick={exportReport} disabled={loading || Boolean(error)} className="flex items-center justify-center gap-2 rounded-xl border border-[#dce8e0] bg-white px-5 py-3 font-medium text-[#426b56] shadow-sm transition hover:bg-[#f0f6f1] disabled:opacity-50">
              <Download size={18} />Export report
            </button>
          </div>
        </section>

        {error && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-5 py-4 text-sm text-red-700">{error}</div>}

        <section className="flex flex-col gap-3 rounded-2xl border border-[#e0eae3] bg-white p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="font-semibold">Report filters</h3>
            <p className="mt-1 text-sm text-[#8a9c91]">Choose the reporting window and farmer region.</p>
          </div>
          <div className="flex flex-wrap gap-3">
            <select value={period} onChange={(event) => setPeriod(event.target.value)} className="rounded-xl border border-[#dfe9e3] bg-white px-4 py-3 text-sm outline-none focus:border-[#26845a]">
              <option>3 months</option><option>6 months</option><option>12 months</option>
            </select>
            <select value={region} onChange={(event) => setRegion(event.target.value)} className="rounded-xl border border-[#dfe9e3] bg-white px-4 py-3 text-sm outline-none focus:border-[#26845a]">
              <option>All regions</option>
              {availableRegions.map((item) => <option key={item}>{item}</option>)}
            </select>
          </div>
        </section>

        <section className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
          {metrics.map((metric) => {
            const Icon = metric.icon;
            return <article key={metric.title} className="rounded-2xl border border-[#e1eae4] bg-white p-6">
              <div className="flex items-center justify-between"><p className="text-sm text-[#84978d]">{metric.title}</p><div className={`rounded-xl p-3 ${metric.color}`}><Icon size={21} /></div></div>
              <p className="mt-5 text-2xl font-bold">{loading ? "—" : metric.value}</p>
              <p className="mt-2 text-xs text-[#91a197]">{metric.detail}</p>
            </article>;
          })}
        </section>

        <section className="grid gap-6 xl:grid-cols-[1.6fr_1fr]">
          <article className="rounded-2xl border border-[#e1eae4] bg-white p-6">
            <div className="mb-7 flex flex-wrap items-center justify-between gap-3"><div><h3 className="font-bold">Disbursements vs repayments</h3><p className="mt-1 text-sm text-[#8b9c92]">Monthly financial activity (TSh millions).</p></div><FileBarChart className="text-[#27845a]" size={23} /></div>
            <div className="h-[300px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={visibleMonthlyData}>
                  <defs>
                    <linearGradient id="disbursedFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#218557" stopOpacity={0.2} /><stop offset="95%" stopColor="#218557" stopOpacity={0} /></linearGradient>
                    <linearGradient id="repaidFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#7ca6e8" stopOpacity={0.2} /><stop offset="95%" stopColor="#7ca6e8" stopOpacity={0} /></linearGradient>
                  </defs>
                  <CartesianGrid stroke="#edf1ee" strokeDasharray="4 4" />
                  <XAxis dataKey="month" tickLine={false} axisLine={false} /><YAxis tickLine={false} axisLine={false} /><Tooltip formatter={(value) => [`${Number(value).toFixed(2)}M`, ""]} />
                  <Area type="monotone" dataKey="disbursed" name="Disbursed" stroke="#218557" fill="url(#disbursedFill)" strokeWidth={2.5} />
                  <Area type="monotone" dataKey="repaid" name="Repaid" stroke="#7ca6e8" fill="url(#repaidFill)" strokeWidth={2.5} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
            <div className="mt-4 flex gap-6 text-sm text-[#788d80]"><span><span className="mr-2 inline-block h-2.5 w-2.5 rounded-full bg-[#218557]" />Disbursed</span><span><span className="mr-2 inline-block h-2.5 w-2.5 rounded-full bg-[#7ca6e8]" />Repaid</span></div>
            <p className="mt-3 text-xs text-[#91a197]">Based on loan start dates and recorded payment dates in the selected trailing period.</p>
          </article>

          <article className="rounded-2xl border border-[#e1eae4] bg-white p-6">
            <div className="mb-7"><h3 className="font-bold">Regional portfolio</h3><p className="mt-1 text-sm text-[#8b9c92]">Outstanding balance by region (TSh millions).</p></div>
            <div className="h-[300px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={regionalData} layout="vertical" margin={{ left: 8, right: 15 }}>
                  <CartesianGrid stroke="#edf1ee" strokeDasharray="4 4" horizontal={false} /><XAxis type="number" tickLine={false} axisLine={false} /><YAxis type="category" dataKey="region" width={85} tickLine={false} axisLine={false} /><Tooltip formatter={(value) => [`TSh ${Number(value).toFixed(2)}M`, "Outstanding"]} />
                  <Bar dataKey="portfolio" name="Outstanding" fill="#27845a" radius={[0, 6, 6, 0]} barSize={19} />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <p className="mt-3 text-xs text-[#91a197]">Farmer counts by region are included in the exported report.</p>
          </article>
        </section>

        <section className="rounded-2xl border border-[#e1eae4] bg-white p-6">
          <div className="mb-6">
            <h3 className="font-bold">Application performance</h3>
            <p className="mt-1 text-sm text-[#8b9c92]">
              Application activity for the selected {period.toLowerCase()} and region. Approval rate excludes undecided applications.
            </p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { label: "Applications received", value: String(applicationPerformance.received) },
              { label: "Amount requested", value: money(applicationPerformance.requested) },
              { label: "Pending applications", value: String(applicationPerformance.pending) },
              { label: "Approval rate", value: applicationPerformance.approvalRate === null ? "N/A" : `${applicationPerformance.approvalRate.toFixed(1)}%` },
              { label: "Approved applications", value: String(applicationPerformance.approved) },
              { label: "Disbursed applications", value: String(applicationPerformance.disbursed) },
              { label: "Rejected applications", value: String(applicationPerformance.rejected) },
            ].map((item) => (
              <div key={item.label} className="rounded-xl border border-[#edf1ee] bg-[#fbfdfb] p-4">
                <p className="text-sm text-[#84978d]">{item.label}</p>
                <p className="mt-2 text-xl font-bold text-[#285640]">{loading ? "—" : item.value}</p>
              </div>
            ))}
          </div>
          <p className="mt-4 text-xs text-[#91a197]">
            Approval rate = approved applications (including disbursed) divided by all decided applications (approved plus rejected). Pending applications are excluded.
          </p>
        </section>

        <section className="rounded-2xl border border-[#e1eae4] bg-white p-6">
          <div className="mb-6"><h3 className="font-bold">Portfolio performance summary</h3><p className="mt-1 text-sm text-[#8b9c92]">Current organisation-level indicators; no unsupported growth estimates.</p></div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[600px] text-left text-sm">
              <thead><tr className="border-b border-[#edf1ee] text-[#84978d]"><th className="pb-4 font-medium">Performance indicator</th><th className="pb-4 font-medium">Current value</th><th className="pb-4 text-right font-medium">Basis</th></tr></thead>
              <tbody>{reportRows.map((row) => <tr key={row.name} className="border-b border-[#f0f3f1] last:border-0"><td className="py-4 font-medium text-[#365747]">{row.name}</td><td className="py-4 font-semibold">{loading ? "—" : row.value}</td><td className="py-4 text-right text-[#84978d]">{row.detail}</td></tr>)}</tbody>
            </table>
          </div>
        </section>

        <div className="rounded-xl border border-[#dce8e0] bg-white px-5 py-4 text-sm leading-6 text-[#71877b]">
          <strong>Reporting basis:</strong> Current portfolio figures use all recorded loans and payments for this organisation. Application performance and monthly activity use the selected trailing reporting period and region filter. Applications are classified using workflow_status; approved includes both APPROVED and DISBURSED, while disbursed counts only DISBURSED. Monthly disbursements use loan start dates; repayments use recorded payment dates. Outstanding balances are calculated as total repayment less recorded payments, floored at zero. These reports describe recorded data and do not independently verify external cash settlement.</div>
        {loading && <p className="text-center text-sm text-[#84978d]">Loading organisation portfolio data…</p>}
      </div>
    </main>
  );
}

"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  Bell,
  Building2,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  CircleDollarSign,
  ClipboardCheck,
  Clock3,
  FileText,
  HandCoins,
  Home,
  Leaf,
  Menu,
  MoreHorizontal,
  Search,
  ShieldCheck,
  Sprout,
  Users,
  Wallet,
  X,
} from "lucide-react";
import LogoutButton from "@/components/auth/logout-button";
import { createClient } from "@/lib/supabase/client";
import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

type Farmer = {
  id: number;
  farmer_code: string | null;
  full_name: string | null;
  region: string | null;
  primary_crop: string | null;
};

type Application = {
  id: number;
  farmer_id: number | null;
  loan_amount: number | null;
  region: string | null;
  workflow_status: string | null;
  date: string | null;
  loan_purpose: string | null;
  season: string | null;
  created_at?: string | null;
};

type Loan = {
  id: number;
  farmer_id: number | null;
  principal: number | null;
  total_repayment: number | null;
  status: string | null;
  start_date: string | null;
};

type Payment = {
  id: number;
  loan_id: number;
  amount: number | null;
  payment_date: string | null;
};

type Schedule = {
  id: number;
  loan_id: number;
  due_date: string | null;
  amount_due: number | null;
  amount_paid: number | null;
  status: string | null;
};

type DashboardApplication = {
  id: number;
  farmer: string;
  location: string;
  crop: string;
  amount: number;
  status: string;
};

const navigation = [
  { label: "Overview", href: "/", icon: Home },
  { label: "Loan applications", href: "/applications", icon: ClipboardCheck },
  { label: "Farmers", href: "/farmers", icon: Users },
  { label: "Loan portfolio", href: "/loans", icon: Wallet },
  { label: "Repayments", href: "/repayments", icon: HandCoins },
  { label: "Risk monitoring", href: "/risk", icon: ShieldCheck },
];

const management = [
  { label: "Reports", href: "/reports", icon: FileText },
  { label: "Organisation", href: "/organisation", icon: Building2 },
];

const money = (value: number) =>
  `TZS ${Math.round(value).toLocaleString("en-US")}`;

const numberValue = (value: number | string | null | undefined) =>
  Number(value ?? 0) || 0;

const statusLabel = (status: string | null) => {
  const value = (status ?? "").toUpperCase();

  if (value === "PENDING_REVIEW") return "Pending review";
  if (value === "UNDER_REVIEW") return "Under review";
  if (value === "NEEDS_INFORMATION") return "Needs information";
  if (value === "APPROVED") return "Approved";
  if (value === "REJECTED") return "Rejected";
  if (value === "DISBURSED") return "Disbursed";

  return value
    ? value.toLowerCase().replaceAll("_", " ").replace(/\b\w/g, (char) => char.toUpperCase())
    : "Unknown";
};

const statusClass = (status: string) => {
  if (status === "Approved" || status === "Disbursed")
    return "bg-[#E9F5ED] text-[#278051]";
  if (status === "Rejected") return "bg-[#FCECEC] text-[#C75D5D]";
  if (status === "Under review" || status === "Needs information")
    return "bg-[#FFF5E8] text-[#B47A32]";
  return "bg-[#EDF2F8] text-[#6480A2]";
};

export default function Dashboard() {
  const supabase = useMemo(() => createClient(), []);
  const [organisationName, setOrganisationName] = useState("Your organisation");
  const [role, setRole] = useState("");
  const [applications, setApplications] = useState<Application[]>([]);
  const [farmers, setFarmers] = useState<Farmer[]>([]);
  const [loans, setLoans] = useState<Loan[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [schedules, setSchedules] = useState<Schedule[]>([]);
  const [period, setPeriod] = useState("Last 12 months");
  const [search, setSearch] = useState("");
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const {
        data: { user },
        error: userError,
      } = await supabase.auth.getUser();
      if (userError) throw userError;
      if (!user) {
        window.location.href = "/login";
        return;
      }

      const { data: membership, error: membershipError } = await supabase
        .from("organisation_members")
        .select("organisation_id, role, status")
        .eq("user_id", user.id)
        .eq("status", "ACTIVE")
        .maybeSingle();

      if (membershipError) throw membershipError;
      if (!membership?.organisation_id) {
        window.location.href = "/access-denied";
        return;
      }

      const organisationId = membership.organisation_id as string;
      setRole(String(membership.role ?? ""));

      const [
        organisationResult,
        applicationsResult,
        farmersResult,
        loansResult,
        paymentsResult,
        schedulesResult,
      ] = await Promise.all([
        supabase
          .from("organisations")
          .select("name")
          .eq("id", organisationId)
          .maybeSingle(),
        supabase
          .from("loan_applications")
          .select("id, farmer_id, loan_amount, region, workflow_status, date, loan_purpose, season")
          .eq("organisation_id", organisationId)
          .order("id", { ascending: false }),
        supabase
          .from("farmers")
          .select("id, farmer_code, full_name, region, primary_crop")
          .eq("organisation_id", organisationId),
        supabase
          .from("loans")
          .select("id, farmer_id, principal, total_repayment, status, start_date")
          .eq("organisation_id", organisationId),
        supabase
          .from("loan_payments")
          .select("id, loan_id, amount, payment_date")
          .eq("organisation_id", organisationId),
        supabase
          .from("repayment_schedule")
          .select("id, loan_id, due_date, amount_due, amount_paid, status")
          .eq("organisation_id", organisationId),
      ]);

      const results = [
        organisationResult,
        applicationsResult,
        farmersResult,
        loansResult,
        paymentsResult,
        schedulesResult,
      ];
      const failed = results.find((result) => result.error);
      if (failed?.error) throw failed.error;

      setOrganisationName(organisationResult.data?.name ?? "Your organisation");
      setApplications((applicationsResult.data ?? []) as Application[]);
      setFarmers((farmersResult.data ?? []) as Farmer[]);
      setLoans((loansResult.data ?? []) as Loan[]);
      setPayments((paymentsResult.data ?? []) as Payment[]);
      setSchedules((schedulesResult.data ?? []) as Schedule[]);
    } catch (err) {
      console.error("Dashboard load failed:", err);
      setError(
        err instanceof Error
          ? err.message
          : "The dashboard could not load organisation data.",
      );
    } finally {
      setLoading(false);
    }
  }, [supabase]);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  const farmerById = useMemo(
    () => new Map(farmers.map((farmer) => [farmer.id, farmer])),
    [farmers],
  );

  const applicationRows = useMemo<DashboardApplication[]>(
    () =>
      applications.slice(0, 8).map((application) => {
        const farmer = application.farmer_id
          ? farmerById.get(application.farmer_id)
          : undefined;
        return {
          id: application.id,
          farmer: farmer?.full_name ?? "Farmer not linked",
          location: farmer?.region ?? application.region ?? "—",
          crop: farmer?.primary_crop ?? application.loan_purpose ?? "—",
          amount: numberValue(application.loan_amount),
          status: statusLabel(application.workflow_status),
        };
      }),
    [applications, farmerById],
  );

  const filteredApplications = useMemo(
    () =>
      applicationRows.filter((item) =>
        `${item.farmer} ${item.id} ${item.location} ${item.crop} ${item.status}`
          .toLowerCase()
          .includes(search.toLowerCase()),
      ),
    [applicationRows, search],
  );

  const activeLoans = useMemo(
    () => loans.filter((loan) => (loan.status ?? "").toUpperCase() === "ACTIVE"),
    [loans],
  );
  const totalPrincipal = activeLoans.reduce(
    (sum, loan) => sum + numberValue(loan.principal),
    0,
  );
  const totalRepayment = activeLoans.reduce(
    (sum, loan) => sum + numberValue(loan.total_repayment),
    0,
  );
  const collected = payments.reduce(
    (sum, payment) => sum + numberValue(payment.amount),
    0,
  );
  const outstanding = Math.max(totalRepayment - collected, 0);
  const pendingApplications = applications.filter((application) =>
    ["PENDING_REVIEW", "UNDER_REVIEW", "NEEDS_INFORMATION"].includes(
      (application.workflow_status ?? "").toUpperCase(),
    ),
  ).length;
  const collectionRate =
    totalRepayment > 0 ? (collected / totalRepayment) * 100 : 0;

  const today = new Date();
  const overdueSchedules = schedules.filter((schedule) => {
    const remaining =
      numberValue(schedule.amount_due) - numberValue(schedule.amount_paid);
    return (
      remaining > 0 &&
      !!schedule.due_date &&
      new Date(`${schedule.due_date}T00:00:00`) < new Date(today.toDateString())
    );
  });
  const upcomingSchedules = schedules.filter((schedule) => {
    const remaining =
      numberValue(schedule.amount_due) - numberValue(schedule.amount_paid);
    if (remaining <= 0 || !schedule.due_date) return false;
    const due = new Date(`${schedule.due_date}T00:00:00`);
    const days = (due.getTime() - today.getTime()) / 86400000;
    return days >= 0 && days <= 30;
  });
  const riskBuckets = [
    { name: "No overdue", value: Math.max(activeLoans.length - new Set(overdueSchedules.map((item) => item.loan_id)).size, 0), color: "#16865B" },
    { name: "Overdue", value: new Set(overdueSchedules.map((item) => item.loan_id)).size, color: "#D76565" },
  ];
  const riskTotal = riskBuckets.reduce((sum, item) => sum + item.value, 0);
  const chartData = useMemo(() => {
    const months = period === "Last 30 days" ? 1 : period === "Last 6 months" ? 6 : 12;
    const start = new Date(today.getFullYear(), today.getMonth() - months + 1, 1);
    return Array.from({ length: months }, (_, index) => {
      const date = new Date(start.getFullYear(), start.getMonth() + index, 1);
      const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
      const label = date.toLocaleDateString("en-US", { month: "short" });
      const monthlyCollected = payments
        .filter((payment) => payment.payment_date?.slice(0, 7) === key)
        .reduce((sum, payment) => sum + numberValue(payment.amount), 0);
      const monthlyExpected = schedules
        .filter((schedule) => schedule.due_date?.slice(0, 7) === key)
        .reduce((sum, schedule) => sum + numberValue(schedule.amount_due), 0);
      return {
        month: label,
        collected: Math.round(monthlyCollected),
        expected: Math.round(monthlyExpected),
      };
    });
  }, [payments, schedules, period, today.getFullYear(), today.getMonth()]);

  const riskAlerts = [
    ...(overdueSchedules.length
      ? [{
          title: "Overdue repayments",
          detail: `${new Set(overdueSchedules.map((item) => item.loan_id)).size} loan accounts have overdue instalments.`,
          tag: "High priority",
          color: "red" as const,
          icon: <AlertTriangle size={17} />,
        }]
      : []),
    ...(pendingApplications
      ? [{
          title: "Applications awaiting review",
          detail: `${pendingApplications} applications are awaiting an officer decision.`,
          tag: "Needs attention",
          color: "orange" as const,
          icon: <Clock3 size={17} />,
        }]
      : []),
    ...(upcomingSchedules.length
      ? [{
          title: "Upcoming repayments",
          detail: `${upcomingSchedules.length} instalments are due within 30 days.`,
          tag: "Monitor",
          color: "green" as const,
          icon: <CalendarDays size={17} />,
        }]
      : []),
  ];

  const exportReport = () => {
    const rows = [
      ["Metric", "Value"],
      ["Organisation", organisationName],
      ["Active loans", String(activeLoans.length)],
      ["Active principal (TZS)", String(totalPrincipal)],
      ["Expected repayment (TZS)", String(totalRepayment)],
      ["Collected payments (TZS)", String(collected)],
      ["Outstanding balance (TZS)", String(outstanding)],
      ["Pending applications", String(pendingApplications)],
      ["Farmers", String(farmers.length)],
      ["Overdue loan accounts", String(new Set(overdueSchedules.map((item) => item.loan_id)).size)],
    ];
    const csv = rows
      .map((row) => row.map((value) => `"${value.replaceAll('"', '""')}"`).join(","))
      .join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8;" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "agricredit-dashboard-summary.csv";
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const dateLabel = today.toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
  });

  return (
    <div className="min-h-screen bg-[#F6F8F7] text-[#172B25]">
      {mobileOpen && (
        <button
          aria-label="Close navigation"
          className="fixed inset-0 z-40 bg-black/40 lg:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-[258px] flex-col border-r border-[#E8EEEA] bg-white transition-transform duration-200 lg:translate-x-0 ${
          mobileOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex h-[82px] items-center justify-between border-b border-[#EEF2EF] px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#126B4A] text-white">
              <Sprout size={23} />
            </div>
            <div>
              <p className="text-[17px] font-bold tracking-tight text-[#183B2D]">
                AgriCredit <span className="text-[#16865B]">Pro</span>
              </p>
              <p className="text-[10px] font-medium uppercase tracking-[1.7px] text-[#91A198]">
                Agricultural finance
              </p>
            </div>
          </div>
          <button
            aria-label="Close menu"
            className="rounded-lg p-2 text-[#718078] hover:bg-[#F3F6F4] lg:hidden"
            onClick={() => setMobileOpen(false)}
          >
            <X size={19} />
          </button>
        </div>

        <div className="px-4 pt-6">
          <p className="mb-3 px-3 text-[10px] font-bold uppercase tracking-[1.5px] text-[#A0ADA5]">
            Workspace
          </p>
          <nav className="space-y-1">
            {navigation.map((item) => {
              const Icon = item.icon;
              const active = item.href === "/";
              return (
                <button
                  key={item.label}
                  onClick={() => (window.location.href = item.href)}
                  className={`flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-[13px] font-medium transition ${
                    active
                      ? "bg-[#EAF4EE] text-[#126B4A]"
                      : "text-[#697970] hover:bg-[#F5F8F6] hover:text-[#244C3B]"
                  }`}
                >
                  <Icon size={18} strokeWidth={active ? 2.3 : 1.8} />
                  {item.label}
                  {item.href === "/applications" && pendingApplications > 0 && (
                    <span className="ml-auto rounded-md bg-[#F0F3F1] px-2 py-0.5 text-[10px] font-semibold text-[#718078]">
                      {pendingApplications}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="px-4 pt-8">
          <p className="mb-3 px-3 text-[10px] font-bold uppercase tracking-[1.5px] text-[#A0ADA5]">
            Management
          </p>
          <nav className="space-y-1">
            {management.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.label}
                  onClick={() => (window.location.href = item.href)}
                  className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-[13px] font-medium text-[#697970] transition hover:bg-[#F5F8F6]"
                >
                  <Icon size={18} />
                  {item.label}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="mt-auto p-4">
          <div className="rounded-2xl bg-[#F0F6F2] p-4">
            <div className="mb-3 flex h-9 w-9 items-center justify-center rounded-xl bg-white text-[#16865B]">
              <Leaf size={19} />
            </div>
            <p className="text-xs font-semibold text-[#24513D]">
              Growing better finance
            </p>
            <p className="mt-1 text-[11px] leading-relaxed text-[#7A9184]">
              Intelligent tools for agricultural lending.
            </p>
            <p className="mt-2 text-[9px] font-medium text-[#82968A]">
              LIVE ORGANISATION DATA
            </p>
          </div>
          <div className="mt-4 flex items-center gap-3 border-t border-[#EEF2EF] pt-4">
            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#DDEDE3] text-xs font-bold text-[#236747]">
              {role ? role.slice(0, 2) : "AC"}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-semibold text-[#30483B]">
                {role ? role.replaceAll("_", " ") : "Organisation member"}
              </p>
              <p className="text-[10px] text-[#96A39B]">Signed-in account</p>
            </div>
            <MoreHorizontal size={18} className="text-[#94A198]" />
          </div>
        </div>
      </aside>

      <main className="min-h-screen lg:ml-[258px]">
        <header className="sticky top-0 z-30 flex h-[82px] items-center justify-between border-b border-[#E8EEEA] bg-white/95 px-5 backdrop-blur md:px-8">
          <div className="flex items-center gap-3">
            <button
              aria-label="Open navigation"
              onClick={() => setMobileOpen(true)}
              className="rounded-lg p-2 text-[#52665A] hover:bg-[#F2F6F3] lg:hidden"
            >
              <Menu size={21} />
            </button>
            <div>
              <div className="flex items-center gap-2 text-[11px] text-[#99A69E]">
                <span>Workspace</span>
                <span>/</span>
                <span className="font-medium text-[#597064]">Overview</span>
              </div>
              <h1 className="mt-1 text-lg font-bold tracking-tight text-[#1B382B]">
                Dashboard overview
              </h1>
            </div>
          </div>
          <div className="flex items-center gap-2 sm:gap-4">
            <div className="hidden max-w-[260px] items-center gap-2 truncate rounded-lg border border-[#E8EEEA] bg-[#FAFCFA] px-3 py-2 text-[11px] text-[#738278] sm:flex">
              <Building2 size={14} />
              <span className="truncate">{organisationName}</span>
              <ChevronDown size={13} />
            </div>
            <div className="relative">
              <button
                aria-label="Notifications"
                onClick={() => setNotificationsOpen((value) => !value)}
                className="relative rounded-xl border border-[#E9EFEB] p-2.5 text-[#63766A] hover:bg-[#F5F8F6]"
              >
                <Bell size={18} />
                {(overdueSchedules.length > 0 || pendingApplications > 0) && (
                  <span className="absolute right-2 top-2 h-1.5 w-1.5 rounded-full bg-[#E59C3B] ring-2 ring-white" />
                )}
              </button>
              {notificationsOpen && (
                <div className="absolute right-0 top-12 z-50 w-72 rounded-xl border border-[#E7EDE9] bg-white p-4 shadow-xl">
                  <p className="text-sm font-semibold">Organisation alerts</p>
                  <p className="mt-2 text-xs leading-relaxed text-[#77877D]">
                    {overdueSchedules.length
                      ? `${overdueSchedules.length} repayment instalments are overdue. `
                      : "There are no overdue repayment instalments. "}
                    {pendingApplications} applications are awaiting review.
                  </p>
                </div>
              )}
            </div>
            <div className="hidden h-9 w-px bg-[#E9EFEB] sm:block" />
            <LogoutButton />
          </div>
        </header>

        <div className="mx-auto max-w-[1500px] space-y-6 p-5 md:p-8">
          <section className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <div className="mb-2 flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-[#16865B]" />
                <p className="text-[10px] font-bold uppercase tracking-[1.6px] text-[#82958A]">
                  Institution performance
                </p>
              </div>
              <h2 className="text-[25px] font-bold tracking-tight text-[#183B2D] md:text-[29px]">
                Organisation dashboard
              </h2>
              <p className="mt-1 text-sm text-[#8A9990]">
                Live lending and repayment activity for {organisationName}.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-2 rounded-lg border border-[#E5ECE7] bg-white px-3 py-2 text-xs text-[#718078]">
                <CalendarDays size={15} />
                {dateLabel}
              </div>
              <button
                onClick={exportReport}
                disabled={loading}
                className="flex items-center gap-2 rounded-lg bg-[#126B4A] px-4 py-2.5 text-xs font-semibold text-white shadow-sm transition hover:bg-[#0D593D] disabled:opacity-50"
              >
                <FileText size={15} />
                Export summary
              </button>
              <button
                onClick={() => void loadDashboard()}
                disabled={loading}
                className="rounded-lg border border-[#E5ECE7] bg-white px-3 py-2.5 text-xs font-semibold text-[#52715F] hover:bg-[#F5F9F6] disabled:opacity-50"
              >
                Refresh
              </button>
            </div>
          </section>

          {error && (
            <div className="rounded-xl border border-[#F1D4D4] bg-[#FFF5F5] p-4 text-sm text-[#A94E4E]">
              Dashboard data could not be loaded: {error}
            </div>
          )}

          <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <MetricCard
              title="Active loan principal"
              value={money(totalPrincipal)}
              description="Principal across active loans"
              icon={<CircleDollarSign size={19} />}
              accent="green"
            />
            <MetricCard
              title="Active loans"
              value={activeLoans.length.toLocaleString("en-US")}
              description={`${farmers.length} registered farmers`}
              icon={<Wallet size={19} />}
              accent="blue"
            />
            <MetricCard
              title="Collected repayments"
              value={money(collected)}
              description={`${collectionRate.toFixed(1)}% of active loan repayment value`}
              icon={<Activity size={19} />}
              accent="purple"
            />
            <MetricCard
              title="Pending applications"
              value={pendingApplications.toLocaleString("en-US")}
              description="Awaiting officer attention"
              icon={<Clock3 size={19} />}
              accent="orange"
            />
          </section>

          <section className="grid grid-cols-1 gap-5 xl:grid-cols-[1.7fr_1fr]">
            <div className="rounded-2xl border border-[#E8EEEA] bg-white p-5 md:p-6">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h3 className="text-sm font-bold text-[#264536]">
                    Repayment performance
                  </h3>
                  <p className="mt-1 text-xs text-[#95A198]">
                    Recorded collections against scheduled instalments
                  </p>
                </div>
                <select
                  value={period}
                  onChange={(event) => setPeriod(event.target.value)}
                  className="rounded-lg border border-[#E8EEEA] bg-white px-3 py-2 text-xs text-[#66786D] outline-none focus:border-[#16865B]"
                >
                  <option>Last 12 months</option>
                  <option>Last 6 months</option>
                  <option>Last 30 days</option>
                </select>
              </div>
              <div className="mt-5 flex flex-wrap gap-5">
                <div>
                  <p className="text-[10px] text-[#99A69E]">Total collected</p>
                  <p className="mt-1 text-xl font-bold tracking-tight text-[#1D4934]">
                    {money(collected)}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] text-[#99A69E]">Outstanding balance</p>
                  <p className="mt-1 text-xl font-bold tracking-tight text-[#52675A]">
                    {money(outstanding)}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] text-[#99A69E]">Collection rate</p>
                  <p className="mt-1 text-xl font-bold tracking-tight text-[#16865B]">
                    {collectionRate.toFixed(1)}%
                  </p>
                </div>
              </div>
              <div className="mt-5 h-[245px] w-full">
                {loading ? (
                  <div className="h-full w-full animate-pulse rounded-xl bg-[#F3F6F4]" />
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={chartData} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                      <defs>
                        <linearGradient id="dashboardCollectedFill" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#16865B" stopOpacity={0.19} />
                          <stop offset="95%" stopColor="#16865B" stopOpacity={0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid stroke="#EEF2EF" strokeDasharray="3 4" vertical={false} />
                      <XAxis dataKey="month" tick={{ fill: "#9AA79F", fontSize: 10 }} axisLine={false} tickLine={false} dy={9} />
                      <YAxis tick={{ fill: "#9AA79F", fontSize: 10 }} axisLine={false} tickLine={false} tickFormatter={(value) => `${Number(value).toLocaleString()}`} />
                      <Tooltip
                        contentStyle={{ borderRadius: 12, border: "1px solid #E7EDE9", fontSize: 11 }}
                        formatter={(value) => [money(Number(value ?? 0))]}
                      />
                      <Area type="monotone" dataKey="expected" stroke="#B8C7BE" strokeWidth={2} strokeDasharray="5 5" fill="transparent" name="Scheduled" />
                      <Area type="monotone" dataKey="collected" stroke="#16865B" strokeWidth={2.5} fill="url(#dashboardCollectedFill)" name="Collected" />
                    </AreaChart>
                  </ResponsiveContainer>
                )}
              </div>
              <div className="mt-2 flex items-center gap-5 text-[10px] text-[#87968D]">
                <span className="flex items-center gap-2"><span className="h-2 w-2 rounded-full bg-[#16865B]" />Collected</span>
                <span className="flex items-center gap-2"><span className="h-0.5 w-4 border-t-2 border-dashed border-[#B8C7BE]" />Scheduled</span>
                <span className="ml-auto text-[#A0ACA4]">{period}</span>
              </div>
            </div>

            <div className="rounded-2xl border border-[#E8EEEA] bg-white p-5 md:p-6">
              <div>
                <h3 className="text-sm font-bold text-[#264536]">Repayment status</h3>
                <p className="mt-1 text-xs text-[#95A198]">Active loans grouped by overdue status</p>
              </div>
              <div className="relative mt-3 h-[205px]">
                {loading ? (
                  <div className="h-full w-full animate-pulse rounded-xl bg-[#F3F6F4]" />
                ) : riskTotal ? (
                  <>
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie data={riskBuckets} dataKey="value" nameKey="name" innerRadius={61} outerRadius={85} paddingAngle={4} stroke="none">
                          {riskBuckets.map((entry) => <Cell key={entry.name} fill={entry.color} />)}
                        </Pie>
                        <Tooltip formatter={(value) => [`${value} loans`, "Accounts"]} />
                      </PieChart>
                    </ResponsiveContainer>
                    <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                      <p className="text-[27px] font-bold tracking-tight text-[#244633]">
                        {activeLoans.length}
                      </p>
                      <p className="text-[10px] text-[#91A097]">Active loans</p>
                    </div>
                  </>
                ) : (
                  <div className="flex h-full items-center justify-center text-xs text-[#95A198]">
                    No active loans to display.
                  </div>
                )}
              </div>
              <div className="space-y-4 pt-1">
                {riskBuckets.map((item) => (
                  <div key={item.name} className="flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: item.color }} />
                      <span className="text-xs text-[#718078]">{item.name}</span>
                    </div>
                    <span className="text-xs font-semibold text-[#3C5547]">{item.value}</span>
                  </div>
                ))}
              </div>
            </div>
          </section>

          <section className="grid grid-cols-1 gap-5 xl:grid-cols-[1.7fr_1fr]">
            <div className="overflow-hidden rounded-2xl border border-[#E8EEEA] bg-white">
              <div className="flex flex-col justify-between gap-3 border-b border-[#EEF2EF] p-5 md:flex-row md:items-center md:px-6">
                <div>
                  <h3 className="text-sm font-bold text-[#264536]">Recent loan applications</h3>
                  <p className="mt-1 text-xs text-[#95A198]">Latest applications submitted for assessment</p>
                </div>
                <div className="flex items-center gap-2">
                  <div className="flex items-center gap-2 rounded-lg border border-[#E8EEEA] px-3 py-2">
                    <Search size={14} className="text-[#9BA89F}" />
                    <input
                      value={search}
                      onChange={(event) => setSearch(event.target.value)}
                      placeholder="Search applications..."
                      className="w-full min-w-0 bg-transparent text-xs text-[#52675A] outline-none placeholder:text-[#A7B1AA] sm:w-36"
                    />
                  </div>
                  <button
                    aria-label="Open applications"
                    onClick={() => (window.location.href = "/applications")}
                    className="rounded-lg border border-[#E8EEEA] p-2 text-[#829188] hover:bg-[#F6F9F7]"
                  >
                    <MoreHorizontal size={17} />
                  </button>
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[650px] text-left">
                  <thead>
                    <tr className="bg-[#FAFCFA] text-[10px] font-semibold uppercase tracking-[0.8px] text-[#9AA79F]">
                      <th className="px-6 py-3">Farmer</th>
                      <th className="px-4 py-3">Crop / purpose</th>
                      <th className="px-4 py-3">Loan amount</th>
                      <th className="px-4 py-3">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {loading ? (
                      <tr><td colSpan={4} className="px-6 py-10 text-center text-xs text-[#95A198]">Loading applications…</td></tr>
                    ) : filteredApplications.length ? (
                      filteredApplications.map((application) => (
                        <tr key={application.id} className="border-t border-[#F0F3F1] transition hover:bg-[#FBFDFC]">
                          <td className="px-6 py-4">
                            <div className="flex items-center gap-3">
                              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#E5F2E9] text-[10px] font-bold text-[#32734F]">
                                {application.farmer.split(/\s+/).map((part) => part[0]).join("").slice(0, 2).toUpperCase()}
                              </div>
                              <div>
                                <p className="text-xs font-semibold text-[#344D3E]">{application.farmer}</p>
                                <p className="mt-0.5 text-[10px] text-[#9AA79F]">APP-{application.id} · {application.location}</p>
                              </div>
                            </div>
                          </td>
                          <td className="px-4 py-4 text-xs text-[#718078]">{application.crop}</td>
                          <td className="px-4 py-4 text-xs font-semibold text-[#425A4B]">{money(application.amount)}</td>
                          <td className="px-4 py-4">
                            <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-[10px] font-semibold ${statusClass(application.status)}`}>
                              {application.status === "Approved" ? <CheckCircle2 size={11} /> : <Clock3 size={11} />}
                              {application.status}
                            </span>
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr><td colSpan={4} className="px-6 py-10 text-center text-xs text-[#95A198]">No applications match your search.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
              <div className="flex items-center justify-between border-t border-[#EEF2EF] px-6 py-4">
                <p className="text-[10px] text-[#9AA79F]">
                  Showing {filteredApplications.length} of {applications.length} applications
                </p>
                <button onClick={() => (window.location.href = "/applications")} className="text-[11px] font-semibold text-[#16865B] hover:text-[#0D593D]">
                  View all applications →
                </button>
              </div>
            </div>

            <div className="rounded-2xl border border-[#E8EEEA] bg-white p-5 md:p-6">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-[#264536]">Risk alerts</h3>
                  <p className="mt-1 text-xs text-[#95A198]">Items requiring officer attention</p>
                </div>
                <span className="rounded-lg bg-[#FFF3E8] px-2.5 py-1 text-[10px] font-bold text-[#C47B31]">
                  {riskAlerts.length} active
                </span>
              </div>
              <div className="mt-5 space-y-4">
                {riskAlerts.length ? riskAlerts.map((alert) => (
                  <RiskAlert key={alert.title} {...alert} />
                )) : (
                  <p className="py-6 text-xs text-[#819187]">No current repayment or application alerts.</p>
                )}
              </div>
              <button
                onClick={() => (window.location.href = "/risk")}
                className="mt-5 flex w-full items-center justify-center gap-2 rounded-lg border border-[#E5ECE7] py-2.5 text-xs font-semibold text-[#52715F] transition hover:bg-[#F5F9F6]"
              >
                Open risk monitoring <ArrowUpRight size={14} />
              </button>
            </div>
          </section>

          <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <QuickAction
              icon={<ClipboardCheck size={18} />}
              title="Review applications"
              detail="Assess new farmer loan requests"
              onClick={() => (window.location.href = "/applications")}
            />
            <QuickAction
              icon={<Users size={18} />}
              title="Manage farmers"
              detail="View and update farmer profiles"
              onClick={() => (window.location.href = "/farmers")}
            />
            <QuickAction
              icon={<FileText size={18} />}
              title="Generate reports"
              detail="Analyse lending performance"
              onClick={() => (window.location.href = "/reports")}
            />
          </section>

          <footer className="flex flex-col justify-between gap-2 border-t border-[#E7EDE9] pt-5 text-[10px] text-[#A0ACA4] sm:flex-row">
            <p>© {today.getFullYear()} AgriCredit Pro. Agricultural finance intelligence.</p>
            <p className="flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 rounded-full bg-[#16865B]" />
              Live organisation-scoped lending records
            </p>
          </footer>
        </div>
      </main>
    </div>
  );
}

function MetricCard({
  title,
  value,
  description,
  icon,
  accent,
}: {
  title: string;
  value: string;
  description: string;
  icon: React.ReactNode;
  accent: "green" | "blue" | "purple" | "orange";
}) {
  const accents = {
    green: "bg-[#E8F4EC] text-[#16865B]",
    blue: "bg-[#EAF1F9] text-[#557EAD]",
    purple: "bg-[#F1ECF8] text-[#8668A9]",
    orange: "bg-[#FBF0E5] text-[#C28A46]",
  };
  return (
    <div className="rounded-2xl border border-[#E8EEEA] bg-white p-5 transition hover:-translate-y-0.5 hover:shadow-md hover:shadow-[#183B2D]/5">
      <div className="flex items-center justify-between">
        <p className="text-xs font-medium text-[#87968D]">{title}</p>
        <div className={`flex h-9 w-9 items-center justify-center rounded-xl ${accents[accent]}`}>{icon}</div>
      </div>
      <p className="mt-4 text-[25px] font-bold tracking-tight text-[#1D4030]">{value}</p>
      <p className="mt-3 text-[10px] text-[#A0ACA4]">{description}</p>
    </div>
  );
}

function RiskAlert({
  icon,
  title,
  detail,
  tag,
  color,
}: {
  icon: React.ReactNode;
  title: string;
  detail: string;
  tag: string;
  color: "red" | "orange" | "green";
}) {
  const styles = {
    red: "bg-[#FCECEC] text-[#C75D5D]",
    orange: "bg-[#FFF3E5] text-[#C48A3F]",
    green: "bg-[#EAF4EC] text-[#43835A]",
  };
  return (
    <div className="flex gap-3">
      <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${styles[color]}`}>{icon}</div>
      <div className="min-w-0 flex-1">
        <p className="text-xs font-semibold text-[#405849]">{title}</p>
        <p className="mt-1 text-[10px] leading-relaxed text-[#91A097]">{detail}</p>
        <p className={`mt-1.5 text-[9px] font-bold ${color === "red" ? "text-[#C75D5D]" : color === "orange" ? "text-[#C48A3F]" : "text-[#43835A]"}`}>{tag}</p>
      </div>
    </div>
  );
}

function QuickAction({
  icon,
  title,
  detail,
  onClick,
}: {
  icon: React.ReactNode;
  title: string;
  detail: string;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className="flex items-center gap-3 rounded-2xl border border-[#E8EEEA] bg-white p-4 text-left transition hover:border-[#B8D8C3] hover:shadow-sm"
    >
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EAF4EE] text-[#16865B]">{icon}</div>
      <div className="min-w-0 flex-1">
        <p className="text-xs font-semibold text-[#365242]">{title}</p>
        <p className="mt-1 text-[10px] text-[#96A39B]">{detail}</p>
      </div>
      <ArrowUpRight size={15} className="text-[#91A398]" />
    </button>
  );
}

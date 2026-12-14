"use client";

import { useMemo, useState } from "react";
import {
  Activity,
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  Bell,
  Building2,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  CircleDollarSign,
  ClipboardCheck,
  Clock3,
  Download,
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

const navigation = [
  { label: "Overview", icon: Home },
  { label: "Loan applications", icon: ClipboardCheck, count: "12" },
  { label: "Farmers", icon: Users },
  { label: "Loan portfolio", icon: Wallet },
  { label: "Repayments", icon: HandCoins },
  { label: "Risk monitoring", icon: ShieldCheck },
];

const management = [
  { label: "Reports", icon: FileText },
  { label: "Organisation", icon: Building2 },
];

const repaymentData = [
  { month: "Jan", collected: 42, expected: 48 },
  { month: "Feb", collected: 55, expected: 52 },
  { month: "Mar", collected: 48, expected: 58 },
  { month: "Apr", collected: 68, expected: 62 },
  { month: "May", collected: 61, expected: 68 },
  { month: "Jun", collected: 78, expected: 72 },
  { month: "Jul", collected: 72, expected: 78 },
  { month: "Aug", collected: 88, expected: 82 },
  { month: "Sep", collected: 81, expected: 88 },
  { month: "Oct", collected: 96, expected: 91 },
  { month: "Nov", collected: 89, expected: 96 },
  { month: "Dec", collected: 108, expected: 102 },
];

const portfolioData = [
  { name: "Performing", value: 68, color: "#16865B" },
  { name: "Watchlist", value: 22, color: "#E5A33D" },
  { name: "At risk", value: 10, color: "#D76565" },
];

const applications = [
  {
    id: "AGR-2026-0148",
    farmer: "Joseph Mwakalinga",
    location: "Mbeya",
    crop: "Maize",
    amount: "TZS 2,500,000",
    status: "Under review",
    initials: "JM",
    color: "green",
  },
  {
    id: "AGR-2026-0147",
    farmer: "Neema John",
    location: "Arusha",
    crop: "Beans",
    amount: "TZS 1,800,000",
    status: "Approved",
    initials: "NJ",
    color: "purple",
  },
  {
    id: "AGR-2026-0146",
    farmer: "Peter Mushi",
    location: "Kilimanjaro",
    crop: "Coffee",
    amount: "TZS 4,200,000",
    status: "Pending",
    initials: "PM",
    color: "blue",
  },
  {
    id: "AGR-2026-0145",
    farmer: "Asha Mwinyi",
    location: "Morogoro",
    crop: "Rice",
    amount: "TZS 3,100,000",
    status: "Under review",
    initials: "AM",
    color: "orange",
  },
];

function formatTZS(value: number) {
  return `TZS ${value.toLocaleString("en-US")}`;
}

export default function Dashboard() {
  const [activePage, setActivePage] = useState("Overview");
  const [period, setPeriod] = useState("This year");
  const [search, setSearch] = useState("");
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);

  const filteredApplications = useMemo(
    () =>
      applications.filter((application) =>
        `${application.farmer} ${application.id} ${application.location} ${application.crop}`
          .toLowerCase()
          .includes(search.toLowerCase()),
      ),
    [search],
  );

  const selectPage = (page: string) => {
    setActivePage(page);
    setMobileOpen(false);
  };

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
              const active = activePage === item.label;
              return (
                <button
                  key={item.label}
                  onClick={() => selectPage(item.label)}
                  className={`flex w-full items-center justify-between rounded-xl px-3 py-3 text-left text-[13px] font-medium transition ${
                    active
                      ? "bg-[#EAF4EE] text-[#126B4A]"
                      : "text-[#697970] hover:bg-[#F5F8F6] hover:text-[#244C3B]"
                  }`}
                >
                  <span className="flex items-center gap-3">
                    <Icon size={18} strokeWidth={active ? 2.3 : 1.8} />
                    {item.label}
                  </span>
                  {item.count && (
                    <span className="rounded-md bg-[#F0F3F1] px-2 py-0.5 text-[10px] font-semibold text-[#718078]">
                      {item.count}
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
              const active = activePage === item.label;
              return (
                <button
                  key={item.label}
                  onClick={() => {
                    const routes: Record<string, string> = {
                      Reports: "/reports",
                      Organisation: "/organisation",
                    };

                    const route = routes[item.label];

                    if (route) {
                      window.location.href = route;
                      return;
                    }

                    selectPage(item.label);
                  }}
                  className={`flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-[13px] font-medium transition ${
                    active
                      ? "bg-[#EAF4EE] text-[#126B4A]"
                      : "text-[#697970] hover:bg-[#F5F8F6]"
                  }`}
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
            <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-[#DCE9DF]">
              <div className="h-full w-3/4 rounded-full bg-[#16865B]" />
            </div>
            <p className="mt-2 text-[9px] font-medium text-[#82968A]">
              DEMONSTRATION WORKSPACE
            </p>
          </div>
          <div className="mt-4 flex items-center gap-3 border-t border-[#EEF2EF] pt-4">
            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#DDEDE3] text-xs font-bold text-[#236747]">
              AO
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-semibold text-[#30483B]">
                Admin Officer
              </p>
              <p className="text-[10px] text-[#96A39B]">Demo administrator</p>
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
                <span className="font-medium text-[#597064]">{activePage}</span>
              </div>
              <h1 className="mt-1 text-lg font-bold tracking-tight text-[#1B382B]">
                {activePage === "Overview" ? "Dashboard overview" : activePage}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-4">
            <div className="hidden items-center gap-2 rounded-lg border border-[#E8EEEA] bg-[#FAFCFA] px-3 py-2 text-[11px] text-[#738278] sm:flex">
              <Building2 size={14} />
              <span>Demo Lending Institution</span>
              <ChevronDown size={13} />
            </div>
            <div className="relative">
              <button
                aria-label="Notifications"
                onClick={() => setNotificationsOpen(!notificationsOpen)}
                className="relative rounded-xl border border-[#E9EFEB] p-2.5 text-[#63766A] hover:bg-[#F5F8F6]"
              >
                <Bell size={18} />
                <span className="absolute right-2 top-2 h-1.5 w-1.5 rounded-full bg-[#E59C3B] ring-2 ring-white" />
              </button>
              {notificationsOpen && (
                <div className="absolute right-0 top-12 z-50 w-72 rounded-xl border border-[#E7EDE9] bg-white p-4 shadow-xl">
                  <p className="text-sm font-semibold">Notifications</p>
                  <p className="mt-2 text-xs leading-relaxed text-[#77877D]">
                    You have 12 loan applications awaiting review and 3 risk
                    alerts in this demonstration workspace.
                  </p>
                </div>
              )}
            </div>
            <div className="hidden h-9 w-px bg-[#E9EFEB] sm:block" />
            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#DDEDE3] text-xs font-bold text-[#236747]">
              AO
            </div>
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
                Good afternoon, Admin
              </h2>
              <p className="mt-1 text-sm text-[#8A9990]">
                Here&apos;s what&apos;s happening with your agricultural loan portfolio.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-2 rounded-lg border border-[#E5ECE7] bg-white px-3 py-2 text-xs text-[#718078]">
                <CalendarDays size={15} />
                December 2026
              </div>
              <button className="flex items-center gap-2 rounded-lg bg-[#126B4A] px-4 py-2.5 text-xs font-semibold text-white shadow-sm transition hover:bg-[#0D593D]">
                <Download size={15} />
                Export report
              </button>
            </div>
          </section>

          <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <MetricCard
              title="Total loan portfolio"
              value="TZS 842.5M"
              change="+12.8%"
              description="Compared with last month"
              icon={<CircleDollarSign size={19} />}
              positive
              accent="green"
            />
            <MetricCard
              title="Active loans"
              value="1,284"
              change="+8.2%"
              description="Compared with last month"
              icon={<Wallet size={19} />}
              positive
              accent="blue"
            />
            <MetricCard
              title="Repayment rate"
              value="87.6%"
              change="+3.4%"
              description="Compared with last month"
              icon={<Activity size={19} />}
              positive
              accent="purple"
            />
            <MetricCard
              title="Pending applications"
              value="126"
              change="12 urgent"
              description="Awaiting officer review"
              icon={<Clock3 size={19} />}
              positive={false}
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
                    Monthly collections against expected repayments
                  </p>
                </div>
                <select
                  value={period}
                  onChange={(event) => setPeriod(event.target.value)}
                  className="rounded-lg border border-[#E8EEEA] bg-white px-3 py-2 text-xs text-[#66786D] outline-none focus:border-[#16865B]"
                >
                  <option>This year</option>
                  <option>Last 6 months</option>
                  <option>Last 30 days</option>
                </select>
              </div>
              <div className="mt-5 flex flex-wrap gap-5">
                <div>
                  <p className="text-[10px] text-[#99A69E]">Total collected</p>
                  <p className="mt-1 text-xl font-bold tracking-tight text-[#1D4934]">
                    TZS 486.2M
                  </p>
                </div>
                <div>
                  <p className="text-[10px] text-[#99A69E]">Expected</p>
                  <p className="mt-1 text-xl font-bold tracking-tight text-[#52675A]">
                    TZS 532.8M
                  </p>
                </div>
                <div>
                  <p className="text-[10px] text-[#99A69E]">Collection rate</p>
                  <p className="mt-1 text-xl font-bold tracking-tight text-[#16865B]">
                    91.3%
                  </p>
                </div>
              </div>
              <div className="mt-5 h-[245px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={repaymentData} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                    <defs>
                      <linearGradient id="collectedFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#16865B" stopOpacity={0.19} />
                        <stop offset="95%" stopColor="#16865B" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid stroke="#EEF2EF" strokeDasharray="3 4" vertical={false} />
                    <XAxis
                      dataKey="month"
                      tick={{ fill: "#9AA79F", fontSize: 10 }}
                      axisLine={false}
                      tickLine={false}
                      dy={9}
                    />
                    <YAxis
                      tick={{ fill: "#9AA79F", fontSize: 10 }}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={(value) => `${value}M`}
                    />
                    <Tooltip
                      contentStyle={{
                        borderRadius: 12,
                        border: "1px solid #E7EDE9",
                        fontSize: 11,
                      }}
                      formatter={(value) => [`TZS ${Number(value).toFixed(1)}M`]}
                    />
                    <Area
                      type="monotone"
                      dataKey="expected"
                      stroke="#B8C7BE"
                      strokeWidth={2}
                      strokeDasharray="5 5"
                      fill="transparent"
                    />
                    <Area
                      type="monotone"
                      dataKey="collected"
                      stroke="#16865B"
                      strokeWidth={2.5}
                      fill="url(#collectedFill)"
                      activeDot={{ r: 5, fill: "#16865B", stroke: "#fff", strokeWidth: 2 }}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
              <div className="mt-2 flex items-center gap-5 text-[10px] text-[#87968D]">
                <span className="flex items-center gap-2">
                  <span className="h-2 w-2 rounded-full bg-[#16865B]" />
                  Collected
                </span>
                <span className="flex items-center gap-2">
                  <span className="h-0.5 w-4 border-t-2 border-dashed border-[#B8C7BE]" />
                  Expected
                </span>
                <span className="ml-auto text-[#A0ACA4]">{period}</span>
              </div>
            </div>

            <div className="rounded-2xl border border-[#E8EEEA] bg-white p-5 md:p-6">
              <div>
                <h3 className="text-sm font-bold text-[#264536]">
                  Portfolio health
                </h3>
                <p className="mt-1 text-xs text-[#95A198]">
                  Distribution by repayment risk category
                </p>
              </div>
              <div className="relative mt-3 h-[205px]">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={portfolioData}
                      dataKey="value"
                      nameKey="name"
                      innerRadius={61}
                      outerRadius={85}
                      paddingAngle={4}
                      stroke="none"
                    >
                      {portfolioData.map((entry) => (
                        <Cell key={entry.name} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip formatter={(value) => [`${value}%`, "Portfolio"]} />
                  </PieChart>
                </ResponsiveContainer>
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                  <p className="text-[27px] font-bold tracking-tight text-[#244633]">68%</p>
                  <p className="text-[10px] text-[#91A097]">Performing</p>
                </div>
              </div>
              <div className="space-y-4 pt-1">
                {portfolioData.map((item) => (
                  <div key={item.name} className="flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ backgroundColor: item.color }}
                      />
                      <span className="text-xs text-[#718078]">{item.name}</span>
                    </div>
                    <span className="text-xs font-semibold text-[#3C5547]">
                      {item.value}%
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </section>

          <section className="grid grid-cols-1 gap-5 xl:grid-cols-[1.7fr_1fr]">
            <div className="overflow-hidden rounded-2xl border border-[#E8EEEA] bg-white">
              <div className="flex flex-col justify-between gap-3 border-b border-[#EEF2EF] p-5 md:flex-row md:items-center md:px-6">
                <div>
                  <h3 className="text-sm font-bold text-[#264536]">
                    Recent loan applications
                  </h3>
                  <p className="mt-1 text-xs text-[#95A198]">
                    Latest applications submitted for assessment
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <div className="flex items-center gap-2 rounded-lg border border-[#E8EEEA] px-3 py-2">
                    <Search size={14} className="text-[#9BA89F]" />
                    <input
                      value={search}
                      onChange={(event) => setSearch(event.target.value)}
                      placeholder="Search applications..."
                      className="w-full min-w-0 bg-transparent text-xs text-[#52675A] outline-none placeholder:text-[#A7B1AA] sm:w-36"
                    />
                  </div>
                  <button
                    aria-label="Application options"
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
                      <th className="px-4 py-3">Crop</th>
                      <th className="px-4 py-3">Loan amount</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-6 py-3 text-right"> </th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredApplications.map((application) => (
                      <tr
                        key={application.id}
                        className="border-t border-[#F0F3F1] transition hover:bg-[#FBFDFC]"
                      >
                        <td className="px-6 py-4">
                          <div className="flex items-center gap-3">
                            <div
                              className={`flex h-9 w-9 items-center justify-center rounded-full text-[10px] font-bold ${
                                application.color === "green"
                                  ? "bg-[#E5F2E9] text-[#32734F]"
                                  : application.color === "purple"
                                    ? "bg-[#F0EAF8] text-[#8062A5]"
                                    : application.color === "blue"
                                      ? "bg-[#E8F0FA] text-[#527AA9]"
                                      : "bg-[#FBEEE2] text-[#B47A42]"
                              }`}
                            >
                              {application.initials}
                            </div>
                            <div>
                              <p className="text-xs font-semibold text-[#344D3E]">
                                {application.farmer}
                              </p>
                              <p className="mt-0.5 text-[10px] text-[#9AA79F]">
                                {application.id} · {application.location}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-4 text-xs text-[#718078]">
                          {application.crop}
                        </td>
                        <td className="px-4 py-4 text-xs font-semibold text-[#425A4B]">
                          {application.amount}
                        </td>
                        <td className="px-4 py-4">
                          <StatusBadge status={application.status} />
                        </td>
                        <td className="px-6 py-4 text-right">
                          <button
                            aria-label={`More options for ${application.farmer}`}
                            className="rounded-lg p-1.5 text-[#A0ACA4] hover:bg-[#F0F5F1]"
                          >
                            <MoreHorizontal size={17} />
                          </button>
                        </td>
                      </tr>
                    ))}
                    {filteredApplications.length === 0 && (
                      <tr>
                        <td colSpan={5} className="px-6 py-10 text-center text-xs text-[#95A198]">
                          No applications match your search.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
              <div className="flex items-center justify-between border-t border-[#EEF2EF] px-6 py-4">
                <p className="text-[10px] text-[#9AA79F]">
                  Showing {filteredApplications.length} of 126 applications
                </p>
                <button
                  onClick={() => selectPage("Loan applications")}
                  className="text-[11px] font-semibold text-[#16865B] hover:text-[#0D593D]"
                >
                  View all applications →
                </button>
              </div>
            </div>

            <div className="rounded-2xl border border-[#E8EEEA] bg-white p-5 md:p-6">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-[#264536]">Risk alerts</h3>
                  <p className="mt-1 text-xs text-[#95A198]">
                    Items requiring officer attention
                  </p>
                </div>
                <span className="rounded-lg bg-[#FFF3E8] px-2.5 py-1 text-[10px] font-bold text-[#C47B31]">
                  3 new
                </span>
              </div>
              <div className="mt-5 space-y-4">
                <RiskAlert
                  icon={<AlertTriangle size={17} />}
                  title="Overdue repayments"
                  detail="18 loans have overdue instalments."
                  tag="High priority"
                  color="red"
                />
                <RiskAlert
                  icon={<Clock3 size={17} />}
                  title="Applications awaiting review"
                  detail="12 applications have been pending for over 7 days."
                  tag="Needs attention"
                  color="orange"
                />
                <RiskAlert
                  icon={<Sprout size={17} />}
                  title="Seasonal exposure"
                  detail="Review exposure in the upcoming planting season."
                  tag="Monitor"
                  color="green"
                />
              </div>
              <button
                onClick={() => selectPage("Risk monitoring")}
                className="mt-5 flex w-full items-center justify-center gap-2 rounded-lg border border-[#E5ECE7] py-2.5 text-xs font-semibold text-[#52715F] transition hover:bg-[#F5F9F6]"
              >
                Open risk monitoring
                <ArrowUpRight size={14} />
              </button>
            </div>
          </section>

          <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <QuickAction
              icon={<ClipboardCheck size={18} />}
              title="Review applications"
              detail="Assess new farmer loan requests"
              onClick={() => selectPage("Loan applications")}
            />
            <QuickAction
              icon={<Users size={18} />}
              title="Manage farmers"
              detail="View and update farmer profiles"
              onClick={() => selectPage("Farmers")}
            />
            <QuickAction
              icon={<FileText size={18} />}
              title="Generate reports"
              detail="Analyse lending performance"
              onClick={() => selectPage("Reports")}
            />
          </section>

          <footer className="flex flex-col justify-between gap-2 border-t border-[#E7EDE9] pt-5 text-[10px] text-[#A0ACA4] sm:flex-row">
            <p>© 2026 AgriCredit Pro. Agricultural finance intelligence.</p>
            <p className="flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 rounded-full bg-[#D9A34B]" />
              Demonstration data · Not connected to live lending records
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
  change,
  description,
  icon,
  positive,
  accent,
}: {
  title: string;
  value: string;
  change: string;
  description: string;
  icon: React.ReactNode;
  positive: boolean;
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
        <div className={`flex h-9 w-9 items-center justify-center rounded-xl ${accents[accent]}`}>
          {icon}
        </div>
      </div>
      <p className="mt-4 text-[25px] font-bold tracking-tight text-[#1D4030]">
        {value}
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <span
          className={`flex items-center gap-0.5 text-[10px] font-bold ${
            positive ? "text-[#16865B]" : "text-[#C28A46]"
          }`}
        >
          {positive ? <ArrowUpRight size={13} /> : <AlertTriangle size={12} />}
          {change}
        </span>
        <span className="text-[10px] text-[#A0ACA4]">{description}</span>
      </div>
    </div>
  );
}

function StatusBadge({ status }: { status: string }) {
  const styles: Record<string, string> = {
    "Under review": "bg-[#FFF5E8] text-[#B47A32]",
    Approved: "bg-[#E9F5ED] text-[#278051]",
    Pending: "bg-[#EDF2F8] text-[#6480A2]",
  };

  const icons: Record<string, React.ReactNode> = {
    "Under review": <Clock3 size={11} />,
    Approved: <CheckCircle2 size={11} />,
    Pending: <Clock3 size={11} />,
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-[10px] font-semibold ${
        styles[status] ?? "bg-gray-100 text-gray-600"
      }`}
    >
      {icons[status]}
      {status}
    </span>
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
      <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${styles[color]}`}>
        {icon}
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-xs font-semibold text-[#405849]">{title}</p>
        <p className="mt-1 text-[10px] leading-relaxed text-[#91A097]">
          {detail}
        </p>
        <p className={`mt-1.5 text-[9px] font-bold ${
          color === "red" ? "text-[#C75D5D]" : color === "orange" ? "text-[#C48A3F]" : "text-[#43835A]"
        }`}>
          {tag}
        </p>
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
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EAF4EE] text-[#16865B]">
        {icon}
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-xs font-semibold text-[#365242]">{title}</p>
        <p className="mt-1 text-[10px] text-[#96A39B]">{detail}</p>
      </div>
      <ArrowUpRight size={15} className="text-[#91A398]" />
    </button>
  );
}

"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Download,
  FileBarChart,
  TrendingUp,
  Wallet,
  Users,
  CircleDollarSign,
} from "lucide-react";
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

const monthlyData = [
  { month: "Jan", disbursed: 42, repaid: 31 },
  { month: "Feb", disbursed: 48, repaid: 35 },
  { month: "Mar", disbursed: 55, repaid: 39 },
  { month: "Apr", disbursed: 51, repaid: 42 },
  { month: "May", disbursed: 63, repaid: 46 },
  { month: "Jun", disbursed: 70, repaid: 53 },
  { month: "Jul", disbursed: 66, repaid: 57 },
  { month: "Aug", disbursed: 78, repaid: 61 },
  { month: "Sep", disbursed: 83, repaid: 68 },
  { month: "Oct", disbursed: 76, repaid: 65 },
  { month: "Nov", disbursed: 91, repaid: 74 },
  { month: "Dec", disbursed: 96, repaid: 81 },
];

const regionalData = [
  { region: "Mbeya", farmers: 285, portfolio: 186 },
  { region: "Morogoro", farmers: 230, portfolio: 152 },
  { region: "Iringa", farmers: 194, portfolio: 128 },
  { region: "Arusha", farmers: 175, portfolio: 116 },
  { region: "Dodoma", farmers: 160, portfolio: 98 },
];

const reportRows = [
  { name: "Total loan disbursements", value: "TSh 819M", change: "+12.4%" },
  { name: "Total repayments collected", value: "TSh 652M", change: "+8.7%" },
  { name: "Active agricultural loans", value: "1,284", change: "+6.2%" },
  { name: "Farmers financed", value: "1,046", change: "+9.1%" },
  { name: "Overdue loan accounts", value: "86", change: "-3.4%" },
];

function exportReport() {
  const rows = [
    ["Report item", "Value", "Change"],
    ...reportRows.map((row) => [row.name, row.value, row.change]),
  ];

  const csv = rows
    .map((row) => row.map((value) => `"${value.replaceAll('"', '""')}"`).join(","))
    .join("\n");

  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "agricredit-portfolio-report.csv";
  link.click();
  URL.revokeObjectURL(url);
}

export default function ReportsPage() {
  const [period, setPeriod] = useState("12 months");
  const [region, setRegion] = useState("All regions");

  const visibleRegionalData = useMemo(() => {
    if (region === "All regions") return regionalData;
    return regionalData.filter((item) => item.region === region);
  }, [region]);

  const visibleMonthlyData = useMemo(() => {
    if (period === "3 months") return monthlyData.slice(-3);
    if (period === "6 months") return monthlyData.slice(-6);
    return monthlyData;
  }, [period]);

  return (
    <main className="min-h-screen bg-[#f5f8f6] text-[#193b2f]">
      <header className="flex min-h-[88px] items-center justify-between border-b border-[#e3ebe6] bg-white px-6 md:px-10">
        <div className="flex items-center gap-4">
          <Link
            href="/"
            className="flex h-11 w-11 items-center justify-center rounded-xl border border-[#dfe9e3] text-[#587366] transition hover:bg-[#f1f6f2]"
            aria-label="Back to dashboard"
          >
            <ArrowLeft size={20} />
          </Link>
          <div>
            <p className="text-sm text-[#8a9d92]">Workspace / Reports</p>
            <h1 className="text-xl font-bold">Reports & Analytics</h1>
          </div>
        </div>
        <div className="hidden items-center gap-3 sm:flex">
          <span className="rounded-xl border border-[#dfe9e3] bg-white px-4 py-3 text-sm text-[#71877b]">
            Demo Lending Institution
          </span>
          <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[#e3eee7] font-semibold text-[#19724e]">
            AO
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-[1500px] space-y-8 px-5 py-9 md:px-10">
        <section className="flex flex-col justify-between gap-5 md:flex-row md:items-end">
          <div>
            <p className="mb-3 text-xs font-bold uppercase tracking-[0.2em] text-[#82998b]">
              <span className="mr-2 text-[#16a36a]">●</span>
              Business intelligence
            </p>
            <h2 className="text-3xl font-bold tracking-tight md:text-4xl">
              Reports & Analytics
            </h2>
            <p className="mt-2 text-[#84978d]">
              Understand portfolio performance and agricultural lending activity.
            </p>
          </div>
          <button
            onClick={exportReport}
            className="flex items-center justify-center gap-2 rounded-xl border border-[#dce8e0] bg-white px-5 py-3 font-medium text-[#426b56] shadow-sm transition hover:bg-[#f0f6f1]"
          >
            <Download size={18} />
            Export report
          </button>
        </section>

        <section className="flex flex-col gap-3 rounded-2xl border border-[#e0eae3] bg-white p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="font-semibold">Report filters</h3>
            <p className="mt-1 text-sm text-[#8a9c91]">
              Adjust the demonstration reporting period and region.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <select
              value={period}
              onChange={(event) => setPeriod(event.target.value)}
              className="rounded-xl border border-[#dfe9e3] bg-white px-4 py-3 text-sm outline-none focus:border-[#26845a]"
            >
              <option>3 months</option>
              <option>6 months</option>
              <option>12 months</option>
            </select>
            <select
              value={region}
              onChange={(event) => setRegion(event.target.value)}
              className="rounded-xl border border-[#dfe9e3] bg-white px-4 py-3 text-sm outline-none focus:border-[#26845a]"
            >
              <option>All regions</option>
              {regionalData.map((item) => (
                <option key={item.region}>{item.region}</option>
              ))}
            </select>
          </div>
        </section>

        <section className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
          {[
            {
              title: "Total disbursed",
              value: "TSh 819M",
              detail: "Across demonstration loan records",
              icon: Wallet,
              color: "bg-[#eaf4ee] text-[#218557]",
            },
            {
              title: "Repayments collected",
              value: "TSh 652M",
              detail: "Recorded repayment value",
              icon: CircleDollarSign,
              color: "bg-[#edf3ff] text-[#4779dc]",
            },
            {
              title: "Active farmers",
              value: "1,046",
              detail: "Farmers with financing records",
              icon: Users,
              color: "bg-[#fff5e8] text-[#db8a25]",
            },
            {
              title: "Portfolio growth",
              value: "+12.4%",
              detail: "Illustrative reporting change",
              icon: TrendingUp,
              color: "bg-[#f4edff] text-[#9660d5]",
            },
          ].map((metric) => {
            const Icon = metric.icon;
            return (
              <article
                key={metric.title}
                className="rounded-2xl border border-[#e1eae4] bg-white p-6"
              >
                <div className="flex items-center justify-between">
                  <p className="text-sm text-[#84978d]">{metric.title}</p>
                  <div className={`rounded-xl p-3 ${metric.color}`}>
                    <Icon size={21} />
                  </div>
                </div>
                <p className="mt-5 text-2xl font-bold">{metric.value}</p>
                <p className="mt-2 text-xs text-[#91a197]">{metric.detail}</p>
              </article>
            );
          })}
        </section>

        <section className="grid gap-6 xl:grid-cols-[1.6fr_1fr]">
          <article className="rounded-2xl border border-[#e1eae4] bg-white p-6">
            <div className="mb-7 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-bold">Disbursements vs repayments</h3>
                <p className="mt-1 text-sm text-[#8b9c92]">
                  Monthly financial activity (TSh millions).
                </p>
              </div>
              <FileBarChart className="text-[#27845a]" size={23} />
            </div>
            <div className="h-[300px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={visibleMonthlyData}>
                  <defs>
                    <linearGradient id="disbursedFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#218557" stopOpacity={0.2} />
                      <stop offset="95%" stopColor="#218557" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="repaidFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#7ca6e8" stopOpacity={0.2} />
                      <stop offset="95%" stopColor="#7ca6e8" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke="#edf1ee" strokeDasharray="4 4" />
                  <XAxis dataKey="month" tickLine={false} axisLine={false} />
                  <YAxis tickLine={false} axisLine={false} />
                  <Tooltip />
                  <Area
                    type="monotone"
                    dataKey="disbursed"
                    name="Disbursed"
                    stroke="#218557"
                    fill="url(#disbursedFill)"
                    strokeWidth={2.5}
                  />
                  <Area
                    type="monotone"
                    dataKey="repaid"
                    name="Repaid"
                    stroke="#7ca6e8"
                    fill="url(#repaidFill)"
                    strokeWidth={2.5}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
            <div className="mt-4 flex gap-6 text-sm text-[#788d80]">
              <span><span className="mr-2 inline-block h-2.5 w-2.5 rounded-full bg-[#218557]" />Disbursed</span>
              <span><span className="mr-2 inline-block h-2.5 w-2.5 rounded-full bg-[#7ca6e8]" />Repaid</span>
            </div>
          </article>

          <article className="rounded-2xl border border-[#e1eae4] bg-white p-6">
            <div className="mb-7">
              <h3 className="font-bold">Regional portfolio</h3>
              <p className="mt-1 text-sm text-[#8b9c92]">
                Portfolio value by region (TSh millions).
              </p>
            </div>
            <div className="h-[300px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={visibleRegionalData} layout="vertical" margin={{ left: 8, right: 15 }}>
                  <CartesianGrid stroke="#edf1ee" strokeDasharray="4 4" horizontal={false} />
                  <XAxis type="number" tickLine={false} axisLine={false} />
                  <YAxis
                    type="category"
                    dataKey="region"
                    width={85}
                    tickLine={false}
                    axisLine={false}
                  />
                  <Tooltip />
                  <Bar dataKey="portfolio" name="Portfolio" fill="#27845a" radius={[0, 6, 6, 0]} barSize={19} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </article>
        </section>

        <section className="rounded-2xl border border-[#e1eae4] bg-white p-6">
          <div className="mb-6">
            <h3 className="font-bold">Portfolio performance summary</h3>
            <p className="mt-1 text-sm text-[#8b9c92]">
              Key indicators for management review.
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-left text-sm">
              <thead>
                <tr className="border-b border-[#edf1ee] text-[#84978d]">
                  <th className="pb-4 font-medium">Performance indicator</th>
                  <th className="pb-4 font-medium">Current value</th>
                  <th className="pb-4 text-right font-medium">Change</th>
                </tr>
              </thead>
              <tbody>
                {reportRows.map((row) => (
                  <tr key={row.name} className="border-b border-[#f0f3f1] last:border-0">
                    <td className="py-4 font-medium text-[#365747]">{row.name}</td>
                    <td className="py-4 font-semibold">{row.value}</td>
                    <td className={`py-4 text-right font-semibold ${row.change.startsWith("-") ? "text-[#d18a36]" : "text-[#218557]"}`}>
                      {row.change}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <div className="rounded-xl border border-[#eadfc7] bg-[#fffaf0] px-5 py-4 text-sm leading-6 text-[#927b50]">
          <strong>Demonstration data:</strong> The figures and charts on this page are sample values for interface development. They are not live financial records or verified portfolio results. Live reporting will be connected to the AgriCredit Pro database during backend integration.
        </div>
      </div>
    </main>
  );
}

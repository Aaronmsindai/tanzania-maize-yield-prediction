"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft, Search, AlertTriangle, ShieldAlert, Activity,
  Clock3, CheckCircle2, Eye, X, Download, MapPin,
  Sprout, CalendarDays, UserRound, ClipboardCheck,
  BellRing, Filter
} from "lucide-react";

type RiskLevel = "Critical" | "High" | "Medium" | "Low";

type RiskCase = {
  id: string;
  farmer: string;
  farmerId: string;
  loanId: string;
  region: string;
  crop: string;
  outstanding: number;
  daysOverdue: number;
  missedPayments: number;
  risk: RiskLevel;
  alert: string;
  recommendation: string;
  lastPayment: string;
};

const initialCases: RiskCase[] = [
  {
    id: "RISK-001",
    farmer: "Grace Joseph",
    farmerId: "FMR-0002",
    loanId: "LN-2026-002",
    region: "Arusha",
    crop: "Beans",
    outstanding: 600000,
    daysOverdue: 14,
    missedPayments: 2,
    risk: "Critical",
    alert: "Repayment overdue",
    recommendation: "Contact farmer and arrange an immediate repayment review.",
    lastPayment: "03 Dec 2026",
  },
  {
    id: "RISK-002",
    farmer: "Sarah Daniel",
    farmerId: "FMR-0006",
    loanId: "LN-2026-006",
    region: "Geita",
    crop: "Maize",
    outstanding: 850000,
    daysOverdue: 5,
    missedPayments: 1,
    risk: "High",
    alert: "Missed scheduled instalment",
    recommendation: "Contact the farmer and verify the expected harvest proceeds.",
    lastPayment: "20 Nov 2026",
  },
  {
    id: "RISK-003",
    farmer: "Peter Emmanuel",
    farmerId: "FMR-0007",
    loanId: "LN-2026-007",
    region: "Mbeya",
    crop: "Maize",
    outstanding: 1200000,
    daysOverdue: 0,
    missedPayments: 0,
    risk: "Medium",
    alert: "Repayment approaching",
    recommendation: "Send a repayment reminder before the due date.",
    lastPayment: "28 Nov 2026",
  },
  {
    id: "RISK-004",
    farmer: "John Michael",
    farmerId: "FMR-0001",
    loanId: "LN-2026-001",
    region: "Mbeya",
    crop: "Maize",
    outstanding: 1450000,
    daysOverdue: 0,
    missedPayments: 0,
    risk: "Low",
    alert: "Routine monitoring",
    recommendation: "Continue normal repayment monitoring.",
    lastPayment: "04 Dec 2026",
  },
];

const money = (amount: number) =>
  new Intl.NumberFormat("en-TZ", {
    style: "currency",
    currency: "TZS",
    maximumFractionDigits: 0,
  }).format(amount);

function riskStyle(risk: RiskLevel) {
  const styles: Record<RiskLevel, string> = {
    Critical: "bg-red-50 text-red-700 border-red-100",
    High: "bg-orange-50 text-orange-700 border-orange-100",
    Medium: "bg-amber-50 text-amber-700 border-amber-100",
    Low: "bg-emerald-50 text-emerald-700 border-emerald-100",
  };
  return styles[risk];
}

export default function RiskPage() {
  const [cases, setCases] = useState(initialCases);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("All risks");
  const [selected, setSelected] = useState<RiskCase | null>(null);
  const [notice, setNotice] = useState("");

  const criticalCount = cases.filter(c => c.risk === "Critical").length;
  const highCount = cases.filter(c => c.risk === "High").length;
  const mediumCount = cases.filter(c => c.risk === "Medium").length;
  const overdueCount = cases.filter(c => c.daysOverdue > 0).length;

  const totalAtRisk = cases
    .filter(c => c.risk === "Critical" || c.risk === "High")
    .reduce((sum, c) => sum + c.outstanding, 0);

  const filtered = useMemo(() => {
    const query = search.toLowerCase();

    return cases.filter(c => {
      const matchesSearch =
        c.farmer.toLowerCase().includes(query) ||
        c.loanId.toLowerCase().includes(query) ||
        c.farmerId.toLowerCase().includes(query) ||
        c.region.toLowerCase().includes(query);

      const matchesRisk = filter === "All risks" || c.risk === filter;

      return matchesSearch && matchesRisk;
    });
  }, [cases, search, filter]);

  function markReviewed(id: string) {
    setCases(current =>
      current.map(c =>
        c.id === id
          ? { ...c, alert: "Reviewed by credit officer" }
          : c
      )
    );
    setNotice("Case marked as reviewed in this demonstration.");
    setSelected(null);
  }

  function exportCsv() {
    const headings = [
      "Case ID", "Farmer", "Farmer ID", "Loan ID", "Region",
      "Crop", "Outstanding TZS", "Days Overdue", "Missed Payments",
      "Risk Level", "Alert", "Recommendation"
    ];

    const rows = cases.map(c => [
      c.id, c.farmer, c.farmerId, c.loanId, c.region, c.crop,
      c.outstanding, c.daysOverdue, c.missedPayments, c.risk,
      c.alert, c.recommendation
    ]);

    const csv = [headings, ...rows]
      .map(row =>
        row.map(value => `"${String(value).replace(/"/g, '""')}"`).join(",")
      )
      .join("\n");

    const url = URL.createObjectURL(
      new Blob([csv], { type: "text/csv;charset=utf-8;" })
    );
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "agricredit-risk-monitoring.csv";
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
              <span className="h-2 w-2 rounded-full bg-red-500" />
              Portfolio protection
            </div>
            <h2 className="text-3xl font-bold tracking-tight md:text-[34px]">
              Risk monitoring
            </h2>
            <p className="mt-2 text-sm text-[#87978e]">
              Identify repayment problems early and coordinate officer follow-up.
            </p>
          </div>
          <button
            onClick={exportCsv}
            className="flex items-center justify-center gap-2 rounded-xl border border-[#dfe9e3] bg-white px-4 py-3 text-sm font-semibold text-[#426653] hover:bg-[#f3f8f4]"
          >
            <Download size={17} />
            Export risk register
          </button>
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
            label="Critical risk cases"
            value={String(criticalCount)}
            detail="Immediate officer attention"
            icon={<ShieldAlert size={20} />}
            tint="red"
          />
          <Metric
            label="High risk cases"
            value={String(highCount)}
            detail="Priority follow-up required"
            icon={<AlertTriangle size={20} />}
            tint="orange"
          />
          <Metric
            label="Overdue accounts"
            value={String(overdueCount)}
            detail="Cases with recorded overdue days"
            icon={<Clock3 size={20} />}
            tint="blue"
          />
          <Metric
            label="High and critical exposure"
            value={money(totalAtRisk)}
            detail="Outstanding balance in these cases"
            icon={<Activity size={20} />}
            tint="purple"
          />
        </section>

        <section className="mb-7 grid grid-cols-1 gap-4 lg:grid-cols-3">
          <div className="rounded-2xl border border-[#e4ebe7] bg-white p-5 lg:col-span-2">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-semibold">Risk distribution</h3>
                <p className="mt-1 text-xs text-[#95a39b]">
                  Current demonstration cases by assigned risk category.
                </p>
              </div>
              <Activity className="text-[#16845b]" size={21} />
            </div>

            <div className="mt-7 space-y-5">
              <RiskBar label="Critical" count={criticalCount} total={cases.length} color="bg-red-500" />
              <RiskBar label="High" count={highCount} total={cases.length} color="bg-orange-400" />
              <RiskBar label="Medium" count={mediumCount} total={cases.length} color="bg-amber-400" />
              <RiskBar label="Low" count={cases.filter(c => c.risk === "Low").length} total={cases.length} color="bg-emerald-500" />
            </div>
          </div>

          <div className="rounded-2xl border border-[#e4ebe7] bg-white p-5">
            <div className="flex items-center gap-2">
              <BellRing className="text-[#d28b3d]" size={20} />
              <h3 className="font-semibold">Priority alerts</h3>
            </div>
            <p className="mt-1 text-xs text-[#95a39b]">
              Cases that should receive attention first.
            </p>
            <div className="mt-5 space-y-4">
              {cases.filter(c => c.risk === "Critical" || c.risk === "High").map(c => (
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
                    {c.daysOverdue > 0 ? `${c.daysOverdue} days overdue` : "No overdue days recorded"}
                  </p>
                </button>
              ))}
              {cases.filter(c => c.risk === "Critical" || c.risk === "High").length === 0 && (
                <p className="text-sm text-[#87998e]">No high-priority cases.</p>
              )}
            </div>
          </div>
        </section>

        <section className="overflow-hidden rounded-2xl border border-[#e4ebe7] bg-white">
          <div className="flex flex-col justify-between gap-4 border-b border-[#edf1ee] p-5 lg:flex-row lg:items-center">
            <div>
              <h3 className="font-semibold">Risk case register</h3>
              <p className="mt-1 text-xs text-[#95a39b]">
                Review accounts, investigate alerts and track officer follow-up.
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
                  <th className="px-6 py-4">Farmer / case</th>
                  <th className="px-5 py-4">Loan account</th>
                  <th className="px-5 py-4">Outstanding</th>
                  <th className="px-5 py-4">Overdue days</th>
                  <th className="px-5 py-4">Missed payments</th>
                  <th className="px-5 py-4">Risk level</th>
                  <th className="px-5 py-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#edf1ee]">
                {filtered.map(c => (
                  <tr key={c.id} className="hover:bg-[#fbfdfb]">
                    <td className="px-6 py-4">
                      <p className="text-sm font-semibold text-[#274438]">{c.farmer}</p>
                      <p className="mt-1 text-xs text-[#87998e]">{c.id} · {c.region}</p>
                    </td>
                    <td className="px-5 py-4 text-sm text-[#53695d]">{c.loanId}</td>
                    <td className="px-5 py-4 text-sm font-semibold text-[#355342]">{money(c.outstanding)}</td>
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
                {filtered.length === 0 && (
                  <tr>
                    <td colSpan={7} className="px-6 py-16 text-center text-sm text-[#87998e]">
                      No risk cases match your search.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <div className="flex flex-col justify-between gap-2 border-t border-[#edf1ee] px-6 py-4 text-xs text-[#91a097] sm:flex-row">
            <span>Showing {filtered.length} of {cases.length} risk cases</span>
            <span>Demonstration data · Not connected to live loan records</span>
          </div>
        </section>

        <div className="mt-5 flex items-start gap-3 rounded-xl border border-[#e4ece6] bg-[#f0f6f2] p-4">
          <AlertTriangle className="mt-0.5 shrink-0 text-[#438361]" size={17} />
          <p className="text-xs leading-5 text-[#71877a]">
            Demonstration only. Risk categories and alerts are sample records,
            not validated predictions. In production, alerts must be calculated
            from verified repayment schedules, actual payment transactions and
            documented risk rules. Officers must be able to review and challenge
            automated indicators.
          </p>
        </div>
      </div>

      {selected && (
        <div className="fixed inset-0 z-40 flex justify-end bg-[#10291f]/40 backdrop-blur-[2px]">
          <div className="h-full w-full max-w-md overflow-y-auto bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#edf1ee] p-6">
              <div>
                <p className="text-xs text-[#94a49b]">Risk case review</p>
                <h3 className="mt-1 font-semibold">{selected.id}</h3>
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
                <Info icon={<Clock3 size={16} />} label="Days overdue" value={String(selected.daysOverdue)} />
                <Info icon={<AlertTriangle size={16} />} label="Missed payments" value={String(selected.missedPayments)} />
                <Info icon={<CalendarDays size={16} />} label="Last recorded payment" value={selected.lastPayment} />
              </div>

              <div className="rounded-xl border border-[#e5ece8] p-4">
                <p className="text-xs font-semibold text-[#557161]">Early-warning alert</p>
                <p className="mt-2 text-sm font-medium">{selected.alert}</p>
                <p className="mt-2 text-xs leading-5 text-[#819188]">{selected.recommendation}</p>
              </div>

              <button
                onClick={() => markReviewed(selected.id)}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#106e4d] px-4 py-3 text-sm font-semibold text-white hover:bg-[#0b593d]"
              >
                <CheckCircle2 size={17} />
                Mark case as reviewed
              </button>
              <p className="text-center text-[11px] text-[#9aa79f]">
                This review action is stored locally for demonstration only.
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

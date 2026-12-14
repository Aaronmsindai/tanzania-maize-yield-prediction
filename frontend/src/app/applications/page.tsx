"use client";

import { useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Plus,
  Search,
  FileText,
  Clock3,
  CheckCircle2,
  AlertTriangle,
  X,
  Eye,
  MapPin,
  Sprout,
  CalendarDays,
  Wallet,
  Calculator,
  ChevronDown,
} from "lucide-react";

type ApplicationStatus =
  | "Submitted"
  | "Under review"
  | "Needs information"
  | "Approved"
  | "Rejected";

type Application = {
  id: string;
  farmer: string;
  farmerId: string;
  region: string;
  crop: string;
  farmSize: number;
  amount: number;
  term: number;
  interest: number;
  revenue: number;
  expenses: number;
  status: ApplicationStatus;
  date: string;
};

const initialApplications: Application[] = [
  {
    id: "APP-2026-001",
    farmer: "John Michael",
    farmerId: "FMR-0001",
    region: "Mbeya",
    crop: "Maize",
    farmSize: 4.5,
    amount: 2500000,
    term: 12,
    interest: 15,
    revenue: 5200000,
    expenses: 2100000,
    status: "Under review",
    date: "14 Dec 2026",
  },
  {
    id: "APP-2026-002",
    farmer: "Grace Joseph",
    farmerId: "FMR-0002",
    region: "Arusha",
    crop: "Beans",
    farmSize: 2.8,
    amount: 1200000,
    term: 9,
    interest: 15,
    revenue: 2800000,
    expenses: 1100000,
    status: "Submitted",
    date: "13 Dec 2026",
  },
  {
    id: "APP-2026-003",
    farmer: "Peter Emmanuel",
    farmerId: "FMR-0003",
    region: "Geita",
    crop: "Maize",
    farmSize: 6.2,
    amount: 3500000,
    term: 12,
    interest: 15,
    revenue: 6100000,
    expenses: 2800000,
    status: "Needs information",
    date: "12 Dec 2026",
  },
  {
    id: "APP-2026-004",
    farmer: "Mary Andrew",
    farmerId: "FMR-0004",
    region: "Mbeya",
    crop: "Coffee",
    farmSize: 1.9,
    amount: 900000,
    term: 12,
    interest: 15,
    revenue: 2200000,
    expenses: 850000,
    status: "Approved",
    date: "10 Dec 2026",
  },
];

const farmerOptions = [
  { id: "FMR-016016", name: "James Mwakyusa", region: "Mbeya", size: 1.5, crop: "Maize" },
  { id: "FMR-0001", name: "John Michael", region: "Mbeya", size: 4.5, crop: "Maize" },
  { id: "FMR-0002", name: "Grace Joseph", region: "Arusha", size: 2.8, crop: "Beans" },
  { id: "FMR-0003", name: "Peter Emmanuel", region: "Geita", size: 6.2, crop: "Maize" },
  { id: "FMR-0004", name: "Mary Andrew", region: "Mbeya", size: 1.9, crop: "Coffee" },
  { id: "FMR-0005", name: "David Charles", region: "Mwanza", size: 3.6, crop: "Rice" },
  { id: "FMR-0006", name: "Sarah Daniel", region: "Geita", size: 5.1, crop: "Maize" },
];

const emptyForm = {
  farmerId: "FMR-016016",
  amount: "1000000",
  term: "12",
  interest: "15",
  revenue: "2500000",
  expenses: "1000000",
  purpose: "Farm inputs",
  season: "2026/2027",
  notes: "",
};

function money(value: number) {
  return new Intl.NumberFormat("en-TZ", {
    style: "currency",
    currency: "TZS",
    maximumFractionDigits: 0,
  }).format(value);
}

function statusClass(status: ApplicationStatus) {
  switch (status) {
    case "Approved":
      return "bg-emerald-50 text-emerald-700";
    case "Rejected":
      return "bg-red-50 text-red-700";
    case "Under review":
      return "bg-blue-50 text-blue-700";
    case "Needs information":
      return "bg-amber-50 text-amber-700";
    default:
      return "bg-slate-100 text-slate-600";
  }
}

export default function ApplicationsPage() {
  const [applications, setApplications] = useState(initialApplications);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("All statuses");
  const [showForm, setShowForm] = useState(false);
  const [selected, setSelected] = useState<Application | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [error, setError] = useState("");

  const selectedFarmer = farmerOptions.find(
    (farmer) => farmer.id === form.farmerId
  );

  const amount = Number(form.amount) || 0;
  const term = Number(form.term) || 0;
  const interest = Number(form.interest) || 0;
  const revenue = Number(form.revenue) || 0;
  const expenses = Number(form.expenses) || 0;

  const netIncome = revenue - expenses;
  const totalRepayment = amount * (1 + (interest / 100) * (term / 12));
  const monthlyRepayment = term > 0 ? totalRepayment / term : 0;
  const coverage = totalRepayment > 0 ? netIncome / totalRepayment : 0;

  const affordability =
    netIncome <= 0 || coverage < 1
      ? "Low affordability"
      : coverage < 1.25
        ? "Further review suggested"
        : "Indicative affordability";

  const filtered = useMemo(() => {
    const term = search.toLowerCase();

    return applications.filter((application) => {
      const matchesSearch =
        application.farmer.toLowerCase().includes(term) ||
        application.id.toLowerCase().includes(term) ||
        application.farmerId.toLowerCase().includes(term);

      const matchesStatus =
        filter === "All statuses" || application.status === filter;

      return matchesSearch && matchesStatus;
    });
  }, [applications, search, filter]);

  const pendingCount = applications.filter(
    (application) =>
      application.status === "Submitted" ||
      application.status === "Under review" ||
      application.status === "Needs information"
  ).length;

  const approvedCount = applications.filter(
    (application) => application.status === "Approved"
  ).length;

  const requestedTotal = applications.reduce(
    (sum, application) => sum + application.amount,
    0
  );

  function submitApplication(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");

    if (!selectedFarmer) {
      setError("Please select a registered farmer.");
      return;
    }

    if (
      amount <= 0 ||
      term <= 0 ||
      interest < 0 ||
      revenue < 0 ||
      expenses < 0
    ) {
      setError("Please enter valid financial amounts and loan terms.");
      return;
    }

    if (expenses > revenue) {
      setError(
        "Farm operating expenses cannot exceed the expected gross revenue in this assessment."
      );
      return;
    }

    const newApplication: Application = {
      id: `APP-${new Date().getFullYear()}-${String(Date.now()).slice(-5)}`,
      farmer: selectedFarmer.name,
      farmerId: selectedFarmer.id,
      region: selectedFarmer.region,
      crop: selectedFarmer.crop,
      farmSize: selectedFarmer.size,
      amount,
      term,
      interest,
      revenue,
      expenses,
      status: "Submitted",
      date: new Date().toLocaleDateString("en-GB", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      }),
    };

    setApplications((current) => [newApplication, ...current]);
    setShowForm(false);
    setForm(emptyForm);
    setSearch("");
    setFilter("All statuses");
  }

  return (
    <main className="min-h-screen bg-[#f6f8f7] text-[#193b2e]">
      <header className="sticky top-0 z-20 flex h-[82px] items-center justify-between border-b border-[#e5ece8] bg-white px-5 md:px-9">
        <div className="flex items-center gap-4">
          <Link
            href="/"
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#e6ece8] text-[#61756a] hover:bg-[#f1f7f3]"
            aria-label="Back to dashboard"
          >
            <ArrowLeft size={19} />
          </Link>
          <div>
            <p className="text-xs text-[#94a49b]">Workspace / Applications</p>
            <h1 className="mt-1 text-lg font-semibold">Loan applications</h1>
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
              Agricultural credit
            </div>
            <h2 className="text-3xl font-bold tracking-tight md:text-[34px]">
              Loan applications
            </h2>
            <p className="mt-2 text-sm text-[#87978e]">
              Capture, assess and track agricultural financing requests.
            </p>
          </div>

          <button
            onClick={() => {
              setError("");
              setShowForm(true);
            }}
            className="flex items-center justify-center gap-2 rounded-xl bg-[#106c4b] px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-[#0b593d]"
          >
            <Plus size={18} />
            New application
          </button>
        </div>

        <section className="mb-7 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Metric
            label="Total applications"
            value={applications.length.toString()}
            detail="Recorded in this workspace"
            icon={<FileText size={20} />}
            tint="green"
          />
          <Metric
            label="Awaiting action"
            value={pendingCount.toString()}
            detail="Submitted or awaiting review"
            icon={<Clock3 size={20} />}
            tint="orange"
          />
          <Metric
            label="Approved applications"
            value={approvedCount.toString()}
            detail="Demo workflow status"
            icon={<CheckCircle2 size={20} />}
            tint="blue"
          />
          <Metric
            label="Total requested"
            value={money(requestedTotal)}
            detail="Combined requested principal"
            icon={<Wallet size={20} />}
            tint="purple"
          />
        </section>

        <section className="overflow-hidden rounded-2xl border border-[#e4ebe7] bg-white shadow-[0_2px_8px_rgba(20,55,40,0.025)]">
          <div className="flex flex-col justify-between gap-4 border-b border-[#edf1ee] p-5 lg:flex-row lg:items-center">
            <div>
              <h3 className="font-semibold">Application register</h3>
              <p className="mt-1 text-xs text-[#95a39b]">
                Search and review farmer loan requests.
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
                  placeholder="Search farmer or application ID..."
                  className="h-11 w-full rounded-xl border border-[#e5ece8] bg-[#fbfcfb] pl-10 pr-3 text-sm outline-none focus:border-[#21815d]"
                />
              </div>

              <select
                value={filter}
                onChange={(event) => setFilter(event.target.value)}
                className="h-11 rounded-xl border border-[#e5ece8] bg-white px-3 text-sm text-[#63766b] outline-none focus:border-[#21815d]"
              >
                <option>All statuses</option>
                <option>Submitted</option>
                <option>Under review</option>
                <option>Needs information</option>
                <option>Approved</option>
                <option>Rejected</option>
              </select>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[950px] text-left">
              <thead className="bg-[#fafcfb]">
                <tr className="text-[11px] font-semibold uppercase tracking-wider text-[#93a198]">
                  <th className="px-6 py-4">Application</th>
                  <th className="px-5 py-4">Farmer</th>
                  <th className="px-5 py-4">Location / crop</th>
                  <th className="px-5 py-4">Requested amount</th>
                  <th className="px-5 py-4">Date submitted</th>
                  <th className="px-5 py-4">Status</th>
                  <th className="px-5 py-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#edf1ee]">
                {filtered.map((application) => (
                  <tr key={application.id} className="hover:bg-[#fbfdfb]">
                    <td className="px-6 py-4">
                      <p className="text-sm font-semibold text-[#274438]">
                        {application.id}
                      </p>
                      <p className="mt-1 text-xs text-[#98a69e]">
                        {application.term} months
                      </p>
                    </td>
                    <td className="px-5 py-4">
                      <p className="text-sm font-semibold text-[#40594c]">
                        {application.farmer}
                      </p>
                      <p className="mt-1 text-xs text-[#98a69e]">
                        {application.farmerId}
                      </p>
                    </td>
                    <td className="px-5 py-4">
                      <p className="text-sm text-[#53695d]">
                        {application.region}
                      </p>
                      <p className="mt-1 text-xs text-[#98a69e]">
                        {application.crop}
                      </p>
                    </td>
                    <td className="px-5 py-4 text-sm font-semibold text-[#355342]">
                      {money(application.amount)}
                    </td>
                    <td className="px-5 py-4 text-sm text-[#75877c]">
                      {application.date}
                    </td>
                    <td className="px-5 py-4">
                      <span
                        className={`rounded-full px-3 py-1.5 text-xs font-medium ${statusClass(
                          application.status
                        )}`}
                      >
                        {application.status}
                      </span>
                    </td>
                    <td className="px-5 py-4 text-right">
                      <button
                        onClick={() => setSelected(application)}
                        className="inline-flex items-center gap-1 rounded-lg px-3 py-2 text-xs font-semibold text-[#16734f] hover:bg-[#edf6f0]"
                      >
                        <Eye size={15} />
                        View
                      </button>
                    </td>
                  </tr>
                ))}

                {filtered.length === 0 && (
                  <tr>
                    <td colSpan={7} className="px-6 py-16 text-center">
                      <FileText
                        className="mx-auto mb-3 text-[#a5b2aa]"
                        size={28}
                      />
                      <p className="text-sm font-medium text-[#52695d]">
                        No applications found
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
            <span>Showing {filtered.length} of {applications.length} applications</span>
            <span>Demonstration records · Not connected to the database</span>
          </div>
        </section>

        <div className="mt-5 flex items-start gap-3 rounded-xl border border-[#e4ece6] bg-[#f0f6f2] p-4">
          <AlertTriangle className="mt-0.5 shrink-0 text-[#438361]" size={17} />
          <p className="text-xs leading-5 text-[#71877a]">
            This screen uses demonstration records. Its affordability estimate
            is an indicative calculation based on the figures entered; it is
            not a credit score, loan approval, or a prediction of repayment.
            Formal decisions must be made through a secured and auditable
            officer workflow.
          </p>
        </div>
      </div>

      {showForm && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#10291f]/40 p-3 backdrop-blur-[2px]">
          <div className="max-h-[94vh] w-full max-w-4xl overflow-y-auto rounded-2xl bg-white shadow-2xl">
            <div className="sticky top-0 z-10 flex items-center justify-between border-b border-[#edf1ee] bg-white px-6 py-5">
              <div>
                <h3 className="text-lg font-semibold">New loan application</h3>
                <p className="mt-1 text-xs text-[#91a097]">
                  Capture the farmer&apos;s request and seasonal farm finances.
                </p>
              </div>
              <button
                onClick={() => setShowForm(false)}
                className="rounded-lg p-2 text-[#718379] hover:bg-[#f2f6f3]"
                aria-label="Close form"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={submitApplication} className="grid gap-6 p-6 lg:grid-cols-[1fr_310px]">
              <div className="space-y-6">
                <section>
                  <SectionTitle>1. Farmer and application details</SectionTitle>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field label="Registered farmer *">
                      <select
                        value={form.farmerId}
                        onChange={(event) =>
                          setForm({ ...form, farmerId: event.target.value })
                        }
                        className="field-input"
                      >
                        {farmerOptions.map((farmer) => (
                          <option key={farmer.id} value={farmer.id}>
                            {farmer.name} — {farmer.id}
                          </option>
                        ))}
                      </select>
                    </Field>
                    <Field label="Loan purpose">
                      <select
                        value={form.purpose}
                        onChange={(event) =>
                          setForm({ ...form, purpose: event.target.value })
                        }
                        className="field-input"
                      >
                        <option>Farm inputs</option>
                        <option>Seeds and fertiliser</option>
                        <option>Farm equipment</option>
                        <option>Irrigation</option>
                        <option>Harvesting and storage</option>
                        <option>Working capital</option>
                      </select>
                    </Field>
                    <Field label="Requested amount (TZS) *">
                      <input
                        type="number"
                        min="1"
                        value={form.amount}
                        onChange={(event) =>
                          setForm({ ...form, amount: event.target.value })
                        }
                        className="field-input"
                      />
                    </Field>
                    <Field label="Repayment term (months) *">
                      <select
                        value={form.term}
                        onChange={(event) =>
                          setForm({ ...form, term: event.target.value })
                        }
                        className="field-input"
                      >
                        <option value="3">3 months</option>
                        <option value="6">6 months</option>
                        <option value="9">9 months</option>
                        <option value="12">12 months</option>
                        <option value="18">18 months</option>
                        <option value="24">24 months</option>
                      </select>
                    </Field>
                    <Field label="Annual interest rate (%)">
                      <input
                        type="number"
                        min="0"
                        max="100"
                        step="0.1"
                        value={form.interest}
                        onChange={(event) =>
                          setForm({ ...form, interest: event.target.value })
                        }
                        className="field-input"
                      />
                    </Field>
                    <Field label="Agricultural season">
                      <input
                        value={form.season}
                        onChange={(event) =>
                          setForm({ ...form, season: event.target.value })
                        }
                        className="field-input"
                      />
                    </Field>
                  </div>
                  {selectedFarmer && (
                    <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 rounded-xl bg-[#f1f7f3] p-4 text-xs text-[#688071]">
                      <span className="flex items-center gap-2">
                        <MapPin size={14} /> {selectedFarmer.region}
                      </span>
                      <span className="flex items-center gap-2">
                        <Sprout size={14} /> {selectedFarmer.crop}
                      </span>
                      <span className="flex items-center gap-2">
                        <Wallet size={14} /> {selectedFarmer.size} hectares
                      </span>
                    </div>
                  )}
                </section>

                <section className="border-t border-[#edf1ee] pt-5">
                  <SectionTitle>2. Seasonal farm finances</SectionTitle>
                  <p className="mb-4 text-xs leading-5 text-[#91a097]">
                    Enter expected gross farm revenue before expenses and
                    estimated operating expenses for the relevant season.
                  </p>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field label="Expected gross revenue (TZS) *">
                      <input
                        type="number"
                        min="0"
                        value={form.revenue}
                        onChange={(event) =>
                          setForm({ ...form, revenue: event.target.value })
                        }
                        className="field-input"
                      />
                    </Field>
                    <Field label="Estimated farm expenses (TZS) *">
                      <input
                        type="number"
                        min="0"
                        value={form.expenses}
                        onChange={(event) =>
                          setForm({ ...form, expenses: event.target.value })
                        }
                        className="field-input"
                      />
                    </Field>
                  </div>
                  <div className="mt-4">
                    <Field label="Additional notes">
                      <textarea
                        rows={3}
                        value={form.notes}
                        onChange={(event) =>
                          setForm({ ...form, notes: event.target.value })
                        }
                        placeholder="Optional details about the farm, crop season or loan purpose..."
                        className="field-input h-auto py-3"
                      />
                    </Field>
                  </div>
                </section>

                {error && (
                  <p className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
                    {error}
                  </p>
                )}

                <div className="flex flex-col-reverse justify-end gap-3 border-t border-[#edf1ee] pt-5 sm:flex-row">
                  <button
                    type="button"
                    onClick={() => setShowForm(false)}
                    className="rounded-xl border border-[#e2eae5] px-5 py-3 text-sm font-medium text-[#65796d] hover:bg-[#f8faf8]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="rounded-xl bg-[#106c4b] px-6 py-3 text-sm font-semibold text-white hover:bg-[#0b593d]"
                  >
                    Submit application
                  </button>
                </div>
              </div>

              <aside className="h-fit rounded-2xl border border-[#e4ebe7] bg-[#f8fbf9] p-5">
                <div className="flex items-center gap-2">
                  <Calculator size={18} className="text-[#16845b]" />
                  <h4 className="text-sm font-semibold">Indicative assessment</h4>
                </div>
                <p className="mt-2 text-xs leading-5 text-[#8b9b91]">
                  Estimates update as you enter financial information.
                </p>

                <div className="mt-5 space-y-4">
                  <SummaryRow label="Gross revenue" value={money(revenue)} />
                  <SummaryRow label="Farm expenses" value={money(expenses)} />
                  <div className="border-t border-[#e5ece8] pt-3">
                    <SummaryRow
                      label="Net farm income"
                      value={money(netIncome)}
                      strong
                    />
                  </div>
                  <SummaryRow label="Requested principal" value={money(amount)} />
                  <SummaryRow
                    label="Estimated total repayment"
                    value={money(totalRepayment)}
                  />
                  <SummaryRow
                    label="Average monthly repayment"
                    value={money(monthlyRepayment)}
                  />
                  <SummaryRow
                    label="Income / repayment coverage"
                    value={`${(coverage * 100).toFixed(0)}%`}
                    strong
                  />
                </div>

                <div className="mt-5 rounded-xl bg-white p-4">
                  <p className="text-xs text-[#91a097]">Indicative result</p>
                  <p
                    className={`mt-2 text-sm font-semibold ${
                      netIncome <= 0 || coverage < 1
                        ? "text-red-700"
                        : coverage < 1.25
                          ? "text-amber-700"
                          : "text-emerald-700"
                    }`}
                  >
                    {affordability}
                  </p>
                  <p className="mt-2 text-[11px] leading-5 text-[#98a69e]">
                    This simple estimate does not account for all household
                    obligations, other debts, timing of harvest income,
                    fees or lender policy.
                  </p>
                </div>
              </aside>
            </form>
          </div>
        </div>
      )}

      {selected && (
        <div className="fixed inset-0 z-40 flex justify-end bg-[#10291f]/35 backdrop-blur-[2px]">
          <div className="h-full w-full max-w-lg overflow-y-auto bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#edf1ee] p-6">
              <div>
                <p className="text-xs text-[#94a49b]">Application record</p>
                <h3 className="mt-1 font-semibold">{selected.id}</h3>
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

              <div className="grid grid-cols-2 gap-3">
                <DetailBox label="Requested amount" value={money(selected.amount)} />
                <DetailBox label="Repayment term" value={`${selected.term} months`} />
                <DetailBox label="Annual interest" value={`${selected.interest}%`} />
                <DetailBox label="Farm size" value={`${selected.farmSize} ha`} />
                <DetailBox label="Region" value={selected.region} />
                <DetailBox label="Main crop" value={selected.crop} />
              </div>

              <section className="rounded-xl border border-[#e7ede9] p-4">
                <h5 className="mb-4 text-sm font-semibold">Farm financial summary</h5>
                <SummaryRow label="Expected gross revenue" value={money(selected.revenue)} />
                <div className="mt-3">
                  <SummaryRow label="Operating expenses" value={money(selected.expenses)} />
                </div>
                <div className="mt-3 border-t border-[#edf1ee] pt-3">
                  <SummaryRow
                    label="Net farm income"
                    value={money(selected.revenue - selected.expenses)}
                    strong
                  />
                </div>
                <div className="mt-3">
                  <SummaryRow
                    label="Estimated total repayment"
                    value={money(
                      selected.amount *
                        (1 + (selected.interest / 100) * (selected.term / 12))
                    )}
                  />
                </div>
              </section>

              <div className="rounded-xl bg-[#f0f6f2] p-4">
                <p className="text-xs font-semibold text-[#426653]">
                  Review workflow
                </p>
                <p className="mt-2 text-xs leading-5 text-[#7d9184]">
                  This demonstration page does not make formal credit
                  decisions. Officer assignment, verification evidence,
                  decision reasons and immutable audit history will be
                  implemented through the secured backend workflow.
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
        <div className={`flex h-10 w-10 items-center justify-center rounded-xl ${colors[tint]}`}>
          {icon}
        </div>
      </div>
      <p className="mt-5 text-2xl font-bold tracking-tight text-[#204333]">
        {value}
      </p>
      <p className="mt-2 text-xs text-[#9aa79f]">{detail}</p>
    </div>
  );
}

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block">
      <span className="mb-2 block text-xs font-medium text-[#657a6d]">
        {label}
      </span>
      {children}
    </label>
  );
}

function SectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <h4 className="mb-4 text-sm font-semibold text-[#315141]">{children}</h4>
  );
}

function SummaryRow({
  label,
  value,
  strong = false,
}: {
  label: string;
  value: string;
  strong?: boolean;
}) {
  return (
    <div className="flex items-start justify-between gap-3">
      <span className="text-xs text-[#899b90]">{label}</span>
      <span className={`text-right text-xs ${strong ? "font-bold text-[#315141]" : "font-medium text-[#61766a]"}`}>
        {value}
      </span>
    </div>
  );
}

function DetailBox({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-[#f7faf8] p-4">
      <p className="text-[11px] text-[#91a097]">{label}</p>
      <p className="mt-2 break-words text-sm font-semibold text-[#405b4c]">
        {value}
      </p>
    </div>
  );
}

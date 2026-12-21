"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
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
 Wallet,
 Calculator,
 ChevronDown,
} from "lucide-react";
import LogoutButton from "@/components/auth/logout-button";
import { createClient } from "@/lib/supabase/client";
import { calculateLoanAssessment } from "@/lib/financial/loan-calculations";
import { useOrganisation } from "@/components/organisations/organisation-provider";
import AlignmentBanner from "@/components/seasonal/alignment-banner";

type ApplicationStatus =
  | "Submitted"
  | "Under review"
  | "Needs information"
  | "Approved"
  | "Rejected"
  | "Disbursed";

type Application = {
  databaseId: number;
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
  purpose?: string;
  season?: string;
  notes?: string;
  initialDecision?: string | null;
  seedsCost?: number | null;
  fertilizerCost?: number | null;
  pesticideCost?: number | null;
  labourCost?: number | null;
  machineryCost?: number | null;
  irrigationCost?: number | null;
  transportCost?: number | null;
  otherCost?: number | null;
};

type DecisionHistoryRow = {
  id: number;
  previous_status: string | null;
  new_status: string;
  officer: string;
  comment: string | null;
  created_at: string;
  initial_assessment_decision: string | null;
  override_justification: string | null;
};

type FarmerOption = {
  id: number;
  farmer_code: string;
  full_name: string;
  region: string;
  farm_size_ha: number | null;
  primary_crop: string | null;
};

type ApplicationRow = {
  id: number;
  date: string | null;
  region: string | null;
  area_ha: number | null;
  loan_amount: number | null;
  expected_revenue: number | null;
  interest_rate: number | null;
  total_expenses: number | null;
  term_months: number | null;
  farmer_id: number | null;
  workflow_status: string;
  decision: string | null;
  initial_assessment_decision: string | null;
  loan_purpose: string | null;
  season: string | null;
  notes: string | null;
  seeds_cost: number | null;
  fertilizer_cost: number | null;
  pesticide_cost: number | null;
  labour_cost: number | null;
  machinery_cost: number | null;
  irrigation_cost: number | null;
  transport_cost: number | null;
  other_cost: number | null;
};

const emptyForm = {
  farmerId: "",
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
    case "Disbursed":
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

function mapWorkflowStatus(value: string): ApplicationStatus {
  switch (value?.toUpperCase()) {
    case "UNDER_REVIEW":
      return "Under review";
    case "NEEDS_INFORMATION":
      return "Needs information";
    case "APPROVED":
      return "Approved";
    case "DISBURSED":
      return "Disbursed";
    case "REJECTED":
      return "Rejected";
    case "PENDING_REVIEW":
    default:
      return "Submitted";
  }
}

function formatApplicationDate(value: string | null) {
  if (!value) return "Date not recorded";

  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;

  return parsed.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function mapDatabaseApplication(
  row: ApplicationRow,
  farmer?: FarmerOption
): Application {
  return {
    databaseId: row.id,
    id: `APP-${row.id}`,
    farmer: farmer?.full_name ?? "Unlinked legacy application",
    farmerId: farmer?.farmer_code ?? "Not linked",
    region: farmer?.region ?? row.region ?? "Not recorded",
    crop: farmer?.primary_crop ?? "Not recorded",
    farmSize: Number(farmer?.farm_size_ha ?? row.area_ha ?? 0),
    amount: Number(row.loan_amount ?? 0),
    term: Number(row.term_months ?? 0),
    interest: Number(row.interest_rate ?? 0),
    revenue: Number(row.expected_revenue ?? 0),
    expenses: Number(row.total_expenses ?? 0),
    status: mapWorkflowStatus(row.workflow_status),
    date: formatApplicationDate(row.date),
    purpose: row.loan_purpose ?? undefined,
    season: row.season ?? undefined,
    notes: row.notes ?? undefined,
    initialDecision: row.initial_assessment_decision ?? row.decision,
    seedsCost: row.seeds_cost,
    fertilizerCost: row.fertilizer_cost,
    pesticideCost: row.pesticide_cost,
    labourCost: row.labour_cost,
    machineryCost: row.machinery_cost,
    irrigationCost: row.irrigation_cost,
    transportCost: row.transport_cost,
    otherCost: row.other_cost,
  };
}

export default function ApplicationsPage() {
  const supabase = useMemo(() => createClient(), []);
  const { organisationId, role: organisationRole } = useOrganisation();
  const [applications, setApplications] = useState<Application[]>([]);
  const [farmers, setFarmers] = useState<FarmerOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("All statuses");
  const [showForm, setShowForm] = useState(false);
  const [selected, setSelected] = useState<Application | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [error, setError] = useState("");
  const [reviewComment, setReviewComment] = useState("");
  const [overrideJustification, setOverrideJustification] = useState("");
  const [reviewSaving, setReviewSaving] = useState(false);
  const [workflowError, setWorkflowError] = useState("");
  const [history, setHistory] = useState<DecisionHistoryRow[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [loanStartDate, setLoanStartDate] = useState(
    new Date().toISOString().slice(0, 10)
  );

  useEffect(() => {
    let cancelled = false;

    async function loadApplications() {
      try {
        const orgId = organisationId;

        if (!orgId) {
          throw new Error("No active organisation is selected.");
        }

        const [farmerResult, applicationResult] = await Promise.all([
          supabase
            .from("farmers")
            .select("id, farmer_code, full_name, region, farm_size_ha, primary_crop")
            .eq("organisation_id", orgId)
            .eq("status", "Active")
            .order("created_at", { ascending: false }),
          supabase
            .from("loan_applications")
            .select(
              "id, date, region, area_ha, loan_amount, expected_revenue, interest_rate, total_expenses, term_months, farmer_id, workflow_status, decision, initial_assessment_decision, loan_purpose, season, notes, seeds_cost, fertilizer_cost, pesticide_cost, labour_cost, machinery_cost, irrigation_cost, transport_cost, other_cost"
            )
            .eq("organisation_id", orgId)
            .order("date", { ascending: false }),
        ]);

        if (farmerResult.error) {
          throw new Error(`Unable to load registered farmers: ${farmerResult.error.message}`);
        }

        if (applicationResult.error) {
          throw new Error(`Unable to load applications: ${applicationResult.error.message}`);
        }

        const loadedFarmers = (farmerResult.data ?? []) as FarmerOption[];
        const farmerById = new Map(
          loadedFarmers.map((farmer) => [farmer.id, farmer])
        );

        const loadedApplications = ((applicationResult.data ?? []) as ApplicationRow[])
          .map((row) =>
            mapDatabaseApplication(
              row,
              row.farmer_id ? farmerById.get(row.farmer_id) : undefined
            )
          );

        if (!cancelled) {
          setFarmers(loadedFarmers);
          setApplications(loadedApplications);
          setForm((current) => ({
            ...current,
            farmerId: current.farmerId || String(loadedFarmers[0]?.id ?? ""),
          }));
        }
      } catch (err) {
        console.error("Application records loading failed:", err);
        if (!cancelled) {
          setLoadError(
            "Unable to load application records. Please refresh and try again."
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    loadApplications();

    return () => {
      cancelled = true;
    };
  }, [supabase, organisationId]);

  useEffect(() => {
    let cancelled = false;

    async function loadDecisionHistory() {
      if (!selected || !organisationId) {
        setHistory([]);
        return;
      }

      setHistoryLoading(true);
      setWorkflowError("");

      const { data, error: historyError } = await supabase
        .from("application_decision_history")
        .select(
          "id, previous_status, new_status, officer, comment, created_at, initial_assessment_decision, override_justification"
        )
        .eq("organisation_id", organisationId)
        .eq("application_id", selected.databaseId)
        .order("created_at", { ascending: false });

      if (cancelled) return;

      if (historyError) {
        setWorkflowError(`Unable to load decision history: ${historyError.message}`);
        setHistory([]);
      } else {
        setHistory((data ?? []) as DecisionHistoryRow[]);
      }

      setHistoryLoading(false);
    }

    loadDecisionHistory();

    return () => {
      cancelled = true;
    };
  }, [selected, organisationId, supabase]);

  const selectedFarmer = farmers.find(
    (farmer) => String(farmer.id) === form.farmerId
  );

  const amount = Number(form.amount);
  const term = Number(form.term);
  const interest = Number(form.interest);
  const revenue = Number(form.revenue);
  const expenses = Number(form.expenses);

  const assessment = calculateLoanAssessment({
    amount,
    termMonths: term,
    annualInterestRate: interest,
    grossRevenue: revenue,
    operatingExpenses: expenses,
  });

  const {
    netFarmIncome: netIncome,
    estimatedRepayment: totalRepayment,
    monthlyRepayment,
    repaymentCoverage: coverage,
    affordability,
  } = assessment;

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
    (application) =>
      application.status === "Approved" ||
      application.status === "Disbursed"
  ).length;

  const requestedTotal = applications.reduce(
    (sum, application) => sum + application.amount,
    0
  );

  async function submitApplication(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    setError("");

    if (!organisationId) {
      setError("Your active organisation could not be verified. Please reload the page.");
      return;
    }

    if (!selectedFarmer) {
      setError("Please select a registered farmer from your organisation.");
      return;
    }

    if (
      !Number.isFinite(amount) ||
      !Number.isFinite(term) ||
      !Number.isInteger(term) ||
      !Number.isFinite(interest) ||
      !Number.isFinite(revenue) ||
      !Number.isFinite(expenses) ||
      amount <= 0 ||
      term <= 0 ||
      interest < 0 ||
      interest > 100 ||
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

    setSaving(true);

    try {
      const { data, error: insertError } = await supabase
        .from("loan_applications")
        .insert({
          organisation_id: organisationId,
          farmer_id: selectedFarmer.id,
          date: new Date().toISOString(),
          region: selectedFarmer.region,
          area_ha: selectedFarmer.farm_size_ha,
          loan_amount: amount,
          expected_revenue: revenue,
          interest_rate: interest,
          total_expenses: expenses,
          net_farm_income: netIncome,
          estimated_repayment: totalRepayment,
          repayment_coverage: coverage,
          term_months: term,
          loan_purpose: form.purpose,
          season: form.season.trim() || null,
          notes: form.notes.trim() || null,
          workflow_status: "PENDING_REVIEW",
          decision_reason: "Awaiting formal officer review.",
        })
        .select(
          "id, date, region, area_ha, loan_amount, expected_revenue, interest_rate, total_expenses, term_months, farmer_id, workflow_status, decision, initial_assessment_decision, loan_purpose, season, notes"
        )
        .single();

      if (insertError) {
        throw new Error("Unable to save this application. Please check the details and try again.");
      }

      const savedApplication = mapDatabaseApplication(
        data as ApplicationRow,
        selectedFarmer
      );

      setApplications((current) => [savedApplication, ...current]);
      setShowForm(false);
      setForm({
        ...emptyForm,
        farmerId: String(farmers[0]?.id ?? ""),
      });
      setSearch("");
      setFilter("All statuses");
      setSelected(savedApplication);
    } catch (err) {
      console.error("Application submission failed:", err);
      setError("Unable to save this application. Please check the details and try again.");
    } finally {
      setSaving(false);
    }
  }

  async function refreshSelectedApplication() {
    if (!selected || !organisationId) return;

    const { data, error: refreshError } = await supabase
      .from("loan_applications")
      .select(
        "id, date, region, area_ha, loan_amount, expected_revenue, interest_rate, total_expenses, term_months, farmer_id, workflow_status, decision, initial_assessment_decision, loan_purpose, season, notes"
      )
      .eq("organisation_id", organisationId)
      .eq("id", selected.databaseId)
      .single();

    if (refreshError) {
      throw new Error(`Action succeeded, but the application could not be refreshed: ${refreshError.message}`);
    }

    const farmer = farmers.find((item) => item.id === data.farmer_id);
    const updated = mapDatabaseApplication(data as ApplicationRow, farmer);

    setApplications((current) =>
      current.map((item) =>
        item.databaseId === updated.databaseId ? updated : item
      )
    );
    setSelected(updated);
  }

  async function reviewApplication(decision: "APPROVED" | "REJECTED" | "NEEDS_INFORMATION") {
    if (!selected || reviewSaving) return;

    setWorkflowError("");

    const comment = reviewComment.trim();
    const justification = overrideJustification.trim();
    const initialDecision = selected.initialDecision?.trim().toUpperCase();

    if (
      (decision === "REJECTED" || decision === "NEEDS_INFORMATION") &&
      !comment
    ) {
      setWorkflowError("A comment is required when rejecting an application or requesting information.");
      return;
    }

    if (initialDecision && initialDecision !== decision && !justification) {
      setWorkflowError("Please provide an override justification because this decision differs from the initial assessment.");
      return;
    }

    setReviewSaving(true);

    try {
      const { error: rpcError } = await supabase.rpc(
        "review_loan_application",
        {
          p_application_id: selected.databaseId,
          p_decision: decision,
          p_comment: comment || null,
          p_override_justification: justification || null,
        }
      );

      if (rpcError) throw new Error(rpcError.message);

      setReviewComment("");
      setOverrideJustification("");
      await refreshSelectedApplication();
    } catch (err) {
      console.error("Application review failed:", err);
      setWorkflowError("Unable to submit this review. Please verify your decision and try again.");
    } finally {
      setReviewSaving(false);
    }
  }

  async function disburseApplication() {
    if (!selected || reviewSaving) return;

    setWorkflowError("");

    if (!loanStartDate) {
      setWorkflowError("Please select the loan start date.");
      return;
    }

    setReviewSaving(true);

    try {
      const { data, error: rpcError } = await supabase.rpc(
        "disburse_approved_application",
        {
          p_application_id: selected.databaseId,
          p_start_date: loanStartDate,
        }
      );

      if (rpcError) throw new Error(rpcError.message);

      await refreshSelectedApplication();
      setWorkflowError("");
      window.alert(`Loan authorised successfully. New loan ID: ${data}`);
    } catch (err) {
      console.error("Loan authorisation failed:", err);
      setWorkflowError("Unable to authorise this loan. Please verify the application and try again.");
    } finally {
      setReviewSaving(false);
    }
  }

  return (
    <main className="min-h-screen bg-[#f6f8f7] text-[#193b2e]">
      <header className="sticky top-0 z-20 flex h-[82px] items-center justify-between border-b border-[#e5ece8] bg-white px-5 md:px-9">
        <div className="flex items-center gap-4">
          <Link
            href="/workspace"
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

        <div className="flex items-center gap-3">
          <div className="hidden items-center gap-3 sm:flex">
          <div className="rounded-xl border border-[#e5ece8] px-4 py-2 text-sm text-[#718379]">
            Organisation workspace
            <ChevronDown className="ml-2 inline" size={15} />
          </div>
          <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#e2eee7] text-sm font-semibold text-[#176b4a]">
            AO
          </div>
        </div>
        <LogoutButton />
        </div>
      </header>

      <div className="mx-auto max-w-[1500px] p-5 md:p-9">
        <AlignmentBanner context="application" />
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

        {loading && (
          <p className="mb-5 rounded-xl border border-[#e4ebe7] bg-white px-4 py-3 text-sm text-[#718379]">
            Loading organisation applications and registered farmers...
          </p>
        )}

        {loadError && (
          <p className="mb-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {loadError}
          </p>
        )}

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
            detail="Approved, including disbursed"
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
                <option>Disbursed</option>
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
                        {loading
                          ? "Please wait while records load."
                          : loadError
                            ? "Resolve the loading error and refresh this page."
                            : "Try another search or status filter, or submit a new application."}
                      </p>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <div className="flex flex-col justify-between gap-2 border-t border-[#edf1ee] px-6 py-4 text-xs text-[#91a097] sm:flex-row">
            <span>Showing {filtered.length} of {applications.length} applications</span>
            <span>Live records · Supabase organisation workspace</span>
          </div>
        </section>

        <div className="mt-5 flex items-start gap-3 rounded-xl border border-[#e4ece6] bg-[#f0f6f2] p-4">
          <AlertTriangle className="mt-0.5 shrink-0 text-[#438361]" size={17} />
          <p className="text-xs leading-5 text-[#71877a]">
            Applications are stored under your active organisation. The
            affordability estimate is indicative only; it is not a credit
            score, loan approval, or a prediction of repayment. Formal
            decisions must be made through the officer review workflow.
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
                        required
                        value={form.farmerId}
                        onChange={(event) =>
                          setForm({ ...form, farmerId: event.target.value })
                        }
                        className="field-input"
                        disabled={loading || farmers.length === 0}
                      >
                        <option value="">Select a registered farmer</option>
                        {farmers.map((farmer) => (
                          <option key={farmer.id} value={String(farmer.id)}>
                            {farmer.full_name} — {farmer.farmer_code}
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
                        required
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
                        required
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
                        <Sprout size={14} /> {selectedFarmer.primary_crop || "Crop not recorded"}
                      </span>
                      <span className="flex items-center gap-2">
                        <Wallet size={14} /> {selectedFarmer.farm_size_ha ?? "Not recorded"} hectares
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
                        required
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
                        required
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
                    disabled={saving || loading || !selectedFarmer || !organisationId}
                    className="rounded-xl bg-[#106c4b] px-6 py-3 text-sm font-semibold text-white hover:bg-[#0b593d] disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {saving ? "Saving application..." : "Submit application"}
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
                <DetailBox label="Repayment term" value={selected.term > 0 ? `${selected.term} months` : "Not recorded"} />
                <DetailBox label="Annual interest" value={selected.interest > 0 ? `${selected.interest}%` : "Not recorded"} />
                <DetailBox label="Farm size" value={selected.farmSize > 0 ? `${selected.farmSize} ha` : "Not recorded"} />
                <DetailBox label="Region" value={selected.region} />
                <DetailBox label="Main crop" value={selected.crop} />
              </div>

              <section className="rounded-xl border border-[#e7ede9] p-4">
                <h5 className="mb-4 text-sm font-semibold">Farm financial summary</h5>
                <SummaryRow label="Expected gross revenue" value={money(selected.revenue)} />
                <div className="mt-3">
                  <SummaryRow label="Operating expenses" value={money(selected.expenses)} />
                </div>
                {[
                  ["Seeds", selected.seedsCost],
                  ["Fertiliser", selected.fertilizerCost],
                  ["Pesticides and herbicides", selected.pesticideCost],
                  ["Labour", selected.labourCost],
                  ["Machinery", selected.machineryCost],
                  ["Irrigation", selected.irrigationCost],
                  ["Transport and storage", selected.transportCost],
                  ["Other production costs", selected.otherCost],
                ].some(([, value]) => value !== null && value !== undefined) ? (
                  <div className="mt-3 space-y-2">
                    {[
                      ["Seeds", selected.seedsCost],
                      ["Fertiliser", selected.fertilizerCost],
                      ["Pesticides and herbicides", selected.pesticideCost],
                      ["Labour", selected.labourCost],
                      ["Machinery", selected.machineryCost],
                      ["Irrigation", selected.irrigationCost],
                      ["Transport and storage", selected.transportCost],
                      ["Other production costs", selected.otherCost],
                    ].map(([label, value]) => (
                      <SummaryRow
                        key={String(label)}
                        label={String(label)}
                        value={value === null || value === undefined ? "Not recorded" : money(Number(value))}
                      />
                    ))}
                  </div>
                ) : (
                  <p className="mt-3 text-xs text-[#7d9184]">No production-cost breakdown was recorded on this application.</p>
                )}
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

              <section className="rounded-xl border border-[#e7ede9] p-4">
                <h5 className="text-sm font-semibold">Formal review workflow</h5>
                <p className="mt-2 text-xs text-[#7d9184]">
                  Current status: <strong>{selected.status}</strong>
                </p>

                {(organisationRole === "ORG_ADMIN" ||
                  organisationRole === "CREDIT_OFFICER") &&
                  ["Submitted", "Under review", "Needs information"].includes(
                    selected.status
                  ) && (
                    <div className="mt-4 space-y-3">
                      <label className="block text-xs font-medium text-[#526b5d]">
                        Review comment
                        <textarea
                          rows={3}
                          value={reviewComment}
                          onChange={(event) => setReviewComment(event.target.value)}
                          placeholder="Explain the review decision or information required..."
                          className="mt-2 w-full rounded-lg border border-[#dfe8e2] p-3 text-sm outline-none focus:border-[#21815d]"
                        />
                      </label>

                      {selected.initialDecision && (
                        <label className="block text-xs font-medium text-[#526b5d]">
                          Override justification (required only if your decision differs from the initial assessment)
                          <textarea
                            rows={2}
                            value={overrideJustification}
                            onChange={(event) =>
                              setOverrideJustification(event.target.value)
                            }
                            placeholder="Explain why the initial assessment is being overridden, if applicable..."
                            className="mt-2 w-full rounded-lg border border-[#dfe8e2] p-3 text-sm outline-none focus:border-[#21815d]"
                          />
                        </label>
                      )}

                      <div className="grid grid-cols-1 gap-2">
                        <button
                          type="button"
                          disabled={reviewSaving}
                          onClick={() => reviewApplication("APPROVED")}
                          className="rounded-lg bg-[#106c4b] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
                        >
                          {reviewSaving ? "Processing..." : "Approve application"}
                        </button>
                        <button
                          type="button"
                          disabled={reviewSaving}
                          onClick={() => reviewApplication("NEEDS_INFORMATION")}
                          className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-2.5 text-sm font-semibold text-amber-800 disabled:opacity-50"
                        >
                          Request more information
                        </button>
                        <button
                          type="button"
                          disabled={reviewSaving}
                          onClick={() => reviewApplication("REJECTED")}
                          className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-sm font-semibold text-red-700 disabled:opacity-50"
                        >
                          Reject application
                        </button>
                      </div>
                    </div>
                  )}

                {(organisationRole === "ORG_ADMIN" ||
                  organisationRole === "LOAN_MANAGER") &&
                  selected.status === "Approved" && (
                    <div className="mt-4 space-y-3 border-t border-[#edf1ee] pt-4">
                      <p className="text-xs leading-5 text-[#718379]">
                        Authorisation creates the loan and its monthly repayment schedule.
                      </p>
                      <label className="block text-xs font-medium text-[#526b5d]">
                        Loan start date
                        <input
                          type="date"
                          required
                          value={loanStartDate}
                          onChange={(event) => setLoanStartDate(event.target.value)}
                          className="mt-2 w-full rounded-lg border border-[#dfe8e2] p-3 text-sm"
                        />
                      </label>
                      <button
                        type="button"
                        disabled={reviewSaving}
                        onClick={disburseApplication}
                        className="w-full rounded-lg bg-[#106c4b] px-4 py-3 text-sm font-semibold text-white disabled:opacity-50"
                      >
                        {reviewSaving ? "Authorising..." : "Authorise & create loan"}
                      </button>
                    </div>
                  )}

                {workflowError && (
                  <p className="mt-3 rounded-lg bg-red-50 p-3 text-xs leading-5 text-red-700">
                    {workflowError}
                  </p>
                )}
              </section>

              <section className="rounded-xl border border-[#e7ede9] p-4">
                <h5 className="text-sm font-semibold">Decision history</h5>
                {historyLoading ? (
                  <p className="mt-3 text-xs text-[#84958b]">Loading audit history...</p>
                ) : history.length === 0 ? (
                  <p className="mt-3 text-xs text-[#84958b]">
                    No formal review actions have been recorded for this application.
                  </p>
                ) : (
                  <ol className="mt-4 space-y-4">
                    {history.map((item) => (
                      <li key={item.id} className="border-l-2 border-[#dce9e1] pl-3">
                        <p className="text-sm font-semibold text-[#315542]">
                          {item.previous_status ?? "Created"} → {item.new_status}
                        </p>
                        <p className="mt-1 text-[11px] text-[#8a9b91]">
                          {new Date(item.created_at).toLocaleString()} · {item.officer}
                        </p>
                        {item.comment && (
                          <p className="mt-2 text-xs leading-5 text-[#63776b]">
                            Comment: {item.comment}
                          </p>
                        )}
                        {item.override_justification && (
                          <p className="mt-2 text-xs leading-5 text-[#63776b]">
                            Override: {item.override_justification}
                          </p>
                        )}
                      </li>
                    ))}
                  </ol>
                )}
              </section>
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

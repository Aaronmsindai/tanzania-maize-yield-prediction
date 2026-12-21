"use client";

import { useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { createClient } from "@/lib/supabase/client";
import { formatPercent, formatTzs } from "@/lib/format/money";
import { applyMapping, parseCsv, SIMULATION_FIELDS } from "@/lib/imports/tabular";
import {
  compareThresholds,
  distributionBy,
  reviewImportedApplications,
  runStressScenario,
  STANDARD_THRESHOLDS,
  STRESS_MODEL_VERSION,
  STRESS_SCENARIOS,
  validateAssumptions,
  type SimulationApplication,
  type SimulationAssumptions,
} from "@/lib/portfolio/stress-test";
import type { Locale } from "@/lib/i18n/config";
import { getMessages } from "@/lib/i18n/messages";
import { uiText } from "@/lib/i18n/text";

const defaultAssumptions: SimulationAssumptions = {
  approvalCoverageThreshold: 0.7,
  probabilityOfDefault: null,
  lossGivenDefault: 0.45,
  recoveryRate: 0.55,
  fundingCostRate: 0.1,
  operatingCostPerLoan: 15000,
  operatingCostRate: 0,
  basis: "ASSUMPTION",
  basisNote: "Manager assumption. No verified historical default probability was available.",
};

export type SavedSimulation = {
  id: string;
  name: string;
  dataset_reference: string;
  model_version: string;
  created_at: string;
  assumptions: SimulationAssumptions;
  result: { expectedNetPortfolioProfit?: number; approvalRate?: number };
};

function scenarioLabel(locale: Locale, key: string, fallback: string) {
  if (locale !== "sw") return fallback;
  const labels: Record<string, string> = {
    normal: "Msimu wa kawaida wa kilimo",
    optimistic: "Msimu mzuri",
    drought: "Ukame au mavuno pungufu",
    prices: "Bei ndogo za mahindi na mazao",
    costs: "Gharama za uzalishaji zimeongezeka",
    defaults: "Viwango vya juu vya kutolipa",
    delay: "Mavuno yamechelewa",
    funding: "Gharama za fedha zimeongezeka",
    adverse: "Msimu mbaya",
  };
  return labels[key] ?? fallback;
}

export default function StressTestWorkspace({
  locale,
  organisationId,
  applications,
  disconnected,
  savedSimulations = [],
}: {
  locale: Locale;
  organisationId: string | null;
  applications: SimulationApplication[];
  disconnected: boolean;
  savedSimulations?: SavedSimulation[];
}) {
  const copy = getMessages(locale);
  const [rows, setRows] = useState(applications);
  const [selectedIds, setSelectedIds] = useState(applications.map((row) => row.id));
  const [assumptions, setAssumptions] = useState(defaultAssumptions);
  const [scenarioKey, setScenarioKey] = useState("normal");
  const [customThreshold, setCustomThreshold] = useState("0.72");
  const [mapping, setMapping] = useState<Record<string, string>>({});
  const [headers, setHeaders] = useState<string[]>([]);
  const [sheetRows, setSheetRows] = useState<string[][]>([]);
  const [message, setMessage] = useState("");
  const [revisited, setRevisited] = useState<SavedSimulation | null>(null);
  const scenario = STRESS_SCENARIOS.find((item) => item.key === scenarioKey) ?? STRESS_SCENARIOS[0];
  const workingRows = rows.filter((row) => selectedIds.includes(row.id));
  const importIssues = reviewImportedApplications(rows);
  const thresholds = useMemo(() => {
    const custom = Number(customThreshold);
    const values = [...STANDARD_THRESHOLDS];
    if (Number.isFinite(custom) && custom > 0 && !values.includes(custom)) {
      values.push(custom);
    }
    return values.sort((left, right) => left - right);
  }, [customThreshold]);

  const comparison = useMemo(() => {
    try {
      return compareThresholds(workingRows, assumptions, scenario, thresholds);
    } catch {
      return [];
    }
  }, [assumptions, scenario, thresholds, workingRows]);

  const current = comparison.find(
    (item) => item.threshold === assumptions.approvalCoverageThreshold,
  ) ?? comparison[0];

  async function handleFile(file: File) {
    setMessage("");
    try {
      if (file.name.toLowerCase().endsWith(".xlsx")) {
        const body = new FormData();
        body.set("file", file);
        const response = await fetch("/api/imports/parse", { method: "POST", body });
        const payload = await response.json();
        if (!response.ok) {
          throw new Error(payload.error ?? "Unable to read the workbook.");
        }
        setHeaders(payload.headers);
        setSheetRows(payload.rows);
        setMessage("Workbook loaded. Map the columns, then review the imported rows.");
        return;
      }

      const sheet = parseCsv(await file.text());
      setHeaders(sheet.headers);
      setSheetRows(sheet.rows);
      setMessage("CSV loaded. Map the columns, then review the imported rows.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unable to read this file.");
    }
  }

  function importMappedRows() {
    const mapped = applyMapping({ headers, rows: sheetRows }, mapping);
    const imported = mapped.map((row, index) => ({
      id: `IMPORT-${index + 1}`,
      farmerRef: row.farmerRef || `ROW-${index + 1}`,
      region: row.region || null,
      crop: row.crop || null,
      loanAmount: Number(row.loanAmount),
      interestRate: Number(row.interestRate),
      termMonths: Number(row.termMonths),
      grossRevenue: row.grossRevenue ? Number(row.grossRevenue) : null,
      operatingExpenses: row.operatingExpenses ? Number(row.operatingExpenses) : null,
      probabilityOfDefault: row.probabilityOfDefault ? Number(row.probabilityOfDefault) : null,
    }));
    setRows(imported);
    setSelectedIds(imported.map((row) => row.id));
    setMessage(`${imported.length} imported row(s) are ready for review. Existing database applications were not overwritten.`);
  }

  async function saveSimulation() {
    const errors = validateAssumptions(assumptions);
    if (errors.length > 0 || !current) {
      setMessage(errors[0] ?? "Enter the financial assumptions before saving.");
      return;
    }
    if (!organisationId || disconnected) {
      setMessage("Saving needs a signed-in organisation. The current result remains an on-screen illustration.");
      return;
    }

    const supabase = createClient();
    const { error } = await supabase.rpc("save_portfolio_simulation", {
      p_organisation_id: organisationId,
      p_name: `${scenario.label} at ${Math.round(assumptions.approvalCoverageThreshold * 100)}%`,
      p_dataset_reference: `${workingRows.length} application(s)`,
      p_assumptions: assumptions,
      p_model_version: STRESS_MODEL_VERSION,
      p_result: {
        ...current,
        calculatedAt: new Date().toISOString(),
        illustrative: true,
        applications: current.applications.slice(0, 50),
      },
    });
    setMessage(error ? "Unable to save this simulation." : "Simulation saved with its assumptions, model version, and timestamp.");
  }

  function exportReport() {
    if (!current) {
      return;
    }
    const lines = [
      "metric,value",
      `applications,${current.totalApplications}`,
      `approved,${current.approvedFarmers}`,
      `rejected_or_reviewed,${current.rejectedOrReviewedFarmers}`,
      `approval_rate,${current.approvalRate}`,
      `exposure,${current.totalProposedExposure}`,
      `expected_interest,${current.expectedInterestIncome}`,
      `expected_defaults,${current.expectedDefaults}`,
      `expected_losses,${current.expectedCreditLosses}`,
      `expected_recovery,${current.expectedRecoveryAmount}`,
      `operating_costs,${current.operatingCosts}`,
      `funding_costs,${current.fundingCosts}`,
      `expected_profit,${current.expectedNetPortfolioProfit}`,
      `portfolio_return,${current.portfolioReturn}`,
      `model,${STRESS_MODEL_VERSION}`,
      `basis,${assumptions.basis}`,
      `illustrative,true`,
      `calculated_at,${new Date().toISOString()}`,
    ];
    const blob = new Blob([lines.join("\n")], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "portfolio-stress-test.csv";
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-6">
      {disconnected ? (
        <p className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          {copy.disconnectedPreview}
        </p>
      ) : null}
      <p className="rounded-2xl border border-[#e0e7e1] bg-white p-4 text-sm leading-6 text-[#52645a]">
        {copy.illustrativeNotice}
      </p>

      <section className="rounded-3xl border border-[#e0e7e1] bg-white p-5">
        <h2 className="text-lg font-semibold">{copy.importAndReview}</h2>
        <input
          type="file"
          accept=".csv,.xlsx"
          className="mt-3 text-sm"
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) void handleFile(file);
          }}
        />
        {headers.length > 0 ? (
          <div className="mt-4 grid gap-2 md:grid-cols-3">
            {SIMULATION_FIELDS.map((field) => (
              <label key={field} className="text-sm">
                {field}
                <select
                  className="mt-1 w-full rounded-xl border px-3 py-2"
                  value={mapping[field] ?? ""}
                  onChange={(event) => setMapping({ ...mapping, [field]: event.target.value })}
                >
                  <option value="">Not mapped</option>
                  {headers.map((header) => (
                    <option key={header} value={header}>{header}</option>
                  ))}
                </select>
              </label>
            ))}
            <button type="button" onClick={importMappedRows} className="rounded-xl bg-[#14352b] px-4 py-2 text-sm font-semibold text-white md:col-span-3">
              Use mapped preview
            </button>
          </div>
        ) : null}
        <p className="mt-3 text-sm text-[#52645a]">{workingRows.length} {copy.applicationsSelected} / {rows.length}.</p>
        {importIssues.length > 0 ? (
          <ul className="mt-3 space-y-1 text-sm text-red-700">
            {importIssues.slice(0, 8).map((issue) => (
              <li key={`${issue.id}-${issue.message}`}>{issue.farmerRef}: {issue.message}</li>
            ))}
          </ul>
        ) : null}
        <ul className="mt-3 max-h-40 space-y-1 overflow-auto text-sm">
          {rows.map((row) => (
            <li key={row.id}>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={selectedIds.includes(row.id)}
                  onChange={(event) => {
                    setSelectedIds((currentIds) =>
                      event.target.checked
                        ? [...currentIds, row.id]
                        : currentIds.filter((id) => id !== row.id),
                    );
                  }}
                />
                {row.farmerRef} · {row.region ?? "Region not recorded"} · {row.crop ?? "Crop not recorded"}
              </label>
            </li>
          ))}
        </ul>
      </section>

      <section className="grid gap-3 rounded-3xl border border-[#e0e7e1] bg-white p-5 md:grid-cols-3">
        <label className="text-sm">{copy.coverageThreshold}
          <input className="mt-1 w-full rounded-xl border px-3 py-2" type="number" step="0.05" value={assumptions.approvalCoverageThreshold} onChange={(event) => setAssumptions({ ...assumptions, approvalCoverageThreshold: Number(event.target.value) })} />
        </label>
        <label className="text-sm">{copy.customThreshold}
          <input className="mt-1 w-full rounded-xl border px-3 py-2" type="number" step="0.01" value={customThreshold} onChange={(event) => setCustomThreshold(event.target.value)} />
        </label>
        <label className="text-sm">{copy.assumedDefault}
          <input className="mt-1 w-full rounded-xl border px-3 py-2" type="number" step="0.01" value={assumptions.probabilityOfDefault ?? ""} onChange={(event) => setAssumptions({ ...assumptions, probabilityOfDefault: event.target.value === "" ? null : Number(event.target.value) })} />
        </label>
        <label className="text-sm">{copy.lossGivenDefault}
          <input className="mt-1 w-full rounded-xl border px-3 py-2" type="number" step="0.01" value={assumptions.lossGivenDefault ?? ""} onChange={(event) => setAssumptions({ ...assumptions, lossGivenDefault: Number(event.target.value), recoveryRate: 1 - Number(event.target.value) })} />
        </label>
        <label className="text-sm">{copy.recoveryRate}
          <input className="mt-1 w-full rounded-xl border px-3 py-2" type="number" step="0.01" value={assumptions.recoveryRate ?? ""} onChange={(event) => setAssumptions({ ...assumptions, recoveryRate: Number(event.target.value), lossGivenDefault: 1 - Number(event.target.value) })} />
        </label>
        <label className="text-sm">{copy.fundingCostRate}
          <input className="mt-1 w-full rounded-xl border px-3 py-2" type="number" step="0.01" value={assumptions.fundingCostRate ?? ""} onChange={(event) => setAssumptions({ ...assumptions, fundingCostRate: Number(event.target.value) })} />
        </label>
        <label className="text-sm">{copy.operatingCostPerLoan}
          <input className="mt-1 w-full rounded-xl border px-3 py-2" type="number" value={assumptions.operatingCostPerLoan ?? ""} onChange={(event) => setAssumptions({ ...assumptions, operatingCostPerLoan: Number(event.target.value) })} />
        </label>
        <label className="text-sm">{copy.scenario}
          <select className="mt-1 w-full rounded-xl border px-3 py-2" value={scenarioKey} onChange={(event) => setScenarioKey(event.target.value)}>
            {STRESS_SCENARIOS.map((item) => (
              <option key={item.key} value={item.key}>{scenarioLabel(locale, item.key, item.label)}</option>
            ))}
          </select>
        </label>
        <label className="text-sm md:col-span-3">{copy.assumptionNote}
          <input className="mt-1 w-full rounded-xl border px-3 py-2" value={assumptions.basisNote} onChange={(event) => setAssumptions({ ...assumptions, basisNote: event.target.value })} />
          <span className="mt-1 block text-xs text-[#52645a]">{uiText(locale, assumptions.basisNote, "Mawazo ya meneja. Hakuna uwezekano wa kihistoria wa kutolipa uliothibitishwa.")}</span>
        </label>
        <p className="text-sm text-[#52645a] md:col-span-3">
          {uiText(locale, assumptions.basisNote, "Mawazo ya meneja. Hakuna uwezekano wa kihistoria wa kutolipa uliothibitishwa.")} {uiText(locale, "Yield-class probability is not used as probability of default.", "Uwezekano wa darasa la mavuno hautumiki kama uwezekano wa kutolipa.")}
          {uiText(locale, "Harvest delay in the selected scenario is", "Kuchelewa kwa mavuno katika hali iliyochaguliwa ni")} {scenario.harvestDelayDays} {uiText(locale, "day(s) and is recorded with the result.", "siku na kunarekodiwa pamoja na matokeo.")}
        </p>
      </section>

      {validateAssumptions(assumptions).length > 0 ? (
        <p className="text-sm text-red-700">{validateAssumptions(assumptions)[0]}</p>
      ) : null}

      {current ? (
        <>
          <section className="grid gap-3 md:grid-cols-4">
            {[
              [locale === "sw" ? "Maombi" : "Applications", String(current.totalApplications)],
              [locale === "sw" ? "Yaliyoidhinishwa" : "Approved", String(current.approvedFarmers)],
              [locale === "sw" ? "Yaliyokataliwa au kukaguliwa" : "Rejected or reviewed", String(current.rejectedOrReviewedFarmers)],
              [locale === "sw" ? "Kiwango cha idhini" : "Approval rate", formatPercent(current.approvalRate, locale)],
              [locale === "sw" ? "Mkusanyiko" : "Exposure", formatTzs(current.totalProposedExposure, locale)],
              [locale === "sw" ? "Riba inayotarajiwa" : "Expected interest", formatTzs(current.expectedInterestIncome, locale)],
              [locale === "sw" ? "Kutolipa kunakotarajiwa" : "Expected defaults", current.expectedDefaults.toFixed(2)],
              [copy.lossSeries, formatTzs(current.expectedCreditLosses, locale)],
              [locale === "sw" ? "Urejeshaji unaotarajiwa" : "Expected recovery", formatTzs(current.expectedRecoveryAmount, locale)],
              [locale === "sw" ? "Gharama za uendeshaji" : "Operating costs", formatTzs(current.operatingCosts, locale)],
              [locale === "sw" ? "Gharama za fedha" : "Funding costs", formatTzs(current.fundingCosts, locale)],
              [copy.profitSeries, formatTzs(current.expectedNetPortfolioProfit, locale)],
              [locale === "sw" ? "Faida ya jalada" : "Portfolio return", formatPercent(current.portfolioReturn, locale)],
            ].map(([label, value]) => (
              <article key={label} className="rounded-2xl border bg-white p-4">
                <p className="text-xs text-[#52645a]">{label}</p>
                <p className="mt-2 text-lg font-semibold">{value}</p>
              </article>
            ))}
          </section>
          <section className="grid gap-4 lg:grid-cols-2">
            <div className="h-80 rounded-3xl border bg-white p-4">
              <h2 className="mb-3 text-sm font-semibold">{copy.thresholdChart}</h2>
              <ResponsiveContainer width="100%" height="85%">
                <BarChart data={comparison.map((item) => ({ name: `${Math.round(item.threshold * 100)}%`, profit: Math.round(item.expectedNetPortfolioProfit), loss: Math.round(item.expectedCreditLosses) }))}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="name" />
                  <YAxis />
                  <Tooltip />
                  <Legend />
                  <Bar dataKey="profit" name={copy.profitSeries} fill="#1f7a52" />
                  <Bar dataKey="loss" name={copy.lossSeries} fill="#b45309" />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <div className="h-80 rounded-3xl border bg-white p-4">
              <h2 className="mb-3 text-sm font-semibold">{copy.scenarioChart}</h2>
              <ResponsiveContainer width="100%" height="85%">
                <BarChart
                  margin={{ bottom: 36, left: 8 }}
                  data={STRESS_SCENARIOS.map((item) => {
                    try {
                      const result = runStressScenario(workingRows, assumptions, item);
                      return { name: item.key, profit: Math.round(result.expectedNetPortfolioProfit) };
                    } catch {
                      return { name: item.key, profit: 0 };
                    }
                  })}
                >
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="name" interval={0} angle={-25} textAnchor="end" height={56} tick={{ fontSize: 11 }} />
                  <YAxis />
                  <Tooltip />
                  <Legend verticalAlign="top" />
                  <Bar dataKey="profit" name={copy.profitSeries} fill="#14352b" />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <div className="h-72 rounded-3xl border bg-white p-4">
              <h2 className="mb-3 text-sm font-semibold">{copy.regionalExposure}</h2>
              <ResponsiveContainer width="100%" height="85%">
                <BarChart data={distributionBy(current, "region").map((item) => ({ name: item.label, exposure: Math.round(item.exposure) }))}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="name" />
                  <YAxis />
                  <Tooltip />
                  <Bar dataKey="exposure" fill="#1f7a52" />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <div className="h-72 rounded-3xl border bg-white p-4">
              <h2 className="mb-3 text-sm font-semibold">{copy.cropExposure}</h2>
              <ResponsiveContainer width="100%" height="85%">
                <BarChart data={distributionBy(current, "crop").map((item) => ({ name: item.label, exposure: Math.round(item.exposure) }))}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="name" />
                  <YAxis />
                  <Tooltip />
                  <Bar dataKey="exposure" fill="#b45309" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>
          <section className="overflow-x-auto rounded-3xl border bg-white">
            <table className="min-w-full text-left text-sm">
              <thead>
                <tr className="border-b">
                  <th className="p-3">{uiText(locale, "Farmer", "Mkulima")}</th>
                  <th className="p-3">{uiText(locale, "Region", "Mkoa")}</th>
                  <th className="p-3">{uiText(locale, "Crop", "Zao")}</th>
                  <th className="p-3">{uiText(locale, "Decision", "Uamuzi")}</th>
                  <th className="p-3">{uiText(locale, "Coverage", "Uwezo")}</th>
                  <th className="p-3">{uiText(locale, "Reason", "Sababu")}</th>
                </tr>
              </thead>
              <tbody>
                {current.applications.map((row) => (
                  <tr key={row.id} className="border-b">
                    <td className="p-3">{row.farmerRef}</td>
                    <td className="p-3">{row.region ?? "Not recorded"}</td>
                    <td className="p-3">{row.crop ?? "Not recorded"}</td>
                    <td className="p-3">{row.decision}</td>
                    <td className="p-3">{row.coverage === null ? "Missing" : row.coverage.toFixed(2)}</td>
                    <td className="p-3">{row.reason}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </>
      ) : null}

      <div className="flex flex-wrap gap-3">
        <button type="button" onClick={() => void saveSimulation()} className="rounded-full bg-[#14352b] px-4 py-2 text-sm font-semibold text-white">{copy.saveSimulation}</button>
        <button type="button" onClick={exportReport} className="rounded-full border px-4 py-2 text-sm font-semibold">{copy.exportReport}</button>
      </div>
      {savedSimulations.length > 0 ? (
        <section className="rounded-3xl border bg-white p-5">
          <h2 className="font-semibold">Saved simulations</h2>
          <ul className="mt-3 space-y-2 text-sm">
            {savedSimulations.map((item) => (
              <li key={item.id}>
                <button type="button" className="text-left font-semibold text-[#1f7a52]" onClick={() => setRevisited(item)}>
                  {item.name}
                </button>
                <span className="text-[#52645a]"> · {item.dataset_reference} · {item.model_version} · {item.created_at}</span>
              </li>
            ))}
          </ul>
          {revisited ? (
            <p className="mt-3 text-sm text-[#52645a]">
              Reopened {revisited.name}. Stored approval rate {revisited.result.approvalRate ?? "not recorded"}.
              This saved result remains illustrative.
            </p>
          ) : null}
        </section>
      ) : null}
      {message ? <p className="text-sm text-[#52645a]">{message}</p> : null}
    </div>
  );
}

"use client";

import { useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import {
  calculatePortfolioMonitoring,
  filterMonitoringLoans,
  type MonitoringInstalment,
  type MonitoringLoan,
  type MonitoringPayment,
} from "@/lib/portfolio/monitoring";
import { formatPercent, formatTzs } from "@/lib/format/money";
import type { Locale } from "@/lib/i18n/config";
import { getMessages } from "@/lib/i18n/messages";
import { uiText } from "@/lib/i18n/text";

function translateWarning(locale: Locale, warning: string) {
  if (locale !== "sw") return warning;
  if (warning.includes("fall due within 30 days")) return warning.replace("repayment(s) fall due within 30 days.", "marejesho yanatakiwa ndani ya siku 30.");
  if (warning.includes("missed or delayed")) return warning.replace("loan(s) have missed or delayed repayments.", "mikopo ina marejesho yaliyokosekana au kuchelewa.");
  if (warning.includes("PAR30")) return "PAR30 ni angalau asilimia 10 ya salio.";
  if (warning.includes("One region")) return "Mkoa mmoja una angalau nusu ya salio.";
  if (warning.includes("One crop")) return "Zao moja lina angalau nusu ya salio.";
  return warning;
}

export default function MonitoringDashboard({
  locale,
  organisationId,
  loans,
  instalments,
  payments,
  disconnected,
}: {
  locale: Locale;
  organisationId: string | null;
  loans: MonitoringLoan[];
  instalments: MonitoringInstalment[];
  payments: MonitoringPayment[];
  disconnected: boolean;
}) {
  const copy = getMessages(locale);
  const [region, setRegion] = useState("");
  const [district, setDistrict] = useState("");
  const [crop, setCrop] = useState("");
  const [season, setSeason] = useState("");
  const [status, setStatus] = useState("");
  const [officer, setOfficer] = useState("");
  const [message, setMessage] = useState("");

  const filteredLoans = useMemo(
    () => filterMonitoringLoans(loans, { region, district, crop, season, status, officer }),
    [crop, district, loans, officer, region, season, status],
  );

  const metrics = calculatePortfolioMonitoring({
    asOfDate: new Date().toISOString().slice(0, 10),
    loans: filteredLoans,
    instalments,
    payments,
  });

  const options = (key: "region" | "district" | "crop" | "season" | "officer") =>
    [...new Set(loans.map((loan) => loan[key]).filter((value): value is string => Boolean(value)))];

  async function saveSnapshot() {
    if (!organisationId || disconnected) {
      setMessage("A snapshot can be reviewed here. Saving needs a signed-in organisation.");
      return;
    }
    const supabase = createClient();
    const { error } = await supabase.rpc("save_monitoring_snapshot", {
      p_organisation_id: organisationId,
      p_as_of_date: metrics.asOfDate,
      p_metrics: metrics,
    });
    setMessage(error ? "Unable to save this snapshot." : "Monitoring snapshot saved.");
  }

  return (
    <div className="space-y-6">
      {disconnected ? (
        <p className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm">
          {copy.disconnectedPreview}
        </p>
      ) : null}
      <section className="grid gap-3 rounded-3xl border bg-white p-5 md:grid-cols-3">
        <label className="text-sm">{uiText(locale, "Region", "Mkoa")}
          <select value={region} onChange={(event) => setRegion(event.target.value)} className="mt-1 w-full rounded-xl border px-3 py-2">
            <option value="">{copy.allRegions}</option>
            {options("region").map((value) => <option key={value}>{value}</option>)}
          </select>
        </label>
        <label className="text-sm">{uiText(locale, "District", "Wilaya")}
          <select value={district} onChange={(event) => setDistrict(event.target.value)} className="mt-1 w-full rounded-xl border px-3 py-2">
            <option value="">{copy.allDistricts}</option>
            {options("district").map((value) => <option key={value}>{value}</option>)}
          </select>
        </label>
        <label className="text-sm">{uiText(locale, "Crop", "Zao")}
          <select value={crop} onChange={(event) => setCrop(event.target.value)} className="mt-1 w-full rounded-xl border px-3 py-2">
            <option value="">{copy.allCrops}</option>
            {options("crop").map((value) => <option key={value}>{value}</option>)}
          </select>
        </label>
        <label className="text-sm">{uiText(locale, "Season", "Msimu")}
          <select value={season} onChange={(event) => setSeason(event.target.value)} className="mt-1 w-full rounded-xl border px-3 py-2">
            <option value="">{copy.allSeasons}</option>
            {options("season").map((value) => <option key={value}>{value}</option>)}
          </select>
        </label>
        <label className="text-sm">{uiText(locale, "Loan status", "Hali ya mkopo")}
          <select value={status} onChange={(event) => setStatus(event.target.value)} className="mt-1 w-full rounded-xl border px-3 py-2">
            <option value="">{copy.allStatuses}</option>
            <option value="ACTIVE">ACTIVE</option>
            <option value="OVERDUE">OVERDUE</option>
          </select>
        </label>
        <label className="text-sm">{uiText(locale, "Loan officer", "Afisa mikopo")}
          <select value={officer} onChange={(event) => setOfficer(event.target.value)} className="mt-1 w-full rounded-xl border px-3 py-2">
            <option value="">{copy.allOfficers}</option>
            {options("officer").map((value) => <option key={value}>{value}</option>)}
          </select>
        </label>
      </section>
      <section className="grid gap-3 md:grid-cols-4">
        {[
          [copy.activeLoans, String(metrics.totalActiveLoans)],
          [copy.disbursed, formatTzs(metrics.totalDisbursedAmount, locale)],
          [copy.outstanding, formatTzs(metrics.outstandingBalance, locale)],
          [copy.repaymentsReceived, formatTzs(metrics.repaymentsReceived, locale)],
          [copy.overdueAmount, formatTzs(metrics.overdueAmount, locale)],
          [copy.overdueLoans, String(metrics.overdueLoans)],
          [copy.repaymentPerformance, metrics.repaymentPerformance === null ? "—" : formatPercent(metrics.repaymentPerformance, locale)],
          ["PAR30", formatPercent(metrics.par30, locale)],
          ["PAR60", formatPercent(metrics.par60, locale)],
          ["PAR90", formatPercent(metrics.par90, locale)],
          [uiText(locale, "90-day delinquency rate", "Kiwango cha ucheleweshaji wa siku 90"), formatPercent(metrics.defaultRate, locale)],
          [uiText(locale, "Upcoming repayments", "Marejesho yanayokuja"), String(metrics.upcomingRepayments)],
        ].map(([label, value]) => (
          <article key={label} className="rounded-2xl border bg-white p-4">
            <p className="text-xs text-[#52645a]">{label}</p>
            <p className="mt-2 text-lg font-semibold">{value}</p>
          </article>
        ))}
      </section>
      <section className="grid gap-4 md:grid-cols-3">
        <article className="rounded-2xl border bg-white p-4">
          <h2 className="font-semibold">{copy.regionalExposure}</h2>
          <ul className="mt-3 space-y-1 text-sm">
            {metrics.regionalExposure.map((item) => (
              <li key={item.label}>{item.label}: {formatTzs(item.amount, locale)} · {formatPercent(item.share, locale)}</li>
            ))}
          </ul>
        </article>
        <article className="rounded-2xl border bg-white p-4">
          <h2 className="font-semibold">{copy.cropExposure}</h2>
          <ul className="mt-3 space-y-1 text-sm">
            {metrics.cropExposure.map((item) => (
              <li key={item.label}>{item.label}: {formatTzs(item.amount, locale)} · {formatPercent(item.share, locale)}</li>
            ))}
          </ul>
        </article>
        <article className="rounded-2xl border bg-white p-4">
          <h2 className="font-semibold">{copy.seasonalExposure}</h2>
          <ul className="mt-3 space-y-1 text-sm">
            {metrics.seasonalExposure.map((item) => (
              <li key={item.label}>{item.label}: {formatTzs(item.amount, locale)} · {formatPercent(item.share, locale)}</li>
            ))}
          </ul>
        </article>
      </section>
      <section className="rounded-2xl border bg-white p-4 text-sm">
        <h2 className="font-semibold">{copy.earlyWarnings}</h2>
        <ul className="mt-3 space-y-1">
          {metrics.warnings.length ? metrics.warnings.map((warning) => <li key={warning}>{translateWarning(locale, warning)}</li>) : <li>{uiText(locale, "No current portfolio warnings.", "Hakuna tahadhari za sasa za jalada.")}</li>}
        </ul>
        <p className="mt-3 text-[#52645a]">{uiText(locale, "Farmers are not classified as defaulters from unverified agricultural predictions.", "Wakulima hawaainishwi kuwa wadaiwa kutokana na utabiri wa kilimo ambao haujathibitishwa.")}</p>
      </section>
      <section className="rounded-2xl border bg-white p-4 text-sm leading-6 text-[#52645a]">
        <h2 className="font-semibold text-[#14352b]">{copy.formulas}</h2>
        <p>{uiText(locale, metrics.formulas.outstanding, "Salio ni malipo ambayo hayajalipwa kwenye ratiba, au jumla ya marejesho ukiondoa malipo yaliyorekodiwa ikiwa hakuna ratiba.")}</p>
        <p>{uiText(locale, metrics.formulas.par, "PAR ni salio la mikopo yenye awamu ambayo haijalipwa angalau siku N baada ya tarehe, ikigawanywa kwa salio lote.")}</p>
        <p>{uiText(locale, metrics.formulas.overdueRate, "Mikopo yenye awamu iliyochelewa na haijalipwa, ikigawanywa kwa mikopo hai na iliyochelewa. Hii si uainishaji wa moja kwa moja wa kutolipa.")}</p>
        <p>{uiText(locale, metrics.formulas.defaultRate, "Mikopo hai yenye awamu ambayo haijalipwa angalau siku 90, ikigawanywa kwa mikopo hai na iliyochelewa. Utabiri wa kilimo hautumiki kuainisha mkulima kuwa mdaiwa.")}</p>
        <p>{uiText(locale, metrics.formulas.repaymentCoverage, "Marejesho yaliyopokelewa yakigawanywa kwa awamu zinazostahili kulipwa hadi tarehe ya ripoti.")}</p>
        <p>{uiText(locale, metrics.formulas.concentration, "Salio la mkoa, zao, au msimu likigawanywa kwa salio lote.")}</p>
      </section>
      <button type="button" onClick={() => void saveSnapshot()} className="rounded-full bg-[#14352b] px-4 py-2 text-sm font-semibold text-white">
        {uiText(locale, "Save monitoring snapshot", "Hifadhi muhtasari wa ufuatiliaji")}
      </button>
      {message ? <p className="text-sm">{message}</p> : null}
    </div>
  );
}

"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { assessSeasonalAlignment, proposeRepaymentSchedule, type CashInflow, type RepaymentStructure } from "@/lib/seasonal/alignment";
import { estimatedDateFromMonth, findCalendar, type SeasonalCalendarEntry } from "@/lib/seasonal/calendar";
import { formatDate, formatTzs } from "@/lib/format/money";
import { DEFAULT_CROPS } from "@/lib/crops/catalogue";
import type { Locale } from "@/lib/i18n/config";
import { getMessages } from "@/lib/i18n/messages";
import { uiText } from "@/lib/i18n/text";

export type SeasonalCase = {
  id: string;
  label: string;
  region: string;
  district: string;
  ward: string;
  repaymentDate: string;
  amountDue: number;
  inflows: CashInflow[];
};

export default function SeasonalWorkspace({
  locale,
  organisationId,
  disconnected,
  cases,
  calendars,
}: {
  locale: Locale;
  organisationId: string | null;
  disconnected: boolean;
  cases: SeasonalCase[];
  calendars: SeasonalCalendarEntry[];
}) {
  const copy = getMessages(locale);
  const initial = cases[0];
  const [selectedId, setSelectedId] = useState(initial?.id ?? "");
  const selected = cases.find((item) => item.id === selectedId) ?? initial;
  const [harvestDate, setHarvestDate] = useState(selected?.inflows[0]?.harvestDate ?? "2027-06-15");
  const [saleDate, setSaleDate] = useState(selected?.inflows[0]?.saleDate ?? "2027-07-10");
  const [repaymentDate, setRepaymentDate] = useState(selected?.repaymentDate ?? "2027-03-01");
  const [structure, setStructure] = useState<RepaymentStructure>("MONTHLY");
  const [secondHarvest, setSecondHarvest] = useState(selected?.inflows[1]?.harvestDate ?? "2027-09-20");
  const [customDate, setCustomDate] = useState("2027-08-01");
  const [calendarCrop, setCalendarCrop] = useState("Maize");
  const [calendarRegion, setCalendarRegion] = useState("Mbeya");
  const [calendarDistrict, setCalendarDistrict] = useState("");
  const [plantingMonth, setPlantingMonth] = useState("12");
  const [harvestMonth, setHarvestMonth] = useState("6");
  const [sourceNote, setSourceNote] = useState("");
  const [message, setMessage] = useState("");

  const inflows: CashInflow[] = [
    {
      crop: selected?.inflows[0]?.crop ?? "Maize",
      harvestDate,
      saleDate,
      expectedRevenue: selected?.inflows[0]?.expectedRevenue ?? 400000,
      productionExpenses: selected?.inflows[0]?.productionExpenses ?? 120000,
      dateLabel: selected?.inflows[0]?.dateLabel ?? "ESTIMATED",
    },
    {
      crop: selected?.inflows[1]?.crop ?? "Beans",
      harvestDate: secondHarvest,
      saleDate: secondHarvest,
      expectedRevenue: selected?.inflows[1]?.expectedRevenue ?? 90000,
      productionExpenses: selected?.inflows[1]?.productionExpenses ?? 25000,
      dateLabel: "ESTIMATED",
    },
  ];

  const assessment = assessSeasonalAlignment({
    asOfDate: new Date().toISOString().slice(0, 10),
    instalments: [{ dueDate: repaymentDate, amountDue: selected?.amountDue ?? 80000 }],
    inflows,
    otherIncome: 0,
    existingObligations: 0,
  });

  let proposal: ReturnType<typeof proposeRepaymentSchedule> | string;
  try {
    proposal = proposeRepaymentSchedule({
      structure,
      startDate: "2027-01-01",
      termMonths: 8,
      totalRepayment: selected?.amountDue ? selected.amountDue * 2 : 160000,
      harvestDates: [harvestDate, secondHarvest],
      saleDates: [saleDate, secondHarvest],
      customDates: [customDate],
    });
  } catch (error) {
    proposal = error instanceof Error ? error.message : "Unable to propose a schedule.";
  }

  const matchedCalendar = findCalendar(calendars, calendarCrop, calendarRegion, calendarDistrict || null);

  async function saveCalendar() {
    if (!organisationId || disconnected) {
      setMessage("Calendar dates can be reviewed here. Saving needs a signed-in organisation.");
      return;
    }
    const supabase = createClient();
    const { error } = await supabase.rpc("save_seasonal_calendar", {
      p_organisation_id: organisationId,
      p_crop: calendarCrop,
      p_region: calendarRegion,
      p_district: calendarDistrict,
      p_planting_month: Number(plantingMonth),
      p_harvest_month: Number(harvestMonth),
      p_source_note: sourceNote,
    });
    setMessage(error ? "Unable to save this calendar." : "Estimated calendar saved. Dates stay labelled until they are corrected.");
  }

  async function saveAlignment() {
    if (!organisationId || disconnected || !selected || selected.id.startsWith("SYN")) {
      setMessage("A proposed schedule can be reviewed here. Saving needs a real organisation application, and it does not change the loan contract.");
      return;
    }
    if (typeof proposal === "string") {
      setMessage(proposal);
      return;
    }
    const supabase = createClient();
    const { error } = await supabase.rpc("save_repayment_alignment", {
      p_organisation_id: organisationId,
      p_application_id: Number(selected.id),
      p_structure: structure,
      p_assessment: assessment,
      p_proposed_schedule: proposal,
    });
    setMessage(error ? "Unable to save this alignment." : "Alignment saved. The approved loan contract was not changed.");
  }

  function applyCalendarEstimate() {
    if (!matchedCalendar?.harvestMonth) {
      setMessage("No saved calendar matches this crop and region. Enter the dates directly.");
      return;
    }
    const estimated = estimatedDateFromMonth(2027, matchedCalendar.harvestMonth);
    if (estimated) {
      setHarvestDate(estimated);
      setMessage(`Estimated harvest date ${estimated} came from the saved calendar. It is not a recorded harvest.`);
    }
  }

  return (
    <div className="space-y-6">
      {disconnected ? (
        <p className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm">
          {copy.disconnectedPreview}
        </p>
      ) : null}
      <p className="text-sm leading-6 text-[#52645a]">{copy.seasonalIntro}</p>
      {cases.length > 0 ? (
        <label className="block text-sm">{uiText(locale, "Application or farm case", "Ombi au kesi ya shamba")}
          <select
            className="mt-1 w-full rounded-xl border px-3 py-2"
            value={selectedId}
            onChange={(event) => {
              const next = cases.find((item) => item.id === event.target.value);
              setSelectedId(event.target.value);
              if (next) {
                setHarvestDate(next.inflows[0]?.harvestDate ?? harvestDate);
                setSaleDate(next.inflows[0]?.saleDate ?? saleDate);
                setRepaymentDate(next.repaymentDate);
                setSecondHarvest(next.inflows[1]?.harvestDate ?? secondHarvest);
              }
            }}
          >
            {cases.map((item) => (
              <option key={item.id} value={item.id}>{item.label}</option>
            ))}
          </select>
        </label>
      ) : null}
      <section className="grid gap-3 rounded-3xl border bg-white p-5 md:grid-cols-2">
        <label className="text-sm">{copy.expectedHarvestDate}
          <input type="date" value={harvestDate} onChange={(event) => setHarvestDate(event.target.value)} className="mt-1 w-full rounded-xl border px-3 py-2" />
        </label>
        <label className="text-sm">{copy.expectedSaleDate}
          <input type="date" value={saleDate} onChange={(event) => setSaleDate(event.target.value)} className="mt-1 w-full rounded-xl border px-3 py-2" />
        </label>
        <label className="text-sm">{uiText(locale, "Second crop harvest date", "Tarehe ya mavuno ya zao la pili")}
          <input type="date" value={secondHarvest} onChange={(event) => setSecondHarvest(event.target.value)} className="mt-1 w-full rounded-xl border px-3 py-2" />
        </label>
        <label className="text-sm">{copy.proposedRepaymentDate}
          <input type="date" value={repaymentDate} onChange={(event) => setRepaymentDate(event.target.value)} className="mt-1 w-full rounded-xl border px-3 py-2" />
        </label>
        <p className="text-sm text-[#52645a] md:col-span-2">
          {selected ? `${selected.region}${selected.district ? `, ${selected.district}` : ""}${selected.ward ? `, ${selected.ward}` : ""}` : "Location not recorded"}
        </p>
      </section>
      <section className="rounded-3xl border bg-white p-5">
        <p className="text-sm font-semibold text-[#9a3412]">
          {assessment.status === "HIGH_TIMING_RISK" ? copy.highTimingRisk : assessment.status}
        </p>
        <p className="mt-2 text-sm leading-6">
          {assessment.status === "HIGH_TIMING_RISK" ? copy.repaymentBeforeInflow : assessment.message}
        </p>
        <dl className="mt-4 grid gap-2 text-sm md:grid-cols-2">
          <div>{copy.daysUntilHarvest}: {assessment.daysUntilHarvest ?? "—"}</div>
          <div>{copy.daysUntilSale}: {assessment.daysUntilSale ?? "—"}</div>
          <div>{copy.daysBetweenRepayment}: {assessment.instalments[0]?.daysFromCashInflow ?? "—"}</div>
          <div>{copy.repaymentCoverage}: {assessment.instalments[0]?.coverage?.toFixed(2) ?? "—"}</div>
          <div>{copy.seasonalAffordability}: {assessment.seasonalAffordability?.toFixed(2) ?? "—"}</div>
          <div>{copy.cashOnRepayment}: {formatTzs(assessment.instalments[0]?.cashAvailable ?? 0, locale)}</div>
        </dl>
        <p className="mt-3 text-xs text-[#52645a]">{uiText(locale, "Harvest and sale dates on this screen are estimated until a farmer or lender records them.", "Tarehe za mavuno na mauzo kwenye skrini hii ni makadirio hadi mkulima au mkopeshaji azirekodi.")}</p>
      </section>
      <section className="rounded-3xl border bg-white p-5">
        <label className="text-sm">{uiText(locale, "Proposed repayment structure", "Muundo wa marejesho uliopendekezwa")}
          <select value={structure} onChange={(event) => setStructure(event.target.value as RepaymentStructure)} className="mt-1 w-full rounded-xl border px-3 py-2">
            <option value="MONTHLY">{uiText(locale, "Monthly instalments", "Malipo ya kila mwezi")}</option>
            <option value="SEASONAL_LUMP_SUM">{uiText(locale, "Seasonal lump sum", "Malipo ya jumla ya msimu")}</option>
            <option value="GRACE_UNTIL_HARVEST">{uiText(locale, "Grace period until harvest", "Kipindi cha neema hadi mavuno")}</option>
            <option value="AFTER_SALE">{uiText(locale, "Instalments after produce sales", "Malipo baada ya mauzo")}</option>
            <option value="MULTI_HARVEST">{uiText(locale, "Multiple harvest repayments", "Marejesho ya mavuno mengi")}</option>
            <option value="CUSTOM">{uiText(locale, "Custom lender-approved dates", "Tarehe maalum zilizoidhinishwa na mkopeshaji")}</option>
          </select>
        </label>
        {structure === "CUSTOM" ? (
          <label className="mt-3 block text-sm">Custom repayment date
            <input type="date" value={customDate} onChange={(event) => setCustomDate(event.target.value)} className="mt-1 w-full rounded-xl border px-3 py-2" />
          </label>
        ) : null}
        {typeof proposal === "string" ? (
          <p className="mt-3 text-sm text-red-700">{proposal}</p>
        ) : (
          <ul className="mt-3 space-y-2 text-sm">
            {proposal.map((item) => (
              <li key={item.installmentNo}>
                {uiText(locale, "Proposed instalment", "Awamu iliyopendekezwa")} {item.installmentNo}: {formatTzs(item.amountDue, locale)} · {formatDate(item.dueDate, locale)}
              </li>
            ))}
          </ul>
        )}
        <p className="mt-3 text-sm text-[#52645a]">
          {uiText(locale, "This proposal does not change an approved loan contract. A loan manager must approve any schedule change.", "Pendekezo hili halibadilishi mkataba wa mkopo ulioidhinishwa. Meneja wa mikopo lazima aidhinishe mabadiliko yoyote ya ratiba.")}
        </p>
        <button type="button" onClick={() => void saveAlignment()} className="mt-3 rounded-full bg-[#14352b] px-4 py-2 text-sm font-semibold text-white">
          {uiText(locale, "Save proposed alignment", "Hifadhi ulinganifu uliopendekezwa")}
        </button>
      </section>
      <section className="grid gap-3 rounded-3xl border bg-white p-5 md:grid-cols-2">
        <h2 className="font-semibold md:col-span-2">{uiText(locale, "Regional crop calendar", "Kalenda ya mazao kwa mkoa")}</h2>
        <label className="text-sm">{uiText(locale, "Crop", "Zao")}
          <select value={calendarCrop} onChange={(event) => setCalendarCrop(event.target.value)} className="mt-1 w-full rounded-xl border px-3 py-2">
            {DEFAULT_CROPS.map((crop) => <option key={crop}>{crop}</option>)}
          </select>
        </label>
        <label className="text-sm">{uiText(locale, "Region", "Mkoa")}
          <input value={calendarRegion} onChange={(event) => setCalendarRegion(event.target.value)} className="mt-1 w-full rounded-xl border px-3 py-2" />
        </label>
        <label className="text-sm">{uiText(locale, "District", "Wilaya")}
          <input value={calendarDistrict} onChange={(event) => setCalendarDistrict(event.target.value)} className="mt-1 w-full rounded-xl border px-3 py-2" />
        </label>
        <label className="text-sm">{uiText(locale, "Planting month", "Mwezi wa kupanda")}
          <input value={plantingMonth} onChange={(event) => setPlantingMonth(event.target.value)} className="mt-1 w-full rounded-xl border px-3 py-2" />
        </label>
        <label className="text-sm">{uiText(locale, "Harvest month", "Mwezi wa mavuno")}
          <input value={harvestMonth} onChange={(event) => setHarvestMonth(event.target.value)} className="mt-1 w-full rounded-xl border px-3 py-2" />
        </label>
        <label className="text-sm md:col-span-2">{uiText(locale, "Source note", "Maelezo ya chanzo")}
          <input value={sourceNote} onChange={(event) => setSourceNote(event.target.value)} className="mt-1 w-full rounded-xl border px-3 py-2" placeholder="Who recorded or corrected this season" />
        </label>
        <button type="button" onClick={() => void saveCalendar()} className="rounded-xl border px-4 py-2 text-sm font-semibold">{uiText(locale, "Save estimated calendar", "Hifadhi kalenda ya makadirio")}</button>
        <button type="button" onClick={applyCalendarEstimate} className="rounded-xl border px-4 py-2 text-sm font-semibold">{uiText(locale, "Use matching calendar estimate", "Tumia makadirio ya kalenda inayolingana")}</button>
        <p className="text-sm text-[#52645a] md:col-span-2">
          {calendars.length} {uiText(locale, "saved calendar row(s). Regions are not assumed to share the same planting season.", "safu za kalenda zilizohifadhiwa. Mikoa haidhaniwi kuwa na msimu mmoja wa kupanda.")}
        </p>
      </section>
      {message ? <p className="text-sm text-[#52645a]">{message}</p> : null}
    </div>
  );
}

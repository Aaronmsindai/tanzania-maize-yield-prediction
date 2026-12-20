export type SeasonalCalendarEntry = {
  crop: string;
  region: string;
  district: string | null;
  plantingMonth: number | null;
  harvestMonth: number | null;
  dateBasis: "ESTIMATED" | "RECORDED";
  sourceNote: string;
};

export function estimatedDateFromMonth(year: number, month: number, day = 15) {
  if (!Number.isInteger(month) || month < 1 || month > 12) {
    return null;
  }
  const safeDay = Math.min(Math.max(day, 1), 28);
  return `${year}-${String(month).padStart(2, "0")}-${String(safeDay).padStart(2, "0")}`;
}

export function findCalendar(
  calendars: SeasonalCalendarEntry[],
  crop: string,
  region: string,
  district?: string | null,
) {
  const cropKey = crop.trim().toLowerCase();
  const regionKey = region.trim().toLowerCase();
  const districtKey = district?.trim().toLowerCase() ?? "";

  return (
    calendars.find(
      (entry) =>
        entry.crop.trim().toLowerCase() === cropKey &&
        entry.region.trim().toLowerCase() === regionKey &&
        (entry.district ?? "").trim().toLowerCase() === districtKey &&
        districtKey,
    ) ??
    calendars.find(
      (entry) =>
        entry.crop.trim().toLowerCase() === cropKey &&
        entry.region.trim().toLowerCase() === regionKey &&
        !entry.district,
    ) ??
    null
  );
}

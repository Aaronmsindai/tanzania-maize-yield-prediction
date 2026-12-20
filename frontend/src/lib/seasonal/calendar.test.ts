import { describe, expect, it } from "vitest";
import { estimatedDateFromMonth, findCalendar } from "./calendar";

describe("seasonal calendars", () => {
  it("labels an estimated date from a configured harvest month", () => {
    expect(estimatedDateFromMonth(2027, 6)).toBe("2027-06-15");
    expect(estimatedDateFromMonth(2027, 13)).toBeNull();
  });

  it("prefers a district calendar over a regional calendar", () => {
    const match = findCalendar(
      [
        {
          crop: "Maize",
          region: "Mbeya",
          district: null,
          plantingMonth: 12,
          harvestMonth: 6,
          dateBasis: "ESTIMATED",
          sourceNote: "Organisation estimate",
        },
        {
          crop: "Maize",
          region: "Mbeya",
          district: "Mbarali",
          plantingMonth: 11,
          harvestMonth: 5,
          dateBasis: "ESTIMATED",
          sourceNote: "District officer correction",
        },
      ],
      "Maize",
      "Mbeya",
      "Mbarali",
    );

    expect(match?.harvestMonth).toBe(5);
  });
});

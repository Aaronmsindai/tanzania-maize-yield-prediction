import { describe, expect, it } from "vitest";
import { formatDate, formatTzs } from "./money";
import { messages } from "@/lib/i18n/messages";

describe("Tanzanian formatting and language coverage", () => {
  it("formats shillings for English and Swahili", () => {
    expect(formatTzs(150000, "en")).toContain("TZS");
    expect(formatTzs(150000, "sw")).toContain("TZS");
  });

  it("formats dates", () => {
    expect(formatDate("2027-06-15", "en")).toContain("2027");
  });

  it("keeps English and Swahili keys aligned", () => {
    expect(Object.keys(messages.sw).sort()).toEqual(Object.keys(messages.en).sort());
    expect(messages.sw.stressTestTitle).toBeTruthy();
    expect(messages.en.stressTestTitle).toBeTruthy();
  });
});

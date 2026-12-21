import { describe, expect, it } from "vitest";
import { getYieldModelStatus, predictHighYieldProbability } from "./yield-model";

describe("maize yield-class model", () => {
  it("reports a sample-trained model and refuses to treat it as repayment scoring", () => {
    const status = getYieldModelStatus();
    expect(status.available).toBe(true);
    expect(status.trainingSource).toBe("sample_data.csv");
    expect(status.originalModelFilePresent).toBe(false);
    expect(status.holdout.note).toContain("not a repayment forecast");
    expect(status.majorityBaselineAccuracy).toBeGreaterThan(status.holdout.accuracy);
    expect(status.crossValidation.folds).toBe(5);
    expect(status.crossValidation.accuracyMean).toBeLessThan(status.majorityBaselineAccuracy);
    expect(status.holdoutRecall).toBeLessThan(0.5);
    expect(status.modelReplaced).toBe(false);
    expect(status.featureImportance.length).toBeGreaterThan(0);
    expect(status.featureImportanceNote).toContain("not a repayment factor");
  });

  it("returns a probability between 0 and 1 for a recorded field", () => {
    const probability = predictHighYieldProbability({
      AgYearStart: 2010,
      ReportedArea_ha_: 0.4,
      GPS_lat: -5.42,
      GPS_lon: 37.98,
      L1_GID: "L1TZA3297",
      L2_GID: "L2TZA41165",
      L3_GID: "L3TZA129682",
    });

    expect(probability).not.toBeNull();
    expect(probability ?? -1).toBeGreaterThanOrEqual(0);
    expect(probability ?? 2).toBeLessThanOrEqual(1);
  });

  it("matches the trained forest on the first sample field", () => {
    const probability = predictHighYieldProbability({
      AgYearStart: 2010,
      ReportedArea_ha_: 0.404686,
      GPS_lat: -5.4229813,
      GPS_lon: 37.986397,
      L1_GID: "L1TZA3297",
      L2_GID: "L2TZA41165",
      L3_GID: "L3TZA129682",
    });

    expect(probability).toBeCloseTo(0.878, 5);
  });
});

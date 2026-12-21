import { describe, expect, it } from "vitest";
import { recordAgriculturalObservation } from "./agricultural-sources";

describe("agricultural source adapter", () => {
  it("refuses to invent an observation while the source is unconfigured", () => {
    const result = recordAgriculturalObservation("weather");
    expect(result.recorded).toBe(false);
    expect(result.status).toBe("UNCONFIGURED");
    expect(result.message).toContain("No observation was recorded");
  });
});

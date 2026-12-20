import { describe, expect, it } from "vitest";
import {
  isExactInvoicePayment,
  isZeroValueStarterInvoice,
  nextSubscriptionPeriodStart,
} from "./payments";

describe("subscription payment policy", () => {
  it("requires an exact positive invoice payment", () => {
    expect(isExactInvoicePayment(150000, 150000)).toBe(true);
    expect(isExactInvoicePayment(150000, 149999)).toBe(false);
    expect(isExactInvoicePayment(150000, 150001)).toBe(false);
    expect(isExactInvoicePayment(0, 0)).toBe(false);
  });

  it("settles zero-value Starter invoices without a positive payment", () => {
    expect(isZeroValueStarterInvoice(0)).toBe(true);
    expect(isZeroValueStarterInvoice(150000)).toBe(false);
  });

  it("preserves unused time and the grace window", () => {
    expect(
      nextSubscriptionPeriodStart({
        currentPeriodEnd: "2026-12-31",
        graceUntil: "2027-01-07",
        paidOn: "2026-12-20",
      }),
    ).toBe("2026-12-31");

    expect(
      nextSubscriptionPeriodStart({
        currentPeriodEnd: "2026-12-10",
        graceUntil: "2026-12-17",
        paidOn: "2026-12-15",
      }),
    ).toBe("2026-12-10");

    expect(
      nextSubscriptionPeriodStart({
        currentPeriodEnd: "2026-12-01",
        graceUntil: "2026-12-08",
        paidOn: "2026-12-20",
      }),
    ).toBe("2026-12-20");
  });
});

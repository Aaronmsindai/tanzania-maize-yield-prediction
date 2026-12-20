import { describe, expect, it } from "vitest";
import {
  getPlanLimit,
  isSubscriptionPaymentSeparateFromLoanRepayment,
  isWithinPlanLimit,
} from "./entitlements";

describe("subscription entitlements", () => {
  it("enforces starter farmer limits", () => {
    expect(getPlanLimit("STARTER", "farmer_records")?.limitValue).toBe(200);
    expect(isWithinPlanLimit("STARTER", "farmer_records", 199)).toBe(true);
    expect(isWithinPlanLimit("STARTER", "farmer_records", 200)).toBe(false);
  });

  it("treats enterprise limits as unbounded", () => {
    expect(isWithinPlanLimit("ENTERPRISE", "staff_seats", 500)).toBe(true);
  });

  it("keeps billing and loan ledgers distinct", () => {
    expect(
      isSubscriptionPaymentSeparateFromLoanRepayment("billing_payments"),
    ).toBe(true);
    expect(
      isSubscriptionPaymentSeparateFromLoanRepayment("loan_payments"),
    ).toBe(true);
  });
});

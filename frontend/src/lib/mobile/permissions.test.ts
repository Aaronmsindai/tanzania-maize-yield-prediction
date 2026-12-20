import { describe, expect, it } from "vitest";
import {
  canRecordRepayments,
  canRegisterFarmers,
  canReviewApplications,
} from "../../../../mobile/src/lib/permissions";

describe("mobile shared permissions and offline capture", () => {
  it("keeps lender actions role-based", () => {
    expect(canReviewApplications("CREDIT_OFFICER")).toBe(true);
    expect(canReviewApplications("AUDITOR")).toBe(false);
    expect(canRegisterFarmers("LOAN_MANAGER")).toBe(true);
    expect(canRecordRepayments("AUDITOR")).toBe(false);
  });
});

import { describe, expect, it } from "vitest";
import {
  canRecordFieldVisits,
  canRecordRepayments,
  canRegisterFarmers,
  canReviewApplications,
} from "../../../../mobile/src/lib/permissions";

describe("mobile shared permissions and offline capture", () => {
  it("keeps lender actions role-based", () => {
    expect(canReviewApplications("CREDIT_OFFICER")).toBe(true);
    expect(canReviewApplications("AUDITOR")).toBe(false);
    expect(canRegisterFarmers("LOAN_MANAGER")).toBe(true);
    expect(canRegisterFarmers("FIELD_OFFICER")).toBe(true);
    expect(canReviewApplications("FIELD_OFFICER")).toBe(false);
    expect(canRecordRepayments("FIELD_OFFICER")).toBe(false);
    expect(canRecordFieldVisits("AUDITOR")).toBe(false);
    expect(canRecordRepayments("AUDITOR")).toBe(false);
  });
});

import { describe, expect, it } from "vitest";
import {
  canDisburseLoans,
  canRecordFieldVisits,
  canRecordRepayments,
  canRegisterFarmers,
  canReviewApplications,
} from "../../../../mobile/src/lib/permissions";
import {
  seenUpdatedAtForSync,
  shouldForceLocalApply,
  withLocalApply,
} from "../../../../mobile/src/lib/offline-conflict";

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
    expect(canDisburseLoans("LOAN_MANAGER")).toBe(true);
    expect(canDisburseLoans("CREDIT_OFFICER")).toBe(false);
    expect(canDisburseLoans("FIELD_OFFICER")).toBe(false);
  });

  it("keeps a conflicted crop copy until the farmer chooses the local record", () => {
    const queued = { seenUpdatedAt: "2026-12-20T10:00:00.000Z" };
    expect(seenUpdatedAtForSync(queued)).toBe("2026-12-20T10:00:00.000Z");
    expect(shouldForceLocalApply(queued)).toBe(false);
    const forced = withLocalApply(queued);
    expect(shouldForceLocalApply(forced)).toBe(true);
    expect(seenUpdatedAtForSync(forced)).toBeNull();
  });
});

export function canReviewApplications(role: string | null) {
  return role === "ORG_ADMIN" || role === "CREDIT_OFFICER";
}

export function canRegisterFarmers(role: string | null) {
  return (
    role === "ORG_ADMIN" ||
    role === "CREDIT_OFFICER" ||
    role === "LOAN_MANAGER"
  );
}

export function canRecordRepayments(role: string | null) {
  return role === "ORG_ADMIN" || role === "LOAN_MANAGER";
}

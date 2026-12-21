export function canReviewApplications(role: string | null) {
  return role === "ORG_ADMIN" || role === "CREDIT_OFFICER";
}

export function canRegisterFarmers(role: string | null) {
  return (
    role === "ORG_ADMIN" ||
    role === "CREDIT_OFFICER" ||
    role === "LOAN_MANAGER" ||
    role === "FIELD_OFFICER"
  );
}

export function canRecordFieldVisits(role: string | null) {
  return canRegisterFarmers(role);
}

export function canRecordRepayments(role: string | null) {
  return role === "ORG_ADMIN" || role === "LOAN_MANAGER";
}

export function canDisburseLoans(role: string | null) {
  return role === "ORG_ADMIN" || role === "LOAN_MANAGER";
}

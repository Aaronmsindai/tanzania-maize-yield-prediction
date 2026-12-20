export function isExactInvoicePayment(invoiceAmount: number, paymentAmount: number) {
  return (
    Number.isFinite(invoiceAmount) &&
    Number.isFinite(paymentAmount) &&
    invoiceAmount > 0 &&
    paymentAmount === invoiceAmount
  );
}

export function isZeroValueStarterInvoice(amount: number) {
  return amount === 0;
}

export function nextSubscriptionPeriodStart(input: {
  currentPeriodEnd: string;
  graceUntil: string | null;
  paidOn: string;
}) {
  const paidOn = input.paidOn;
  if (input.currentPeriodEnd >= paidOn) {
    return input.currentPeriodEnd;
  }

  const graceUntil = input.graceUntil ?? input.currentPeriodEnd;
  if (graceUntil >= paidOn) {
    return input.currentPeriodEnd;
  }

  return paidOn;
}
